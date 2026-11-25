'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2, MapPin } from 'lucide-react';
import { Input } from '@repo/ui/input';
import { shippingApi } from '@/lib/api';
import { useLocationStore } from '@/stores/location-store';

interface ProductShippingPincodeProps {
  weightGrams?: number | null;
}

interface Estimate {
  pincode: string;
  serviceable: boolean;
  estimatedDays: number | null;
  deliveryDate: string | null;
}

/**
 * "2026-11-27" → "Fri, 27 Nov". Parsed as a local calendar date: `new Date()`
 * on a bare ISO date is UTC midnight, which is the previous evening in some
 * time zones and would print the wrong day.
 */
function formatDeliveryDate(iso: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }).format(date);
}

/**
 * Delivery check by pincode.
 *
 * The answer is a date ("Delivery by Fri, 27 Nov") whenever the courier gives
 * one — the API returns Shiprocket's own ETD — and a day count only as a
 * fallback. A pincode the shopper already saved (header location, earlier
 * check, account default) is filled in and checked on arrival, so most
 * returning parents see their delivery date without typing anything.
 */
export function ProductShippingPincode({ weightGrams }: ProductShippingPincodeProps) {
  const savedLocation = useLocationStore((s) => s.location);
  const hasHydrated = useLocationStore((s) => s.hasHydrated);
  const [pincode, setPincode] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Estimate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const autoChecked = useRef(false);

  const check = useCallback(
    async (code: string) => {
      if (!/^\d{6}$/.test(code)) {
        setError('Enter a valid 6-digit pincode');
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await shippingApi.estimate(code, weightGrams ?? undefined);
        setResult(res.data ?? null);
      } catch {
        setError('Could not check delivery. Try again.');
      } finally {
        setLoading(false);
      }
    },
    [weightGrams],
  );

  // Once, after the persisted location has been read from localStorage —
  // reading it earlier would race the rehydration and see nothing.
  useEffect(() => {
    if (!hasHydrated || autoChecked.current) return;
    autoChecked.current = true;
    const saved = savedLocation?.pincode;
    if (saved && /^\d{6}$/.test(saved)) {
      setPincode(saved);
      void check(saved);
    }
  }, [hasHydrated, savedLocation, check]);

  const date = result?.deliveryDate ? formatDeliveryDate(result.deliveryDate) : null;

  return (
    <section className="py-4">
      <h2 className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-surface-ink">
        <MapPin className="h-4 w-4 text-surface-ink-muted" aria-hidden /> Check delivery
      </h2>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void check(pincode);
        }}
      >
        <Input
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          placeholder="Enter 6-digit pincode"
          value={pincode}
          onChange={(e) => {
            setPincode(e.target.value.replace(/\D/g, ''));
            setResult(null);
          }}
          aria-label="Delivery pincode"
          className="h-11 rounded-lg"
        />
        <button
          type="submit"
          disabled={loading}
          className="grid h-11 min-w-[5.5rem] shrink-0 place-items-center rounded-lg border-2 border-surface-ink px-4 text-sm font-bold text-surface-ink transition-colors hover:bg-surface-mist disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Checking" /> : 'Check'}
        </button>
      </form>
      <div aria-live="polite">
        {error && <p className="mt-2 text-sm font-medium text-joy-800">{error}</p>}
        {result && (
          <p className="mt-2 text-sm">
            {result.serviceable ? (
              <span className="inline-flex items-start gap-1.5 text-surface-ink">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-forest-600" strokeWidth={2.5} aria-hidden />
                <span>
                  {date ? (
                    <>
                      Delivery by <strong className="font-semibold">{date}</strong>
                    </>
                  ) : result.estimatedDays != null ? (
                    <>
                      Delivery in <strong className="font-semibold">{result.estimatedDays} days</strong>
                    </>
                  ) : (
                    'Delivery available'
                  )}{' '}
                  <span className="text-surface-ink-muted">to {result.pincode}</span>
                </span>
              </span>
            ) : (
              <span className="text-surface-ink">
                We can&apos;t confirm delivery to {result.pincode} yet. Try another pincode.
              </span>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
