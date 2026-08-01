'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Badge } from '@repo/ui/badge';

type Health = {
  overallScore?: number | null;
  seoScore?: number | null;
  mediaScore?: number | null;
  contentScore?: number | null;
  complianceScore?: number | null;
  specsScore?: number | null;
  qualityScore?: number | null;
  conversionScore?: number | null;
};

type Conversion = {
  score: number;
  checks: Array<{ key: string; label: string; ok: boolean }>;
  expectedConversionLabel: 'low' | 'medium' | 'high';
};

function ScoreRow({ label, value }: { label: string; value?: number | null }) {
  const v = value ?? 0;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium">{v}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full ${v >= 85 ? 'bg-emerald-500' : v >= 60 ? 'bg-amber-500' : 'bg-red-400'}`}
          style={{ width: `${Math.min(100, Math.max(0, v))}%` }}
        />
      </div>
    </div>
  );
}

export function ProductHealthPanel({
  status,
  health,
  conversion,
}: {
  status: string;
  health: Health | null | undefined;
  conversion?: Conversion | null;
}) {
  const overall = health?.overallScore ?? 0;
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold">Product Health</CardTitle>
            <Badge variant="secondary">{status}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="text-center">
            <p className="text-3xl font-semibold tracking-tight">{overall}%</p>
            <p className="text-xs text-muted-foreground">Overall completeness</p>
          </div>
          <ScoreRow label="SEO" value={health?.seoScore} />
          <ScoreRow label="Media" value={health?.mediaScore} />
          <ScoreRow label="Content" value={health?.contentScore} />
          <ScoreRow label="Compliance" value={health?.complianceScore} />
          <ScoreRow label="Specs" value={health?.specsScore} />
          <ScoreRow label="Quality" value={health?.qualityScore} />
        </CardContent>
      </Card>

      {conversion ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Conversion Readiness</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-2xl font-semibold">{conversion.score}%</p>
            <p className="text-xs text-muted-foreground">
              Expected conversion: <span className="font-medium capitalize">{conversion.expectedConversionLabel}</span>
            </p>
            <ul className="space-y-1 text-xs">
              {conversion.checks.map((c) => (
                <li key={c.key} className={c.ok ? 'text-emerald-700' : 'text-muted-foreground'}>
                  {c.ok ? '✓' : '○'} {c.label}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
