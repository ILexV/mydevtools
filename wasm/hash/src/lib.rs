use wasm_bindgen::prelude::*;
use digest::{Digest, ExtendableOutput, XofReader};
use std::hash::Hasher as StdHasher;

#[wasm_bindgen]
pub fn version() -> String {
    "mydevtools_hash@0.1.0".to_string()
}

fn to_hex_lower(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}

fn u64_to_bytes_le(v: u64) -> [u8; 8] {
    v.to_le_bytes()
}

// Integer checksums (CRC32, Adler-32, xxHash, FNV-1a, …) are conventionally shown
// as the number in hex — what `crc32`, `xxhsum`, zlib and most tools print — i.e.
// big-endian bytes. CRC32("hello") must read 3610a686, not 86a61036.
fn u64_to_bytes_be(v: u64) -> [u8; 8] {
    v.to_be_bytes()
}

fn u32_to_bytes_be(v: u32) -> [u8; 4] {
    v.to_be_bytes()
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Algorithm {
    Md5,
    Sha1,
    Sha224,
    Sha256,
    Sha384,
    Sha512,
    Sha512_224,
    Sha512_256,
    Streebog256,
    Streebog512,
    Sha3_256,
    Sha3_224,
    Sha3_384,
    Sha3_512,
    Keccak224,
    Keccak256,
    Keccak384,
    Keccak512,
    Shake128_256,
    Shake256_256,
    Blake3,
    Blake2b512,
    Blake2s256,
    Ripemd160,
    Ripemd128,
    Ripemd256,
    Ripemd320,
    Xxh32,
    Xxh64,
    Xxh3_64,
    FxHash64,
    Fnv1a64,
    SeaHash64,
    Crc32,
    Adler32,
    SipHash13,
    SipHash24,
    HighwayHash64,
    MetroHash64,
}

impl Algorithm {
    fn parse(id: &str) -> Option<Self> {
        match id.trim().to_ascii_lowercase().as_str() {
            "md5" | "md-5" => Some(Self::Md5),
            "sha1" | "sha-1" => Some(Self::Sha1),
            "sha224" | "sha-224" => Some(Self::Sha224),
            "sha256" | "sha-256" => Some(Self::Sha256),
            "sha384" | "sha-384" => Some(Self::Sha384),
            "sha512" | "sha-512" => Some(Self::Sha512),
            "sha512-224" | "sha512_224" => Some(Self::Sha512_224),
            "sha512-256" | "sha512_256" => Some(Self::Sha512_256),
            "streebog-256" | "streebog256" => Some(Self::Streebog256),
            "streebog-512" | "streebog512" | "streebog" => Some(Self::Streebog512),
            "sha3-256" | "sha3_256" | "sha3" => Some(Self::Sha3_256),
            "sha3-224" | "sha3_224" => Some(Self::Sha3_224),
            "sha3-384" | "sha3_384" => Some(Self::Sha3_384),
            "sha3-512" | "sha3_512" => Some(Self::Sha3_512),
            "keccak-224" | "keccak224" => Some(Self::Keccak224),
            "keccak-256" | "keccak256" | "keccak" => Some(Self::Keccak256),
            "keccak-384" | "keccak384" => Some(Self::Keccak384),
            "keccak-512" | "keccak512" => Some(Self::Keccak512),
            "shake128" | "shake128-256" | "shake128_256" => Some(Self::Shake128_256),
            "shake256" | "shake256-256" | "shake256_256" => Some(Self::Shake256_256),
            "blake3" | "blake-3" => Some(Self::Blake3),
            "blake2b" | "blake2b-512" | "blake2b512" => Some(Self::Blake2b512),
            "blake2s" | "blake2s-256" | "blake2s256" => Some(Self::Blake2s256),
            "ripemd160" | "ripemd-160" => Some(Self::Ripemd160),
            "ripemd128" | "ripemd-128" => Some(Self::Ripemd128),
            "ripemd256" | "ripemd-256" => Some(Self::Ripemd256),
            "ripemd320" | "ripemd-320" => Some(Self::Ripemd320),
            "xxh32" | "xxhash32" | "xxhash-32" => Some(Self::Xxh32),
            "xxh64" | "xxhash64" | "xxhash-64" => Some(Self::Xxh64),
            "xxh3" | "xxh3-64" | "xxhash" => Some(Self::Xxh3_64),
            "fxhash" | "fxhash64" => Some(Self::FxHash64),
            "fnv" | "fnv1a" | "fnv1a64" => Some(Self::Fnv1a64),
            "seahash" | "seahash64" => Some(Self::SeaHash64),
            "crc32" | "crc-32" => Some(Self::Crc32),
            "adler32" | "adler-32" => Some(Self::Adler32),
            "siphash13" | "siphash-1-3" | "siphash1-3" => Some(Self::SipHash13),
            "siphash24" | "siphash-2-4" | "siphash2-4" => Some(Self::SipHash24),
            "highwayhash64" | "highwayhash-64" | "highway64" => Some(Self::HighwayHash64),
            "metrohash64" | "metrohash-64" | "metro64" => Some(Self::MetroHash64),
            _ => None,
        }
    }
}

/// Unknown page ids are refused before any hasher is built.
fn require_algorithm(id: &str) -> Result<Algorithm, &'static str> {
    Algorithm::parse(id).ok_or("Unknown hash algorithm")
}

enum HasherImpl {
    Md5(md5::Md5),
    Sha1(sha1::Sha1),
    Sha224(sha2::Sha224),
    Sha256(sha2::Sha256),
    Sha384(sha2::Sha384),
    Sha512(sha2::Sha512),
    Streebog256(streebog::Streebog256),
    Streebog512(streebog::Streebog512),
    Sha3_256(sha3::Sha3_256),
    Sha512_224(sha2::Sha512_224),
    Sha512_256(sha2::Sha512_256),
    Sha3_224(sha3::Sha3_224),
    Sha3_384(sha3::Sha3_384),
    Sha3_512(sha3::Sha3_512),
    Keccak224(sha3::Keccak224),
    Keccak256(sha3::Keccak256),
    Keccak384(sha3::Keccak384),
    Keccak512(sha3::Keccak512),
    Shake128_256(sha3::Shake128),
    Shake256_256(sha3::Shake256),
    Blake3(blake3::Hasher),
    Blake2b512(blake2::Blake2b512),
    Blake2s256(blake2::Blake2s256),
    Ripemd160(ripemd::Ripemd160),
    Ripemd128(ripemd::Ripemd128),
    Ripemd256(ripemd::Ripemd256),
    Ripemd320(ripemd::Ripemd320),
    Xxh32(xxhash_rust::xxh32::Xxh32),
    Xxh64(xxhash_rust::xxh64::Xxh64),
    Xxh3_64(xxhash_rust::xxh3::Xxh3),
    FxHash64(rustc_hash::FxHasher),
    Fnv1a64(fnv::FnvHasher),
    SeaHash64(seahash::SeaHasher),
    Crc32(crc32fast::Hasher),
    Adler32(adler::Adler32),
    SipHash13(siphasher::sip::SipHasher13),
    SipHash24(siphasher::sip::SipHasher24),
    HighwayHash64(highway::HighwayHasher),
    MetroHash64(metrohash::MetroHash64),
}

