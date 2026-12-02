//! Photo compression for the PDF compressor.
//!
//! Online compressors (iLovePDF, Smallpdf, Acrobat "reduce size") shrink
//! photo-heavy files by downsampling images and re-encoding them as JPEG.
//! This module does that for three levels:
//! - `balanced` ("Recommended"): about 150 DPI, JPEG quality 70
//! - `strong` ("Smaller"): about 96 DPI, JPEG quality 45
//! - `lossless`: pixels stay; only the structural pass in `compress_pdf_bytes` runs
//!
//! A replacement is kept only when it is at least 5% smaller. Soft masks,
//! image masks, CMYK, indexed color, bilevel scans (CCITT/JBIG2) and images
//! below 8 bits per channel are left alone.

use lopdf::content::{Content, Operation};
use lopdf::{Document, Object, ObjectId, Stream};
use std::collections::HashMap;
use std::io::Read;

/// How far image recompression may go. `jpeg_quality == 0` means do not re-encode.
#[derive(Clone, Copy)]
pub struct CompressProfile {
    /// Target pixels per inch for a placed image. `0` keeps the pixel grid.
    pub target_dpi: f32,
    /// Baseline JPEG quality, 1–100. `0` skips image recompression.
    pub jpeg_quality: u8,
    /// Re-encode 8-bit gray/RGB Flate and raw images as JPEG.
    pub flate_to_jpeg: bool,
}

/// Map the UI level id onto DPI and JPEG quality. Unknown ids are Recommended.
pub fn profile_for(level: &str) -> CompressProfile {
    match level {
        "lossless" => CompressProfile { target_dpi: 0.0, jpeg_quality: 0, flate_to_jpeg: false },
        "strong" => CompressProfile { target_dpi: 96.0, jpeg_quality: 45, flate_to_jpeg: true },
        _ => CompressProfile { target_dpi: 150.0, jpeg_quality: 70, flate_to_jpeg: true },
    }
}

const MAX_PIXELS: u64 = 24_000_000;

/// Downsample and re-encode photos in `doc` for `profile`.
pub fn recompress_images(doc: &mut Document, profile: &CompressProfile) {
    if profile.jpeg_quality == 0 && !profile.flate_to_jpeg {
        return;
    }
    let placements = image_placements(doc);
    let masks = mask_object_ids(doc);
    let ids: Vec<ObjectId> = doc.objects.keys().copied().collect();
    for id in ids {
        if masks.contains(&id) {
            continue;
        }
        let Some(stream) = (match doc.get_object(id) {
            Ok(Object::Stream(stream)) => Some(stream),
            _ => None,
        }) else {
            continue;
        };
        if !is_image(stream) {
            continue;
        }
        let Some((width, height, channels)) = image_geometry(doc, stream) else {
            continue;
        };
        let filter = image_filter(stream);
        let attempt = match filter {
            ImageFilter::Dct if profile.jpeg_quality > 0 && !color_transform_locked(doc, stream) => true,
            ImageFilter::Flate | ImageFilter::Raw if profile.flate_to_jpeg => true,
            _ => false,
        };
        if !attempt {
            continue;
        }
        let (src_w, src_h, samples) = match filter {
            ImageFilter::Dct => match decode_jpeg(&stream.content, channels) {
                Some(decoded) => decoded,
                None => continue,
            },
            ImageFilter::Flate | ImageFilter::Raw => {
                let Some(samples) = decode_raw_image(stream, width, height, channels) else {
                    continue;
                };
                (width, height, samples)
            }
            ImageFilter::Skip => continue,
        };
        if src_w == 0 || src_h == 0 || (src_w as u64) * (src_h as u64) > MAX_PIXELS {
            continue;
        }
        if samples.len() != (src_w as usize) * (src_h as usize) * channels {
            continue;
        }
        let (disp_w, disp_h) = placements.get(&id).copied().unwrap_or((0.0, 0.0));
        let (dst_w, dst_h) = fitted_size(src_w, src_h, disp_w, disp_h, profile.target_dpi);
        let pixels = if dst_w == src_w && dst_h == src_h {
            samples
        } else {
            match downsample(&samples, src_w, src_h, channels, dst_w, dst_h) {
                Some(scaled) => scaled,
                None => continue,
            }
        };
        let old_len = match doc.get_object(id) {
            Ok(Object::Stream(stream)) => stream.content.len(),
            _ => continue,
        };
        let Some(jpeg) = encode_jpeg(&pixels, dst_w, dst_h, channels, profile.jpeg_quality) else {
            continue;
        };
        if !smaller_enough(old_len, jpeg.len()) {
            continue;
        }
        let Ok(Object::Stream(stream)) = doc.get_object_mut(id) else {
            continue;
        };
        stream.dict.set("Filter", "DCTDecode");
        stream.dict.remove(b"DecodeParms");
        stream.dict.set("Width", dst_w as i64);
        stream.dict.set("Height", dst_h as i64);
        stream.dict.set("BitsPerComponent", 8);
        stream.set_content(jpeg);
        // A later flate pass must not wrap this JPEG.
        stream.allows_compression = false;
    }
}

