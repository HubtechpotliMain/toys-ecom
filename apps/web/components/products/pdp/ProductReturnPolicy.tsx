import { RotateCcw } from 'lucide-react';

const DEFAULT_BULLETS = [
  '7-day easy returns on unused items in original packaging',
  'Free replacement for manufacturing defects',
  'Refunds processed within 5–7 business days after pickup',
];

interface ProductReturnPolicyProps {
  returnPolicy?: string | null;
}

export function ProductReturnPolicy({ returnPolicy }: ProductReturnPolicyProps) {
  const customLines = returnPolicy
    ?.split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const bullets = customLines?.length ? customLines : DEFAULT_BULLETS;

  return (
    <section className="space-y-2 rounded-xl border bg-card p-4 text-sm">
      <h2 className="flex items-center gap-2 font-semibold">
        <RotateCcw className="h-4 w-4 text-primary" /> Return &amp; replacement
      </h2>
      <ul className="list-inside list-disc space-y-1 text-muted-foreground">
        {bullets.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}