impl HasherImpl {
    fn new(algorithm: Algorithm) -> Self {
        match algorithm {
            Algorithm::Md5 => Self::Md5(md5::Md5::new()),
            Algorithm::Sha1 => Self::Sha1(sha1::Sha1::new()),
            Algorithm::Sha224 => Self::Sha224(sha2::Sha224::new()),
            Algorithm::Sha256 => Self::Sha256(sha2::Sha256::new()),
            Algorithm::Sha384 => Self::Sha384(sha2::Sha384::new()),
            Algorithm::Sha512 => Self::Sha512(sha2::Sha512::new()),
            Algorithm::Streebog256 => Self::Streebog256(streebog::Streebog256::new()),
            Algorithm::Streebog512 => Self::Streebog512(streebog::Streebog512::new()),
            Algorithm::Sha3_256 => Self::Sha3_256(sha3::Sha3_256::new()),
            Algorithm::Sha512_224 => Self::Sha512_224(sha2::Sha512_224::new()),
            Algorithm::Sha512_256 => Self::Sha512_256(sha2::Sha512_256::new()),
            Algorithm::Sha3_224 => Self::Sha3_224(sha3::Sha3_224::new()),
            Algorithm::Sha3_384 => Self::Sha3_384(sha3::Sha3_384::new()),
            Algorithm::Sha3_512 => Self::Sha3_512(sha3::Sha3_512::new()),
            Algorithm::Keccak224 => Self::Keccak224(sha3::Keccak224::new()),
            Algorithm::Keccak256 => Self::Keccak256(sha3::Keccak256::new()),
            Algorithm::Keccak384 => Self::Keccak384(sha3::Keccak384::new()),
            Algorithm::Keccak512 => Self::Keccak512(sha3::Keccak512::new()),
            Algorithm::Shake128_256 => Self::Shake128_256(sha3::Shake128::default()),
            Algorithm::Shake256_256 => Self::Shake256_256(sha3::Shake256::default()),
            Algorithm::Blake3 => Self::Blake3(blake3::Hasher::new()),
            Algorithm::Blake2b512 => Self::Blake2b512(blake2::Blake2b512::new()),
            Algorithm::Blake2s256 => Self::Blake2s256(blake2::Blake2s256::new()),
            Algorithm::Ripemd160 => Self::Ripemd160(ripemd::Ripemd160::new()),
            Algorithm::Ripemd128 => Self::Ripemd128(ripemd::Ripemd128::new()),
            Algorithm::Ripemd256 => Self::Ripemd256(ripemd::Ripemd256::new()),
            Algorithm::Ripemd320 => Self::Ripemd320(ripemd::Ripemd320::new()),
            Algorithm::Xxh32 => Self::Xxh32(xxhash_rust::xxh32::Xxh32::new(0)),
            Algorithm::Xxh64 => Self::Xxh64(xxhash_rust::xxh64::Xxh64::new(0)),
            Algorithm::Xxh3_64 => Self::Xxh3_64(xxhash_rust::xxh3::Xxh3::new()),
            Algorithm::FxHash64 => Self::FxHash64(rustc_hash::FxHasher::default()),
            Algorithm::Fnv1a64 => Self::Fnv1a64(fnv::FnvHasher::default()),
            Algorithm::SeaHash64 => Self::SeaHash64(seahash::SeaHasher::new()),
            Algorithm::Crc32 => Self::Crc32(crc32fast::Hasher::new()),
            Algorithm::Adler32 => Self::Adler32(adler::Adler32::new()),
            Algorithm::SipHash13 => Self::SipHash13(siphasher::sip::SipHasher13::new_with_keys(0, 0)),
            Algorithm::SipHash24 => Self::SipHash24(siphasher::sip::SipHasher24::new_with_keys(0, 0)),
            Algorithm::HighwayHash64 => {
                let key = highway::Key([0, 0, 0, 0]);
                Self::HighwayHash64(highway::HighwayHasher::new(key))
            }
            Algorithm::MetroHash64 => Self::MetroHash64(metrohash::MetroHash64::new()),
        }
    }

    fn update(&mut self, chunk: &[u8]) {
        match self {
            Self::Md5(h) => h.update(chunk),
            Self::Sha1(h) => h.update(chunk),
            Self::Sha224(h) => h.update(chunk),
            Self::Sha256(h) => h.update(chunk),
            Self::Sha384(h) => h.update(chunk),
            Self::Sha512(h) => h.update(chunk),
            Self::Streebog256(h) => h.update(chunk),
            Self::Streebog512(h) => h.update(chunk),
            Self::Sha3_256(h) => h.update(chunk),
            Self::Sha512_224(h) => h.update(chunk),
            Self::Sha512_256(h) => h.update(chunk),
            Self::Sha3_224(h) => h.update(chunk),
            Self::Sha3_384(h) => h.update(chunk),
            Self::Sha3_512(h) => h.update(chunk),
            Self::Keccak224(h) => h.update(chunk),
            Self::Keccak256(h) => h.update(chunk),
            Self::Keccak384(h) => h.update(chunk),
            Self::Keccak512(h) => h.update(chunk),
            Self::Shake128_256(h) => digest::Update::update(h, chunk),
            Self::Shake256_256(h) => digest::Update::update(h, chunk),
            Self::Blake3(h) => {
                h.update(chunk);
            }
            Self::Blake2b512(h) => h.update(chunk),
            Self::Blake2s256(h) => h.update(chunk),
            Self::Ripemd160(h) => h.update(chunk),
            Self::Ripemd128(h) => h.update(chunk),
            Self::Ripemd256(h) => h.update(chunk),
            Self::Ripemd320(h) => h.update(chunk),
            Self::Xxh32(h) => h.update(chunk),
            Self::Xxh64(h) => h.write(chunk),
            Self::Xxh3_64(h) => h.write(chunk),
            Self::FxHash64(h) => h.write(chunk),
            Self::Fnv1a64(h) => h.write(chunk),
            Self::SeaHash64(h) => h.write(chunk),
            Self::Crc32(h) => h.update(chunk),
            Self::Adler32(h) => h.write_slice(chunk),
            Self::SipHash13(h) => h.write(chunk),
            Self::SipHash24(h) => h.write(chunk),
            Self::HighwayHash64(h) => {
                use highway::HighwayHash;
                h.append(chunk);
            }
            Self::MetroHash64(h) => h.write(chunk),
        }
    }

