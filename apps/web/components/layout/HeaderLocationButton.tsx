'use client';

import { MapPin } from 'lucide-react';
import { useLocationStore } from '@/stores/location-store';

/**
 * "Deliver to" trigger shared by the desktop and mobile headers. Shows the customer's saved
 * pincode once selected; otherwise prompts them to pick one. Opens the LocationModal — never
 * blocks browsing, and the location is only ever set explicitly by the customer (see
 * LocationModal for why "detect my location" isn't offered).
 */
export function HeaderLocationButton({ className }: { className?: string }) {
  const location = useLocationStore((s) => s.location);
  const hasHydrated = useLocationStore((s) => s.hasHydrated);
  const openModal = useLocationStore((s) => s.openModal);

  return (
    <button
      type="button"
      onClick={openModal}
      className={
        className ??
        'flex items-center gap-mp-2 text-mp-sm text-mp-text-secondary transition-colors duration-mp-instant hover:text-mp-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary'
      }
    >
      <MapPin className="h-4 w-4 shrink-0" aria-hidden />
      {hasHydrated && location ? (
        <span className="flex flex-col items-start leading-tight">
          <span className="text-[11px] text-mp-text-secondary">Deliver to</span>
          <span className="font-semibold text-mp-text-primary">
            {location.pincode} · {location.city}
          </span>
        </span>
      ) : (
        <span>Deliver to</span>
      )}
    </button>
  );
}
