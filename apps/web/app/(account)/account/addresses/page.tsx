'use client';

import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@repo/ui/button';
import { Card, CardContent } from '@repo/ui/card';
import { AddressForm } from '@/components/account/AddressForm';
import { accountApi } from '@/lib/api';
import type { Address } from '@repo/types';
import { EmptyState } from '@/components/common/EmptyState';
import { Badge } from '@repo/ui/badge';
import { LoadingRows } from '@/components/common/LoadingRows';
import { ErrorState } from '@repo/ui/empty-state';

export default function AddressesPage() {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Address | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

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

  const [actionError, setActionError] = useState<string | null>(null);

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

  return (
    <>
      <PageHeader title="Addresses" description="Manage your shipping addresses">
        {!showForm && !editing && (
          <Button onClick={() => setShowForm(true)}>Add address</Button>
        )}
      </PageHeader>

      {actionError && (
        <p className="mb-4 text-sm text-destructive" role="alert">{actionError}</p>
      )}

      {(showForm || editing) && (
        <Card className="mb-6">
          <CardContent className="p-6">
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
          </CardContent>
        </Card>
      )}

      {loading ? (
        <LoadingRows rows={3} />
      ) : loadError ? (
        <ErrorState message="We couldn't load your addresses right now." onRetry={loadAddresses} />
      ) : addresses.length > 0 ? (
        <div className="space-y-4">
          {addresses.map((address) => (
            <Card key={address.id}>
              <CardContent className="flex items-start justify-between gap-4 p-4">
                <div className="text-sm">
                  <div className="mb-1 flex items-center gap-2">
                    <p className="font-medium">{address.fullName}</p>
                    {address.isDefault && <Badge variant="secondary">Default</Badge>}
                  </div>
                  <p className="text-muted-foreground">{address.line1}</p>
                  {address.line2 && <p className="text-muted-foreground">{address.line2}</p>}
                  <p className="text-muted-foreground">
                    {address.city}, {address.state} {address.postalCode}
                  </p>
                  <p className="text-muted-foreground">{address.phone}</p>
                </div>
                <div className="flex shrink-0 flex-col gap-1">
                  <Button variant="ghost" size="sm" onClick={() => setEditing(address)}>Edit</Button>
                  {!address.isDefault && address.id && (
                    <Button variant="ghost" size="sm" onClick={() => handleSetDefault(address)}>
                      Set default
                    </Button>
                  )}
                  {address.id && (
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => handleDelete(address.id!)}>
                      Remove
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : !showForm ? (
        <div className="text-center">
          <EmptyState title="No addresses saved" description="Add a shipping address for faster checkout." actionLabel="Add address" actionHref="/account/addresses" />
          <Button className="mt-4" onClick={() => setShowForm(true)}>Add address</Button>
        </div>
      ) : null}
    </>
  );
}
