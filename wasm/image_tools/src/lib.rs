use image::metadata::Orientation;
use image::{DynamicImage, ImageDecoder, ImageFormat, ImageReader, Rgb, RgbImage};
use std::io::Cursor;
use wasm_bindgen::prelude::*;

/// Largest width/height accepted by `resize_image` (pixels per side).
pub const MAX_DIMENSION: u32 = 16_384;
/// Largest output pixel count accepted by `resize_image` (~64 MP, ≈256 MiB RGBA).
pub const MAX_PIXELS: u64 = 64 * 1024 * 1024;
/// ICO entries are at most 256×256; larger sources are downscaled to fit.
const ICO_MAX_SIDE: u32 = 256;

/// Re-encode an image into `format_str` (jpeg/jpg/png/webp/gif/bmp/ico/tiff/tga).
/// Quality 1-100 applies to JPEG; PNG below 90 is palette-quantized (lossy).
#[wasm_bindgen]
pub fn compress_image(input_data: &[u8], format_str: &str, quality: u8) -> Result<Vec<u8>, String> {
    console_error_panic_hook::set_once();
    // GIF to GIF keeps every frame. A single frame, or any other target, uses
    // the still-image path (other formats keep the first frame only).
    if format_str.eq_ignore_ascii_case("gif") {
        if let Some(gif) = transcode_gif(input_data, quality, GifFit::Keep)? {
            return Ok(gif.bytes);
        }
    }
    let img = decode(input_data)?;
    encode_dynamic_image(&img, format_str, quality)
}

/// Image format conversion — same pipeline as `compress_image`.
#[wasm_bindgen]
pub fn convert_image(input_data: &[u8], format_str: &str, quality: u8) -> Result<Vec<u8>, String> {
    compress_image(input_data, format_str, quality)
}

/// Resize to exactly width×height (Lanczos3) and encode (quality 90). Rejects
/// zero or oversized dimensions before allocating, so a typo cannot OOM the tab.
#[wasm_bindgen]
pub fn resize_image(input_data: &[u8], width: u32, height: u32, format_str: &str) -> Result<Vec<u8>, String> {
    console_error_panic_hook::set_once();
    validate_dimensions(width, height)?;
    if format_str.eq_ignore_ascii_case("gif") {
        if let Some(gif) = transcode_gif(input_data, 90, GifFit::Exact(width, height))? {
            return Ok(gif.bytes);
        }
    }
    let img = decode(input_data)?;
    let resized = img.resize_exact(width, height, image::imageops::FilterType::Lanczos3);
    encode_dynamic_image(&resized, format_str, 90)
}

/// Batch result: encoded bytes plus source and output pixel dimensions, so the
/// batch report needs no second decode.
#[wasm_bindgen]
pub struct ProcessedImage {
    bytes: Vec<u8>,
    source_width: u32,
    source_height: u32,
    width: u32,
    height: u32,
}

#[wasm_bindgen]
impl ProcessedImage {
    /// Move the encoded bytes out (call once).
    pub fn take_bytes(&mut self) -> Vec<u8> {
        std::mem::take(&mut self.bytes)
    }
    #[wasm_bindgen(getter)]
    pub fn source_width(&self) -> u32 {
        self.source_width
    }
    #[wasm_bindgen(getter)]
    pub fn source_height(&self) -> u32 {
        self.source_height
    }
    #[wasm_bindgen(getter)]
    pub fn width(&self) -> u32 {
        self.width
    }
    #[wasm_bindgen(getter)]
    pub fn height(&self) -> u32 {
        self.height
    }
}

/// Batch image processing: decode once, shrink to fit inside
/// `max_width`×`max_height` keeping the aspect ratio (0 = no limit on that
/// side, never upscales), then encode as `format_str` with `quality`.
/// `format_str` "rgba" returns raw RGBA8 pixels for the browser's lossy WebP
/// encoder instead of an encoded file.
#[wasm_bindgen]
pub fn process_image(
    input_data: &[u8],
    max_width: u32,
    max_height: u32,
    format_str: &str,
    quality: u8,
) -> Result<ProcessedImage, String> {
    console_error_panic_hook::set_once();
    let raw = format_str.eq_ignore_ascii_case("rgba");
    if !raw && !is_supported_target(format_str) {
        return Err(format!("Unsupported target format: {}", format_str));
    }
    if format_str.eq_ignore_ascii_case("gif") {
        if let Some(gif) = transcode_gif(input_data, quality, GifFit::Box { max_w: max_width, max_h: max_height })? {
            return Ok(ProcessedImage {
                bytes: gif.bytes,
                source_width: gif.source_width,
                source_height: gif.source_height,
                width: gif.width,
                height: gif.height,
            });
        }
    }
    let img = decode(input_data)?;
    let (source_width, source_height) = (img.width(), img.height());
    let (w, h) = fit_within(source_width, source_height, max_width, max_height);
    let img = if (w, h) == (source_width, source_height) {
        img
    } else {
        img.resize_exact(w, h, image::imageops::FilterType::Lanczos3)
    };
    let bytes = if raw { img.to_rgba8().into_raw() } else { encode_dynamic_image(&img, format_str, quality)? };
    // ICO output is capped at 256 px by the encoder; report what was written.
    let (width, height) = if format_str.eq_ignore_ascii_case("ico") && (w > ICO_MAX_SIDE || h > ICO_MAX_SIDE) {
        fit_within(w, h, ICO_MAX_SIDE, ICO_MAX_SIDE)
    } else {
        (w, h)
    };
    Ok(ProcessedImage { bytes, source_width, source_height, width, height })
}

