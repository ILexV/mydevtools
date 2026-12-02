use wasm_bindgen::prelude::*;

use ed25519_dalek::{
    pkcs8::{DecodePrivateKey, EncodePrivateKey},
    Signature, SigningKey, VerifyingKey,
};
use ed25519_dalek::Signer;
use getrandom::getrandom;

/// Generates a new Ed25519 keypair.
///
/// Returns 64 bytes: [private_key(32) || public_key(32)].
#[wasm_bindgen]
pub fn ed25519_generate_keypair() -> Result<Vec<u8>, JsValue> {
    let mut secret = [0u8; 32];
    getrandom(&mut secret).map_err(|_| JsValue::from_str("getrandom failed"))?;
    let signing_key = SigningKey::from_bytes(&secret);
    let verifying_key = signing_key.verifying_key();

    let mut out = Vec::with_capacity(64);
    out.extend_from_slice(signing_key.to_bytes().as_slice());
    out.extend_from_slice(verifying_key.to_bytes().as_slice());
    Ok(out)
}

/// Derives the Ed25519 public key from a 32-byte private key.
#[wasm_bindgen]
pub fn ed25519_public_key(private_key: &[u8]) -> Result<Vec<u8>, JsValue> {
    let bytes: [u8; 32] = private_key
        .try_into()
        .map_err(|_| JsValue::from_str("private_key must be 32 bytes"))?;
    let signing_key = SigningKey::from_bytes(&bytes);
    Ok(signing_key.verifying_key().to_bytes().to_vec())
}

/// Converts a 32-byte Ed25519 private key to PKCS#8 DER.
#[wasm_bindgen]
pub fn ed25519_private_key_to_pkcs8(private_key: &[u8]) -> Result<Vec<u8>, JsValue> {
    let bytes: [u8; 32] = private_key
        .try_into()
        .map_err(|_| JsValue::from_str("private_key must be 32 bytes"))?;
    let signing_key = SigningKey::from_bytes(&bytes);
    signing_key
        .to_pkcs8_der()
        .map(|der| der.as_bytes().to_vec())
        .map_err(|_| JsValue::from_str("encode failed"))
}

/// Converts PKCS#8 DER to a 32-byte Ed25519 private key.
#[wasm_bindgen]
pub fn ed25519_private_key_from_pkcs8(private_key_der: &[u8]) -> Result<Vec<u8>, JsValue> {
    let signing_key = SigningKey::from_pkcs8_der(private_key_der)
        .map_err(|_| JsValue::from_str("invalid private key"))?;
    Ok(signing_key.to_bytes().to_vec())
}

/// Signs a message using a 32-byte Ed25519 private key.
#[wasm_bindgen]
pub fn ed25519_sign(private_key: &[u8], message: &[u8]) -> Result<Vec<u8>, JsValue> {
    let bytes: [u8; 32] = private_key
        .try_into()
        .map_err(|_| JsValue::from_str("private_key must be 32 bytes"))?;
    let signing_key = SigningKey::from_bytes(&bytes);
    let signature: Signature = signing_key.sign(message);
    Ok(signature.to_bytes().to_vec())
}

/// Verifies a signature using a 32-byte Ed25519 public key.
#[wasm_bindgen]
pub fn ed25519_verify(public_key: &[u8], message: &[u8], signature: &[u8]) -> Result<bool, JsValue> {
    let pk: [u8; 32] = public_key
        .try_into()
        .map_err(|_| JsValue::from_str("public_key must be 32 bytes"))?;
    let sig: [u8; 64] = signature
        .try_into()
        .map_err(|_| JsValue::from_str("signature must be 64 bytes"))?;

    let verifying_key = VerifyingKey::from_bytes(&pk)
        .map_err(|_| JsValue::from_str("invalid public_key"))?;
    let signature = Signature::from_bytes(&sig);

    Ok(verifying_key.verify_strict(message, &signature).is_ok())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ed25519_sign_and_verify() {
        let private_key = [42u8; 32];
        let message = b"hello";
        let signature = ed25519_sign(&private_key, message).expect("sign");
        let public_key = ed25519_public_key(&private_key).expect("public");

        let ok = ed25519_verify(&public_key, message, &signature).expect("verify");
        assert!(ok);
    }

    #[test]
    fn ed25519_verify_fails_on_modified_message() {
        let private_key = [42u8; 32];
        let message = b"hello";
        let signature = ed25519_sign(&private_key, message).expect("sign");
        let public_key = ed25519_public_key(&private_key).expect("public");

        let ok = ed25519_verify(&public_key, b"hell0", &signature).expect("verify");
        assert!(!ok);
    }

    #[cfg(target_arch = "wasm32")]
    #[test]
    fn ed25519_verify_rejects_invalid_signature_length() {
        let public_key = [1u8; 32];
        let message = b"hello";
        let signature = [2u8; 63];
        assert!(ed25519_verify(&public_key, message, &signature).is_err());
    }

    /// RFC 8032 section 7.1 tests 1–3: empty message, one byte 0x72, and af82.
    /// OpenSSL 3.5.5 `pkeyutl -sign -rawin` emits tests 2 and 3 and derives
    /// every public key. It refuses the empty message ("Could not allocate 0
    /// bytes"). libsodium 1.0.18 `crypto_sign_ed25519_detached` signs and
    /// verifies all three. `verify_strict` accepts the published signatures.
    #[test]
    fn ed25519_matches_rfc8032() {
        let vectors = [
            (
                "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60",
                "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a",
                "",
                "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b",
            ),
            (
                "4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb",
                "3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c",
                "72",
                "92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00",
            ),
            (
                "c5aa8df43f9f837bedb7442f31dcb7b166d38535076f094b85ce3a2e0b4458f7",
                "fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025",
                "af82",
                "6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a",
            ),
        ];
        for (secret_hex, public_hex, message_hex, signature_hex) in vectors {
            let secret = hex::decode(secret_hex).unwrap();
            let public_key = hex::decode(public_hex).unwrap();
            let message = hex::decode(message_hex).unwrap();
            let signature = hex::decode(signature_hex).unwrap();
            assert_eq!(ed25519_public_key(&secret).unwrap(), public_key);
            assert_eq!(ed25519_sign(&secret, &message).unwrap(), signature);
            assert!(ed25519_verify(&public_key, &message, &signature).unwrap());
        }
    }
}