fn smaller_enough(old: usize, new: usize) -> bool {
    if new == 0 || new >= old {
        return false;
    }
    let saved = old - new;
    saved >= 256 && saved * 20 >= old
}

fn is_image(stream: &Stream) -> bool {
    match stream.dict.get(b"Subtype").and_then(Object::as_name).ok() {
        Some(b"Image") => true,
        Some(_) => false,
        None => stream.dict.get(b"Width").is_ok() && stream.dict.get(b"Height").is_ok(),
    }
}

fn image_geometry(doc: &Document, stream: &Stream) -> Option<(u32, u32, usize)> {
    if stream.dict.get(b"ImageMask").and_then(Object::as_bool).ok() == Some(true) {
        return None;
    }
    if stream.dict.get(b"Decode").is_ok() {
        return None;
    }
    let bits = stream.dict.get(b"BitsPerComponent").and_then(Object::as_i64).unwrap_or(8);
    if bits != 8 {
        return None;
    }
    let width = stream.dict.get(b"Width").and_then(Object::as_i64).ok()?;
    let height = stream.dict.get(b"Height").and_then(Object::as_i64).ok()?;
    if width <= 0 || height <= 0 || width > u16::MAX as i64 || height > u16::MAX as i64 {
        return None;
    }
    let channels = stream.dict.get(b"ColorSpace").ok().and_then(|cs| channels_of(doc, cs, 4))?;
    Some((width as u32, height as u32, channels))
}

/// DeviceRGB / DeviceGray, CalRGB / CalGray, and ICC-based RGB or gray.
/// Named resource colorspaces (`/CS0`) are resolved from any page Resources.
fn channels_of(doc: &Document, color: &Object, depth: u8) -> Option<usize> {
    if depth == 0 {
        return None;
    }
    match color {
        Object::Name(name) => match name.as_slice() {
            b"DeviceRGB" | b"RGB" => Some(3),
            b"DeviceGray" | b"G" => Some(1),
            other => channels_of(doc, lookup_named_colorspace(doc, other)?, depth - 1),
        },
        Object::Array(items) => {
            let kind = items.first()?.as_name().ok()?;
            match kind {
                b"ICCBased" => {
                    let id = items.get(1)?.as_reference().ok()?;
                    let n = doc.get_object(id).ok()?.as_stream().ok()?.dict.get(b"N").ok()?.as_i64().ok()?;
                    match n {
                        1 => Some(1),
                        3 => Some(3),
                        _ => None,
                    }
                }
                b"CalRGB" => Some(3),
                b"CalGray" => Some(1),
                _ => None,
            }
        }
        Object::Reference(id) => channels_of(doc, doc.get_object(*id).ok()?, depth - 1),
        _ => None,
    }
}

fn lookup_named_colorspace<'a>(doc: &'a Document, name: &[u8]) -> Option<&'a Object> {
    for obj in doc.objects.values() {
        let dict = match obj {
            Object::Dictionary(dict) => dict,
            Object::Stream(stream) => &stream.dict,
            _ => continue,
        };
        let Some(resources) = dict.get(b"Resources").ok() else {
            continue;
        };
        let resources = match resources {
            Object::Dictionary(dict) => dict,
            Object::Reference(id) => match doc.get_dictionary(*id) {
                Ok(dict) => dict,
                Err(_) => continue,
            },
            _ => continue,
        };
        let Some(colors) = resources.get(b"ColorSpace").ok() else {
            continue;
        };
        let colors = match colors {
            Object::Dictionary(dict) => dict,
            Object::Reference(id) => match doc.get_dictionary(*id) {
                Ok(dict) => dict,
                Err(_) => continue,
            },
            _ => continue,
        };
        if let Ok(found) = colors.get(name) {
            return Some(found);
        }
    }
    None
}

#[derive(Clone, Copy)]
enum ImageFilter {
    Raw,
    Flate,
    Dct,
    Skip,
}

fn image_filter(stream: &Stream) -> ImageFilter {
    match stream.filters() {
        Err(_) => ImageFilter::Raw,
        Ok(filters) if filters.is_empty() => ImageFilter::Raw,
        Ok(filters) if filters.len() == 1 && filters[0] == "FlateDecode" => ImageFilter::Flate,
        Ok(filters) if filters.len() == 1 && filters[0] == "DCTDecode" => ImageFilter::Dct,
        _ => ImageFilter::Skip,
    }
}

