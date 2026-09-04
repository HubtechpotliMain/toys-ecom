'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { PageSkeleton } from '@/components/skeletons';
import { AccessRestricted } from '@/components/access-restricted';
import { useAdminPermissions } from '@/lib/permissions';
import { findNavMatch } from '@/lib/navigation';

/**
 * Route-level authorization for the admin shell.
 *
 * Mounted once in the dashboard layout, it looks the current path up in the
 * navigation registry — the same table the sidebar filters on — and refuses to
 * render the page when the operator lacks the permission that route declares.
 *
 * Why here rather than per page: the sidebar already hides these links, so the
 * only way to reach a restricted route is a pasted URL, a stale bookmark, or a
 * link from a colleague on a different role. Without this the page mounted,
 * fired its queries, and painted a shell that filled with 403s — the least
 * legible way to be told no. Doing it centrally also means a new page inherits
 * the check from its navigation entry instead of having to remember it.
 *
 * This is UI, not security. The permission it reads came from the server, and
 * every underlying endpoint is independently gated by `PermissionsGuard`; a
 * user who edits their cached profile in devtools gets a rendered page whose
 * every request still returns 403.
 */
export function PermissionGate({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '/';
  const { ready, can } = useAdminPermissions();

  const match = findNavMatch(pathname);
  const required = match?.item.permission;

  // Unregistered routes (detail pages under a registered parent resolve to that
  // parent) and routes that declare no permission are allowed through; their
  // API calls remain the real gate.
  if (!required) return <>{children}</>;

  // Until the profile lands we cannot tell "not allowed" from "not loaded yet",
  // and flashing Access Restricted at someone who does have the permission is
  // worse than a skeleton.
  if (!ready) return <PageSkeleton />;

  if (!can(required)) return <AccessRestricted section={match?.item.title} />;

  return <>{children}</>;
}
