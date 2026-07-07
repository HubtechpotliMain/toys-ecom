'use client';

import { useState } from 'react';
import { MapPin, Loader2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { shippingApi } from '@/lib/api';

interface ProductShippingPincodeProps {
  weightGrams?: number | null;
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
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <MapPin className="h-4 w-4 text-primary" /> Check delivery
      </h2>
      <div className="flex gap-2">
        <Input
          inputMode="numeric"
          maxLength={6}
          placeholder="Enter pincode"
          value={pincode}
          onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
          aria-label="Delivery pincode"
          className="min-h-11"
        />
        <Button type="button" onClick={check} disabled={loading} className="min-h-11">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Check'}
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {result && (
        <p className="text-sm text-muted-foreground" role="status">
          {result.serviceable
            ? `Delivery in ${result.estimatedDays}–${result.estimatedDays + 2} business days`
            : 'Delivery may not be available to this pincode'}
        </p>
      )}
    </section>
  );
}
