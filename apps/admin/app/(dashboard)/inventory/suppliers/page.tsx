import { Building2 } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function InventorySuppliersPage() {
  return (
    <EnterpriseModulePage
      title="Suppliers"
      description="Vendor directory for purchase orders and inbound receiving."
      icon={Building2}
      emptyTitle="No suppliers configured"
      emptyDescription="Add supplier contacts, lead times, and default warehouses here once the procurement module is connected."
      primaryAction={{ href: '/inventory/purchase-orders', label: 'Purchase orders' }}
      related={[{ href: '/inventory', label: 'Stock' }]}
    />
  );
}