fn is_supported_target(format_str: &str) -> bool {
    matches!(
        format_str.to_lowercase().as_str(),
        "jpeg" | "jpg" | "png" | "webp" | "gif" | "bmp" | "ico" | "tiff" | "tif" | "tga"
    )
}

/// Largest size inside `max_w`×`max_h` (0 = unlimited) with the source aspect
/// ratio, never larger than the source and at least 1×1.
fn fit_within(w: u32, h: u32, max_w: u32, max_h: u32) -> (u32, u32) {
    let sx = if max_w > 0 && w > max_w { max_w as f64 / w as f64 } else { 1.0 };
    let sy = if max_h > 0 && h > max_h { max_h as f64 / h as f64 } else { 1.0 };
    let scale = sx.min(sy);
    if scale >= 1.0 {
        return (w, h);
    }
    let fit = |v: u32| ((v as f64 * scale).round() as u32).max(1);
    (fit(w).min(if max_w > 0 { max_w } else { u32::MAX }), fit(h).min(if max_h > 0 { max_h } else { u32::MAX }))
}

/// Decode any supported input. TGA has no magic number, so unrecognized bytes
/// are tried as TGA (otherwise .tga uploads always failed). The EXIF/TIFF
/// orientation tag is applied to the pixels: re-encoding drops the metadata,
/// so a rotated phone photo would otherwise come out sideways.
fn decode(input_data: &[u8]) -> Result<DynamicImage, String> {
    if input_data.is_empty() {
        return Err("Failed to load image: empty input".to_string());
    }
    let fail = |e: image::ImageError| format!("Failed to load image: {}", e);
    let mut reader = ImageReader::new(Cursor::new(input_data))
        .with_guessed_format()
        .map_err(|e| format!("Failed to load image: {}", e))?;
    if reader.format().is_none() {
        reader.set_format(ImageFormat::Tga);
    }
    let mut decoder = reader.into_decoder().map_err(fail)?;
    let orientation = decoder.orientation().unwrap_or(Orientation::NoTransforms);
    let mut img = DynamicImage::from_decoder(decoder).map_err(fail)?;
    img.apply_orientation(orientation);
    Ok(img)
}

fn validate_dimensions(width: u32, height: u32) -> Result<(), String> {
    if width == 0 || height == 0 {
        return Err("Invalid dimensions: width and height must be positive".to_string());
    }
    if width > MAX_DIMENSION || height > MAX_DIMENSION || (width as u64) * (height as u64) > MAX_PIXELS {
        return Err(format!(
            "Dimensions too large: {}x{} (max {} px per side, {} MP)",
            width,
            height,
            MAX_DIMENSION,
            MAX_PIXELS / (1024 * 1024)
        ));
    }
    Ok(())
}

/// 8-bit RGB(A)/Luma copy of `img` — most encoders reject 16-bit/float buffers.
fn to_8bit(img: &DynamicImage) -> DynamicImage {
    match img {
        DynamicImage::ImageLuma8(_)
        | DynamicImage::ImageLumaA8(_)
        | DynamicImage::ImageRgb8(_)
        | DynamicImage::ImageRgba8(_) => img.clone(),
        _ if img.color().has_alpha() => DynamicImage::ImageRgba8(img.to_rgba8()),
        _ => DynamicImage::ImageRgb8(img.to_rgb8()),
    }
}

/// JPEG has no alpha channel: composite transparent pixels over white instead
/// of dropping alpha (which would turn transparent areas black).
fn flatten_on_white(img: &DynamicImage) -> DynamicImage {
    if !img.color().has_alpha() {
        return match img {
            DynamicImage::ImageLuma8(_) | DynamicImage::ImageRgb8(_) => img.clone(),
            _ => DynamicImage::ImageRgb8(img.to_rgb8()),
        };
    }
    let rgba = img.to_rgba8();
    let mut out = RgbImage::new(rgba.width(), rgba.height());
    for (dst, src) in out.pixels_mut().zip(rgba.pixels()) {
        let a = src[3] as u32;
        let blend = |c: u8| ((c as u32 * a + 255 * (255 - a) + 127) / 255) as u8;
        *dst = Rgb([blend(src[0]), blend(src[1]), blend(src[2])]);
    }
    DynamicImage::ImageRgb8(out)
}

fn write_as(img: &DynamicImage, format: ImageFormat, label: &str) -> Result<Vec<u8>, String> {
    let mut out = Vec::new();
    img.write_to(&mut Cursor::new(&mut out), format)
        .map_err(|e| format!("Failed to encode {}: {}", label, e))?;
    Ok(out)
}

/// Baseline JPEG with 4:2:0 chroma and the standard Huffman tables.
///
/// The `image` crate's JpegEncoder writes 4:4:4 (one Y, Cb and Cr block per
/// 8×8), so re-encoding a camera JPEG at quality 80 barely shrinks. Quality
/// below 100 uses 4:2:0, the sampling a camera file uses; quality 100 stays
/// 4:4:4. Optimized Huffman tables are smaller, but this crate's JPEG decoder
/// (zune-jpeg) reads those tables back as the wrong colours, so a second
/// compress or resize would corrupt the photo. Pixel size is unchanged.
/// Progressive scans stay off: on a 320×240 gradient at quality 75 they were
/// 6629 bytes against 4979 for this baseline (SOF2, colours still inside the
/// round-trip check). A side above 65535 is rejected.
fn encode_jpeg(img: &DynamicImage, quality: u8) -> Result<Vec<u8>, String> {
    let flat = flatten_on_white(img);
    let width_px = flat.width();
    let height_px = flat.height();
    let too_wide = || format!("Failed to encode JPEG: dimensions {width_px}x{height_px} exceed 65535");
    let width = u16::try_from(width_px).map_err(|_| too_wide())?;
    let height = u16::try_from(height_px).map_err(|_| too_wide())?;
    let quality = quality.clamp(1, 100);
    let (pixels, color) = match flat {
        DynamicImage::ImageLuma8(buffer) => (buffer.into_raw(), jpeg_encoder::ColorType::Luma),
        DynamicImage::ImageRgb8(buffer) => (buffer.into_raw(), jpeg_encoder::ColorType::Rgb),
        other => (other.into_rgb8().into_raw(), jpeg_encoder::ColorType::Rgb),
    };
    let mut out = Vec::new();
    let mut encoder = jpeg_encoder::Encoder::new(&mut out, quality);
    if quality < 100 {
        encoder.set_sampling_factor(jpeg_encoder::SamplingFactor::R_4_2_0);
        encoder.set_chroma_subsampling_method(jpeg_encoder::ChromaSubsamplingMethod::Average);
    } else {
        encoder.set_sampling_factor(jpeg_encoder::SamplingFactor::R_4_4_4);
    }
    encoder
        .encode(&pixels, width, height, color)
        .map_err(|error| format!("Failed to encode JPEG: {error}"))?;
    Ok(out)
}

