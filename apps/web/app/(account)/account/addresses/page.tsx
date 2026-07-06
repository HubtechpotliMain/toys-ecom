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

export default function AddressesPage() {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadAddresses = async () => {
    const token = clientAuth.getAccessToken();
    if (!token) return;
    try {
      const res = await accountApi.getAddresses(token);
      setAddresses(res.data ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAddresses();
  }, []);

  const handleDelete = async (id: string) => {
    const token = clientAuth.getAccessToken();
    if (!token) return;
    await accountApi.deleteAddress(id, token);
    loadAddresses();
  };

  return (
    <>
      <PageHeader title="Addresses" description="Manage your shipping addresses">
        {!showForm && (
          <Button onClick={() => setShowForm(true)}>Add address</Button>
        )}
      </PageHeader>

      {showForm && (
        <Card className="mb-6">
          <CardContent className="p-6">
            <AddressForm
              onSuccess={() => {
                setShowForm(false);
                loadAddresses();
              }}
              onCancel={() => setShowForm(false)}
            />
          </CardContent>
        </Card>
      )}

      {loading ? (
        <p className="text-muted-foreground">Loading addresses...</p>
      ) : addresses.length > 0 ? (
        <div className="space-y-4">
          {addresses.map((address, i) => (
            <Card key={i}>
              <CardContent className="flex items-start justify-between p-4">
                <div className="text-sm">
                  <p className="font-medium">{address.fullName}</p>
                  <p className="text-muted-foreground">{address.line1}</p>
                  {address.line2 && <p className="text-muted-foreground">{address.line2}</p>}
                  <p className="text-muted-foreground">
                    {address.city}, {address.state} {address.postalCode}
                  </p>
                  <p className="text-muted-foreground">{address.phone}</p>
                </div>
                <Button variant="ghost" size="sm" className="text-destructive" onClick={() => handleDelete(String(i))}>
                  Remove
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : !showForm ? (
        <EmptyState title="No addresses saved" description="Add a shipping address for faster checkout." actionLabel="Add address" actionHref="#" />
      ) : null}
    </>
  );
}