    fn finalize(self) -> Vec<u8> {
        match self {
            Self::Md5(h) => h.finalize().to_vec(),
            Self::Sha1(h) => h.finalize().to_vec(),
            Self::Sha224(h) => h.finalize().to_vec(),
            Self::Sha256(h) => h.finalize().to_vec(),
            Self::Sha384(h) => h.finalize().to_vec(),
            Self::Sha512(h) => h.finalize().to_vec(),
            Self::Streebog256(h) => h.finalize().to_vec(),
            Self::Streebog512(h) => h.finalize().to_vec(),
            Self::Sha3_256(h) => h.finalize().to_vec(),
            Self::Sha512_224(h) => h.finalize().to_vec(),
            Self::Sha512_256(h) => h.finalize().to_vec(),
            Self::Sha3_224(h) => h.finalize().to_vec(),
            Self::Sha3_384(h) => h.finalize().to_vec(),
            Self::Sha3_512(h) => h.finalize().to_vec(),
            Self::Keccak224(h) => h.finalize().to_vec(),
            Self::Keccak256(h) => h.finalize().to_vec(),
            Self::Keccak384(h) => h.finalize().to_vec(),
            Self::Keccak512(h) => h.finalize().to_vec(),
            Self::Shake128_256(h) => {
                let mut reader = h.finalize_xof();
                let mut out = [0u8; 32];
                reader.read(&mut out);
                out.to_vec()
            }
            Self::Shake256_256(h) => {
                let mut reader = h.finalize_xof();
                let mut out = [0u8; 32];
                reader.read(&mut out);
                out.to_vec()
            }
            Self::Blake3(h) => h.finalize().as_bytes().to_vec(),
            Self::Blake2b512(h) => h.finalize().to_vec(),
            Self::Blake2s256(h) => h.finalize().to_vec(),
            Self::Ripemd160(h) => h.finalize().to_vec(),
            Self::Ripemd128(h) => h.finalize().to_vec(),
            Self::Ripemd256(h) => h.finalize().to_vec(),
            Self::Ripemd320(h) => h.finalize().to_vec(),
            Self::Xxh32(h) => u32_to_bytes_be(h.digest()).to_vec(),
            Self::Xxh64(h) => u64_to_bytes_be(h.finish()).to_vec(),
            Self::Xxh3_64(h) => u64_to_bytes_be(h.finish()).to_vec(),
            Self::FxHash64(h) => u64_to_bytes_be(h.finish()).to_vec(),
            Self::Fnv1a64(h) => u64_to_bytes_be(h.finish()).to_vec(),
            Self::SeaHash64(h) => u64_to_bytes_be(h.finish()).to_vec(),
            Self::Crc32(h) => u32_to_bytes_be(h.finalize()).to_vec(),
            Self::Adler32(h) => u32_to_bytes_be(h.checksum()).to_vec(),
            Self::SipHash13(h) => u64_to_bytes_le(h.finish()).to_vec(),
            Self::SipHash24(h) => u64_to_bytes_le(h.finish()).to_vec(),
            Self::HighwayHash64(h) => {
                use highway::HighwayHash;
                u64_to_bytes_be(h.finalize64()).to_vec()
            }
            Self::MetroHash64(h) => u64_to_bytes_le(h.finish()).to_vec(),
        }
    }
}

/// Streaming hasher for large inputs (files).
///
/// Intended usage from JS:
/// - `const h = new hash.Hasher("md5"); // or "sha256"`
/// - `h.update(chunkUint8Array);` for each chunk
/// - `const hex = h.finalize();`
#[wasm_bindgen]
pub struct Hasher {
    algorithm: Algorithm,
    inner: HasherImpl,
}

#[wasm_bindgen]
impl Hasher {
    #[wasm_bindgen(constructor)]
    pub fn new(algorithm: &str) -> Result<Hasher, JsValue> {
        let algorithm = require_algorithm(algorithm).map_err(JsValue::from_str)?;

        Ok(Hasher {
            algorithm,
            inner: HasherImpl::new(algorithm),
        })
    }

    /// Update hasher state with the next chunk.
    pub fn update(&mut self, chunk: &[u8]) {
        self.inner.update(chunk)
    }

    /// Finalize and return hex string (lowercase).
    ///
    /// Consumes the hasher instance to avoid accidental re-use.
    pub fn finalize(self) -> String {
        let digest = self.inner.finalize();
        to_hex_lower(&digest)
    }

    /// Returns normalized algorithm id (for debugging/telemetry).
    pub fn algorithm(&self) -> String {
        match self.algorithm {
            Algorithm::Md5 => "md5".to_string(),
            Algorithm::Sha1 => "sha1".to_string(),
            Algorithm::Sha224 => "sha224".to_string(),
            Algorithm::Sha256 => "sha256".to_string(),
            Algorithm::Sha384 => "sha384".to_string(),
            Algorithm::Sha512 => "sha512".to_string(),
            Algorithm::Sha512_224 => "sha512-224".to_string(),
            Algorithm::Sha512_256 => "sha512-256".to_string(),
            Algorithm::Streebog256 => "streebog-256".to_string(),
            Algorithm::Streebog512 => "streebog-512".to_string(),
            Algorithm::Sha3_256 => "sha3-256".to_string(),
            Algorithm::Sha3_224 => "sha3-224".to_string(),
            Algorithm::Sha3_384 => "sha3-384".to_string(),
            Algorithm::Sha3_512 => "sha3-512".to_string(),
            Algorithm::Keccak224 => "keccak-224".to_string(),
            Algorithm::Keccak256 => "keccak-256".to_string(),
            Algorithm::Keccak384 => "keccak-384".to_string(),
            Algorithm::Keccak512 => "keccak-512".to_string(),
            Algorithm::Shake128_256 => "shake128-256".to_string(),
            Algorithm::Shake256_256 => "shake256-256".to_string(),
            Algorithm::Blake3 => "blake3".to_string(),
            Algorithm::Blake2b512 => "blake2b-512".to_string(),
            Algorithm::Blake2s256 => "blake2s-256".to_string(),
            Algorithm::Ripemd160 => "ripemd-160".to_string(),
            Algorithm::Ripemd128 => "ripemd-128".to_string(),
            Algorithm::Ripemd256 => "ripemd-256".to_string(),
            Algorithm::Ripemd320 => "ripemd-320".to_string(),
            Algorithm::Xxh32 => "xxh32".to_string(),
            Algorithm::Xxh64 => "xxh64".to_string(),
            Algorithm::Xxh3_64 => "xxh3-64".to_string(),
            Algorithm::FxHash64 => "fxhash64".to_string(),
            Algorithm::Fnv1a64 => "fnv1a64".to_string(),
            Algorithm::SeaHash64 => "seahash64".to_string(),
            Algorithm::Crc32 => "crc32".to_string(),
            Algorithm::Adler32 => "adler32".to_string(),
            Algorithm::SipHash13 => "siphash-1-3".to_string(),
            Algorithm::SipHash24 => "siphash-2-4".to_string(),
            Algorithm::HighwayHash64 => "highwayhash64".to_string(),
            Algorithm::MetroHash64 => "metrohash64".to_string(),
        }
    }
}

/// One-shot hashing for small inputs.
///
/// For large files prefer `Hasher` + chunked updates.
#[wasm_bindgen]
pub fn hash_bytes(algorithm: &str, bytes: &[u8]) -> Result<String, JsValue> {
    let mut hasher = Hasher::new(algorithm)?;
    hasher.update(bytes);
    Ok(hasher.finalize())
}

/// One-shot helper for text inputs (UTF-8).
#[wasm_bindgen]
pub fn hash_text_utf8(algorithm: &str, text: &str) -> Result<String, JsValue> {
    hash_bytes(algorithm, text.as_bytes())
}

/// Placeholder hash implementation.
///
/// This is NOT a real hash yet; it only exists to validate toolchain and module wiring.
#[wasm_bindgen]
pub fn placeholder_hash(input: &str) -> String {
    format!("hash:{}:{}", input.len(), input)
}

#[cfg(test)]
mod tests {
    use super::*;
    use digest::{ExtendableOutput, Update, XofReader};

    #[test]
    fn placeholder_hash_is_stable() {
        assert_eq!(placeholder_hash("abc"), "hash:3:abc");
    }

