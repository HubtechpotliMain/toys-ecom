'use client';

import { useState } from 'react';
import { TrainFront, Loader2 } from 'lucide-react';
import { Input } from '@repo/ui/input';
import { shippingApi } from '@/lib/api';

interface ProductShippingPincodeProps {
  weightGrams?: number | null;
}

/** Arrival window derived from the API's own estimatedDays — never invented. */
function arrivalWindowLabel(estimatedDays: number): string {
  const from = new Date();
  from.setDate(from.getDate() + estimatedDays);
  const to = new Date();
  to.setDate(to.getDate() + estimatedDays + 2);
  const fmt = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return `Arrives ${fmt(from)} – ${fmt(to)}`;
}

export function ProductShippingPincode({ weightGrams }: ProductShippingPincodeProps) {
  const [pincode, setPincode] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ serviceable: boolean; estimatedDays: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const check = async () => {
    if (!/^\d{6}$/.test(pincode)) {
      setError('Enter a valid 6-digit pincode');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await shippingApi.estimate(pincode, weightGrams ?? undefined);
      setResult(res.data);
    } catch {
      setError('Could not check delivery. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="py-4">
      <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-surface-ink">
        <TrainFront className="h-4 w-4 text-spark-600" /> Delivery to your location
      </h2>
      <div className="flex gap-2">
        <Input
          inputMode="numeric"
          maxLength={6}
          placeholder="Enter PIN code"
          value={pincode}
          onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
          aria-label="Delivery pincode"
          className="h-11 rounded-sm"
          onKeyDown={(e) => e.key === 'Enter' && check()}
        />
        <button
          type="button"
          onClick={check}
          disabled={loading}
          className="h-11 shrink-0 rounded-sm border border-surface-ink/20 px-4 text-sm font-semibold text-surface-ink transition-colors hover:border-surface-ink disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Check'}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-ember-600">{error}</p>}
      {result && (
        <p className="mt-2 text-sm" role="status">
          {result.serviceable ? (
            <span className="text-forest-600">
              ✓ Delivery available · {arrivalWindowLabel(result.estimatedDays)}
            </span>
          ) : (
            <span className="text-surface-ink-muted">Delivery may not be available to this pincode</span>
          )}
        </p>
      )}
    </section>
  );
}
