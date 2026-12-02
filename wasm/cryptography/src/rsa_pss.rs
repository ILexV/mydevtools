use wasm_bindgen::prelude::*;

use getrandom::getrandom;
use rand_core::{CryptoRng, Error as RandError, RngCore};
use rsa::{
    pkcs8::{DecodePrivateKey, DecodePublicKey, EncodePrivateKey, EncodePublicKey},
    Pss, RsaPrivateKey, RsaPublicKey,
};
use sha2::Sha256;

pub(crate) struct WasmRng;

impl RngCore for WasmRng {
    fn next_u32(&mut self) -> u32 {
        let mut bytes = [0u8; 4];
        let _ = getrandom(&mut bytes);
        u32::from_le_bytes(bytes)
    }

    fn next_u64(&mut self) -> u64 {
        let mut bytes = [0u8; 8];
        let _ = getrandom(&mut bytes);
        u64::from_le_bytes(bytes)
    }

    fn fill_bytes(&mut self, dest: &mut [u8]) {
        let _ = getrandom(dest);
    }

    fn try_fill_bytes(&mut self, dest: &mut [u8]) -> Result<(), RandError> {
        getrandom(dest).map_err(|_| RandError::new("getrandom failed"))
    }
}

impl CryptoRng for WasmRng {}

/// Signs an already computed SHA-256 digest with RSA-PSS.
///
/// `message` is that digest, not the raw text: the `rsa` crate does not hash
/// it. `salt_len` of 0 selects the digest length (32 bytes), the same padding
/// as an explicit 32. A zero-length salt cannot be requested through 0.
/// private_key_der: PKCS#8 DER.
#[wasm_bindgen]
pub fn rsa_pss_sign_pkcs8(private_key_der: &[u8], message: &[u8], salt_len: u16) -> Result<Vec<u8>, JsValue> {
    let private_key = RsaPrivateKey::from_pkcs8_der(private_key_der)
        .map_err(|_| JsValue::from_str("invalid private key"))?;

    let padding = if salt_len == 0 {
        Pss::new::<Sha256>()
    } else {
        Pss::new_with_salt::<Sha256>(salt_len as usize)
    };

    let mut rng = WasmRng;
    private_key
        .sign_with_rng(&mut rng, padding, message)
        .map_err(|_| JsValue::from_str("sign failed"))
}

/// Verifies an RSA-PSS signature over an already computed SHA-256 digest.
///
/// `message` is that digest, not the raw text. `salt_len` of 0 selects the
/// digest length (32 bytes). public_key_der: SubjectPublicKeyInfo (SPKI) DER.
#[wasm_bindgen]
pub fn rsa_pss_verify_spki(public_key_der: &[u8], message: &[u8], signature: &[u8], salt_len: u16) -> Result<bool, JsValue> {
    let public_key = RsaPublicKey::from_public_key_der(public_key_der)
        .map_err(|_| JsValue::from_str("invalid public key"))?;

    let padding = if salt_len == 0 {
        Pss::new::<Sha256>()
    } else {
        Pss::new_with_salt::<Sha256>(salt_len as usize)
    };

    Ok(public_key.verify(padding, message, signature).is_ok())
}

/// Generates an RSA private key (PKCS#8 DER). Recommended bits: 3072 or 4096.
#[wasm_bindgen]
pub fn rsa_generate_private_key_pkcs8(bits: u32) -> Result<Vec<u8>, JsValue> {
    if bits < 2048 {
        return Err(JsValue::from_str("bits must be >= 2048"));
    }

    let mut rng = WasmRng;
    let private_key = RsaPrivateKey::new(&mut rng, bits as usize)
        .map_err(|_| JsValue::from_str("key generation failed"))?;
    private_key
        .to_pkcs8_der()
        .map(|der| der.as_bytes().to_vec())
        .map_err(|_| JsValue::from_str("encode failed"))
}

/// Derives RSA public key (SPKI DER) from a PKCS#8 private key.
#[wasm_bindgen]
pub fn rsa_public_key_from_private_pkcs8(private_key_der: &[u8]) -> Result<Vec<u8>, JsValue> {
    let private_key = RsaPrivateKey::from_pkcs8_der(private_key_der)
        .map_err(|_| JsValue::from_str("invalid private key"))?;
    let public_key = RsaPublicKey::from(&private_key);
    public_key
        .to_public_key_der()
        .map(|der| der.as_bytes().to_vec())
        .map_err(|_| JsValue::from_str("encode failed"))
}

