/** Core Web Vitals performance budgets (Document 017) */
export const WEB_VITAL_BUDGETS = {
  LCP: 2500,
  FCP: 1800,
  CLS: 0.1,
  INP: 200,
  TTFB: 800,
} as const;

export type WebVitalName = keyof typeof WEB_VITAL_BUDGETS;

export function vitalStatus(name: WebVitalName, value: number): 'good' | 'needs-improvement' | 'poor' {
  const budget = WEB_VITAL_BUDGETS[name];
  if (name === 'CLS') {
    if (value <= budget) return 'good';
    if (value <= budget * 2.5) return 'needs-improvement';
    return 'poor';
  }
  if (value <= budget) return 'good';
  if (value <= budget * 1.5) return 'needs-improvement';
  return 'poor';
}