/// `/ColorTransform 0` stores RGB samples without the usual JPEG YCbCr
/// conversion. Re-encoding those through a normal decoder shifts the colors.
fn color_transform_locked(doc: &Document, stream: &Stream) -> bool {
    let Some(params) = stream.dict.get(b"DecodeParms").ok() else {
        return false;
    };
    let params = match params {
        Object::Dictionary(dict) => dict,
        Object::Array(items) => match items.iter().find_map(|item| item.as_dict().ok()) {
            Some(dict) => dict,
            None => return false,
        },
        Object::Reference(id) => match doc.get_object(*id).and_then(Object::as_dict) {
            Ok(dict) => dict,
            Err(_) => return false,
        },
        _ => return false,
    };
    params.get(b"ColorTransform").and_then(Object::as_i64).ok() == Some(0)
}

fn decode_jpeg(data: &[u8], channels: usize) -> Option<(u32, u32, Vec<u8>)> {
    // zune-jpeg reads through ZCursor; a bare slice does not implement its reader trait.
    let mut decoder = zune_jpeg::JpegDecoder::new(zune_jpeg::zune_core::bytestream::ZCursor::new(data));
    let pixels = decoder.decode().ok()?;
    let info = decoder.info()?;
    let width = info.width as u32;
    let height = info.height as u32;
    if info.components as usize != channels {
        return None;
    }
    if pixels.len() != (width as usize) * (height as usize) * channels {
        return None;
    }
    Some((width, height, pixels))
}

fn decode_raw_image(stream: &Stream, width: u32, height: u32, channels: usize) -> Option<Vec<u8>> {
    let expected = (width as usize).checked_mul(height as usize)?.checked_mul(channels)?;
    let inflated = match image_filter(stream) {
        ImageFilter::Raw => stream.content.clone(),
        ImageFilter::Flate => inflate(&stream.content)?,
        _ => return None,
    };
    let samples = unpredict(stream, &inflated, width, channels)?;
    if samples.len() != expected {
        return None;
    }
    Some(samples)
}

fn inflate(data: &[u8]) -> Option<Vec<u8>> {
    let mut out = Vec::new();
    let mut zlib = flate2::read::ZlibDecoder::new(data);
    if zlib.read_to_end(&mut out).is_ok() && !out.is_empty() {
        return Some(out);
    }
    out.clear();
    let mut raw = flate2::read::DeflateDecoder::new(data);
    if raw.read_to_end(&mut out).is_ok() && !out.is_empty() {
        return Some(out);
    }
    None
}

/// Undo a PNG predictor (10–15). TIFF predictors 2–9 are skipped: treating
/// them as raw pixels would encode a corrupted JPEG.
fn unpredict(stream: &Stream, data: &[u8], width: u32, channels: usize) -> Option<Vec<u8>> {
    let Some(params) = decode_parms(stream) else {
        return Some(data.to_vec());
    };
    let predictor = params.get(b"Predictor").and_then(Object::as_i64).unwrap_or(1);
    if predictor <= 1 {
        return Some(data.to_vec());
    }
    if !(10..=15).contains(&predictor) {
        return None;
    }
    let columns = params.get(b"Columns").and_then(Object::as_i64).unwrap_or(width as i64) as usize;
    let colors = params.get(b"Colors").and_then(Object::as_i64).unwrap_or(channels as i64) as usize;
    let bits = params.get(b"BitsPerComponent").and_then(Object::as_i64).unwrap_or(8);
    if bits != 8 || colors != channels || columns != width as usize {
        return None;
    }
    lopdf::filters::png::decode_frame(data, channels, width as usize).ok()
}

fn decode_parms(stream: &Stream) -> Option<&lopdf::Dictionary> {
    match stream.dict.get(b"DecodeParms").ok()? {
        Object::Dictionary(dict) => Some(dict),
        Object::Array(items) => items.iter().find_map(|item| item.as_dict().ok()),
        _ => None,
    }
}

fn encode_jpeg(pixels: &[u8], width: u32, height: u32, channels: usize, quality: u8) -> Option<Vec<u8>> {
    let color = match channels {
        1 => jpeg_encoder::ColorType::Luma,
        3 => jpeg_encoder::ColorType::Rgb,
        _ => return None,
    };
    let quality = quality.clamp(1, 100);
    let mut out = Vec::new();
    let mut encoder = jpeg_encoder::Encoder::new(&mut out, quality);
    // Optimized Huffman tables are a few percent smaller than the JPEG defaults.
    encoder.set_optimized_huffman_tables(true);
    encoder.encode(pixels, width as u16, height as u16, color).ok()?;
    Some(out)
}

