import type { Metadata } from 'next';
import { Cormorant_Garamond, Inter, Manrope, Roboto } from 'next/font/google';
import '@repo/ui/globals.css';
import { CartInitializer } from '@/components/cart/CartInitializer';
import { WebVitalsReporter } from '@/components/performance/WebVitalsReporter';
import { CookieConsentBanner } from '@/components/security/CookieConsentBanner';
import { Providers } from './providers';
import { BRAND_LOGO_PATHS } from '@/lib/brand-logo';
import { getSiteUrl } from '@/lib/format';
import { MEDIA_PRECONNECT_ORIGIN } from '@/lib/media-url';
import { JsonLd } from '@/components/seo/JsonLd';
import { homepageGraphJsonLd } from '@/lib/json-ld';
import { StarSprite } from '@/components/products/card/StarSprite';
import { MetaPixel } from '@/components/analytics/MetaPixel';
import { consentBootstrapScript } from '@/lib/analytics/consent-bootstrap';
import { META_PIXEL_ID } from '@/lib/meta-pixel';
import { Suspense } from 'react';

const display = Manrope({
  subsets: ['latin'],
  weight: ['700', '800'],
  variable: '--font-display',
  display: 'swap',
  preload: true,
  adjustFontFallback: true,
});
const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
  preload: true,
  adjustFontFallback: true,
});
// Not preloaded: this face only appears on the filter drawer and sort control,
// never above the fold, so preloading it made three weights compete with the
// LCP image for connection and bandwidth on every page.
const marketplace = Roboto({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-marketplace',
  display: 'swap',
  preload: false,
  adjustFontFallback: true,
});
const signature = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['600'],
  style: ['italic'],
  variable: '--font-signature',
  display: 'swap',
  preload: false,
  adjustFontFallback: true,
});

export const metadata: Metadata = {
  title: {
    default: 'Khilona Junction | Premium Toys for Every Age',
    template: '%s | Khilona Junction',
  },
  description:
    "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India.",
  metadataBase: new URL(getSiteUrl()),
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION ?? 'RqhEKv1EQzMhgtcgEQpxV3wHdNhW-sGOqFTCKcvDVMc',
  },
  manifest: BRAND_LOGO_PATHS.manifest,
  icons: {
    icon: [
      { url: '/branding/favicon-v2.ico', sizes: '32x32' },
      { url: '/branding/icon-192x192-v2.png', type: 'image/png', sizes: '728x342' },
    ],
    apple: [{ url: '/branding/apple-touch-icon-v2.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    type: 'website',
    siteName: 'Khilona Junction',
    title: 'Khilona Junction | Premium Toys for Every Age',
    description:
      "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India.",
    images: [{ url: BRAND_LOGO_PATHS.ogImage, width: 1200, height: 564, alt: 'Khilona Junction' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Khilona Junction',
    description:
      "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India.",
    images: [BRAND_LOGO_PATHS.ogImage],
  },
};

const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID ?? 'GTM-TBS6L6VM';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <link rel="preload" href={BRAND_LOGO_PATHS.avif} as="image" type="image/avif" />
        {/* Product images come from one other origin; open that connection early. */}
        <link rel="preconnect" href={MEDIA_PRECONNECT_ORIGIN} />
        <link rel="icon" href="/branding/favicon-v2.ico" />
        <link rel="icon" type="image/png" sizes="192x192" href="/branding/icon-192x192-v2.png" />
        <link rel="icon" type="image/png" sizes="32x32" href="/branding/icon-32x32-v2.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/branding/icon-16x16-v2.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/branding/apple-touch-icon-v2.png" />
        <JsonLd data={homepageGraphJsonLd()} />
        {/* Consent gate for every third-party tag — must run before anything
            else. Sets Consent Mode defaults to denied and loads GTM / the Meta
            Pixel only for purposes the visitor has granted. There is
            deliberately no <noscript> GTM iframe or pixel image: a visitor
            without JavaScript cannot consent, so nothing tracks them. */}
        <script
          id="kj-consent-bootstrap"
          dangerouslySetInnerHTML={{
            __html: consentBootstrapScript({ gtmId: GTM_ID, pixelId: META_PIXEL_ID }),
          }}
        />
      </head>
      <body
        className={`${display.variable} ${inter.variable} ${marketplace.variable} ${signature.variable} min-h-screen font-sans antialiased`}
      >
        <StarSprite />
        {/* Meta PageView on client-side navigations (the bootstrap sends the first). */}
        <Suspense fallback={null}>
          <MetaPixel />
        </Suspense>
        <Providers>
          <CartInitializer />
          <WebVitalsReporter />
          <CookieConsentBanner />
          {children}
        </Providers>
      </body>
    </html>
  );
}