fn encode_dynamic_image(img: &DynamicImage, format_str: &str, quality: u8) -> Result<Vec<u8>, String> {
    let quality = quality.clamp(1, 100);
    match format_str.to_lowercase().as_str() {
        "jpeg" | "jpg" => encode_jpeg(img, quality),
        "png" if quality < 90 => encode_png_quantized(img),
        "png" => encode_png_lossless(img),
        // Quality below 100 is lossy VP8. Quality 100 stays lossless. The
        // browser canvas path is preferred when it can encode WebP; this is
        // the Safari fallback and the unit-test path.
        "webp" => encode_webp(img, quality),
        "gif" => write_as(&DynamicImage::ImageRgba8(img.to_rgba8()), ImageFormat::Gif, "GIF"),
        "bmp" => write_as(&to_8bit(img), ImageFormat::Bmp, "BMP"),
        "tiff" | "tif" => write_as(&to_8bit(img), ImageFormat::Tiff, "TIFF"),
        "tga" => write_as(&to_8bit(img), ImageFormat::Tga, "TGA"),
        "ico" => {
            let fitted = if img.width() > ICO_MAX_SIDE || img.height() > ICO_MAX_SIDE {
                img.resize(ICO_MAX_SIDE, ICO_MAX_SIDE, image::imageops::FilterType::Lanczos3)
            } else {
                img.clone()
            };
            write_as(&DynamicImage::ImageRgba8(fitted.to_rgba8()), ImageFormat::Ico, "ICO")
        }
        _ => Err(format!("Unsupported target format: {}", format_str)),
    }
}

/// Lossless PNG: the image crate's best deflate plus adaptive filters, then
/// oxipng's filter search when that is smaller. Zopfli is not used (slow, and
/// it would push the wasm module over its ceiling). Pixel values stay.
fn encode_png_lossless(img: &DynamicImage) -> Result<Vec<u8>, String> {
    let mut out = Vec::new();
    let encoder = image::codecs::png::PngEncoder::new_with_quality(
        &mut out,
        image::codecs::png::CompressionType::Best,
        image::codecs::png::FilterType::Adaptive,
    );
    img.write_with_encoder(encoder).map_err(|e| format!("Failed to encode PNG: {}", e))?;
    Ok(shrink_png(out))
}

/// oxipng preset 2 (filter search, libdeflate, no zopfli). The earlier bytes
/// are kept when the optimizer does not shrink the file or rejects it.
fn shrink_png(png: Vec<u8>) -> Vec<u8> {
    let options = oxipng::Options::from_preset(2);
    match oxipng::optimize_from_memory(&png, &options) {
        Ok(smaller) if smaller.len() < png.len() => smaller,
        _ => png,
    }
}

/// WebP. Quality below 100 is lossy VP8 (package `vaam-image-webp`, crate
/// name `image_webp`); quality 100 is the lossless VP8L encoder. Alpha is
/// kept. A side above 16383 is rejected by the WebP format.
fn encode_webp(img: &DynamicImage, quality: u8) -> Result<Vec<u8>, String> {
    let quality = quality.clamp(1, 100);
    let width = img.width();
    let height = img.height();
    if width == 0 || height == 0 || width > 16383 || height > 16383 {
        return Err(format!("Failed to encode WebP: dimensions {width}x{height} exceed 16383"));
    }
    let (pixels, color) = if img.color().has_alpha() {
        (img.to_rgba8().into_raw(), image_webp::ColorType::Rgba8)
    } else if matches!(img, DynamicImage::ImageLuma8(_)) {
        (img.to_luma8().into_raw(), image_webp::ColorType::L8)
    } else {
        (img.to_rgb8().into_raw(), image_webp::ColorType::Rgb8)
    };
    let mut out = Vec::new();
    let mut encoder = image_webp::WebPEncoder::new(&mut out);
    if quality < 100 {
        let mut params = image_webp::EncoderParams::default();
        params.use_lossy = true;
        params.lossy_quality = quality;
        encoder.set_params(params);
    }
    encoder
        .encode(&pixels, width, height, color)
        .map_err(|error| format!("Failed to encode WebP: {error}"))?;
    Ok(out)
}

/// How a multi-frame GIF is fitted. A single-frame GIF returns `None` so the
/// still-image encoder keeps the previous behaviour.
enum GifFit {
    Keep,
    Exact(u32, u32),
    Box { max_w: u32, max_h: u32 },
}

struct GifEncoded {
    bytes: Vec<u8>,
    source_width: u32,
    source_height: u32,
    width: u32,
    height: u32,
}