    #[test]
    fn sha256_known_vector_abc() {
        // SHA-256("abc")
        assert_eq!(
            hash_text_utf8("sha256", "abc").unwrap(),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn sha256_streaming_matches_one_shot() {
        let input = b"hello world";
        let one_shot = hash_bytes("sha256", input).unwrap();

        let mut h = Hasher::new("sha256").unwrap();
        h.update(&input[..3]);
        h.update(&input[3..]);
        let streaming = h.finalize();

        assert_eq!(streaming, one_shot);
    }

    #[test]
    fn sha1_known_vector_abc() {
        // SHA-1("abc")
        assert_eq!(
            hash_text_utf8("sha1", "abc").unwrap(),
            "a9993e364706816aba3e25717850c26c9cd0d89d"
        );
    }

    #[test]
    fn sha224_known_vector_abc() {
        // SHA-224("abc")
        assert_eq!(
            hash_text_utf8("sha224", "abc").unwrap(),
            "23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7"
        );
    }

    #[test]
    fn sha384_known_vector_abc() {
        // SHA-384("abc")
        assert_eq!(
            hash_text_utf8("sha384", "abc").unwrap(),
            "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7"
        );
    }

    #[test]
    fn sha512_known_vector_abc() {
        // SHA-512("abc")
        assert_eq!(
            hash_text_utf8("sha512", "abc").unwrap(),
            "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f"
        );
    }

    #[test]
    fn sha3_256_known_vectors() {
        assert_eq!(
            hash_text_utf8("sha3-256", "").unwrap(),
            "a7ffc6f8bf1ed76651c14756a061d662f580ff4de43b49fa82d80a4b80f8434a"
        );
        assert_eq!(
            hash_text_utf8("sha3-256", "abc").unwrap(),
            "3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532"
        );
    }

    #[test]
    fn sha_family_streaming_matches_one_shot() {
        let input = b"The quick brown fox jumps over the lazy dog";
        for alg in [
            "sha1",
            "sha224",
            "sha256",
            "sha384",
            "sha512",
            "sha3-256",
            "streebog-256",
            "streebog-512",
        ] {
            let one_shot = hash_bytes(alg, input).unwrap();

            let mut h = Hasher::new(alg).unwrap();
            h.update(&input[..10]);
            h.update(&input[10..25]);
            h.update(&input[25..]);
            let streaming = h.finalize();

            assert_eq!(streaming, one_shot, "streaming mismatch for {alg}");
        }
    }

    #[test]
    fn integer_checksums_use_conventional_big_endian_hex() {
        // Values as printed by zlib/`crc32`, `xxhsum`, and the FNV reference.
        assert_eq!(hash_bytes("crc32", b"hello").unwrap(), "3610a686");
        assert_eq!(hash_bytes("crc32", b"123456789").unwrap(), "cbf43926");
        assert_eq!(hash_bytes("adler32", b"Wikipedia").unwrap(), "11e60398");
        assert_eq!(hash_bytes("xxh32", b"").unwrap(), "02cc5d05");
        assert_eq!(hash_bytes("xxh64", b"").unwrap(), "ef46db3751d8e999");
        assert_eq!(hash_bytes("xxh3", b"").unwrap(), "2d06800538d394c2");
        assert_eq!(hash_bytes("fnv1a64", b"a").unwrap(), "af63dc4c8601ec8c");
    }

    #[test]
    fn other_algorithms_match_reference() {
        let input = b"abc";

        // blake3
        let expected_blake3 = to_hex_lower(blake3::hash(input).as_bytes());
        assert_eq!(hash_bytes("blake3", input).unwrap(), expected_blake3);

        // blake2b-512
        let expected_blake2b = to_hex_lower(&blake2::Blake2b512::digest(input));
        assert_eq!(hash_bytes("blake2b-512", input).unwrap(), expected_blake2b);

        // blake2s-256
        let expected_blake2s = to_hex_lower(&blake2::Blake2s256::digest(input));
        assert_eq!(hash_bytes("blake2s-256", input).unwrap(), expected_blake2s);

        // sha512-224
        let expected_sha512_224 = to_hex_lower(&sha2::Sha512_224::digest(input));
        assert_eq!(hash_bytes("sha512-224", input).unwrap(), expected_sha512_224);

        // sha512-256
        let expected_sha512_256 = to_hex_lower(&sha2::Sha512_256::digest(input));
        assert_eq!(hash_bytes("sha512-256", input).unwrap(), expected_sha512_256);

        // streebog-256
        let expected_streebog256 = to_hex_lower(&streebog::Streebog256::digest(input));
        assert_eq!(hash_bytes("streebog-256", input).unwrap(), expected_streebog256);

        // streebog-512
        let expected_streebog512 = to_hex_lower(&streebog::Streebog512::digest(input));
        assert_eq!(hash_bytes("streebog-512", input).unwrap(), expected_streebog512);

        // sha3-224
        let expected_sha3_224 = to_hex_lower(&sha3::Sha3_224::digest(input));
        assert_eq!(hash_bytes("sha3-224", input).unwrap(), expected_sha3_224);

        // sha3-384
        let expected_sha3_384 = to_hex_lower(&sha3::Sha3_384::digest(input));
        assert_eq!(hash_bytes("sha3-384", input).unwrap(), expected_sha3_384);

        // sha3-512
        let expected_sha3_512 = to_hex_lower(&sha3::Sha3_512::digest(input));
        assert_eq!(hash_bytes("sha3-512", input).unwrap(), expected_sha3_512);

        // keccak-256
        let expected_keccak_256 = to_hex_lower(&sha3::Keccak256::digest(input));
        assert_eq!(hash_bytes("keccak-256", input).unwrap(), expected_keccak_256);

        // keccak-224
        let expected_keccak_224 = to_hex_lower(&sha3::Keccak224::digest(input));
        assert_eq!(hash_bytes("keccak-224", input).unwrap(), expected_keccak_224);

        // keccak-384
        let expected_keccak_384 = to_hex_lower(&sha3::Keccak384::digest(input));
        assert_eq!(hash_bytes("keccak-384", input).unwrap(), expected_keccak_384);

        // keccak-512
        let expected_keccak_512 = to_hex_lower(&sha3::Keccak512::digest(input));
        assert_eq!(hash_bytes("keccak-512", input).unwrap(), expected_keccak_512);

        // shake128-256 (fixed 32 bytes)
        let mut shake128 = sha3::Shake128::default();
        shake128.update(input);
        let mut reader128 = shake128.finalize_xof();
        let mut out128 = [0u8; 32];
        reader128.read(&mut out128);
        let expected_shake128_256 = to_hex_lower(&out128);
        assert_eq!(hash_bytes("shake128-256", input).unwrap(), expected_shake128_256);

        // shake256-256 (fixed 32 bytes)
        let mut shake256 = sha3::Shake256::default();
        shake256.update(input);
        let mut reader256 = shake256.finalize_xof();
        let mut out256 = [0u8; 32];
        reader256.read(&mut out256);
        let expected_shake256_256 = to_hex_lower(&out256);
        assert_eq!(hash_bytes("shake256-256", input).unwrap(), expected_shake256_256);

        // ripemd-160
        let expected_ripemd = to_hex_lower(&ripemd::Ripemd160::digest(input));
        assert_eq!(hash_bytes("ripemd-160", input).unwrap(), expected_ripemd);

        // ripemd-128
        let expected_ripemd128 = to_hex_lower(&ripemd::Ripemd128::digest(input));
        assert_eq!(hash_bytes("ripemd-128", input).unwrap(), expected_ripemd128);

        // ripemd-256
        let expected_ripemd256 = to_hex_lower(&ripemd::Ripemd256::digest(input));
        assert_eq!(hash_bytes("ripemd-256", input).unwrap(), expected_ripemd256);

        // ripemd-320
        let expected_ripemd320 = to_hex_lower(&ripemd::Ripemd320::digest(input));
        assert_eq!(hash_bytes("ripemd-320", input).unwrap(), expected_ripemd320);

        // xxh32 (little-endian bytes in our wasm API)
        let expected_xxh32 = to_hex_lower(&xxhash_rust::xxh32::xxh32(input, 0).to_be_bytes());
        assert_eq!(hash_bytes("xxh32", input).unwrap(), expected_xxh32);

        // xxh64 (little-endian bytes in our wasm API)
        let expected_xxh64 = to_hex_lower(&xxhash_rust::xxh64::xxh64(input, 0).to_be_bytes());
        assert_eq!(hash_bytes("xxh64", input).unwrap(), expected_xxh64);

        // xxh3-64 (little-endian bytes in our wasm API)
        let expected_xxh3 = to_hex_lower(&xxhash_rust::xxh3::xxh3_64(input).to_be_bytes());
        assert_eq!(hash_bytes("xxh3-64", input).unwrap(), expected_xxh3);

        // fxhash64
        let mut fx = rustc_hash::FxHasher::default();
        fx.write(input);
        let expected_fx = to_hex_lower(&fx.finish().to_be_bytes());
        assert_eq!(hash_bytes("fxhash64", input).unwrap(), expected_fx);

        // fnv1a64
        let mut fnv = fnv::FnvHasher::default();
        fnv.write(input);
        let expected_fnv = to_hex_lower(&fnv.finish().to_be_bytes());
        assert_eq!(hash_bytes("fnv1a64", input).unwrap(), expected_fnv);

        // seahash64
        let mut sea = seahash::SeaHasher::new();
        sea.write(input);
        let expected_sea = to_hex_lower(&sea.finish().to_be_bytes());
        assert_eq!(hash_bytes("seahash64", input).unwrap(), expected_sea);

        // crc32 (little-endian bytes in our wasm API)
        let expected_crc32 = to_hex_lower(&crc32fast::hash(input).to_be_bytes());
        assert_eq!(hash_bytes("crc32", input).unwrap(), expected_crc32);

        // adler32 (little-endian bytes in our wasm API)
        let expected_adler32 = to_hex_lower(&adler::adler32_slice(input).to_be_bytes());
        assert_eq!(hash_bytes("adler32", input).unwrap(), expected_adler32);

        // siphash-1-3 (k0=k1=0)
        let mut sip13 = siphasher::sip::SipHasher13::new_with_keys(0, 0);
        sip13.write(input);
        let expected_sip13 = to_hex_lower(&sip13.finish().to_le_bytes());
        assert_eq!(hash_bytes("siphash-1-3", input).unwrap(), expected_sip13);

        // siphash-2-4 (k0=k1=0)
        let mut sip24 = siphasher::sip::SipHasher24::new_with_keys(0, 0);
        sip24.write(input);
        let expected_sip24 = to_hex_lower(&sip24.finish().to_le_bytes());
        assert_eq!(hash_bytes("siphash-2-4", input).unwrap(), expected_sip24);

        // highwayhash64 (key = 0)
        let key = highway::Key([0, 0, 0, 0]);
        let mut highway_hasher = highway::HighwayHasher::new(key);
        use highway::HighwayHash;
        highway_hasher.append(input);
        let expected_highway64 = to_hex_lower(&highway_hasher.finalize64().to_be_bytes());
        assert_eq!(hash_bytes("highwayhash64", input).unwrap(), expected_highway64);

        // metrohash64
        let mut metro = metrohash::MetroHash64::new();
        metro.write(input);
        let expected_metro64 = to_hex_lower(&metro.finish().to_le_bytes());
        assert_eq!(hash_bytes("metrohash64", input).unwrap(), expected_metro64);
    }

    #[test]
    fn crc32_known_vector_123456789() {
        // CRC-32/ISO-HDLC (aka "CRC-32" / IEEE 802.3)
        // CRC32("123456789") = 0xCBF43926
        assert_eq!(hash_text_utf8("crc32", "123456789").unwrap(), "cbf43926");
    }

    #[test]
    fn adler32_known_vectors() {
        // Adler32("") = 1
        assert_eq!(hash_text_utf8("adler32", "").unwrap(), "00000001");

        // Adler32("Wikipedia") = 0x11E60398
        assert_eq!(hash_text_utf8("adler32", "Wikipedia").unwrap(), "11e60398");
    }

    #[test]
    fn md5_known_vectors() {
        // RFC 1321 test suite
        assert_eq!(
            hash_text_utf8("md5", "").unwrap(),
            "d41d8cd98f00b204e9800998ecf8427e"
        );
        assert_eq!(
            hash_text_utf8("md5", "a").unwrap(),
            "0cc175b9c0f1b6a831c399e269772661"
        );
        assert_eq!(
            hash_text_utf8("md5", "abc").unwrap(),
            "900150983cd24fb0d6963f7d28e17f72"
        );
        assert_eq!(
            hash_text_utf8("md5", "message digest").unwrap(),
            "f96b697d7cb7938d525a2f31aaf161d0"
        );
    }

    #[test]
    fn md5_streaming_matches_one_shot() {
        let input = b"The quick brown fox jumps over the lazy dog";
        let one_shot = hash_bytes("md5", input).unwrap();

        let mut h = Hasher::new("md5").unwrap();
        h.update(&input[..10]);
        h.update(&input[10..25]);
        h.update(&input[25..]);
        let streaming = h.finalize();

        assert_eq!(streaming, one_shot);
        assert_eq!(
            one_shot,
            "9e107d9d372bb6826bd81d3542a419d6"
        );
    }

    /// Reference digest for every id the hash page offers.
    ///
    /// `other_algorithms_match_reference` hashes with the same crate the wrapper
    /// calls, so a wrong crate still passes. The cryptographic and checksum
    /// literals below come from Python hashlib, OpenSSL, the LLVM BLAKE3 test,
    /// the RIPEMD authors, the published Streebog empty string, xxHash's sanity
    /// table, zlib, the FNV parameters, and the SipHash reference C. SeaHash
    /// follows its reference specification (the author's decimal for
    /// "to be or not to be"). FxHash follows rustc-hash 1.1.0's source: the
    /// page is wasm32 (4-byte chunks), and this host run locks the 64-bit
    /// build. MetroHash64 is the current C++ class (k0 = 0xD6D018F5), not the
    /// legacy metrohash64_1 or metrohash64_2 functions. HighwayHash64 with an
    /// all-zero key matches Google's HighwayHash64. The published non-zero key
    /// is checked in `highwayhash64_matches_googles_golden_key`.
    #[test]
    fn every_catalog_id_matches_a_reference_digest() {
        // Input is raw bytes. Most published strings are ASCII "abc" with no newline.
        let cases: &[(&str, &[u8], &str)] = &[
            ("md5", b"abc", "900150983cd24fb0d6963f7d28e17f72"),
            ("sha1", b"abc", "a9993e364706816aba3e25717850c26c9cd0d89d"),
            ("sha224", b"abc", "23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7"),
            ("sha256", b"abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"),
            ("sha384", b"abc", "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7"),
            ("sha512", b"abc", "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f"),
            ("sha512-224", b"abc", "4634270f707b6a54daae7530460842e20e37ed265ceee9a43e8924aa"),
            ("sha512-256", b"abc", "53048e2681941ef99b2e29b76b4c7dabe4c2d0c634fc6d46e0e2f13107e7af23"),
            ("sha3-224", b"abc", "e642824c3f8cf24ad09234ee7d3c766fc9a3a5168d0c94ad73b46fdf"),
            ("sha3-256", b"abc", "3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532"),
            ("sha3-384", b"abc", "ec01498288516fc926459f58e2c6ad8df9b473cb0fc08c2596da7cf0e49be4b298d88cea927ac7f539f1edf228376d25"),
            ("sha3-512", b"abc", "b751850b1a57168a5693cd924b6b096e08f621827444f70d884f5d0240d2712e10e116e9192af3c91a7ec57647e3934057340b4cf408d5a56592f8274eec53f0"),
            // Keccak is the pre-standard padding. OpenSSL `dgst -keccak-*` of "abc", not SHA-3.
            ("keccak-224", b"abc", "c30411768506ebe1c2871b1ee2e87d38df342317300a9b97a95ec6a8"),
            ("keccak-256", b"abc", "4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45"),
            ("keccak-384", b"abc", "f7df1165f033337be098e7d288ad6a2f74409d7a60b49c36642218de161b1f99f8c681e4afaf31a34db29fb763e3c28e"),
            ("keccak-512", b"abc", "18587dc2ea106b9a1563e32b3312421ca164c7f1f07bc922a9c83d77cea3a1e5d0c69910739025372dc14ac9642629379540c17e2a65b19d77aa511a9d00bb96"),
            // SHAKE128-256 / SHAKE256-256: first 32 bytes. Python hashlib shake_*.hexdigest(32).
            ("shake128", b"abc", "5881092dd818bf5cf8a3ddb793fbcba74097d5c526a6d35f97b83351940f2cc8"),
            ("shake256", b"abc", "483366601360a8771c6863080cc4114d8db44530f8f1e1ee4f94ea37e78b5739"),
            // LLVM llvm/unittests/Support/BLAKE3Test.cpp, input "abc".
            ("blake3", b"abc", "6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85"),
            ("blake2s", b"abc", "508c5e8c327c14e2e1a72ba34eeb452f37458b209ed63a294d999b4c86675982"),
            ("blake2b", b"abc", "ba80a53f981c4d0d6a2797b69f12f6e94c212f14685ac4b74b12bb6fdbffa2d17d87c5392aab792dc252d5de4533cc9518d38aa8dbf1925ab92386edd4009923"),
            // RIPEMD-128/160/256: Bosselaers' table. RIPEMD-320("abc"): Linux crypto/testmgr.h.
            ("ripemd128", b"abc", "c14a12199c66e4ba84636b0f69144c77"),
            ("ripemd160", b"abc", "8eb208f7e05d987a9b044a8e98c6b087f15a0bfc"),
            ("ripemd256", b"abc", "afbd6e228b9d8cbbcef5ca2d03e6dba10ac0bc7dcbe4680e1e42d2e975459b65"),
            ("ripemd320", b"abc", "de4c01b3054f8930a79d09ae738e92301e5a17085beffdc1b8d116713e74f82fa942d64cdbc4682d"),
            // Published empty-string vectors. Streebog: GOST R 34.11-2012. xxHash: xsum_sanity_check.c, seed 0.
            ("streebog-256", b"", "3f539a213e97c802cc229d474c6aa32a825a360b2a933a949fd925208d9ce1bb"),
            ("streebog-512", b"", "8e945da209aa869f0455928529bcae4679e9873ab707b55315f56ceb98bef0a7362f715528356ee83cda5f2aac4c6ad2ba3a715c1bcd81cb8e9f90bf4c1c1a8a"),
            ("xxh32", b"", "02cc5d05"),
            ("xxh64", b"", "ef46db3751d8e999"),
            ("xxh3", b"", "2d06800538d394c2"),
            // CRC-32/ISO-HDLC and Adler-32, same bytes zlib prints.
            ("crc32", b"123456789", "cbf43926"),
            ("adler32", b"Wikipedia", "11e60398"),
            // FNV-1a 64 of "a": offset basis 14695981039346656037, prime 1099511628211.
            ("fnv", b"a", "af63dc4c8601ec8c"),
            // SipHash reference C (veorq/SipHash), key (0, 0), output little-endian.
            // The paper vector (key 00..0f, message 00..0e) is 0xa129ca6149be45e5; that key is not ours.
            ("siphash13", b"abc", "f2302604a0c33bc0"),
            ("siphash24", b"abc", "deee70479684c83f"),
            // SeaHash 4 reference: hash(b"to be or not to be") == 1988685042348123509.
            // "abc" is the same specification, printed big-endian, the way the page does.
            ("seahash", b"to be or not to be", "1b993a826f4ae575"),
            ("seahash", b"abc", "80796d63c232ed86"),
        ];

        let mut seen = Vec::new();
        for (id, input, digest) in cases {
            assert_eq!(hash_bytes(id, input).unwrap(), *digest, "{id}");
            if !seen.contains(id) {
                seen.push(*id);
            }
        }

        // rustc-hash 1.1.0. Host tests are 64-bit; the browser module is wasm32.
        #[cfg(target_pointer_width = "64")]
        {
            assert_eq!(hash_bytes("fxhash", b"abc").unwrap(), "c360d75917ea8923");
            seen.push("fxhash");
        }
        #[cfg(target_pointer_width = "32")]
        {
            assert_eq!(hash_bytes("fxhash", b"abc").unwrap(), "00000000cb1d9396");
            seen.push("fxhash");
        }

        // jandrewrogers/MetroHash MetroHash64 (690a521), seed 0. The 63-byte
        // key exercises every branch. Little-endian bytes. That C++ build's
        // ImplementationVerified() passed and printed the same bytes. "abc" is
        // the same Hash() call. Legacy metrohash64_1 of this key is
        // 658f044f5c730e40 and metrohash64_2 is 073caab960623211; the header
        // marks those functions as do not use.
        let metro_key = b"012345678901234567890123456789012345678901234567890123456789012";
        assert_eq!(metro_key.len(), 63);
        assert_eq!(hash_bytes("metrohash64", metro_key).unwrap(), "6b753dae06704bad");
        assert_eq!(hash_bytes("metrohash64", b"abc").unwrap(), "bbfffae624554fed");
        seen.push("metrohash64");

        // HighwayHash64, key all zeros, input "abc", big-endian. Google's
        // HighwayHash64 (f8381f3) printed 79c22973b1c34e09. That tree's
        // self-test passed for Portable, SSE41, and AVX2. The golden file uses
        // a different key and is checked separately.
        assert_eq!(hash_bytes("highwayhash64", b"abc").unwrap(), "79c22973b1c34e09");
        seen.push("highwayhash64");

        seen.sort_unstable();
        let mut catalog = [
            "adler32", "blake2b", "blake2s", "blake3", "crc32", "fnv", "fxhash",
            "highwayhash64", "keccak-224", "keccak-256", "keccak-384", "keccak-512",
            "md5", "metrohash64", "ripemd128", "ripemd160", "ripemd256", "ripemd320",
            "seahash", "sha1", "sha224", "sha256", "sha3-224", "sha3-256", "sha3-384",
            "sha3-512", "sha384", "sha512", "sha512-224", "sha512-256", "shake128",
            "shake256", "siphash13", "siphash24", "streebog-256", "streebog-512",
            "xxh3", "xxh32", "xxh64",
        ];
        catalog.sort_unstable();
        assert_eq!(seen.as_slice(), catalog.as_slice(), "every hash-page id needs a reference digest");
    }

    /// Google's frozen HighwayHash64 golden file, on the same hasher the page uses.
    ///
    /// `highwayhash_test.cc` `kExpected64`. The key is 0706050403020100,
    /// 0F0E0D0C0B0A0908, 1716151413121110, 1F1E1D1C1B1A1918. An input of length
    /// n is the bytes 0, 1, ..., n-1. The page always passes an all-zero key;
    /// that output is pinned separately against the same C++ `HighwayHash64`.
    #[test]
    fn highwayhash64_matches_googles_golden_key() {
        use highway::HighwayHash;
        let key = highway::Key([
            0x0706_0504_0302_0100,
            0x0F0E_0D0C_0B0A_0908,
            0x1716_1514_1312_1110,
            0x1F1E_1D1C_1B1A_1918,
        ]);
        let expected: &[(usize, u64)] = &[
            (0, 0x907A_56DE_22C2_6E53),
            (1, 0x7EAB_43AA_C7CD_DD78),
            (3, 0x5C6B_EFAB_8A46_3D80),
            (7, 0x4D02_AE17_38F5_9482),
        ];
        for (size, digest) in expected {
            let mut bytes = [0u8; 8];
            for index in 0..*size {
                bytes[index] = index as u8;
            }
            let mut hasher = highway::HighwayHasher::new(key);
            hasher.append(&bytes[..*size]);
            assert_eq!(hasher.finalize64(), *digest, "size {size}");
        }
    }

    /// Empty input for every id the hash page offers, and a rejected name.
    ///
    /// A zero-length file must not panic, and a hasher that receives no bytes
    /// must match the one-shot call. MD5, SHA-1, SHA-2, SHA-3, SHAKE (first 32
    /// bytes), BLAKE2 and RIPEMD-160 come from Python hashlib. Keccak comes
    /// from OpenSSL `dgst -keccak-*` of an empty stdin (not SHA-3). CRC-32 and
    /// Adler-32 come from zlib. FNV-1a 64 of no bytes is the FNV offset basis.
    /// Streebog and xxHash reuse the published empty digests above. MetroHash64
    /// and HighwayHash64 empty digests come from the same upstream C++ runs as
    /// the non-empty pins. BLAKE3, the other RIPEMD widths, SeaHash, SipHash,
    /// and FxHash lock only the digest width here.
    #[test]
    fn empty_input_hashes_and_unknown_algorithm_is_rejected() {
        let cases: &[(&str, usize, Option<&str>)] = &[
            ("md5", 32, Some("d41d8cd98f00b204e9800998ecf8427e")),
            ("sha1", 40, Some("da39a3ee5e6b4b0d3255bfef95601890afd80709")),
            ("sha224", 56, Some("d14a028c2a3a2bc9476102bb288234c415a2b01f828ea62ac5b3e42f")),
            ("sha256", 64, Some("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")),
            ("sha384", 96, Some("38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b")),
            ("sha512", 128, Some("cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e")),
            ("sha512-224", 56, Some("6ed0dd02806fa89e25de060c19d3ac86cabb87d6a0ddd05c333b84f4")),
            ("sha512-256", 64, Some("c672b8d1ef56ed28ab87c3622c5114069bdd3ad7b8f9737498d0c01ecef0967a")),
            ("sha3-224", 56, Some("6b4e03423667dbb73b6e15454f0eb1abd4597f9a1b078e3f5b5a6bc7")),
            ("sha3-256", 64, Some("a7ffc6f8bf1ed76651c14756a061d662f580ff4de43b49fa82d80a4b80f8434a")),
            ("sha3-384", 96, Some("0c63a75b845e4f7d01107d852e4c2485c51a50aaaa94fc61995e71bbee983a2ac3713831264adb47fb6bd1e058d5f004")),
            ("sha3-512", 128, Some("a69f73cca23a9ac5c8b567dc185a756e97c982164fe25859e0d1dcc1475c80a615b2123af1f5f94c11e3e9402c3ac558f500199d95b6d3e301758586281dcd26")),
            // OpenSSL `dgst -keccak-*` of empty stdin. Not SHA-3.
            ("keccak-224", 56, Some("f71837502ba8e10837bdd8d365adb85591895602fc552b48b7390abd")),
            ("keccak-256", 64, Some("c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470")),
            ("keccak-384", 96, Some("2c23146a63a29acf99e73b88f8c24eaa7dc60aa771780ccc006afbfa8fe2479b2dd2b21362337441ac12b515911957ff")),
            ("keccak-512", 128, Some("0eab42de4c3ceb9235fc91acffe746b29c29a8c366b7c60e4e67c466f36a4304c00fa9caf9d87976ba469bcbe06713b435f091ef2769fb160cdab33d3670680e")),
            ("shake128", 64, Some("7f9c2ba4e88f827d616045507605853ed73b8093f6efbc88eb1a6eacfa66ef26")),
            ("shake256", 64, Some("46b9dd2b0ba88d13233b3feb743eeb243fcd52ea62b81b82b50c27646ed5762f")),
            ("blake2s", 64, Some("69217a3079908094e11121d042354a7c1f55b6482ca1a51e1b250dfd1ed0eef9")),
            ("blake2b", 128, Some("786a02f742015903c6c6fd852552d272912f4740e15847618a86e217f71f5419d25e1031afee585313896444934eb04b903a685b1448b755d56f701afe9be2ce")),
            ("blake3", 64, None),
            ("ripemd160", 40, Some("9c1185a5c5e9fc54612808977ee8f548b2258d31")),
            ("ripemd128", 32, None),
            ("ripemd256", 64, None),
            ("ripemd320", 80, None),
            ("streebog-256", 64, Some("3f539a213e97c802cc229d474c6aa32a825a360b2a933a949fd925208d9ce1bb")),
            ("streebog-512", 128, Some("8e945da209aa869f0455928529bcae4679e9873ab707b55315f56ceb98bef0a7362f715528356ee83cda5f2aac4c6ad2ba3a715c1bcd81cb8e9f90bf4c1c1a8a")),
            ("xxh32", 8, Some("02cc5d05")),
            ("xxh64", 16, Some("ef46db3751d8e999")),
            ("xxh3", 16, Some("2d06800538d394c2")),
            ("crc32", 8, Some("00000000")),
            ("adler32", 8, Some("00000001")),
            ("fnv", 16, Some("cbf29ce484222325")),
            ("siphash13", 16, None),
            ("siphash24", 16, None),
            ("seahash", 16, None),
            ("fxhash", 16, None),
            // Google HighwayHash64, key all zeros, big-endian. MetroHash64 seed 0, little-endian.
            ("highwayhash64", 16, Some("7035da75b9d54469")),
            ("metrohash64", 16, Some("7d961e0708b05f70")),
        ];

        let mut seen = Vec::new();
        for (id, width, expected) in cases {
            let one_shot = hash_bytes(id, b"").unwrap();
            assert_eq!(one_shot.len(), *width, "{id}");
            assert!(
                one_shot.bytes().all(|byte| byte.is_ascii_hexdigit() && !byte.is_ascii_uppercase()),
                "{id} {one_shot}"
            );
            if let Some(digest) = expected {
                assert_eq!(one_shot, *digest, "{id}");
            }
            assert_eq!(Hasher::new(id).unwrap().finalize(), one_shot, "{id} with no updates");
            let mut streaming = Hasher::new(id).unwrap();
            streaming.update(b"");
            streaming.update(&[]);
            assert_eq!(streaming.finalize(), one_shot, "{id} empty chunks");
            seen.push(*id);
        }

        seen.sort_unstable();
        let mut catalog = [
            "adler32", "blake2b", "blake2s", "blake3", "crc32", "fnv", "fxhash",
            "highwayhash64", "keccak-224", "keccak-256", "keccak-384", "keccak-512",
            "md5", "metrohash64", "ripemd128", "ripemd160", "ripemd256", "ripemd320",
            "seahash", "sha1", "sha224", "sha256", "sha3-224", "sha3-256", "sha3-384",
            "sha3-512", "sha384", "sha512", "sha512-224", "sha512-256", "shake128",
            "shake256", "siphash13", "siphash24", "streebog-256", "streebog-512",
            "xxh3", "xxh32", "xxh64",
        ];
        catalog.sort_unstable();
        assert_eq!(seen.as_slice(), catalog.as_slice(), "every hash-page id needs an empty-input digest");

        assert_eq!(hash_bytes("  SHA-256  ", b"").unwrap(), hash_bytes("sha256", b"").unwrap());
        for id in ["not-a-hash", "", "   ", "sha"] {
            assert_eq!(require_algorithm(id).unwrap_err(), "Unknown hash algorithm", "{id}");
        }
    }

    /// Hash worker chunk size versus one-shot, for several file lengths.
    ///
    /// The page hashes a file in 1 MiB slices. Every page id is checked at 0, 1
    /// byte and 1 KiB. SHA-256, CRC-32, Adler-32, BLAKE3 and FxHash are also
    /// checked one byte short of 1 MiB, on that chunk, and one byte past it.
    /// The bytes are `i % 251`. SHA-256, CRC-32 and Adler-32 are Python hashlib
    /// and zlib. FxHash (rustc-hash 1.1.0) finishes a short tail inside each
    /// `write`, so a cut that is not a multiple of the word changes the digest.
    /// 1 MiB is a multiple of 4 and of 8, which is why the worker still matches.
    #[test]
    fn chunked_file_sizes_match_one_shot() {
        const MIB: usize = 1024 * 1024;
        let pattern: Vec<u8> = (0..MIB + 1).map(|i| (i % 251) as u8).collect();
        let sha256 = [
            (0usize, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"),
            (1, "6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d"),
            (1024, "2bce1ba628720664be4b9fdd77aae0678e5f0f3f02fc6ff641ec879094f6a404"),
            (64 * 1024, "4b640d85ab3ba30fd02c9fc9db4a8928f416322ad27022ea58a65aaee68a4df2"),
            (MIB - 1, "8b55c6a2d3444092a316985030e00c1e6f8608eaf912c896dee7c374d440ed11"),
            (MIB, "631b84027d6b9e52b539c4e8373622d23032dfadc64d60af87339c9037e4f769"),
            (MIB + 1, "5769f52bc3eef28afa39c6fc68cadb7d0bd69812ae3a3d71452f519ec3c7aa56"),
        ];
        let crc32 = [
            (0usize, "00000000"),
            (1, "d202ef8d"),
            (1024, "7be4dfd0"),
            (64 * 1024, "7faa50d3"),
            (MIB - 1, "d41a0ef1"),
            (MIB, "ef0e6054"),
            (MIB + 1, "3e8e13cb"),
        ];
        let adler32 = [
            (0usize, "00000001"),
            (1, "00010001"),
            (1024, "64b8eb0a"),
            (64 * 1024, "7332fc3c"),
            (MIB - 1, "a34756ee"),
            (MIB, "fac95782"),
            (MIB + 1, "52ef5817"),
        ];
        let mut catalog = [
            "adler32", "blake2b", "blake2s", "blake3", "crc32", "fnv", "fxhash",
            "highwayhash64", "keccak-224", "keccak-256", "keccak-384", "keccak-512",
            "md5", "metrohash64", "ripemd128", "ripemd160", "ripemd256", "ripemd320",
            "seahash", "sha1", "sha224", "sha256", "sha3-224", "sha3-256", "sha3-384",
            "sha3-512", "sha384", "sha512", "sha512-224", "sha512-256", "shake128",
            "shake256", "siphash13", "siphash24", "streebog-256", "streebog-512",
            "xxh3", "xxh32", "xxh64",
        ];
        catalog.sort_unstable();
        assert_eq!(catalog.len(), 39);

        let expect = |id: &str, size: usize, table: &[(usize, &str)]| {
            let found = table.iter().find(|(n, _)| *n == size).unwrap().1;
            assert_eq!(hash_bytes(id, &pattern[..size]).unwrap(), found, "{id} {size}");
        };
        for &(size, _) in &sha256 {
            expect("sha256", size, &sha256);
            expect("crc32", size, &crc32);
            expect("adler32", size, &adler32);
        }

        let worker_matches = |id: &str, bytes: &[u8]| {
            let one_shot = hash_bytes(id, bytes).unwrap();
            let mut by_worker_chunk = Hasher::new(id).unwrap();
            for chunk in bytes.chunks(MIB) {
                by_worker_chunk.update(chunk);
            }
            assert_eq!(by_worker_chunk.finalize(), one_shot, "{id} 1 MiB chunks of {}", bytes.len());
            one_shot
        };
        let block_matches = |id: &str, bytes: &[u8], one_shot: &str| {
            let mut by_block = Hasher::new(id).unwrap();
            let mut pos = 0usize;
            for cut in [1usize, 3, 4, 7, 8, 63, 64, 127, 128] {
                if cut > pos && cut < bytes.len() {
                    by_block.update(&bytes[pos..cut]);
                    pos = cut;
                }
            }
            if pos < bytes.len() {
                by_block.update(&bytes[pos..]);
            }
            assert_eq!(by_block.finalize(), one_shot, "{id} block split of {}", bytes.len());
        };

        for &size in &[0usize, 1, 1024] {
            let bytes = &pattern[..size];
            for id in catalog {
                let one_shot = worker_matches(id, bytes);
                if id == "fxhash" {
                    continue;
                }
                block_matches(id, bytes, &one_shot);
            }
        }
        for &size in &[64 * 1024, MIB - 1, MIB, MIB + 1] {
            let bytes = &pattern[..size];
            for id in ["sha256", "crc32", "adler32", "blake3", "fxhash"] {
                let one_shot = worker_matches(id, bytes);
                if id == "fxhash" {
                    continue;
                }
                block_matches(id, bytes, &one_shot);
            }
        }
        let fx_sample = &pattern[..1024];
        let fx_one = hash_bytes("fxhash", fx_sample).unwrap();
        let mut aligned = Hasher::new("fxhash").unwrap();
        aligned.update(&fx_sample[..8]);
        aligned.update(&fx_sample[8..]);
        assert_eq!(aligned.finalize(), fx_one, "fxhash 8-byte cut");
        let mut odd = Hasher::new("fxhash").unwrap();
        odd.update(&fx_sample[..1]);
        odd.update(&fx_sample[1..]);
        assert_ne!(odd.finalize(), fx_one, "fxhash 1-byte cut");
    }
}
