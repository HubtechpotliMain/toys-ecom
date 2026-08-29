'use client';

import { Button } from '@repo/ui/button';

export function OrderInvoiceButton({ orderId }: { orderId: string }) {
  const download = async () => {
    // Route through the BFF proxy so the HttpOnly access-token cookie is attached
    // server-side — a direct fetch to the API here never carried a valid Authorization
    // header, since the client-side token is never readable from JS.
    const res = await fetch(`/api/proxy/orders/${orderId}/invoice`, {
      credentials: 'include',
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
