/**
 * Cryptography WASM client (main thread). One-shot HMAC/JWT/OpenSSH/X.509
 * operations — no file chunking, so no worker. Caches the module init
 * promise; normalizes thrown values into typed `WasmError`.
 */
import init, * as crypto from "@/generated/wasm/cryptography/cryptography.js";
import { WasmError } from "@/scripts/wasm/worker-protocol";

let ready: Promise<void> | null = null;
function ensureReady(): Promise<void> {
  if (!ready) {
    ready = init().then(() => undefined).catch((error) => {
      throw new WasmError("init-failed", error instanceof Error ? error.message : String(error));
    });
  }
  return ready;
}

function wrap<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    throw new WasmError("unknown", message);
  }
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const cleaned = hex.replace(/[\s:-]/g, "");
  if (cleaned.length % 2 !== 0 || /[^0-9a-fA-F]/.test(cleaned)) {
    throw new WasmError("unknown", "Invalid hex input");
  }
  const out = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export type HmacAlgorithm = "sha256" | "sha512";
export type HmacKeyFormat = "text" | "hex";
export type HmacOutputFormat = "hex" | "base64";

/** HMAC over a text message. Key may be raw text or hex. */
export async function hmacCompute(
  algorithm: HmacAlgorithm,
  key: string,
  message: string,
  keyFormat: HmacKeyFormat,
  outputFormat: HmacOutputFormat,
): Promise<string> {
  await ensureReady();
  return wrap(() => {
    const keyBytes = keyFormat === "hex" ? hexToBytes(key) : textEncoder.encode(key);
    const digest =
      algorithm === "sha512"
        ? crypto.hmac_sha512(keyBytes, textEncoder.encode(message))
        : crypto.hmac_sha256(keyBytes, textEncoder.encode(message));
    return outputFormat === "base64" ? btoa(String.fromCharCode(...digest)) : bytesToHex(digest);
  });
}

/** Argon2id v1.3. The tag is always 32 bytes. Salt shorter than 8 bytes is rejected. */
export async function argon2id(
  password: Uint8Array,
  salt: Uint8Array,
  memKib: number,
  iterations: number,
  parallelism: number,
): Promise<Uint8Array> {
  await ensureReady();
  return wrap(() => crypto.kdf_argon2id(password, salt, memKib, iterations, parallelism));
}

/** First 32 bytes of PBKDF2-HMAC-SHA512. A longer tag is checked with Web Crypto instead. */
export async function pbkdf2Sha512(password: Uint8Array, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  await ensureReady();
  return wrap(() => crypto.kdf_pbkdf2_sha512(password, salt, iterations));
}

/** Decoded JWT as pretty JSON { header, payload, signature, ... } (WASM-defined shape). */
export async function jwtDecode(token: string): Promise<string> {
  await ensureReady();
  return wrap(() => crypto.jwt_decode(token));
}

export async function jwtVerify(token: string, secret: string, alg: string): Promise<boolean> {
  await ensureReady();
  return wrap(() => crypto.jwt_verify(token, secret, alg));
}

export async function jwtSign(
  headerJson: string,
  payloadJson: string,
  secret: string,
  alg: string,
): Promise<string> {
  await ensureReady();
  return wrap(() => crypto.jwt_sign(headerJson, payloadJson, secret, alg));
}

/**
 * HMAC signature (base64url) over a prepared JWS signing input
 * `base64url(header).base64url(payload)` — used by the JWT encoder, which
 * builds the segments itself to keep claim order and extra header fields.
 */
export async function jwtSignInput(signingInput: string, secret: string, alg: string): Promise<string> {
  await ensureReady();
  return wrap(() => crypto.jwt_sign_input(signingInput, secret, alg));
}

/* ── OpenSSH ─────────────────────────────────────────────────────────────── */

export type SshKeyType = "ed25519" | "ecdsa-p256" | "ecdsa-p384" | "rsa";

export interface SshKeyPair {
  privateKey: string;
  publicKey: string;
}

/** Generate an OpenSSH key pair (new-format private key + public key line). */
export async function sshGenerate(
  keyType: SshKeyType,
  comment: string,
  passphrase: string,
): Promise<SshKeyPair> {
  await ensureReady();
  return wrap(() => {
    const c = comment || null;
    const p = passphrase || null;
    switch (keyType) {
      case "ed25519": {
        const priv = crypto.openssh_ed25519_private_key(crypto.ed25519_generate_keypair().slice(0, 32), c, p, null);
        const pub = crypto.openssh_private_key_to_public_key_line(priv, p, c);
        return { privateKey: priv, publicKey: pub };
      }
      case "ecdsa-p256": {
        const priv = crypto.openssh_ecdsa_p256_private_key(crypto.ecdsa_p256_generate_keypair().slice(0, 32), c, p, null);
        const pub = crypto.openssh_private_key_to_public_key_line(priv, p, c);
        return { privateKey: priv, publicKey: pub };
      }
      case "ecdsa-p384": {
        const priv = crypto.openssh_ecdsa_p384_private_key(crypto.ecdsa_p384_generate_keypair().slice(0, 48), c, p, null);
        const pub = crypto.openssh_private_key_to_public_key_line(priv, p, c);
        return { privateKey: priv, publicKey: pub };
      }
      case "rsa": {
        const priv = crypto.openssh_rsa_private_key_from_pkcs8(crypto.rsa_generate_private_key_pkcs8(3072), c, p, null);
        const pub = crypto.openssh_private_key_to_public_key_line(priv, p, c);
        return { privateKey: priv, publicKey: pub };
      }
    }
  });
}

export interface SshPublicKeyInfo {
  algorithm: string;
  comment: string;
  warnings: string[];
}

