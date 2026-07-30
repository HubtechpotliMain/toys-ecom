'use client';

import { FOOTER_COLORS } from './footer-data';
import { RailwayTrackDivider } from './FooterDecor';
import { useSiteChrome } from './SiteChromeContext';

export function FooterBottom() {
  const chrome = useSiteChrome();
  const year = new Date().getFullYear();
  return (
    <section style={{ backgroundColor: FOOTER_COLORS.bottomBg, color: FOOTER_COLORS.white }}>
      <div className="container mx-auto max-w-6xl px-4 py-6">
        <RailwayTrackDivider dark />
        <div className="flex flex-col items-center justify-between gap-3 pt-4 text-center sm:flex-row sm:text-left">
          <p className="text-sm text-white/90">
            © {year} {chrome.copyrightText}
          </p>
          <p className="text-sm text-white/70">{chrome.madeInText}</p>
          <p className="text-xs tracking-wide text-white/50">{chrome.versionText}</p>
        </div>
      </div>
    </section>
  );
}
