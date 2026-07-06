'use client';

import { usePathname } from 'next/navigation';
import { AccountNav } from '@/components/account/AccountNav';

export function AccountSidebar() {
  const pathname = usePathname();
  return <AccountNav currentPath={pathname} />;
}