/// Box-filter downsample. Each destination pixel is the mean of the source
/// rectangle that maps onto it, which avoids the aliasing of nearest-neighbor
/// when a photo is reduced to the target DPI.
fn downsample(src: &[u8], src_w: u32, src_h: u32, channels: usize, dst_w: u32, dst_h: u32) -> Option<Vec<u8>> {
    if channels == 0 || channels > 4 || dst_w == 0 || dst_h == 0 {
        return None;
    }
    let src_w = src_w as usize;
    let src_h = src_h as usize;
    let dst_w = dst_w as usize;
    let dst_h = dst_h as usize;
    let need = src_w.checked_mul(src_h)?.checked_mul(channels)?;
    if src.len() < need {
        return None;
    }
    let mut out = vec![0u8; dst_w.checked_mul(dst_h)?.checked_mul(channels)?];
    for y in 0..dst_h {
        let y0 = y * src_h / dst_h;
        let y1 = ((y + 1) * src_h / dst_h).max(y0 + 1).min(src_h);
        for x in 0..dst_w {
            let x0 = x * src_w / dst_w;
            let x1 = ((x + 1) * src_w / dst_w).max(x0 + 1).min(src_w);
            let mut acc = [0u32; 4];
            let mut count = 0u32;
            for yy in y0..y1 {
                let row = yy * src_w;
                for xx in x0..x1 {
                    let index = (row + xx) * channels;
                    for channel in 0..channels {
                        acc[channel] += src[index + channel] as u32;
                    }
                    count += 1;
                }
            }
            if count == 0 {
                return None;
            }
            let index = (y * dst_w + x) * channels;
            for channel in 0..channels {
                out[index + channel] = (acc[channel] / count) as u8;
            }
        }
    }
    Some(out)
}

fn fitted_size(src_w: u32, src_h: u32, disp_w_pt: f32, disp_h_pt: f32, dpi: f32) -> (u32, u32) {
    if dpi <= 0.0 || !(disp_w_pt > 2.0) || !(disp_h_pt > 2.0) {
        return (src_w, src_h);
    }
    let want_w = ((f64::from(disp_w_pt) / 72.0) * f64::from(dpi)).ceil().max(1.0) as u32;
    let want_h = ((f64::from(disp_h_pt) / 72.0) * f64::from(dpi)).ceil().max(1.0) as u32;
    let dst_w = want_w.min(src_w).max(1);
    let dst_h = want_h.min(src_h).max(1);
    // A shrink under 10% on the long edge is not worth a generation of JPEG loss.
    let src_long = src_w.max(src_h);
    let dst_long = dst_w.max(dst_h);
    if dst_long.saturating_mul(10) > src_long.saturating_mul(9) {
        return (src_w, src_h);
    }
    (dst_w, dst_h)
}

/// Object ids referenced as `/SMask` or `/Mask`. Those are opacity or stencil
/// masks; JPEG-compressing them punches holes or halos into the picture.
fn mask_object_ids(doc: &Document) -> std::collections::HashSet<ObjectId> {
    let mut ids = std::collections::HashSet::new();
    for obj in doc.objects.values() {
        let dict = match obj {
            Object::Stream(stream) => &stream.dict,
            Object::Dictionary(dict) => dict,
            _ => continue,
        };
        for key in [b"SMask".as_slice(), b"Mask".as_slice()] {
            if let Ok(id) = dict.get(key).and_then(Object::as_reference) {
                ids.insert(id);
            }
        }
    }
    ids
}

#[derive(Clone, Copy)]
struct Ctm {
    a: f32,
    b: f32,
    c: f32,
    d: f32,
    e: f32,
    f: f32,
}

impl Ctm {
    fn identity() -> Self {
        Self { a: 1.0, b: 0.0, c: 0.0, d: 1.0, e: 0.0, f: 0.0 }
    }

    /// PDF `cm`: the new matrix is applied first (`self × operand`).
    fn concat(self, operand: Self) -> Self {
        Self {
            a: self.a * operand.a + self.c * operand.b,
            b: self.b * operand.a + self.d * operand.b,
            c: self.a * operand.c + self.c * operand.d,
            d: self.b * operand.c + self.d * operand.d,
            e: self.a * operand.e + self.c * operand.f + self.e,
            f: self.b * operand.e + self.d * operand.f + self.f,
        }
    }

    /// An image is painted on the unit square, so the displayed size in
    /// points is the length of the CTM's x and y axes.
    fn display_points(self) -> (f32, f32) {
        let width = (self.a * self.a + self.b * self.b).sqrt();
        let height = (self.c * self.c + self.d * self.d).sqrt();
        (width, height)
    }
}

