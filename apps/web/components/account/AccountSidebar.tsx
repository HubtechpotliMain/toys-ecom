'use client';

import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { AccountNav } from '@/components/account/AccountNav';

export function AccountSidebar() {
  const pathname = usePathname();
  // The main /account overview page now has its own mobile-tailored menu
  // (AccountDashboard's MobileAccountMenu — summary card, quick actions,
  // sectioned links, sign out) — showing this horizontally-scrolling pill
  // strip of all 12 nav items above it too was pure duplication on a narrow
  // screen. Every other /account/* sub-page still needs it as its only
  // mobile navigation, so it stays there unchanged; desktop is unaffected
  // either way (the sidebar always shows at lg+).
  const isOverview = pathname === '/account';

  return (
    <div className={cn(isOverview && 'hidden lg:block')}>
      <AccountNav currentPath={pathname} />
    </div>
  );
}
