/**
 * DNS host name length for TCP connect, TLS inspect, WHOIS, and the port scanner.
 * Exactly 253 characters are kept. One more is refused.
 * The count is JavaScript string length, so an emoji counts as two.
 * An empty name is a separate check.
 */
export const HOST_NAME_MAX_CHARS = 253;

/** True when a host name is longer than 253 characters. An empty name is not too long. */
export function hostNameTooLong(host: string): boolean {
  return host.length > HOST_NAME_MAX_CHARS;
}
