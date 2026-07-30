'use client';

import { SITE_NAME } from '@/lib/navigation';
import { FOOTER_COLORS } from './footer-data';
import { RailwayTrackDivider } from './FooterDecor';

export function FooterBottom() {
  const year = new Date().getFullYear();
  return (
    <section style={{ backgroundColor: FOOTER_COLORS.bottomBg, color: FOOTER_COLORS.white }}>
      <div className="container mx-auto max-w-6xl px-4 py-6">
        <RailwayTrackDivider dark />
        <div className="flex flex-col items-center justify-between gap-3 pt-4 text-center sm:flex-row sm:text-left">
          <p className="text-sm text-white/90">
            © {year} {SITE_NAME}
          </p>
          <p className="text-sm text-white/70">
            Made with{' '}
            <span className="inline-block text-spark-400" aria-hidden>
              ♥
            </span>{' '}
            in India
          </p>
          <p className="text-xs tracking-wide text-white/50">Version 1.0</p>
        </div>
      </div>
    </section>
  );
}