/// Largest displayed size of each image XObject, in points.
/// Images inside Form XObjects are measured with the form matrix applied.
/// A placement smaller than 2 pt on both axes is ignored: that is the unit
/// square left by a missing `cm`, and trusting it would crush the photo.
fn image_placements(doc: &Document) -> HashMap<ObjectId, (f32, f32)> {
    let mut uses = HashMap::new();
    let mut stack = Vec::new();
    for page_id in doc.get_pages().values().copied() {
        let resources = page_resources(doc, page_id);
        let Ok(bytes) = doc.get_page_content(page_id) else {
            continue;
        };
        let Ok(content) = Content::decode(&bytes) else {
            continue;
        };
        walk_ops(doc, resources, &content.operations, Ctm::identity(), &mut uses, &mut stack);
    }
    uses
}

fn note_use(uses: &mut HashMap<ObjectId, (f32, f32)>, id: ObjectId, ctm: Ctm) {
    let (width, height) = ctm.display_points();
    if !width.is_finite() || !height.is_finite() || width > 20_000.0 || height > 20_000.0 {
        return;
    }
    if width < 2.0 && height < 2.0 {
        return;
    }
    let area = width * height;
    uses.entry(id)
        .and_modify(|prev| {
            if area > prev.0 * prev.1 {
                *prev = (width, height);
            }
        })
        .or_insert((width, height));
}

fn walk_ops(
    doc: &Document,
    resources: Option<&lopdf::Dictionary>,
    ops: &[Operation],
    mut ctm: Ctm,
    uses: &mut HashMap<ObjectId, (f32, f32)>,
    stack: &mut Vec<ObjectId>,
) {
    let mut saved = Vec::new();
    for op in ops {
        match op.operator.as_str() {
            "q" => saved.push(ctm),
            "Q" => {
                if let Some(prev) = saved.pop() {
                    ctm = prev;
                }
            }
            "cm" => {
                if let Some(matrix) = ctm_from_objects(&op.operands) {
                    ctm = ctm.concat(matrix);
                }
            }
            "Do" => {
                let Some(resources) = resources else { continue };
                let Some(name) = op.operands.first().and_then(|operand| operand.as_name().ok()) else {
                    continue;
                };
                let Some(id) = xobject_id(doc, resources, name) else { continue };
                if stack.contains(&id) {
                    continue;
                }
                match xobject_kind(doc, id) {
                    XObjectKind::Image => note_use(uses, id, ctm),
                    XObjectKind::Form => {
                        let next = ctm.concat(form_matrix(doc, id));
                        let Some(bytes) = form_bytes(doc, id) else { continue };
                        let Ok(content) = Content::decode(&bytes) else { continue };
                        let inner = form_resources(doc, id, resources);
                        stack.push(id);
                        walk_ops(doc, inner, &content.operations, next, uses, stack);
                        stack.pop();
                    }
                    XObjectKind::Other => {}
                }
            }
            _ => {}
        }
    }
}

fn ctm_from_objects(operands: &[Object]) -> Option<Ctm> {
    if operands.len() < 6 {
        return None;
    }
    Some(Ctm {
        a: operands[0].as_float().ok()?,
        b: operands[1].as_float().ok()?,
        c: operands[2].as_float().ok()?,
        d: operands[3].as_float().ok()?,
        e: operands[4].as_float().ok()?,
        f: operands[5].as_float().ok()?,
    })
}

fn page_resources(doc: &Document, mut page_id: ObjectId) -> Option<&lopdf::Dictionary> {
    for _ in 0..16 {
        let dict = doc.get_dictionary(page_id).ok()?;
        if let Ok(resources) = dict.get(b"Resources") {
            return match resources {
                Object::Dictionary(dict) => Some(dict),
                Object::Reference(id) => doc.get_dictionary(*id).ok(),
                _ => None,
            };
        }
        page_id = dict.get(b"Parent").and_then(Object::as_reference).ok()?;
    }
    None
}

fn xobject_id(doc: &Document, resources: &lopdf::Dictionary, name: &[u8]) -> Option<ObjectId> {
    let xobjects = match resources.get(b"XObject").ok()? {
        Object::Dictionary(dict) => dict,
        Object::Reference(id) => doc.get_dictionary(*id).ok()?,
        _ => return None,
    };
    xobjects.get(name).ok()?.as_reference().ok()
}

enum XObjectKind {
    Image,
    Form,
    Other,
}

