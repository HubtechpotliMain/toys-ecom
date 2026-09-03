/**
 * Coarse browser/OS labels for the "Active sessions" list.
 *
 * This is deliberately NOT device fingerprinting. It reads only the
 * `User-Agent` header the browser already volunteers, buckets it into a
 * handful of well-known names, and stores nothing that could identify the
 * machine beyond what a person needs to recognise their own device
 * ("Chrome · Windows"). Session identity comes from the opaque random token in
 * the HttpOnly cookie — never from these strings — so spoofing the UA changes
 * the label and nothing else.
 */

export interface ParsedClient {
  clientName: string;
  clientOs: string;
  deviceLabel: string;
}

const BROWSERS: [RegExp, string][] = [
  // Order matters: Edge/Opera/Brave all also claim to be Chrome.
  [/\bEdg(?:e|A|iOS)?\//i, 'Edge'],
  [/\bOPR\/|\bOpera\//i, 'Opera'],
  [/\bSamsungBrowser\//i, 'Samsung Internet'],
  [/\bFirefox\/|\bFxiOS\//i, 'Firefox'],
  [/\bCriOS\//i, 'Chrome'],
  [/\bChrome\//i, 'Chrome'],
  [/\bSafari\//i, 'Safari'],
];

const OPERATING_SYSTEMS: [RegExp, string][] = [
  [/Windows NT 10\.0/i, 'Windows'],
  [/Windows NT/i, 'Windows'],
  [/\bAndroid\b/i, 'Android'],
  [/\b(iPhone|iPod)\b/i, 'iOS'],
  [/\biPad\b/i, 'iPadOS'],
  [/\bMac OS X\b|\bMacintosh\b/i, 'macOS'],
  [/\bCrOS\b/i, 'ChromeOS'],
  [/\bLinux\b/i, 'Linux'],
];

export function parseClient(userAgent?: string | null): ParsedClient {
  if (!userAgent) {
    return { clientName: 'Unknown', clientOs: 'Unknown', deviceLabel: 'Unknown device' };
  }

  const clientName = BROWSERS.find(([re]) => re.test(userAgent))?.[1] ?? 'Unknown browser';
  const clientOs = OPERATING_SYSTEMS.find(([re]) => re.test(userAgent))?.[1] ?? 'Unknown OS';

  const label =
    clientName === 'Unknown browser' && clientOs === 'Unknown OS'
      ? 'Unknown device'
      : `${clientName} · ${clientOs}`;

  return {
    clientName: clientName.slice(0, 80),
    clientOs: clientOs.slice(0, 80),
    deviceLabel: label.slice(0, 120),
  };
}

/**
 * Mask an IP for display in security emails and session lists: the last octet
 * (IPv4) or the host portion (IPv6) is dropped. Enough for "was that me?",
 * not enough to be a tracking identifier in an inbox.
 */
export function maskIp(ip?: string | null): string {
  if (!ip) return 'unknown location';
  if (ip.includes(':')) {
    const parts = ip.split(':').filter(Boolean);
    return parts.length > 2 ? `${parts.slice(0, 2).join(':')}:…` : ip;
  }
  const octets = ip.split('.');
  if (octets.length !== 4) return ip;
  return `${octets[0]}.${octets[1]}.${octets[2]}.x`;
}
