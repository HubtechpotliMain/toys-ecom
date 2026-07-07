import type { Metadata } from 'next';
import { DM_Sans, Inter } from 'next/font/google';
import '@repo/ui/globals.css';
import { CartInitializer } from '@/components/cart/CartInitializer';
import { Providers } from './providers';

const display = DM_Sans({ subsets: ['latin'], variable: '--font-display', display: 'swap', preload: true });
const inter = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap', preload: true });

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
      { url: '/favicon.svg', type: 'image/svg+xml' },
    ],
  },
  openGraph: {
    type: 'website',
    siteName: 'Khilona Junction',
    title: 'Khilona Junction | Premium Toys for Every Age',
    description:
      "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India.",
    images: [{ url: '/logo.svg' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Khilona Junction',
    description:
      "India's premium toy destination. Safe, joyful, expertly curated toys delivered across India.",
    images: ['/logo.svg'],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${display.variable} ${inter.variable} min-h-screen font-sans antialiased`}>
        <Providers>
          <CartInitializer />
          {children}
        </Providers>
      </body>
    </html>
  );
}