fn xobject_kind(doc: &Document, id: ObjectId) -> XObjectKind {
    let Ok(stream) = doc.get_object(id).and_then(Object::as_stream) else {
        return XObjectKind::Other;
    };
    match stream.dict.get(b"Subtype").and_then(Object::as_name).ok() {
        Some(b"Image") => XObjectKind::Image,
        Some(b"Form") => XObjectKind::Form,
        Some(_) => XObjectKind::Other,
        None if stream.dict.get(b"Width").is_ok() && stream.dict.get(b"Height").is_ok() => XObjectKind::Image,
        None if stream.dict.get(b"BBox").is_ok() => XObjectKind::Form,
        None => XObjectKind::Other,
    }
}

fn form_matrix(doc: &Document, id: ObjectId) -> Ctm {
    let Ok(stream) = doc.get_object(id).and_then(Object::as_stream) else {
        return Ctm::identity();
    };
    match stream.dict.get(b"Matrix").ok() {
        Some(Object::Array(items)) => ctm_from_objects(items).unwrap_or_else(Ctm::identity),
        _ => Ctm::identity(),
    }
}

fn form_bytes(doc: &Document, id: ObjectId) -> Option<Vec<u8>> {
    doc.get_object(id).and_then(Object::as_stream).ok()?.decompressed_content().ok()
}

