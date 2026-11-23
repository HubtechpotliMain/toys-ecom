/**
 * Health and metrics probes are exempt from rate limiting so orchestrators
 * never trip the ceiling.
 *
 * The guards used to test `path.includes('/health')`, which also matched any
 * route whose path merely contained that text (a product slug such as
 * `/v1/products/health-kit`, or a path parameter a client controls), and so
 * exempted those requests from every rate limit. Only the probe routes
 * themselves are exempt now.
 */
const PROBE_PATH = /^(?:\/v1)?\/(?:health|ops\/health|ops\/metrics)(?:\/|$)/;

export function isProbePath(path: string): boolean {
  return PROBE_PATH.test(path);
}
