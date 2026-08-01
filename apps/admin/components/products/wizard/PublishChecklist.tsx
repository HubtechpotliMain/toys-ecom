'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';

export type PublishCheck = {
  key: string;
  label: string;
  ok: boolean;
  hint?: string;
};

export function PublishChecklist({
  checks,
  overallPercent,
  onPublish,
  publishPending,
  publishDisabled,
}: {
  checks: PublishCheck[];
  overallPercent: number;
  onPublish: () => void;
  publishPending?: boolean;
  publishDisabled?: boolean;
}) {
  const ready = checks.filter((c) => c.ok).length;
  const total = checks.length;
  const allOk = ready === total && total > 0;

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold">Publish checklist</CardTitle>
          <span className="text-2xl font-semibold tabular-nums tracking-tight">{overallPercent}%</span>
        </div>
        <p className="text-xs text-muted-foreground">
          {ready}/{total} ready — review before going live
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="space-y-1.5 text-sm">
          {checks.map((c) => (
            <li key={c.key} className={c.ok ? 'text-emerald-700' : 'text-muted-foreground'}>
              <span className="font-medium">{c.ok ? '✓' : '○'}</span> {c.label}
              {!c.ok && c.hint ? <span className="ml-1 text-xs text-muted-foreground">— {c.hint}</span> : null}
            </li>
          ))}
        </ul>
        <Button
          className="w-full"
          disabled={publishDisabled || publishPending}
          onClick={onPublish}
        >
          {publishPending ? 'Publishing…' : `Publish · ${overallPercent}%`}
        </Button>
        {!allOk ? (
          <p className="text-xs text-amber-800">
            Some items are incomplete — Product Health / quality gates may still block publish. Fix unchecked
            rows for a confident go-live.
          </p>
        ) : (
          <p className="text-xs text-emerald-700">Looks enterprise-ready — publish with confidence.</p>
        )}
      </CardContent>
    </Card>
  );
}
