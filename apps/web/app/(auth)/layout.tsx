import type { Metadata } from 'next';
import { SiteChrome } from '@/components/layout/SiteChrome';
import { AuthBackground } from '@/components/auth/AuthBackground';

/**
 * Sign-in / register / password flows. Like the account and checkout groups
 * these stay out of the index — a login form has nothing to rank for, and it
 * competes with the real landing pages for the brand query.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Auth shell.
 *
 *   SiteChrome            — the SAME header / nav / footer / bottom-nav every
 *   └── AuthLayout           other route uses. Sign-in used to render bare, with
 *       ├── AuthBackground   no site navigation at all, so /login read as a
 *       └── children         different website you had been thrown out to and
 *                            left no way back into the store.
 *
 * Mobile uses `justify-start` with a small top offset rather than centring:
 * on a 375×667 viewport a vertically centred card with a mascot above it
 * pushed the email input under the keyboard. Desktop centres as usual.
 *
 * The height is viewport-minus-chrome (not a full 100dvh) so the card sits in
 * the visible area under the header instead of pushing the fold down by the
 * height of the header + footer.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteChrome>
      <div className="relative flex min-h-[calc(100dvh-8rem)] flex-col items-center justify-start overflow-hidden px-4 pb-10 pt-8 sm:justify-center sm:py-12">
        <AuthBackground />
        <div className="relative w-full max-w-md">{children}</div>
      </div>
    </SiteChrome>
  );
}
