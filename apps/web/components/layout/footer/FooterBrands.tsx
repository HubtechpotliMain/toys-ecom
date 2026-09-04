'use client';

import Link from 'next/link';
import { FOOTER_COLORS } from './footer-data';
import { StationSign } from './FooterDecor';
import { useSiteChrome } from './SiteChromeContext';

export function FooterBrands() {
  const chrome = useSiteChrome();
  const brands = chrome.brands.filter((b) => b.enabled);

  if (!brands.length) return null;

  return (
    <section className="px-4 py-10">
      <div className="container mx-auto max-w-6xl">
        <StationSign label="Brands" />
        <div className="flex flex-wrap gap-2.5">
          {brands.map((brand) => (
            <div
              key={brand.name}
              className="transition-transform duration-swift ease-delight hover:scale-[1.04] active:scale-[0.98] motion-reduce:transform-none"
            >
              <Link
                href={brand.href}
                className="inline-flex rounded-full border-2 px-4 py-2 text-sm font-semibold transition-shadow"
                style={{
                  borderColor: 'rgba(11,18,32,0.18)',
                  color: FOOTER_COLORS.ink,
                  backgroundColor: 'rgba(255,255,255,0.55)',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.boxShadow = '0 0 0 3px rgba(255,212,0,0.55)';
                  e.currentTarget.style.backgroundColor = '#FFD400';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.boxShadow = 'none';
                  e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.55)';
                }}
              >
                {brand.name}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
