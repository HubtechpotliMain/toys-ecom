'use client';

import { Button } from '@repo/ui/button';
import { clientAuth } from '@/lib/auth-client';

export function OrderInvoiceButton({ orderId }: { orderId: string }) {
  const download = async () => {
    const token = clientAuth.getAccessToken();
    if (!token) return;
    const base = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';
    const res = await fetch(`${base}/orders/${orderId}/invoice`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-${orderId}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Button type="button" variant="outline" size="sm" onClick={download}>
      Download invoice
    </Button>
  );
}