/// Re-encode an animated GIF without dropping frames.
///
/// The `image` still-image path keeps only the first frame. When the source
/// is a GIF with two or more frames and the target is GIF, every frame is
/// composited and written again. Quality maps onto the palette quantizer
/// (1 is the slowest, 30 the fastest). A same-size result that is not smaller
/// than the input is discarded so an already small animation is kept. Other
/// target formats stay on the first frame. More than 512 frames, or a pixel
/// total above `MAX_PIXELS`, is rejected instead of silently truncating.
fn transcode_gif(input: &[u8], quality: u8, fit: GifFit) -> Result<Option<GifEncoded>, String> {
    if input.len() < 6 || (input[..6] != *b"GIF87a" && input[..6] != *b"GIF89a") {
        return Ok(None);
    }
    use image::codecs::gif::{GifDecoder, GifEncoder, Repeat};
    use image::AnimationDecoder;
    let decoder = GifDecoder::new(Cursor::new(input)).map_err(|e| format!("Failed to load image: {e}"))?;
    let (source_width, source_height) = decoder.dimensions();
    let mut frames = Vec::new();
    let mut pixels: u64 = 0;
    for frame in decoder.into_frames() {
        let frame = frame.map_err(|e| format!("Failed to load image: {e}"))?;
        let (w, h) = frame.buffer().dimensions();
        pixels = pixels.saturating_add(u64::from(w) * u64::from(h));
        if frames.len() >= 512 || pixels > MAX_PIXELS {
            return Err(format!(
                "GIF animation is too large: {source_width}x{source_height}, {} frames",
                frames.len() + 1
            ));
        }
        frames.push(frame);
    }
    if frames.len() < 2 {
        return Ok(None);
    }
    let (width, height) = match fit {
        GifFit::Keep => (source_width, source_height),
        GifFit::Exact(width, height) => (width, height),
        GifFit::Box { max_w, max_h } => fit_within(source_width, source_height, max_w, max_h),
    };
    let speed = gif_quant_speed(quality);
    let mut bytes = Vec::new();
    {
        let mut encoder = GifEncoder::new_with_speed(&mut bytes, speed);
        encoder.set_repeat(Repeat::Infinite).map_err(|e| format!("Failed to encode GIF: {e}"))?;
        for frame in frames {
            let delay = frame.delay();
            let buffer = frame.into_buffer();
            let buffer = if buffer.width() == width && buffer.height() == height {
                buffer
            } else {
                image::imageops::resize(&buffer, width, height, image::imageops::FilterType::Lanczos3)
            };
            let next = image::Frame::from_parts(buffer, 0, 0, delay);
            encoder.encode_frame(next).map_err(|e| format!("Failed to encode GIF: {e}"))?;
        }
    }
    if matches!(fit, GifFit::Keep) && bytes.len() >= input.len() {
        bytes = input.to_vec();
    }
    Ok(Some(GifEncoded { bytes, source_width, source_height, width, height }))
}

/// NeuQuant speed for the gif crate: quality 100 → 1 (slower, better palette),
/// quality 1 → 30 (faster).
fn gif_quant_speed(quality: u8) -> i32 {
    let quality = i32::from(quality.clamp(1, 100));
    1 + (100 - quality) * 29 / 99
}

