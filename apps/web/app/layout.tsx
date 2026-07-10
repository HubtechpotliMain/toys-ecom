import type { Metadata } from 'next';
import { Cormorant_Garamond, Inter, Manrope, Playfair_Display } from 'next/font/google';
import '@repo/ui/globals.css';
import { CartInitializer } from '@/components/cart/CartInitializer';
import { Providers } from './providers';

const display = Manrope({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
  preload: true,
});
const inter = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap', preload: true });
const signature = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600'],
  style: ['italic', 'normal'],
  variable: '--font-signature',
  display: 'swap',
});
const signatureFallback = Playfair_Display({
  subsets: ['latin'],
  weight: ['500'],
  style: ['italic'],
  variable: '--font-signature-fallback',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'Khilona Junction | Premium Toys for Every Age',
    template: '%s | Khilona Junction',
  },
  description:
    "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  icons: {
    icon: [
      { url: '/favicon.png', type: 'image/png' },
    ],
    apple: [{ url: '/logo.png', type: 'image/png' }],
  },
  openGraph: {
    type: 'website',
    siteName: 'Khilona Junction',
    title: 'Khilona Junction | Premium Toys for Every Age',
    description:
      "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India.",
    images: [{ url: '/logo.png' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Khilona Junction',
    description:
      "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India.",
    images: ['/logo.png'],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${display.variable} ${inter.variable} ${signature.variable} ${signatureFallback.variable} min-h-screen font-sans antialiased`}
      >
        <Providers>
          <CartInitializer />
          {children}
        </Providers>
      </body>
    </html>
  );
}
