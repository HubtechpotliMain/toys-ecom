'use client';

import { BrandLogoLink } from '@/components/common/BrandLogoLink';
import { FOOTER_COLORS } from './footer/footer-data';
import { FooterTrainMarquee, FooterDoodles, RailwayTrackDivider } from './footer/FooterDecor';
import { FooterCta } from './footer/FooterCta';
import { FooterNewsletter } from './footer/FooterNewsletter';
import { FooterColumns } from './footer/FooterColumns';
import { FooterBrands } from './footer/FooterBrands';
import { FooterPayments } from './footer/FooterPayments';
import { FooterSocial } from './footer/FooterSocial';
import { FooterBottom } from './footer/FooterBottom';
import { useSiteChrome } from './footer/SiteChromeContext';

export function Footer() {
  const chrome = useSiteChrome();

  return (
    <footer className="cv-auto mt-auto" style={{ color: FOOTER_COLORS.ink }}>
      <FooterTrainMarquee />

      <div
        className="relative overflow-hidden border-b px-4 py-8 text-center"
        style={{
          backgroundColor: FOOTER_COLORS.ctaBg,
          borderColor: 'rgba(11,18,32,0.1)',
        }}
      >
        <div className="container relative z-[1] mx-auto max-w-3xl">
          <BrandLogoLink height={52} className="mx-auto inline-block" />
          <p
            className="mt-3 font-display text-lg font-semibold tracking-tight md:text-xl"
            style={{ color: FOOTER_COLORS.ink }}
          >
            {chrome.brandTagline}
          </p>
        </div>
      </div>

      <FooterCta />

      <div
        className="relative overflow-hidden"
        style={{
          background: `linear-gradient(180deg, ${FOOTER_COLORS.mainBg} 0%, ${FOOTER_COLORS.mainBgAlt} 100%)`,
        }}
      >
        <FooterDoodles />
        <div className="relative z-[1]">
          <FooterNewsletter />
          <div className="container mx-auto max-w-6xl px-4">
            <RailwayTrackDivider />
          </div>
          <FooterColumns />
          <div className="container mx-auto max-w-6xl px-4">
            <RailwayTrackDivider />
          </div>
          <FooterBrands />
          <div className="container mx-auto max-w-6xl px-4">
            <RailwayTrackDivider />
          </div>
          <FooterPayments />
          <div className="container mx-auto max-w-6xl px-4">
            <RailwayTrackDivider />
          </div>
          <FooterSocial />
        </div>
      </div>

      <FooterBottom />
    </footer>
  );
}
