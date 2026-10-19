'use client';

import { Copy, Mail, MapPin, Phone, User } from 'lucide-react';
import type { OrderDetail } from '@/lib/api';
import { DetailCard } from './order-detail-ui';
import { copyText } from './order-row-menu';

function CopyValue({ value, label, children }: { value: string; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => void copyText(value, label)}
      title={`Copy ${label.toLowerCase()}`}
      className="group inline-flex max-w-full items-center gap-1.5 rounded text-left hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="min-w-0 break-all">{children}</span>
      <Copy className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-70 group-focus-visible:opacity-70" aria-hidden />
    </button>
  );
}

/** Who ordered and where it is going — contact details copyable in one click. */
export function OrderCustomerCard({ order }: { order: OrderDetail }) {
  const a = order.shippingAddress ?? {};
  const line = [a['line1'], a['line2']].filter(Boolean).join(', ');
  const cityLine = [a['city'], a['state'], a['postalCode']].filter(Boolean).join(', ');
  const deliveryPhone = a['phone'] && a['phone'] !== order.customerPhone ? a['phone'] : null;
  return (
    <DetailCard title="Customer & delivery" icon={<User className="h-4 w-4" aria-hidden />}>
      <div className="space-y-2.5 text-sm">
        <p className="font-semibold">{order.customerName || a['fullName'] || '—'}</p>
        <ul className="space-y-1.5 text-[13px]">
          {order.customerPhone ? (
            <li className="flex items-center gap-2">
              <Phone className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <CopyValue value={order.customerPhone} label="Phone number">
                {order.customerPhone}
              </CopyValue>
            </li>
          ) : null}
          {order.customerEmail ? (
            <li className="flex items-center gap-2">
              <Mail className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <CopyValue value={order.customerEmail} label="Email">
                {order.customerEmail}
              </CopyValue>
            </li>
          ) : null}
        </ul>
        <div className="flex gap-2 border-t border-black/[0.06] pt-2.5 text-[13px]">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <address className="min-w-0 not-italic leading-snug">
            {a['fullName'] ? <p className="font-medium">{a['fullName']}</p> : null}
            {line ? <p className="text-muted-foreground">{line}</p> : null}
            {cityLine ? <p className="text-muted-foreground">{cityLine}</p> : null}
            {deliveryPhone ? <p className="text-muted-foreground">Deliver to: {deliveryPhone}</p> : null}
          </address>
        </div>
      </div>
    </DetailCard>
  );
}
