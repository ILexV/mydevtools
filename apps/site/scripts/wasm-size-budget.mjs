/**
 * Ceilings for the twelve site WASM payloads and for the cold hash fetch.
 *
 * Each byte ceiling is 1.5× the release `_bg.wasm` measured on 2026-11-29,
 * rounded up to 64 KiB. Measured bytes that day: password 66690, ipcalc 82442,
 * text_tools 130577, encoding 208290, structured_data 216580, hash 218312,
 * pdf 829059, regex_tool 1362618, image_tools 1678342, compression 1833095
 * (remeasured 2026-12-10 after bzip2 decode; 1.5× still rounds to 2752512),
 * cryptography 2423379, qrcode 2556964. Hash matched the 2026-10-17 loopback
 * Content-Length of 218312. The time ceiling is wall-clock for the empty
 * SHA-256 operation in the processing-core harness on loopback, about ten
 * times the 52.3 ms Chrome observation. It is not an internet download budget
 * and not a separate compile profile.
 */
export const COLD_HASH_LOOPBACK_MS = 500;

export const WASM_MODULE_BYTES = {
  password: 131072,
  ipcalc: 131072,
  text_tools: 196608,
  encoding: 327680,
  structured_data: 327680,
  hash: 327680,
  pdf: 1245184,
  regex_tool: 2097152,
  image_tools: 2555904,
  compression: 2752512,
  cryptography: 3670016,
  qrcode: 3866624,
};
