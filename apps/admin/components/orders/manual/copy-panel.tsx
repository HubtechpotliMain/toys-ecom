'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink, IndianRupee } from 'lucide-react';
import type { CopyPanel as CopyData } from '@/lib/api/manual-shipping';
import { rupees } from './manual-shipping-model';

/**
 * "Copy for partner panel": staff type the booking into the courier's own
 * seller panel by hand, so every field is one tap away, and a COD order gets a
 * banner nobody can miss.
 */
export function CopyPanel({
  copy,
  panelUrl,
  partnerName,
  packageText,
}: {
  copy: CopyData;
  panelUrl?: string | null;
  partnerName?: string | null;
  packageText?: string | null;
}) {
  const rows: Array<[string, string]> = [
    ['Customer', copy.customerName],
    ['Phone', copy.phone],
    ['Address', copy.address],
    ['PIN code', copy.pincode],
    ['Order number', copy.orderNumber],
    ['Declared value', String(copy.declaredValue)],
    ...(packageText ? ([['Package', packageText]] as Array<[string, string]>) : []),
  ];
  return (
    <aside aria-label="Copy for partner panel" className="space-y-2 rounded-xl border border-black/[0.08] bg-muted/30 p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Copy for partner panel</h3>
        {panelUrl ? (
          <a
            href={panelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-primary hover:underline"
          >
            Open {partnerName ?? 'panel'} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        ) : null}
      </div>
      {copy.cod ? (
        <p role="alert" className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] font-semibold text-amber-900">
          <IndianRupee className="h-4 w-4 shrink-0" aria-hidden />
          Cash on delivery: enter COD amount {rupees(copy.cod.amount)} on the partner panel
          <CopyButton value={String(copy.cod.amount)} label="COD amount" />
        </p>
      ) : (
        <p className="text-[12px] text-muted-foreground">Prepaid — book it as prepaid (no COD) on the partner panel.</p>
      )}
      <dl className="divide-y divide-black/[0.05]">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-start justify-between gap-2 py-1.5">
            <dt className="w-28 shrink-0 text-[12px] text-muted-foreground">{label}</dt>
            <dd className="min-w-0 flex-1 break-words text-[13px]">{value || '—'}</dd>
            {value ? <CopyButton value={value} label={label} /> : null}
          </div>
        ))}
      </dl>
    </aside>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* clipboard blocked: the text is still visible to select */
        }
      }}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      aria-label={done ? `${label} copied` : `Copy ${label}`}
      title={done ? 'Copied' : `Copy ${label}`}
    >
      {done ? <Check className="h-4 w-4 text-emerald-600" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
    </button>
  );
}
