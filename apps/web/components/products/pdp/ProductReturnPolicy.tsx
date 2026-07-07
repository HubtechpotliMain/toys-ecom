import { RotateCcw } from 'lucide-react';

export function ProductReturnPolicy() {
  return (
    <section className="space-y-2 rounded-xl border bg-card p-4 text-sm">
      <h2 className="flex items-center gap-2 font-semibold">
        <RotateCcw className="h-4 w-4 text-primary" /> Return &amp; replacement
      </h2>
      <ul className="list-inside list-disc space-y-1 text-muted-foreground">
        <li>7-day easy returns on unused items in original packaging</li>
        <li>Free replacement for manufacturing defects</li>
        <li>Refunds processed within 5–7 business days after pickup</li>
      </ul>
    </section>
  );
}
