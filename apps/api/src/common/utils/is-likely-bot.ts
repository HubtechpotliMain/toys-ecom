/**
 * True for user agents that are plainly automated. Used only to keep
 * analytics counters honest; it is not a security control and must never
 * gate access to anything.
 */
const BOT_PATTERN =
  /bot\b|bot\/|crawl|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegram|preview|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|curl\/|wget\/|python-requests|node-fetch|axios\/|okhttp|go-http-client|java\//i;

export function isLikelyBot(userAgent: string | null | undefined): boolean {
  // A browser always sends a user agent; a request without one is a script.
  if (!userAgent || !userAgent.trim()) return true;
  return BOT_PATTERN.test(userAgent);
}
