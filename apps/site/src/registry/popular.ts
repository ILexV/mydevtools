/** Editorial picks, not usage statistics. The palette shows five, grids show six. */
export const POPULAR_SLUGS = [
  "hash-calculator",
  "base64-encoder",
  "json-beautifier",
  "password-generator",
  "qr-code-generator",
] as const;

export const POPULAR_GRID = [...POPULAR_SLUGS, "uuid-generator"] as const;
