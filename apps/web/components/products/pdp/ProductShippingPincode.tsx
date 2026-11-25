'use client';

import { useState } from 'react';
import { TrainFront, Loader2 } from 'lucide-react';
import { Input } from '@repo/ui/input';
import { shippingApi } from '@/lib/api';

interface ProductShippingPincodeProps {
  weightGrams?: number | null;
}

export function ProductShippingPincode({ weightGrams }: ProductShippingPincodeProps) {
  const [pincode, setPincode] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ serviceable: boolean; estimatedDays: number | null } | null>(null);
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
    <section className="rounded-2xl border border-surface-ink/8 bg-white p-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:px-0 lg:py-4">
      <h2 className="mb-2.5 flex items-center gap-1.5 text-sm font-bold text-surface-ink">
        <TrainFront className="h-4 w-4 text-spark-700" aria-hidden /> Check delivery to your area
      </h2>
      <div className="flex gap-2">
        <Input
          inputMode="numeric"
          maxLength={6}
          placeholder="Enter PIN code"
          value={pincode}
          onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
          aria-label="Delivery pincode"
          className="h-11 rounded-xl"
          onKeyDown={(e) => e.key === 'Enter' && check()}
        />
        <button
          type="button"
          onClick={check}
          disabled={loading}
          className="h-11 shrink-0 rounded-xl bg-surface-ink px-5 text-sm font-bold text-white transition-colors hover:bg-surface-ink/90 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Check'}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-ember-600">{error}</p>}
      {result && (
        <p className="mt-2 text-sm" role="status">
          {result.serviceable ? (
            <span className="text-forest-600">
              ✓ Delivery available{result.estimatedDays != null ? ` · estimated in ${result.estimatedDays} days` : ''}
            </span>
          ) : (
            <span className="text-surface-ink-muted">Delivery may not be available to this pincode</span>
          )}
        </p>
      )}
    </section>
  );
}
