import { ArrowLeftRight } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function InventoryTransfersPage() {
  return (
    <EnterpriseModulePage
      title="Stock Transfers"
      description="Move inventory between warehouses and locations. Requires inventory:write permission."
      icon={ArrowLeftRight}
      emptyTitle="No transfer orders"
      emptyDescription="Inter-warehouse transfers will appear here once created. Use warehouses to configure source and destination locations."
      primaryAction={{ href: '/warehouses', label: 'Warehouses' }}
      related={[
        { href: '/inventory', label: 'Stock' },
        { href: '/inventory/purchase-orders', label: 'Purchase orders' },
      ]}
    />
  );
}
