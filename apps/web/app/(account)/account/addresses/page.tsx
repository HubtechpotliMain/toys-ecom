'use client';

import { useEffect, useState } from 'react';
import { MapPinOff, Plus } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { AddressForm } from '@/components/account/AddressForm';
import { accountApi } from '@/lib/api';
import type { Address } from '@repo/types';
import {
  AccountEmpty,
  InlineError,
  PageIntro,
  Panel,
} from '@/components/account/ui/primitives';
import { RowListSkeleton } from '@/components/account/ui/skeletons';

export default function AddressesPage() {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Address | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Auth is via HttpOnly cookies attached by /api/proxy server-side — there is no
  // client-readable access token to gate on (clientAuth.getAccessToken() always
  // returns null), so these calls pass '' and rely on the proxy for auth.
  const loadAddresses = async () => {
    setLoadError(false);
    try {
      const res = await accountApi.getAddresses('');
      setAddresses(res.data ?? []);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAddresses();
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm('Remove this address?')) return;
    setActionError(null);
    try {
      await accountApi.deleteAddress(id, '');
      loadAddresses();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove address');
    }
  };

  // The backend's AddressDto is a strict allow-list (fullName, phone, line1, line2,
  // city, state, postalCode, country, isDefault) with forbidNonWhitelisted — spreading
  // the full Address object (which also carries id/email/landmark/type from
  // addressSchema) tripped a 400 that was never surfaced, so "Set default" silently
  // did nothing. Send only the whitelisted fields.
  const handleSetDefault = async (address: Address) => {
    if (!address.id) return;
    setActionError(null);
    try {
      await accountApi.updateAddress(
        address.id,
        {
          fullName: address.fullName,
          phone: address.phone,
          line1: address.line1,
          line2: address.line2,
          city: address.city,
          state: address.state,
          postalCode: address.postalCode,
          country: address.country,
          isDefault: true,
        },
        '',
      );
      loadAddresses();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to set default address');
    }
  };

  const formOpen = showForm || editing !== null;

  // Default first — it is the one that gets used, so it is the one to check.
  const ordered = [...addresses].sort(
    (a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)),
  );

  return (
    <>
      <PageIntro
        title="Addresses"
        description="Where we deliver your orders"
        backHref="/account"
        action={
          !formOpen && addresses.length > 0 ? (
            <Button size="sm" onClick={() => setShowForm(true)} className="gap-1.5">
              <Plus className="h-4 w-4" aria-hidden />
              Add address
            </Button>
          ) : undefined
        }
      />

      {actionError && <InlineError message={actionError} />}

      {formOpen && (
        <Panel className="mb-5 p-4 sm:p-5">
          <h2 className="mb-4 text-base font-semibold tracking-tight">
            {editing ? 'Edit address' : 'New address'}
          </h2>
          <AddressForm
            address={editing ?? undefined}
            onSuccess={() => {
              setShowForm(false);
              setEditing(null);
              loadAddresses();
            }}
            onCancel={() => {
              setShowForm(false);
              setEditing(null);
            }}
          />
        </Panel>
      )}

      {loading ? (
        <RowListSkeleton rows={2} />
      ) : loadError ? (
        <InlineError message="We couldn't load your addresses right now.">
          <button
            type="button"
            onClick={loadAddresses}
            className="shrink-0 font-semibold underline underline-offset-2"
          >
            Try again
          </button>
        </InlineError>
      ) : ordered.length > 0 ? (
        <Panel>
          <ul className="divide-y divide-border/70">
            {ordered.map((address) => (
              <li key={address.id} className="min-w-0 p-4">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="min-w-0 break-words text-sm font-semibold text-foreground">
                    {address.fullName}
                  </p>
                  {address.isDefault && (
                    <span className="shrink-0 rounded-full bg-spark-500/20 px-2 py-0.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-foreground">
                      Default
                    </span>
                  )}
                </div>
                {/* `break-words`, not `truncate`: an address that is cut off
                    is useless, and these wrap to at most three lines. */}
                <p className="mt-1 break-words text-sm leading-relaxed text-muted-foreground">
                  {address.line1}
                  {address.line2 ? `, ${address.line2}` : ''}
                  <br />
                  {address.city}, {address.state} —{' '}
                  <span className="tabular-nums">{address.postalCode}</span>
                </p>
                <p className="mt-1 text-sm tabular-nums text-muted-foreground">{address.phone}</p>

                <div className="-mx-2 mt-2 flex flex-wrap items-center">
                  <Button variant="ghost" size="sm" onClick={() => setEditing(address)}>
                    Edit
                  </Button>
                  {!address.isDefault && address.id && (
                    <Button variant="ghost" size="sm" onClick={() => handleSetDefault(address)}>
                      Set as default
                    </Button>
                  )}
                  {address.id && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-ember-700"
                      onClick={() => handleDelete(address.id!)}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      ) : !formOpen ? (
        <Panel>
          <AccountEmpty
            icon={MapPinOff}
            title="No addresses saved"
            description="Save one now and checkout becomes a single tap."
            action={
              <Button onClick={() => setShowForm(true)} className="gap-1.5">
                <Plus className="h-4 w-4" aria-hidden />
                Add address
              </Button>
            }
          />
        </Panel>
      ) : null}
    </>
  );
}
