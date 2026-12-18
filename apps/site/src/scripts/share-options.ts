/**
 * Build-time allowlist. Each page ships only its own space-separated control keys
 * (data-* attributes or radio names). A + requests a change event to sync other
 * UI; ordinary controls are read directly by their tools on the next operation.
 * Order matters for dependent controls, e.g. category populates both unit lists.
 *
 * Only fixed choices, flags and bounded integer settings. Never include fields
 * populated from a document, file, device, request, or security-sensitive policy
 * (password strength, export protection, writable mode, etc.).
 */
export const shareOptions: Readonly<Partial<Record<string, string>>> = {
  "base64-encoder": "b64-charset b64-alphabet b64-padding b64-linewrap b64-output-mode b64-allow-whitespace",
  "base32-encoder": "b32-charset b32-alphabet b32-padding b32-case b32-output-mode b32-allow-whitespace",
  "base58-encoder": "b58-charset b58-alphabet b58-output-mode b58-allow-whitespace",
  "hex-encoder": "hex-charset hex-case hex-output-mode hex-ignore-whitespace hex-allow-separators hex-allow-0x",
  "hex-viewer": "hex-utf8 hex-search-mode",
  "archive-explorer": "archive-create-format+ archive-create-level",
  "compression-benchmark": "bench-sample bench-codec+",
  "url-encoder": "url-mode url-charset",
  "html-entity-encoder": "ent-mode ent-format",
  "json-beautifier": "json-indent json-sort json-compact",
  "json-to-typescript": "jts-export jts-optional jts-use-type",
  "json-explorer": "json-explorer-format json-explorer-ordinary-limit json-explorer-record-limit json-explorer-depth-limit json-explorer-scope json-explorer-case",
  "csv-explorer": "csv-delimiter csv-encoding csv-header csv-filter-operator csv-case-sensitive csv-sort-direction csv-group-order csv-export-format+ csv-export-header csv-export-bom",
  "log-analyzer": "log-preset log-severity",
  "parquet-explorer": "parquet-case-sensitive parquet-group-order parquet-export-format+ parquet-export-header parquet-export-bom",
  "local-data-playground": "local-data-format+ local-data-delimiter local-data-encoding local-data-header local-data-export-format+ local-data-export-delimiter local-data-export-header",
  "sqlite-explorer": "sqlx-export-format",
  "data-format-converter": "converter-input-format converter-delimiter converter-encoding converter-header converter-output-format converter-output-delimiter converter-output-header",
  "xml-beautifier": "xml-indent xml-compact",
  "msgpack-cbor": "msgpack-mode",
  "cron-generator": "crong-date-format+",
  "cron-parser": "cronp-date-format+",
  "text-lines": "lines-trim lines-unique lines-empty lines-case lines-sort lines-ending",
  "text-diff-viewer": "diff-view-mode+",
  "large-file-diff": "diff-mode diff-encoding diff-whitespace diff-context diff-ignore-eol",
  "regex-tester": "rx-flag",
  "hash-calculator": "hash-algo+ hash-export-format",
  "password-generator": "pw-mode",
  "hmac-calculator": "hmac-mode hmac-algorithm totp-algorithm totp-digits totp-period",
  "uuid-generator": "uuid-kind+ uuid-version uuid-format uuid-case uuid-nano uuid-count",
  "lorem-ipsum-generator": "li-format li-classic li-wrap li-count li-type+",
  "unit-converter": "unit-category+ unit-from+ unit-to+",
  "date-converter": "date-input-type date-output-format+",
  "radix-converter": "radix-from radix-to radix-width radix-signed",
  "dns-lookup": "dns-type",
  "markdown-preview": "md-sync-scroll",
  "image-compressor": "imgc-format imgc-quality",
  "image-converter": "imgv-format+ imgv-quality",
  "image-batch": "ib-format ib-quality ib-keep",
  "image-resizer": "imgr-lock-ratio",
  "pdf-compressor": "pdfc-level+",
  "pdf-organizer": "pdfo-mode+",
  "markdown-to-pdf": "md-pdf-paper md-pdf-orientation md-pdf-wrap md-pdf-lines",
  "qr-code-generator": "qrg-style qrg-ec qrg-size",
};
