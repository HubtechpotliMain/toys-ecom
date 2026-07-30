'use client';

import { motion } from 'framer-motion';
import { FOOTER_COLORS } from './footer-data';
import { StationSign } from './FooterDecor';
import { useSiteChrome } from './SiteChromeContext';

function SocialIcon({ name }: { name: string }) {
  const common = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true as const };
  switch (name) {
    case 'instagram':
      return (
        <svg {...common}>
          <path d="M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm5 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm6.5-.9a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z" />
        </svg>
      );
    case 'facebook':
      return (
        <svg {...common}>
          <path d="M14 9h3V6h-3c-1.7 0-3 1.3-3 3v2H8v3h3v7h3v-7h3l1-3h-4V9c0-.6.4-1 1-1z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg {...common}>
          <path d="M23 12s0-3.6-.5-5.2c-.3-.9-1-1.6-1.9-1.9C18.9 4.5 12 4.5 12 4.5s-6.9 0-8.6.4c-.9.3-1.6 1-1.9 1.9C1 8.4 1 12 1 12s0 3.6.5 5.2c.3.9 1 1.6 1.9 1.9 1.7.4 8.6.4 8.6.4s6.9 0 8.6-.4c.9-.3 1.6-1 1.9-1.9.5-1.6.5-5.2.5-5.2zM10 15.5v-7l6 3.5-6 3.5z" />
        </svg>
      );
    case 'pinterest':
      return (
        <svg {...common}>
          <path d="M12 2C6.5 2 2 6.5 2 12c0 4.2 2.6 7.8 6.3 9.2-.1-.8-.2-2 0-2.9.2-.8 1.3-5.4 1.3-5.4s-.3-.7-.3-1.6c0-1.5.9-2.6 2-2.6.9 0 1.4.7 1.4 1.5 0 .9-.6 2.3-.9 3.5-.3 1.1.5 1.9 1.5 1.9 1.8 0 3.2-1.9 3.2-4.7 0-2.4-1.8-4.2-4.3-4.2-2.9 0-4.6 2.2-4.6 4.4 0 .9.3 1.8.8 2.3.1.1.1.2.1.3l-.3 1.2c0 .2-.2.2-.4.1-1.4-.7-2.3-2.7-2.3-4.4 0-3.6 2.6-6.9 7.5-6.9 3.9 0 7 2.8 7 6.5 0 3.9-2.4 7-5.8 7-1.1 0-2.2-.6-2.6-1.3l-.7 2.7c-.3 1-1 2.2-1.5 3C9.6 21.9 10.8 22 12 22c5.5 0 10-4.5 10-10S17.5 2 12 2z" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg {...common}>
          <path d="M6.5 9H3v12h3.5V9zM4.8 3C3.5 3 2.5 4 2.5 5.3S3.5 7.5 4.8 7.5 7 6.5 7 5.3 6 3 4.8 3zM21 13.5c0-3-1.6-5-4.7-5-2.2 0-3.2 1.2-3.7 2h-.1V9H9v12h3.5v-6.4c0-1.7.3-3.3 2.4-3.3 2.1 0 2.1 1.9 2.1 3.4V21H21v-7.5z" />
        </svg>
      );
    case 'twitter':
    default:
      return (
        <svg {...common}>
          <path d="M18.2 3H21l-6.5 7.4L22 21h-5.8l-4.5-5.9L6.5 21H3.7l7-7.9L2 3h5.9l4.1 5.4L18.2 3zm-1 16.2h1.6L7 4.7H5.3l11.9 14.5z" />
        </svg>
      );
  }
}

export function FooterSocial() {
  const chrome = useSiteChrome();
  const social = chrome.social.filter((s) => s.enabled);

  if (!social.length) return null;

  return (
    <section className="px-4 py-10">
      <div className="container mx-auto max-w-6xl">
        <StationSign label="Social" />
        <div className="flex flex-wrap gap-3">
          {social.map((item) => (
            <motion.a
              key={item.label}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={item.label}
              whileHover={{ y: -4, scale: 1.06 }}
              whileTap={{ scale: 0.96 }}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border-2 transition-colors"
              style={{
                borderColor: FOOTER_COLORS.ink,
                color: FOOTER_COLORS.ink,
                backgroundColor: 'rgba(255,255,255,0.65)',
              }}
            >
              <SocialIcon name={item.icon} />
            </motion.a>
          ))}
        </div>
      </div>
    </section>
  );
}
