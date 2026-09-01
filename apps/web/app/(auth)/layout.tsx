import type { Metadata } from 'next';
import { AuthBackground } from '@/components/auth/AuthBackground';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Auth shell.
 *
 *   AuthLayout
 *   ├── AuthBackground   — gradient wash + vector toys (desktop only)
 *   └── children         — the auth card, which owns its own MascotLayer
 *
 * Mobile uses `justify-start` with a small top offset rather than centring:
 * on a 375×667 viewport a vertically centred card with a mascot above it
 * pushed the email input under the keyboard. Desktop centres as usual.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-start overflow-hidden px-4 pb-10 pt-8 sm:justify-center sm:py-12">
      <AuthBackground />
      <div className="relative w-full max-w-md">{children}</div>
    </div>
  );
}