/** Inspect a public key line. */
export async function sshPublicKeyInfo(line: string): Promise<SshPublicKeyInfo> {
  await ensureReady();
  return wrap(() => {
    const algNum = crypto.openssh_public_key_algorithm(line);
    const warnings = crypto.openssh_public_key_warnings(line);
    const comment = line.trim().split(/\s+/).slice(2).join(" ");
    const algorithms: Record<number, string> = { 1: "ssh-ed25519", 2: "ecdsa-sha2-nistp256", 3: "ecdsa-sha2-nistp384", 4: "ssh-rsa" };
    return { algorithm: algorithms[algNum] ?? `unknown(${algNum})`, comment, warnings };
  });
}

/** PKCS#8 PEM export of an OpenSSH private key. */
export async function sshToPkcs8Pem(pem: string, passphrase: string): Promise<string> {
  await ensureReady();
  return wrap(() => crypto.openssh_private_key_to_pkcs8_pem(pem, passphrase || null));
}

/* ── X.509 ───────────────────────────────────────────────────────────────── */

/** Parse a PEM/DER certificate → pretty JSON summary (WASM-defined shape). */
export async function x509Parse(input: string): Promise<string> {
  await ensureReady();
  return wrap(() => {
    const trimmed = input.trim();
    if (trimmed.startsWith("-----BEGIN")) return crypto.x509_parse_pem(trimmed);
    return crypto.x509_parse_der(hexToBytes(trimmed));
  });
}

/**
 * Parse a PKCS#10 certificate signing request (PEM with a `CERTIFICATE
 * REQUEST` label, or hex DER) → JSON summary: subject, publicKey,
 * signatureAlgorithmOid, signatureValid (true/false/null = unsupported),
 * subjectAltNames, keyUsage, extendedKeyUsage, basicConstraints.
 */
export async function x509ParseCsr(input: string): Promise<string> {
  await ensureReady();
  return wrap(() => {
    const trimmed = input.trim();
    if (trimmed.startsWith("-----BEGIN")) return crypto.x509_parse_csr_pem(trimmed);
    return crypto.x509_parse_csr_der(hexToBytes(trimmed));
  });
}

export async function x509Warnings(pem: string): Promise<string[]> {
  await ensureReady();
  return wrap(() => crypto.x509_warnings_pem(pem, BigInt(Math.floor(Date.now() / 1000))));
}

/**
 * Chain report for a PEM bundle (fullchain / CA bundle): per certificate its
 * issuer inside the bundle and the link signature status ("valid" | "invalid"
 * | "unsupported" | "issuerMissing"), plus `ordered` / `endsInRoot`. JSON
 * shape: `chain_report` in wasm/cryptography/src/x509.rs.
 */
export async function x509ChainReport(bundle: string): Promise<string> {
  await ensureReady();
  return wrap(() => crypto.x509_chain_report_pem(bundle, BigInt(Math.floor(Date.now() / 1000))));
}

export interface X509GenerateResult {
  privateKey: string;
  certificate: string;
}

/** Self-signed certificate + private key (PEM). algorithm: 1=ed25519, 2=ecdsa-p256, 3=ecdsa-p384 (wasm/cryptography/src/x509.rs). */
export async function x509SelfSigned(
  algorithm: number,
  subjectCn: string,
  sanDns: string[],
  sanIp: string[],
): Promise<X509GenerateResult> {
  await ensureReady();
  return wrap(() => {
    const [privateKey, certificate] = crypto.x509_self_signed_pem(algorithm, subjectCn || null, sanDns, sanIp);
    return { privateKey, certificate };
  });
}

export interface X509CsrResult {
  privateKey: string;
  csr: string;
}

/** CSR + private key (PEM). */
export async function x509Csr(
  algorithm: number,
  subjectCn: string,
  sanDns: string[],
  sanIp: string[],
): Promise<X509CsrResult> {
  await ensureReady();
  return wrap(() => {
    const [privateKey, csr] = crypto.x509_csr_pem(algorithm, subjectCn || null, sanDns, sanIp);
    return { privateKey, csr };
  });
}

/** X.509 key algorithms (wasm/cryptography/src/x509.rs constants). */
export const X509_ALG = { ed25519: 1, ecdsaP256: 2, ecdsaP384: 3 } as const;

/**
 * Self-signed certificate with a full subject DN (`CN=…,O=…,C=…` or a bare
 * CN) valid for `[now, now + validityDays]`. Rejects 0 / > 36500 days and
 * malformed DNs (messages start with "invalid validity" / "invalid subject")
 * and bad SAN entries ("invalid san: <entry>"). Empty SAN lists add no extension.
 */
export async function x509SelfSignedEx(
  algorithm: number,
  subject: string,
  validityDays: number,
  sanDns: string[] = [],
  sanIp: string[] = [],
  sanEmail: string[] = [],
): Promise<X509GenerateResult> {
  await ensureReady();
  return wrap(() => {
    const now = BigInt(Math.floor(Date.now() / 1000));
    const [certificate, privateKey] = crypto.x509_self_signed_pem_ex(algorithm, subject, validityDays, now, sanDns, sanIp, sanEmail);
    return { privateKey, certificate };
  });
}

/** CSR with a full subject DN + private key (PEM); SANs go into the extensionRequest attribute. */
export async function x509CsrEx(
  algorithm: number,
  subject: string,
  sanDns: string[] = [],
  sanIp: string[] = [],
  sanEmail: string[] = [],
): Promise<X509CsrResult> {
  await ensureReady();
  return wrap(() => {
    const [csr, privateKey] = crypto.x509_csr_pem_ex(algorithm, subject, sanDns, sanIp, sanEmail);
    return { privateKey, csr };
  });
}

export { bytesToHex, hexToBytes, textEncoder, textDecoder };
