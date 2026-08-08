import Link from 'next/link';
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
    <section className="space-y-2 py-4 text-sm">
      <h2 className="flex items-center gap-1.5 font-semibold text-surface-ink">
        <RotateCcw className="h-4 w-4 text-spark-600" /> Returns &amp; replacement
      </h2>
      <ul className="list-inside list-disc space-y-1 text-surface-ink-muted">
        {bullets.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <Link href="/returns" className="inline-block text-xs font-semibold text-surface-ink hover:underline">
        View full return policy →
      </Link>
    </section>
  );
}
