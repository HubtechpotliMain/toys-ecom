'use client';

import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@repo/ui/button';
import { Card, CardContent } from '@repo/ui/card';
import { AddressForm } from '@/components/account/AddressForm';
import { accountApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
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

  const loadAddresses = async () => {
    const token = clientAuth.getAccessToken();
    if (!token) return;
    setLoadError(false);
    try {
      const res = await accountApi.getAddresses(token);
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
    const token = clientAuth.getAccessToken();
    if (!token) return;
    await accountApi.deleteAddress(id, token);
    loadAddresses();
  };

  const handleSetDefault = async (address: Address) => {
    const token = clientAuth.getAccessToken();
    if (!token || !address.id) return;
    await accountApi.updateAddress(address.id, { ...address, isDefault: true }, token);
    loadAddresses();
  };

  return (
    <>
      <PageHeader title="Addresses" description="Manage your shipping addresses">
        {!showForm && !editing && (
          <Button onClick={() => setShowForm(true)}>Add address</Button>
        )}
      </PageHeader>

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