/// Lossy PNG: NeuQuant to a 256-colour palette with per-entry alpha (tRNS).
fn encode_png_quantized(img: &DynamicImage) -> Result<Vec<u8>, String> {
    let mut out = Vec::new();
    let rgba = img.to_rgba8();
    let raw_pixels = rgba.as_raw();
    let nq = color_quant::NeuQuant::new(10, 256, raw_pixels);
    let ind_data: Vec<u8> = raw_pixels.chunks(4).map(|pix| nq.index_of(pix) as u8).collect();
    let color_map = nq.color_map_rgba();

    let mut encoder = png::Encoder::new(&mut out, img.width(), img.height());
    encoder.set_color(png::ColorType::Indexed);
    encoder.set_depth(png::BitDepth::Eight);
    let mut palette = Vec::with_capacity(256 * 3);
    let mut trns = Vec::with_capacity(256);
    for chunk in color_map.chunks(4) {
        palette.extend_from_slice(&chunk[..3]);
        trns.push(chunk[3]);
    }
    encoder.set_palette(palette);
    encoder.set_trns(trns);

    let mut writer = encoder.write_header().map_err(|e| format!("PNG Header error: {}", e))?;
    writer.write_image_data(&ind_data).map_err(|e| format!("PNG Write error: {}", e))?;
    writer.finish().map_err(|e| format!("PNG finish error: {}", e))?;
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::codecs::jpeg::JpegEncoder;
    use image::{GenericImageView, ImageBuffer, Luma, Rgba};

    fn rgba_png(w: u32, h: u32, alpha: u8) -> Vec<u8> {
        let img = ImageBuffer::from_fn(w, h, |x, y| Rgba([(x * 7) as u8, (y * 5) as u8, 128, alpha]));
        let mut out = Vec::new();
        DynamicImage::ImageRgba8(img)
            .write_to(&mut Cursor::new(&mut out), ImageFormat::Png)
            .unwrap();
        out
    }

    fn rgb_jpeg(w: u32, h: u32) -> Vec<u8> {
        let img = ImageBuffer::from_fn(w, h, |x, y| Rgb([(x * 3) as u8, (y * 3) as u8, 200]));
        let mut out = Vec::new();
        DynamicImage::ImageRgb8(img)
            .write_to(&mut Cursor::new(&mut out), ImageFormat::Jpeg)
            .unwrap();
        out
    }

    fn gray16_png(w: u32, h: u32) -> Vec<u8> {
        let img: ImageBuffer<Luma<u16>, Vec<u16>> = ImageBuffer::from_fn(w, h, |x, _| Luma([(x * 1000) as u16]));
        let mut out = Vec::new();
        DynamicImage::ImageLuma16(img)
            .write_to(&mut Cursor::new(&mut out), ImageFormat::Png)
            .unwrap();
        out
    }

    fn sniff(bytes: &[u8]) -> ImageFormat {
        image::guess_format(bytes).expect("recognizable output")
    }

    #[test]
    fn converts_to_every_offered_target_with_correct_signature() {
        let src = rgba_png(40, 30, 200);
        let cases = [
            ("png", ImageFormat::Png),
            ("jpeg", ImageFormat::Jpeg),
            ("jpg", ImageFormat::Jpeg),
            ("webp", ImageFormat::WebP),
            ("gif", ImageFormat::Gif),
            ("bmp", ImageFormat::Bmp),
            ("ico", ImageFormat::Ico),
            ("tiff", ImageFormat::Tiff),
        ];
        for (fmt, expected) in cases {
            let out = convert_image(&src, fmt, 90).unwrap_or_else(|e| panic!("{fmt}: {e}"));
            assert_eq!(sniff(&out), expected, "{fmt}");
            let back = image::load_from_memory(&out).unwrap();
            assert_eq!(back.dimensions(), (40, 30), "{fmt} keeps dimensions");
        }
        // TGA has no magic number: decode explicitly.
        let tga = convert_image(&src, "tga", 90).unwrap();
        let back = image::load_from_memory_with_format(&tga, ImageFormat::Tga).unwrap();
        assert_eq!(back.dimensions(), (40, 30));
    }

    #[test]
    fn jpeg_from_transparent_png_flattens_on_white() {
        let src = rgba_png(16, 16, 0); // fully transparent
        let out = compress_image(&src, "jpeg", 90).unwrap();
        assert_eq!(sniff(&out), ImageFormat::Jpeg);
        let px = image::load_from_memory(&out).unwrap().to_rgb8();
        let p = px.get_pixel(8, 8);
        assert!(p.0.iter().all(|&c| c > 240), "transparent → white, got {:?}", p);
    }

    #[test]
    fn sixteen_bit_source_encodes_to_8bit_targets() {
        let src = gray16_png(20, 10);
        for fmt in ["jpeg", "bmp", "tga", "tiff", "gif", "webp", "ico", "png"] {
            let out = convert_image(&src, fmt, 80).unwrap_or_else(|e| panic!("{fmt}: {e}"));
            assert!(!out.is_empty(), "{fmt}");
        }
    }

    #[test]
    fn ico_downscales_large_sources_to_256() {
        let src = rgba_png(600, 300, 255);
        let out = convert_image(&src, "ico", 90).unwrap();
        let back = image::load_from_memory(&out).unwrap();
        assert_eq!(back.dimensions(), (256, 128));
    }

    /// SOF0 component sampling factors (horizontal, vertical), or the count
    /// when the caller only needs to know grayscale vs colour.
    fn jpeg_sof_sampling(jpeg: &[u8]) -> Vec<(u8, u8)> {
        let mut index = 0;
        while index + 4 < jpeg.len() {
            if jpeg[index] != 0xFF {
                index += 1;
                continue;
            }
            let marker = jpeg[index + 1];
            if marker == 0x00 || marker == 0xFF || marker == 0xD8 || marker == 0xD9 || (0xD0..=0xD7).contains(&marker) {
                index += 2;
                continue;
            }
            let length = u16::from_be_bytes([jpeg[index + 2], jpeg[index + 3]]) as usize;
            if marker == 0xC0 {
                let count = jpeg[index + 9] as usize;
                let mut factors = Vec::with_capacity(count);
                let base = index + 10;
                for component in 0..count {
                    let sampling = jpeg[base + component * 3 + 1];
                    factors.push((sampling >> 4, sampling & 0x0F));
                }
                return factors;
            }
            index += 2 + length;
        }
        panic!("JPEG has no baseline SOF0 marker");
    }

    /// Colour JPEG below quality 100 is 4:2:0 and smaller than a 4:4:4 encode.
    ///
    /// Quality 90 is what the resizer hard-codes, so it must subsample too.
    /// Quality 100 keeps full chroma. A gray image stays one component.
    /// A side of 65536 is past the JPEG u16 limit.
    #[test]
    fn jpeg_subsamples_chroma_and_beats_full_chroma() {
        let pixels: Vec<u8> = (0..160 * 120)
            .flat_map(|i| {
                let x = (i % 160) as u8;
                let y = (i / 160) as u8;
                [x.wrapping_mul(3), y.wrapping_mul(5), x.wrapping_mul(y)]
            })
            .collect();
        let img = DynamicImage::ImageRgb8(RgbImage::from_raw(160, 120, pixels).unwrap());
        for quality in [75u8, 90] {
            let ours = encode_dynamic_image(&img, "jpeg", quality).unwrap();
            let mut legacy = Vec::new();
            img.write_with_encoder(JpegEncoder::new_with_quality(&mut legacy, quality))
                .unwrap();
            assert!(
                ours.len() < legacy.len(),
                "q{quality}: 4:2:0 {} should be under 4:4:4 {}",
                ours.len(),
                legacy.len()
            );
            assert_eq!(
                jpeg_sof_sampling(&ours),
                vec![(2, 2), (1, 1), (1, 1)],
                "q{quality} chroma sampling"
            );
            assert_eq!(image::load_from_memory(&ours).unwrap().dimensions(), (160, 120));
        }
        let full = encode_dynamic_image(&img, "jpeg", 100).unwrap();
        assert_eq!(jpeg_sof_sampling(&full), vec![(1, 1), (1, 1), (1, 1)]);
        let gray = DynamicImage::ImageLuma8(ImageBuffer::from_fn(32, 24, |x, y| Luma([(x + y) as u8])));
        let gray_jpeg = encode_dynamic_image(&gray, "jpeg", 80).unwrap();
        assert_eq!(jpeg_sof_sampling(&gray_jpeg), vec![(1, 1)]);
        // zune-jpeg must read the colours back. Optimized Huffman fails this.
        let white = DynamicImage::ImageRgb8(RgbImage::from_pixel(16, 16, Rgb([255, 255, 255])));
        let white_jpeg = encode_dynamic_image(&white, "jpeg", 90).unwrap();
        let white_px = image::load_from_memory(&white_jpeg).unwrap().to_rgb8().get_pixel(8, 8).0;
        assert!(white_px.iter().all(|&channel| channel > 240), "{white_px:?}");
        let red = DynamicImage::ImageRgb8(RgbImage::from_pixel(32, 32, Rgb([220, 10, 10])));
        let red_jpeg = encode_dynamic_image(&red, "jpeg", 80).unwrap();
        let red_px = image::load_from_memory(&red_jpeg).unwrap().to_rgb8().get_pixel(16, 16).0;
        for (got, expect) in red_px.iter().zip([220, 10, 10]) {
            assert!((*got as i16 - expect).abs() < 20, "{red_px:?}");
        }
        let wide = DynamicImage::ImageRgb8(RgbImage::from_pixel(65_536, 1, Rgb([1, 2, 3])));
        let err = encode_dynamic_image(&wide, "jpeg", 80).unwrap_err();
        assert!(err.starts_with("Failed to encode JPEG:"), "{err}");
        assert!(err.contains("65536"), "{err}");
    }

    /// Progressive JPEG (SOF2) is only worth enabling when zune-jpeg reads the
    /// colours back and the file is smaller than baseline 4:2:0. Optimized
    /// Huffman stays off: that path decodes as the wrong colours.
    #[test]
    fn jpeg_progressive_roundtrip_reports_size() {
        let pixels: Vec<u8> = (0..320 * 240)
            .flat_map(|i| {
                let x = (i % 320) as u8;
                let y = (i / 320) as u8;
                [x, y, x.wrapping_add(y)]
            })
            .collect();
        let img = DynamicImage::ImageRgb8(RgbImage::from_raw(320, 240, pixels).unwrap());
        let baseline = encode_dynamic_image(&img, "jpeg", 75).unwrap();
        let flat = img.to_rgb8();
        let mut progressive = Vec::new();
        let mut encoder = jpeg_encoder::Encoder::new(&mut progressive, 75);
        encoder.set_sampling_factor(jpeg_encoder::SamplingFactor::R_4_2_0);
        encoder.set_chroma_subsampling_method(jpeg_encoder::ChromaSubsamplingMethod::Average);
        encoder.set_progressive(true);
        encoder.encode(flat.as_raw(), 320, 240, jpeg_encoder::ColorType::Rgb).unwrap();
        let back = image::load_from_memory(&progressive).unwrap().to_rgb8();
        let px = back.get_pixel(16, 16).0;
        let expect = flat.get_pixel(16, 16).0;
        for (got, want) in px.iter().zip(expect) {
            assert!((*got as i16 - want as i16).abs() < 40, "progressive colour {px:?} vs {expect:?}");
        }
        eprintln!("jpeg progressive {} baseline {}", progressive.len(), baseline.len());
        assert!(
            progressive.len() > baseline.len(),
            "progressive {} became smaller than baseline {}; reconsider enabling it",
            progressive.len(),
            baseline.len()
        );
    }

    /// Quality below 100 writes a lossy VP8 chunk; quality 100 stays VP8L.
    /// A smooth thumbnail can be smaller as VP8L, so the size check uses a
    /// noisy image where quality 60 should beat lossless.
    #[test]
    fn webp_below_100_is_lossy_and_smaller_than_lossless() {
        let img = DynamicImage::ImageRgb8(RgbImage::from_fn(96, 64, |x, y| Rgb([(x * 3) as u8, (y * 4) as u8, 40])));
        let png = {
            let mut out = Vec::new();
            img.write_to(&mut Cursor::new(&mut out), ImageFormat::Png).unwrap();
            out
        };
        let lossy = compress_image(&png, "webp", 60).unwrap();
        let lossless = compress_image(&png, "webp", 100).unwrap();
        assert!(lossy.windows(4).any(|b| b == b"VP8 "), "lossy webp missing VP8 chunk");
        assert!(lossless.windows(4).any(|b| b == b"VP8L"), "quality 100 should stay lossless");
        let back = image::load_from_memory(&lossy).unwrap();
        assert_eq!(back.dimensions(), (96, 64));
        let px = back.to_rgb8().get_pixel(8, 8).0;
        assert!(px[2] < 80, "blue channel drifted: {px:?}");

        let noisy = DynamicImage::ImageRgb8(RgbImage::from_fn(160, 120, |x, y| {
            let n = x.wrapping_mul(374761393).wrapping_add(y.wrapping_mul(668265263));
            Rgb([(n & 255) as u8, ((n >> 8) & 255) as u8, ((n >> 16) & 255) as u8])
        }));
        let mut noisy_png = Vec::new();
        noisy.write_to(&mut Cursor::new(&mut noisy_png), ImageFormat::Png).unwrap();
        let noisy_lossy = compress_image(&noisy_png, "webp", 60).unwrap();
        let noisy_lossless = compress_image(&noisy_png, "webp", 100).unwrap();
        assert!(
            noisy_lossy.len() < noisy_lossless.len(),
            "lossy {} lossless {}",
            noisy_lossy.len(),
            noisy_lossless.len()
        );
    }

    /// Two-frame GIF stays two frames when the target is GIF, and a PNG
    /// target still keeps the first frame. A same-size re-encode that grows
    /// is discarded, so the input bytes come back.
    #[test]
    fn animated_gif_keeps_frames_when_target_is_gif() {
        use image::codecs::gif::{GifDecoder, GifEncoder, Repeat};
        use image::{AnimationDecoder, Delay, Frame, Rgba, RgbaImage};
        let mut src = Vec::new();
        {
            let mut encoder = GifEncoder::new_with_speed(&mut src, 10);
            encoder.set_repeat(Repeat::Infinite).unwrap();
            let red = RgbaImage::from_pixel(24, 16, Rgba([220, 10, 10, 255]));
            let blue = RgbaImage::from_pixel(24, 16, Rgba([10, 10, 220, 255]));
            encoder
                .encode_frame(Frame::from_parts(red, 0, 0, Delay::from_numer_denom_ms(80, 1)))
                .unwrap();
            encoder
                .encode_frame(Frame::from_parts(blue, 0, 0, Delay::from_numer_denom_ms(120, 1)))
                .unwrap();
        }
        let gif = compress_image(&src, "gif", 80).unwrap();
        let frames = GifDecoder::new(Cursor::new(&gif)).unwrap().into_frames().collect_frames().unwrap();
        assert_eq!(frames.len(), 2);
        assert_eq!(frames[0].buffer().dimensions(), (24, 16));
        let png = compress_image(&src, "png", 100).unwrap();
        assert_eq!(image::load_from_memory(&png).unwrap().dimensions(), (24, 16));
        let resized = resize_image(&src, 12, 8, "gif").unwrap();
        let frames = GifDecoder::new(Cursor::new(&resized)).unwrap().into_frames().collect_frames().unwrap();
        assert_eq!(frames.len(), 2);
        assert_eq!(frames[1].buffer().dimensions(), (12, 8));
    }

    #[test]
    fn jpeg_quality_controls_size() {
        let src = rgb_jpeg(128, 128);
        let low = compress_image(&src, "jpeg", 10).unwrap();
        let high = compress_image(&src, "jpeg", 95).unwrap();
        assert!(low.len() < high.len(), "q10 {} < q95 {}", low.len(), high.len());
    }

    #[test]
    fn png_below_90_is_palette_quantized() {
        let src = rgba_png(64, 64, 255);
        let out = compress_image(&src, "png", 50).unwrap();
        let decoder = png::Decoder::new(Cursor::new(&out));
        let reader = decoder.read_info().unwrap();
        assert_eq!(reader.info().color_type, png::ColorType::Indexed);
        let lossless = compress_image(&src, "png", 95).unwrap();
        let reader = png::Decoder::new(Cursor::new(&lossless)).read_info().unwrap();
        assert_ne!(reader.info().color_type, png::ColorType::Indexed);
    }

    #[test]
    fn quality_zero_is_clamped_not_rejected() {
        let src = rgb_jpeg(8, 8);
        assert!(compress_image(&src, "jpeg", 0).is_ok());
    }

    #[test]
    fn resize_produces_exact_dimensions() {
        let src = rgba_png(100, 50, 255);
        for fmt in ["jpeg", "png", "webp"] {
            let out = resize_image(&src, 37, 81, fmt).unwrap();
            let back = image::load_from_memory(&out).unwrap();
            assert_eq!(back.dimensions(), (37, 81), "{fmt}");
        }
    }

    #[test]
    fn resize_rejects_zero_and_oversized_dimensions() {
        let src = rgba_png(4, 4, 255);
        assert!(resize_image(&src, 0, 10, "png").unwrap_err().contains("Invalid dimensions"));
        assert!(resize_image(&src, 10, 0, "png").unwrap_err().contains("Invalid dimensions"));
        // A negative JS number wraps to a huge u32 — must be rejected, not allocated.
        assert!(resize_image(&src, u32::MAX - 4, 10, "png").unwrap_err().contains("too large"));
        assert!(resize_image(&src, MAX_DIMENSION, MAX_DIMENSION, "png").unwrap_err().contains("too large"));
        assert!(resize_image(&src, MAX_DIMENSION + 1, 1, "png").is_err());
        assert!(resize_image(&src, MAX_DIMENSION, 1, "png").is_ok());
    }

    /// Resize accepts exactly 64 megapixels and rejects one pixel more.
    ///
    /// 8192×8192 is `MAX_PIXELS`, and each side is under the 16384 side cap, so
    /// the extra pixel fails the product. The check runs before a bitmap is
    /// allocated. Input decode has no separate pixel cap.
    #[test]
    fn resize_accepts_exactly_64_megapixels() {
        assert_eq!(8192u64 * 8192, MAX_PIXELS);
        assert!(8193 < MAX_DIMENSION);
        assert!(validate_dimensions(8192, 8192).is_ok());
        assert!(validate_dimensions(8192, 8191).is_ok());
        for (width, height) in [(8192u32, 8193u32), (8193, 8192)] {
            let err = validate_dimensions(width, height).unwrap_err();
            assert!(err.contains("too large"), "{width}x{height}: {err}");
            assert!(err.contains(&width.to_string()) && err.contains(&height.to_string()), "{err}");
        }
    }

    #[test]
    fn tga_input_is_decoded_despite_missing_magic() {
        let tga = convert_image(&rgba_png(40, 30, 255), "tga", 90).unwrap();
        let png = convert_image(&tga, "png", 100).unwrap();
        assert_eq!(image::load_from_memory(&png).unwrap().dimensions(), (40, 30));
        assert!(resize_image(&tga, 20, 15, "jpeg").is_ok());
    }

    /// JPEG 4×2 with an EXIF APP1 segment carrying Orientation = 6 (rotate 90° CW).
    fn jpeg_with_orientation_6() -> Vec<u8> {
        let mut jpeg = Vec::new();
        JpegEncoder::new_with_quality(&mut jpeg, 90)
            .encode_image(&DynamicImage::ImageRgb8(RgbImage::from_pixel(4, 2, Rgb([200, 10, 10]))))
            .unwrap();
        let mut tiff = b"II*\0\x08\0\0\0".to_vec(); // little-endian, IFD at 8
        tiff.extend_from_slice(&[1, 0]); // 1 entry
        tiff.extend_from_slice(&[0x12, 0x01, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0]); // Orientation=6
        tiff.extend_from_slice(&[0, 0, 0, 0]); // no next IFD
        let mut app1 = b"Exif\0\0".to_vec();
        app1.extend_from_slice(&tiff);
        let len = (app1.len() + 2) as u16;
        let mut out = vec![0xFF, 0xD8, 0xFF, 0xE1];
        out.extend_from_slice(&len.to_be_bytes());
        out.extend_from_slice(&app1);
        out.extend_from_slice(&jpeg[2..]); // skip the encoder's SOI
        out
    }

    #[test]
    fn exif_orientation_is_applied_before_reencoding() {
        let src = jpeg_with_orientation_6();
        for fmt in ["jpeg", "png", "webp"] {
            let out = compress_image(&src, fmt, 90).unwrap();
            assert_eq!(image::load_from_memory(&out).unwrap().dimensions(), (2, 4), "{fmt}");
        }
    }

    #[test]
    fn process_fits_inside_box_without_upscaling() {
        let png = rgba_png(400, 200, 255);
        let mut r = process_image(&png, 100, 100, "png", 100).unwrap();
        assert_eq!((r.source_width(), r.source_height(), r.width(), r.height()), (400, 200, 100, 50));
        let out = image::load_from_memory(&r.take_bytes()).unwrap();
        assert_eq!(out.dimensions(), (100, 50));
        // Only one side limited; smaller sources stay as they are.
        let r = process_image(&png, 0, 50, "jpeg", 80).unwrap();
        assert_eq!((r.width(), r.height()), (100, 50));
        let r = process_image(&png, 1000, 1000, "jpeg", 80).unwrap();
        assert_eq!((r.width(), r.height()), (400, 200));
        let r = process_image(&png, 0, 0, "jpeg", 80).unwrap();
        assert_eq!((r.width(), r.height()), (400, 200));
    }

    #[test]
    fn process_rgba_returns_raw_pixels_and_ico_reports_cap() {
        let png = rgba_png(300, 150, 200);
        let mut r = process_image(&png, 30, 0, "rgba", 80).unwrap();
        assert_eq!((r.width(), r.height()), (30, 15));
        assert_eq!(r.take_bytes().len(), 30 * 15 * 4);
        let r = process_image(&png, 0, 0, "ico", 80).unwrap();
        assert_eq!((r.width(), r.height()), (256, 128));
    }

    #[test]
    fn process_rejects_bad_format_before_decoding_and_bad_input() {
        assert!(process_image(&rgba_png(4, 4, 255), 0, 0, "heic", 80).err().unwrap().starts_with("Unsupported target format"));
        assert!(process_image(b"not an image", 0, 0, "png", 80).err().unwrap().starts_with("Failed to load image"));
        assert_eq!(fit_within(1, 1000, 10, 10), (1, 10));
        assert_eq!(fit_within(3000, 2000, 1920, 1080), (1620, 1080));
    }

    #[test]
    fn invalid_input_and_format_return_errors() {
        assert!(compress_image(&[], "png", 80).unwrap_err().contains("empty input"));
        assert!(compress_image(b"not an image at all", "png", 80)
            .unwrap_err()
            .starts_with("Failed to load image"));
        let mut truncated = rgba_png(32, 32, 255);
        truncated.truncate(truncated.len() / 2);
        assert!(compress_image(&truncated, "png", 80).is_err());
        let src = rgba_png(4, 4, 255);
        assert!(convert_image(&src, "heic", 80).unwrap_err().contains("Unsupported target format"));
    }

    /// PNG and JPEG of a few pixel sizes keep their dimensions.
    ///
    /// The image tools hold the decoded bitmap. 1×1, an odd 17×13, and 640×480
    /// cover a tiny file, a size that is not a multiple of 8, and a bitmap of
    /// a few hundred thousand pixels. Lossless PNG keeps the corner pixel.
    /// A one-byte file and a cut PNG fail before a bitmap is returned.
    #[test]
    fn several_pixel_sizes_keep_dimensions_and_a_png_pixel() {
        for (w, h) in [(1u32, 1u32), (17, 13), (640, 480)] {
            let src = rgba_png(w, h, 255);
            let png = convert_image(&src, "png", 100).unwrap();
            let back = image::load_from_memory(&png).unwrap().to_rgba8();
            assert_eq!(back.dimensions(), (w, h), "{w}x{h}");
            assert_eq!(back.get_pixel(0, 0).0, [0, 0, 128, 255], "{w}x{h}");
            let jpeg = convert_image(&src, "jpeg", 90).unwrap();
            assert_eq!(image::load_from_memory(&jpeg).unwrap().dimensions(), (w, h), "{w}x{h} jpeg");
        }
        assert!(compress_image(&[0], "png", 80).unwrap_err().starts_with("Failed to load image"));
        let mut cut = rgba_png(17, 13, 255);
        cut.truncate(8);
        assert!(compress_image(&cut, "png", 80).is_err());
    }
}
