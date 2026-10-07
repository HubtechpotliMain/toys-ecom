'use client';

import { AlertTriangle } from 'lucide-react';
import { ApiError } from '@/lib/api-client';

/**
 * Structured extras the API attaches to a Shiprocket failure under
 * `error.meta`. Everything here is already admin-safe — the backend never puts
 * credentials or tokens in an error body.
 */
interface ShiprocketErrorMeta {
  providerMessage?: string;
  retryable?: boolean;
  configuredPickupLocation?: string | null;
  availablePickupLocations?: string[];
  resolvedFrom?: string;
}

function metaOf(error: unknown): ShiprocketErrorMeta | null {
  if (!(error instanceof ApiError)) return null;
  if (!error.code?.startsWith('SHIPROCKET_')) return null;
  return (error.meta ?? {}) as ShiprocketErrorMeta;
}

/**
 * Renders a Shiprocket failure as something an admin can act on.
 *
 * A toast saying "Create shipment failed" tells an operator nothing they can
 * use. A wrong pickup location in particular is a configuration problem with
 * exactly one fix, and the backend already knows both the value we sent and the
 * values the account actually has — so show both, and name the fix.
 */
export function ShiprocketErrorPanel({ error }: { error: unknown }) {
  const meta = metaOf(error);
  if (!meta || !(error instanceof ApiError)) return null;

  const isPickup = error.code === 'SHIPROCKET_PICKUP_LOCATION_ERROR';
  const available = meta.availablePickupLocations ?? [];

  return (
    <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
        <div className="space-y-2">
          <p className="font-medium text-destructive">{error.message}</p>

          {isPickup ? (
            <div className="space-y-1.5 text-muted-foreground">
              <p>
                Shiprocket matches <code className="font-mono">pickup_location</code> against the
                nickname of a pickup address on the account, exactly.
              </p>
              <p>
                Sent:{' '}
                <span className="font-mono text-foreground">
                  {meta.configuredPickupLocation ?? '(not configured)'}
                </span>
                {meta.resolvedFrom ? ` (from: ${meta.resolvedFrom})` : null}
              </p>
              {available.length > 0 ? (
                <div>
                  <p>Available on this Shiprocket account:</p>
                  <ul className="mt-1 list-inside list-disc font-mono text-foreground">
                    {available.map((name) => (
                      <li key={name}>{name}</li>
                    ))}
                  </ul>
                  <p className="mt-1.5">
                    Set <code className="font-mono">SHIPROCKET_PICKUP_LOCATION</code> on the API
                    service to one of these, then retry. No order data is lost.
                  </p>
                </div>
              ) : (
                <p>
                  This Shiprocket account has no active pickup address. Add and verify one under
                  Settings → Company → Pickup Addresses in Shiprocket, then retry.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-1 text-muted-foreground">
              {meta.providerMessage && meta.providerMessage !== error.message ? (
                <p>
                  Shiprocket said: <span className="text-foreground">{meta.providerMessage}</span>
                </p>
              ) : null}
              <p>
                {meta.retryable
                  ? 'This looks temporary — retry in a moment. Nothing was shipped.'
                  : 'Fix the underlying data and retry. Nothing was shipped.'}
              </p>
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            Error code: <span className="font-mono">{error.code}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
