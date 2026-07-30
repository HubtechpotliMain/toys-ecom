'use client';

import { FOOTER_COLORS, FOOTER_PAYMENTS } from './footer-data';
import { StationSign } from './FooterDecor';

export function FooterPayments() {
  return (
    <section className="px-4 py-10">
      <div className="container mx-auto max-w-6xl">
        <StationSign label="Payment" />
        <div className="flex flex-wrap gap-2">
          {FOOTER_PAYMENTS.map((method) => (
            <span
              key={method}
              className="inline-flex items-center rounded-lg border bg-white/70 px-3 py-2 text-xs font-semibold tracking-wide"
              style={{
                borderColor: 'rgba(11,18,32,0.14)',
                color: FOOTER_COLORS.ink,
              }}
            >
              {method}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
