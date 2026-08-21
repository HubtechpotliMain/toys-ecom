'use client';

import { useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@repo/ui/dialog';
import { Input } from '@repo/ui/input';
import { checkoutApi } from '@/lib/api';
import { ApiClientError } from '@/lib/api-client';
import { useLocationStore } from '@/stores/location-store';

/**
 * "Where should we deliver?" modal — manual pincode entry only. Browser geolocation is
 * intentionally not offered here: there is no reverse-geocoding service anywhere in this
 * project to turn lat/lng into a pincode, and faking one would violate delivery-availability
 * accuracy. Manual entry uses the same `/checkout/pincode/:pin` lookup the checkout flow
 * already relies on, so results are always real.
 */
export function LocationModal() {
  const isOpen = useLocationStore((s) => s.isModalOpen);
  const closeModal = useLocationStore((s) => s.closeModal);
  const setLocation = useLocationStore((s) => s.setLocation);

  const [pincode, setPincode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!/^\d{6}$/.test(pincode)) {
      setError('Please enter a valid 6-digit pincode.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await checkoutApi.pincodeLookup(pincode);
      if (!res.data) {
        setError("Sorry, we couldn't find that pincode.");
        return;
      }
      setLocation(res.data);
      setPincode('');
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        setError("Sorry, we couldn't find that pincode.");
      } else {
        setError('Could not check that pincode right now. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeModal()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-mp-brand-primary" aria-hidden />
            Where should we deliver?
          </DialogTitle>
          <DialogDescription>Enter your pincode to check delivery availability.</DialogDescription>
        </DialogHeader>

        <div className="flex gap-2">
          <Input
            inputMode="numeric"
            maxLength={6}
            placeholder="Enter 6-digit pincode"
            value={pincode}
            onChange={(e) => {
              setPincode(e.target.value.replace(/\D/g, ''));
              setError(null);
            }}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            aria-label="Pincode"
            autoFocus
          />
          <button
            type="button"
            onClick={submit}
            disabled={loading}
            className="shrink-0 rounded-sm bg-mp-brand-primary px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Check'}
          </button>
        </div>
        {error && (
          <p className="text-mp-sm text-red-600" role="alert">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
