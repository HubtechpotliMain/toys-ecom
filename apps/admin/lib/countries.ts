/** ISO-3166-1 alpha-2 countries commonly used for toy COO / imports. */
export const COUNTRY_OPTIONS: Array<{ code: string; label: string }> = [
  { code: 'IN', label: 'India' },
  { code: 'CN', label: 'China' },
  { code: 'VN', label: 'Vietnam' },
  { code: 'TH', label: 'Thailand' },
  { code: 'ID', label: 'Indonesia' },
  { code: 'MY', label: 'Malaysia' },
  { code: 'BD', label: 'Bangladesh' },
  { code: 'US', label: 'United States' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'DE', label: 'Germany' },
  { code: 'IT', label: 'Italy' },
  { code: 'JP', label: 'Japan' },
  { code: 'KR', label: 'South Korea' },
  { code: 'TW', label: 'Taiwan' },
  { code: 'HK', label: 'Hong Kong' },
  { code: 'AE', label: 'United Arab Emirates' },
  { code: 'SG', label: 'Singapore' },
];

/** Map free-text or ISO input to a 2-letter code for API storage. */
export function toCountryCode(raw: string | null | undefined): string {
  const v = (raw ?? '').trim();
  if (!v) return '';
  if (/^[A-Za-z]{2}$/.test(v)) return v.toUpperCase();
  const byLabel = COUNTRY_OPTIONS.find((c) => c.label.toLowerCase() === v.toLowerCase());
  if (byLabel) return byLabel.code;
  return '';
}
