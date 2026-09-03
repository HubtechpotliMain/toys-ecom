'use client';

import type { ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { BrandLogo } from '@repo/ui/patterns/brand-logo';
import { AdminAuthBackground } from '@/components/auth/AdminAuthBackground';

/**
 * Shared frame for the standalone admin auth pages (invitation, forgot
 * password, reset password) so they read as one product with the sign-in
 * screen without each re-implementing the layout.
 */
export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-start overflow-hidden px-4 pb-10 pt-10 sm:justify-center sm:py-12">
      <AdminAuthBackground />
      <div className="relative w-full max-w-md">
        <Card className="relative w-full border-0 shadow-[0_18px_48px_-24px_rgba(17,24,39,0.35)]">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex justify-center">
              <BrandLogo className="h-12 w-auto" />
            </div>
            <CardTitle className="text-2xl">{title}</CardTitle>
            {description ? (
              <p className="text-sm text-muted-foreground">{description}</p>
            ) : null}
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
        {footer ? <div className="mt-4 text-center text-sm">{footer}</div> : null}
      </div>
    </div>
  );
}
