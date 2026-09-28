import type { Metadata } from 'next';
import { Inter, Manrope } from 'next/font/google';
import '@repo/ui/globals.css';
import './admin-theme.css';
import { Providers } from './providers';

const display = Manrope({ subsets: ['latin'], variable: '--font-display', display: 'swap' });
const inter = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });

export const metadata: Metadata = {
  title: {
    default: 'Khilona Junction Admin',
    template: '%s | Khilona Junction Admin',
  },
  description: 'Admin panel for Khilona Junction',
  // Belt and braces with app/robots.ts: never index the admin panel.
  robots: { index: false, follow: false, nocache: true },
  icons: {
    icon: [{ url: '/favicon.ico', type: 'image/x-icon' }],
    apple: [{ url: '/logo.png', type: 'image/png' }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-app="admin" suppressHydrationWarning>
      <body className={`${display.variable} ${inter.variable} font-sans antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