fn form_resources<'a>(
    doc: &'a Document,
    id: ObjectId,
    fallback: &'a lopdf::Dictionary,
) -> Option<&'a lopdf::Dictionary> {
    let stream = doc.get_object(id).and_then(Object::as_stream).ok()?;
    match stream.dict.get(b"Resources").ok() {
        Some(Object::Dictionary(dict)) => Some(dict),
        Some(Object::Reference(res_id)) => doc.get_dictionary(*res_id).ok(),
        _ => Some(fallback),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::content::Operation;
    use lopdf::{dictionary, Document, Object, Stream};

    fn noisy(width: u32, height: u32, channels: usize) -> Vec<u8> {
        let mut pixels = vec![0u8; (width as usize) * (height as usize) * channels];
        for y in 0..height {
            for x in 0..width {
                let index = ((y as usize) * (width as usize) + x as usize) * channels;
                for channel in 0..channels {
                    let n = x
                        .wrapping_mul(374761393)
                        .wrapping_add(y.wrapping_mul(668265263))
                        .wrapping_add((channel as u32).wrapping_mul(1_274_126_177));
                    pixels[index + channel] = (n ^ (n >> 13)) as u8;
                }
            }
        }
        pixels
    }

    fn image_widths(bytes: &[u8]) -> Vec<i64> {
        let doc = Document::load_mem(bytes).unwrap();
        let mut widths = Vec::new();
        for obj in doc.objects.values() {
            if let Object::Stream(stream) = obj {
                if stream.dict.get(b"Subtype").and_then(Object::as_name_str).ok() == Some("Image")
                    && stream.dict.get(b"SMask").is_err()
                {
                    widths.push(stream.dict.get(b"Width").unwrap().as_i64().unwrap());
                }
            }
        }
        widths.sort_unstable();
        widths
    }

    /// One-inch page with a 400×300 raw RGB photo painted across it, plus the word Keep.
    fn photo_pdf() -> Vec<u8> {
        let mut doc = Document::with_version("1.4");
        let pages_id = doc.new_object_id();
        let pixels = noisy(400, 300, 3);
        let image_id = doc.add_object(Stream::new(
            dictionary! {
                "Type" => "XObject",
                "Subtype" => "Image",
                "Width" => 400,
                "Height" => 300,
                "ColorSpace" => "DeviceRGB",
                "BitsPerComponent" => 8,
            },
            pixels,
        ));
        let font_id = doc.add_object(dictionary! {
            "Type" => "Font",
            "Subtype" => "Type1",
            "BaseFont" => "Helvetica",
            "Encoding" => "WinAnsiEncoding",
        });
        let content = Content {
            operations: vec![
                Operation::new("q", vec![]),
                Operation::new("cm", vec![72.into(), 0.into(), 0.into(), 72.into(), 0.into(), 0.into()]),
                Operation::new("Do", vec!["Im1".into()]),
                Operation::new("Q", vec![]),
                Operation::new("BT", vec![]),
                Operation::new("Tf", vec!["F1".into(), 12.into()]),
                Operation::new("Tj", vec![Object::string_literal("Keep")]),
                Operation::new("ET", vec![]),
            ],
        };
        let content_id = doc.add_object(Stream::new(dictionary! {}, content.encode().unwrap()));
        let page_id = doc.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "Contents" => content_id,
            "Resources" => dictionary! {
                "Font" => dictionary! { "F1" => font_id },
                "XObject" => dictionary! { "Im1" => image_id },
            },
        });
        doc.objects.insert(
            pages_id,
            Object::Dictionary(dictionary! {
                "Type" => "Pages",
                "Kids" => vec![page_id.into()],
                "Count" => 1,
                "MediaBox" => vec![0.into(), 0.into(), 72.into(), 72.into()],
            }),
        );
        let catalog_id = doc.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages_id });
        doc.trailer.set("Root", catalog_id);
        let mut out = Vec::new();
        doc.save_to(&mut out).unwrap();
        out
    }

    #[test]
    fn balanced_downsamples_a_photo_and_keeps_text() {
        let src = photo_pdf();
        let lossless = crate::compress_pdf_bytes_with_level(&src, "lossless").unwrap();
        let balanced = crate::compress_pdf_bytes_with_level(&src, "balanced").unwrap();
        let strong = crate::compress_pdf_bytes_with_level(&src, "strong").unwrap();
        assert_eq!(image_widths(&lossless), vec![400], "lossless keeps the pixel grid");
        assert_eq!(image_widths(&balanced), vec![150], "150 DPI on a 1-inch page");
        assert_eq!(image_widths(&strong), vec![96], "96 DPI on a 1-inch page");
        assert!(balanced.len() * 3 < lossless.len(), "balanced {} vs lossless {}", balanced.len(), lossless.len());
        assert!(strong.len() < balanced.len(), "strong {} vs balanced {}", strong.len(), balanced.len());
        let text = crate::extract_text_bytes(&balanced).unwrap();
        assert!(text.contains("Keep"), "{text:?}");
    }

    /// A photo that is already JPEG, painted at one inch, is the case online
    /// compressors win: Recommended must downsample it, not only strip markers.
    #[test]
    fn placed_jpeg_photo_is_downsampled() {
        let mut pixels = Vec::with_capacity(400 * 300 * 3);
        for y in 0..300u32 {
            for x in 0..400u32 {
                pixels.push((x * 255 / 399) as u8);
                pixels.push((y * 255 / 299) as u8);
                pixels.push(90);
            }
        }
        let jpeg = encode_jpeg(&pixels, 400, 300, 3, 90).expect("encode");
        let mut doc = Document::with_version("1.4");
        let pages_id = doc.new_object_id();
        let image_id = doc.add_object(Stream::new(
            dictionary! {
                "Type" => "XObject",
                "Subtype" => "Image",
                "Width" => 400,
                "Height" => 300,
                "ColorSpace" => "DeviceRGB",
                "BitsPerComponent" => 8,
                "Filter" => "DCTDecode",
            },
            jpeg,
        ));
        let content = Content {
            operations: vec![
                Operation::new("cm", vec![72.into(), 0.into(), 0.into(), 72.into(), 0.into(), 0.into()]),
                Operation::new("Do", vec!["Im1".into()]),
            ],
        };
        let content_id = doc.add_object(Stream::new(dictionary! {}, content.encode().unwrap()));
        let page_id = doc.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "Contents" => content_id,
            "Resources" => dictionary! { "XObject" => dictionary! { "Im1" => image_id } },
        });
        doc.objects.insert(
            pages_id,
            Object::Dictionary(dictionary! {
                "Type" => "Pages",
                "Kids" => vec![page_id.into()],
                "Count" => 1,
                "MediaBox" => vec![0.into(), 0.into(), 72.into(), 72.into()],
            }),
        );
        let catalog_id = doc.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages_id });
        doc.trailer.set("Root", catalog_id);
        let mut src = Vec::new();
        doc.save_to(&mut src).unwrap();

        let lossless = crate::compress_pdf_bytes_with_level(&src, "lossless").unwrap();
        let balanced = crate::compress_pdf_bytes_with_level(&src, "balanced").unwrap();
        assert_eq!(image_widths(&lossless), vec![400]);
        assert_eq!(image_widths(&balanced), vec![150]);
        assert!(balanced.len() < lossless.len(), "balanced {} vs lossless {}", balanced.len(), lossless.len());
    }

    #[test]
    fn soft_mask_is_not_reencoded_as_jpeg() {
        let mut doc = Document::with_version("1.4");
        let pages_id = doc.new_object_id();
        let mask_pixels = noisy(200, 200, 1);
        let mask_id = doc.add_object(Stream::new(
            dictionary! {
                "Type" => "XObject",
                "Subtype" => "Image",
                "Width" => 200,
                "Height" => 200,
                "ColorSpace" => "DeviceGray",
                "BitsPerComponent" => 8,
            },
            mask_pixels,
        ));
        let mut color = dictionary! {
            "Type" => "XObject",
            "Subtype" => "Image",
            "Width" => 32,
            "Height" => 32,
            "ColorSpace" => "DeviceRGB",
            "BitsPerComponent" => 8,
        };
        color.set("SMask", mask_id);
        let image_id = doc.add_object(Stream::new(color, noisy(32, 32, 3)));
        let content = Content {
            operations: vec![
                Operation::new("cm", vec![72.into(), 0.into(), 0.into(), 72.into(), 0.into(), 0.into()]),
                Operation::new("Do", vec!["Im1".into()]),
            ],
        };
        let content_id = doc.add_object(Stream::new(dictionary! {}, content.encode().unwrap()));
        let page_id = doc.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "Contents" => content_id,
            "Resources" => dictionary! { "XObject" => dictionary! { "Im1" => image_id } },
        });
        doc.objects.insert(
            pages_id,
            Object::Dictionary(dictionary! {
                "Type" => "Pages",
                "Kids" => vec![page_id.into()],
                "Count" => 1,
                "MediaBox" => vec![0.into(), 0.into(), 72.into(), 72.into()],
            }),
        );
        let catalog_id = doc.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages_id });
        doc.trailer.set("Root", catalog_id);
        let mut src = Vec::new();
        doc.save_to(&mut src).unwrap();

        let out = Document::load_mem(&crate::compress_pdf_bytes_with_level(&src, "strong").unwrap()).unwrap();
        let mut saw_mask = false;
        for obj in out.objects.values() {
            let Object::Stream(stream) = obj else { continue };
            let Ok(mask_id) = stream.dict.get(b"SMask").and_then(Object::as_reference) else {
                continue;
            };
            let mask = out.get_object(mask_id).unwrap().as_stream().unwrap();
            let filters = mask.filters().unwrap_or_default();
            assert!(!filters.iter().any(|filter| filter == "DCTDecode"), "soft mask became JPEG: {filters:?}");
            saw_mask = true;
        }
        assert!(saw_mask, "color image lost its soft mask");
    }

    #[test]
    fn lossless_keeps_png_predictor_samples() {
        let width = 64u32;
        let height = 8u32;
        let mut pixels = Vec::with_capacity((width * height * 3) as usize);
        for y in 0..height {
            for x in 0..width {
                pixels.push((x * 3) as u8);
                pixels.push((y * 20) as u8);
                pixels.push(40);
            }
        }
        let mut filtered = Vec::new();
        for y in 0..height as usize {
            filtered.push(0);
            let row = y * (width as usize) * 3;
            filtered.extend_from_slice(&pixels[row..row + (width as usize) * 3]);
        }
        let mut encoder = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::none());
        std::io::Write::write_all(&mut encoder, &filtered).unwrap();
        let stored = encoder.finish().unwrap();

        let mut doc = Document::with_version("1.4");
        let pages_id = doc.new_object_id();
        let image_id = doc.add_object(Stream::new(
            dictionary! {
                "Type" => "XObject",
                "Subtype" => "Image",
                "Width" => width as i64,
                "Height" => height as i64,
                "ColorSpace" => "DeviceRGB",
                "BitsPerComponent" => 8,
                "Filter" => "FlateDecode",
                "DecodeParms" => dictionary! {
                    "Predictor" => 15,
                    "Columns" => width as i64,
                    "Colors" => 3,
                    "BitsPerComponent" => 8,
                },
            },
            stored,
        ));
        let content_id = doc.add_object(Stream::new(dictionary! {}, b" ".to_vec()));
        let page_id = doc.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "Contents" => content_id,
            "Resources" => dictionary! { "XObject" => dictionary! { "Im1" => image_id } },
        });
        doc.objects.insert(
            pages_id,
            Object::Dictionary(dictionary! {
                "Type" => "Pages",
                "Kids" => vec![page_id.into()],
                "Count" => 1,
                "MediaBox" => vec![0.into(), 0.into(), 72.into(), 72.into()],
            }),
        );
        let catalog_id = doc.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages_id });
        doc.trailer.set("Root", catalog_id);
        let mut src = Vec::new();
        doc.save_to(&mut src).unwrap();

        let out = Document::load_mem(&crate::compress_pdf_bytes_with_level(&src, "lossless").unwrap()).unwrap();
        let image = out
            .objects
            .values()
            .find_map(|obj| match obj {
                Object::Stream(stream)
                    if stream.dict.get(b"Subtype").and_then(Object::as_name_str).ok() == Some("Image") =>
                {
                    Some(stream)
                }
                _ => None,
            })
            .expect("image");
        let parms = image.dict.get(b"DecodeParms").unwrap().as_dict().unwrap();
        assert!(parms.get(b"Predictor").unwrap().as_i64().unwrap() >= 10, "predictor was stripped");
        let inflated = inflate(&image.content).unwrap();
        let raw = lopdf::filters::png::decode_frame(&inflated, 3, width as usize).unwrap();
        assert_eq!(raw, pixels);
    }
}
