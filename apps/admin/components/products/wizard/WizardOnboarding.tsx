'use client';

import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';

export function WizardOnboarding({
  open,
  onStart,
  onSkipQuick,
}: {
  open: boolean;
  onStart: () => void;
  onSkipQuick: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-xl">Welcome to Product Upload</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            We&apos;ll guide you step by step. Most catalog staff finish a complete product in about{' '}
            <span className="font-medium text-foreground">8 minutes</span>.
          </p>
          <p className="text-xs text-muted-foreground">
            After five successful uploads, we&apos;ll switch you to Quick mode automatically.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={onStart}>
              Start guided upload
            </Button>
            <Button type="button" variant="outline" onClick={onSkipQuick}>
              I know the flow — Quick mode
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
