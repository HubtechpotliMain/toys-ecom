'use client';

import { FOOTER_COLORS } from './footer-data';
import { StationSign } from './FooterDecor';
import { useSiteChrome } from './SiteChromeContext';

export function FooterPayments() {
  const chrome = useSiteChrome();
  const payments = chrome.payments.filter((p) => p.enabled);

  if (!payments.length) return null;

  return (
    <section className="px-4 py-10">
      <div className="container mx-auto max-w-6xl">
        <StationSign label="Payment" />
        <div className="flex flex-wrap gap-2">
          {payments.map((method) => (
            <span
              key={method.label}
              className="inline-flex items-center rounded-lg border bg-white/70 px-3 py-2 text-xs font-semibold tracking-wide"
              style={{
                borderColor: 'rgba(11,18,32,0.14)',
                color: FOOTER_COLORS.ink,
              }}
            >
              {method.label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
