import { ClipboardList } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function InventoryReservationsPage() {
  return (
    <EnterpriseModulePage
      title="Stock Reservations"
      description="View and manage inventory holds for unpaid orders, allocations, and checkout sessions."
      icon={ClipboardList}
      emptyTitle="No active reservations"
      emptyDescription="Reservations temporarily lock stock while orders are being placed or fulfilled. When the API is connected, holds by warehouse and variant will list here."
      primaryAction={{ href: '/inventory', label: 'Stock levels' }}
      related={[
        { href: '/orders', label: 'Orders' },
        { href: '/warehouses', label: 'Warehouses' },
      ]}
    />
  );
}
