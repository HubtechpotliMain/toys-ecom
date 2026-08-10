'use client';

import { useEffect, useState } from 'react';
import { FOOTER_COLORS } from './footer-data';
import { RailwayTrackDivider } from './FooterDecor';
import { useSiteChrome } from './SiteChromeContext';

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
            <p className="text-sm text-white/90">
              © {year} {chrome.copyrightText}
            </p>
            <p className="text-sm text-white/70">{chrome.madeInText}</p>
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
