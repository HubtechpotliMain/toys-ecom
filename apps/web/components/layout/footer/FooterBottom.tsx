'use client';

import { useEffect, useState } from 'react';
import { FOOTER_COLORS } from './footer-data';
import { RailwayTrackDivider } from './FooterDecor';
import { useSiteChrome } from './SiteChromeContext';
import { openConsentSettings } from '@/lib/analytics/consent';

export function FooterBottom() {
  const chrome = useSiteChrome();
  const [year, setYear] = useState(new Date().getFullYear());
  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);
  const gstin = chrome.contactGstin?.trim();
  const legal = chrome.legalEntityText?.trim();

  return (
    <section style={{ backgroundColor: FOOTER_COLORS.bottomBg, color: FOOTER_COLORS.white }}>
      <div className="container mx-auto max-w-6xl px-4 py-6">
        <RailwayTrackDivider dark />
        <div className="flex flex-col items-center gap-3 pt-4 text-center sm:items-stretch sm:text-left">
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            {/* Server and client independently evaluate `new Date().getFullYear()` at their
                own render time/clock — on the rare request that straddles a year boundary
                (or a client with clock skew) the two disagree, which is a textbook React
                hydration mismatch (#418). The value self-corrects via the effect above
                regardless, so this is the documented, scoped use of suppressHydrationWarning
                for exactly this "current date/time" case — not a blanket suppression. */}
            <p className="text-sm text-white/90" suppressHydrationWarning>
              © {year} {chrome.copyrightText}
            </p>
            <p className="text-sm text-white/70">{chrome.madeInText}</p>
            {/* Re-opens the consent banner so a choice can be changed or withdrawn. */}
            <button
              type="button"
              onClick={openConsentSettings}
              className="min-h-[44px] text-sm text-white/80 underline-offset-2 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              Cookie settings
            </button>
            <p className="text-xs tracking-wide text-white/50">{chrome.versionText}</p>
          </div>
          {(legal || gstin || chrome.contactAddress || chrome.contactPhone) && (
            <div className="space-y-1 border-t border-white/10 pt-3 text-xs text-white/65">
              {legal ? <p>{legal}</p> : null}
              {chrome.contactAddress ? <p>Registered office: {chrome.contactAddress}</p> : null}
              <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 sm:justify-start">
                {chrome.contactPhone ? (
                  <a href={`tel:${chrome.contactPhone.replace(/\s/g, '')}`} className="hover:text-white/90">
                    {chrome.contactPhone}
                  </a>
                ) : null}
                {gstin ? <span>GSTIN: {gstin}</span> : null}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
