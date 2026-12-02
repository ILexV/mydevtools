use wasm_bindgen::prelude::*;

use argon2::{Argon2, Params, Version};
use pbkdf2::pbkdf2_hmac;
use sha2::Sha512;

/// Derives a 32-byte key using Argon2id.
///
/// Params are intentionally explicit for UI control.
#[wasm_bindgen]
pub fn kdf_argon2id(
    password: &[u8],
    salt: &[u8],
    mem_kib: u32,
    iterations: u32,
    parallelism: u32,
) -> Result<Vec<u8>, JsValue> {
    if salt.len() < 8 {
        return Err(JsValue::from_str("salt must be at least 8 bytes"));
    }

    let params = Params::new(mem_kib, iterations, parallelism, Some(32))
        .map_err(|_| JsValue::from_str("invalid params"))?;
    let argon2 = Argon2::new(argon2::Algorithm::Argon2id, Version::V0x13, params);

    let mut out = [0u8; 32];
    argon2
        .hash_password_into(password, salt, &mut out)
        .map_err(|_| JsValue::from_str("argon2 failed"))?;
    Ok(out.to_vec())
}

/// Derives a 32-byte key using PBKDF2-HMAC-SHA512.
///
/// The result is the first 32 bytes of the derived key. A longer output, such
/// as the 64-byte SHA-512 test vectors, is not returned.
#[wasm_bindgen]
pub fn kdf_pbkdf2_sha512(password: &[u8], salt: &[u8], iterations: u32) -> Result<Vec<u8>, JsValue> {
    if iterations == 0 {
        return Err(JsValue::from_str("iterations must be > 0"));
    }

    let mut out = [0u8; 32];
    pbkdf2_hmac::<Sha512>(password, salt, iterations, &mut out);
    Ok(out.to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;
    use argon2::{Argon2, Params, Version};

    fn hex_to_bytes(input: &str) -> Vec<u8> {
        let mut out = Vec::with_capacity(input.len() / 2);
        let mut chars = input.as_bytes().chunks_exact(2);
        while let Some(pair) = chars.next() {
            let byte = u8::from_str_radix(std::str::from_utf8(pair).unwrap(), 16).unwrap();
            out.push(byte);
        }
        out
    }

    #[test]
    fn argon2id_kdf_length() {
        let password = b"password";
        let salt = b"saltsalt";
        let key = kdf_argon2id(password, salt, 64 * 1024, 3, 1).expect("kdf");
        assert_eq!(key.len(), 32);
    }

    #[test]
    fn pbkdf2_kdf_length() {
        let password = b"password";
        let salt = b"salt";
        let key = kdf_pbkdf2_sha512(password, salt, 10_000).expect("kdf");
        assert_eq!(key.len(), 32);
    }

    #[test]
    fn pbkdf2_sha512_test_vector() {
        let password = b"password";
        let salt = b"salt";
        let expected = hex_to_bytes("867f70cf1ade02cff3752599a3a53dc4af34c7a669815ae5d513554e1c8cf252");

        let key = kdf_pbkdf2_sha512(password, salt, 1).expect("kdf");
        assert_eq!(key, expected);
    }

    /// First 32 bytes of the PBKDF2-HMAC-SHA512 vectors for password
    /// "password", salt "salt", and dkLen 64. OpenSSL 3.5.5 `kdf PBKDF2`
    /// with digest SHA512 emits the same 64 bytes. This function returns
    /// only the leading 32.
    #[test]
    fn pbkdf2_sha512_matches_openssl() {
        let cases = [
            (1u32, "867f70cf1ade02cff3752599a3a53dc4af34c7a669815ae5d513554e1c8cf252"),
            (2, "e1d9c16aa681708a45f5c7c4e215ceb66e011a2e9f0040713f18aefdb866d53c"),
            (4096, "d197b1b33db0143e018b12f3d1d1479e6cdebdcc97c5c0f87f6902e072f457b5"),
        ];
        for (iterations, expected) in cases {
            let key = kdf_pbkdf2_sha512(b"password", b"salt", iterations).expect("kdf");
            assert_eq!(key, hex_to_bytes(expected), "c={iterations}");
        }
    }

    #[test]
    fn argon2id_matches_reference() {
        let password = b"password";
        let salt = b"somesalt";
        let mem_kib = 32 * 1024;
        let iterations = 2;
        let parallelism = 1;

        let params = Params::new(mem_kib, iterations, parallelism, Some(32)).expect("params");
        let argon2 = Argon2::new(argon2::Algorithm::Argon2id, Version::V0x13, params);
        let mut expected = [0u8; 32];
        argon2
            .hash_password_into(password, salt, &mut expected)
            .expect("argon2");

        let key = kdf_argon2id(password, salt, mem_kib, iterations, parallelism).expect("kdf");
        assert_eq!(key, expected);
    }

    /// Argon2id v1.3 tags from the PHC reference suite. OpenSSL 3.5.5
    /// `kdf ARGON2ID` emits the same bytes. Password `password`, salt
    /// `somesalt`, 256 KiB, 2 passes, 32-byte tag, one lane and two lanes.
    /// RFC 9106 section 5.3 also sets an 8-byte secret and 12-byte associated
    /// data. This function has neither field. OpenSSL matches that RFC tag
    /// only when secret and associated data are set.
    #[test]
    fn argon2id_matches_phc_reference() {
        let password = b"password";
        let salt = b"somesalt";
        let cases = [
            (
                1u32,
                "9dfeb910e80bad0311fee20f9c0e2b12c17987b4cac90c2ef54d5b3021c68bfe",
            ),
            (
                2,
                "6d093c501fd5999645e0ea3bf620d7b8be7fd2db59c20d9fff9539da2bf57037",
            ),
        ];
        for (lanes, expected_hex) in cases {
            let key = kdf_argon2id(password, salt, 256, 2, lanes).expect("kdf");
            assert_eq!(key, hex_to_bytes(expected_hex));
        }
    }

    #[cfg(target_arch = "wasm32")]
    #[test]
    fn argon2id_rejects_short_salt() {
        let password = b"password";
        let salt = b"short";
        assert!(kdf_argon2id(password, salt, 64 * 1024, 3, 1).is_err());
    }

    #[cfg(target_arch = "wasm32")]
    #[test]
    fn pbkdf2_rejects_zero_iterations() {
        let password = b"password";
        let salt = b"salt";
        assert!(kdf_pbkdf2_sha512(password, salt, 0).is_err());
    }
}
