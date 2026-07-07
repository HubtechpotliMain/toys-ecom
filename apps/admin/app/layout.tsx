import type { Metadata } from 'next';
import { DM_Sans, Inter } from 'next/font/google';
import '@repo/ui/globals.css';
import { Providers } from './providers';

const display = DM_Sans({ subsets: ['latin'], variable: '--font-display' });
const inter = Inter({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  title: {
    default: 'Toy E-Commerce Admin',
    template: '%s | Toy Admin',
  },
  description: 'Admin panel for Toy E-Commerce platform',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${display.variable} ${inter.variable} font-sans antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