/// Parses RSA public key (SPKI DER) to validate it is well-formed.
#[wasm_bindgen]
pub fn rsa_validate_public_key_spki(public_key_der: &[u8]) -> Result<bool, JsValue> {
    let _ = RsaPublicKey::from_public_key_der(public_key_der)
        .map_err(|_| JsValue::from_str("invalid public key"))?;
    Ok(true)
}

#[cfg(all(test, target_arch = "wasm32"))]
mod tests {
    use super::*;

    #[test]
    fn rsa_pss_sign_verify_roundtrip() {
        let private_key = rsa_generate_private_key_pkcs8(2048).expect("key");
        let public_key = rsa_public_key_from_private_pkcs8(&private_key).expect("spki");
        let message = b"hello";

        let signature = rsa_pss_sign_pkcs8(&private_key, message, 32).expect("sign");
        let ok = rsa_pss_verify_spki(&public_key, message, &signature, 32).expect("verify");
        assert!(ok);

        let ok = rsa_validate_public_key_spki(&public_key).expect("validate");
        assert!(ok);
    }

    #[test]
    fn rsa_pss_verify_fails_on_modified_signature() {
        let private_key = rsa_generate_private_key_pkcs8(2048).expect("key");
        let public_key = rsa_public_key_from_private_pkcs8(&private_key).expect("spki");
        let message = b"hello";

        let mut signature = rsa_pss_sign_pkcs8(&private_key, message, 0).expect("sign");
        signature[0] ^= 0xFF;

        let ok = rsa_pss_verify_spki(&public_key, message, &signature, 0).expect("verify");
        assert!(!ok);
    }
}

#[cfg(test)]
mod openssl_oracle {
    use super::*;

    fn fixture(name: &str) -> Vec<u8> {
        let path = format!("{}/tests/fixtures/rsa-pss/{name}", env!("CARGO_MANIFEST_DIR"));
        std::fs::read(&path).unwrap_or_else(|err| panic!("{path}: {err}"))
    }

    /// OpenSSL 3.5.5 `dgst -sha256` RSA-PSS of the text "sample".
    /// MGF1 is SHA-256. Salt length 32 matches `salt_len` 32 and `salt_len` 0,
    /// because 0 means the digest length. The raw text is not a digest, so it
    /// does not verify. An OpenSSL signature with a zero-length salt does not
    /// verify at either argument: this API cannot ask for an empty salt.
    /// OpenSSL accepts our signature of that digest, at either `salt_len`, as a
    /// signature of the text with salt length 32, and rejects it at salt length 0.
    #[test]
    fn rsa_pss_digest_matches_openssl() {
        let pkcs8 = fixture("key.pkcs8.der");
        let spki = fixture("key.spki.der");
        let sig32 = fixture("sample-sha256-salt32.sig");
        let sig0 = fixture("sample-sha256-salt0.sig");
        let digest = hex::decode("af2bdbe1aa9b6ec1e2ade1d694f41fc71a831d0268e9891562113d8a62add1bf").unwrap();
        assert_eq!(rsa_public_key_from_private_pkcs8(&pkcs8).unwrap(), spki);

        for salt in [32u16, 0] {
            assert!(rsa_pss_verify_spki(&spki, &digest, &sig32, salt).unwrap(), "salt {salt}");
            assert!(!rsa_pss_verify_spki(&spki, b"sample", &sig32, salt).unwrap(), "raw {salt}");
            assert!(!rsa_pss_verify_spki(&spki, &digest, &sig0, salt).unwrap(), "empty salt {salt}");
        }

        for salt in [32u16, 0] {
            let ours = rsa_pss_sign_pkcs8(&pkcs8, &digest, salt).unwrap();
            let other = if salt == 0 { 32 } else { 0 };
            assert!(rsa_pss_verify_spki(&spki, &digest, &ours, salt).unwrap());
            assert!(rsa_pss_verify_spki(&spki, &digest, &ours, other).unwrap());
        }
    }
}
