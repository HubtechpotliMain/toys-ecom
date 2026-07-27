import { FileText } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function InventoryPurchaseOrdersPage() {
  return (
    <EnterpriseModulePage
      title="Purchase Orders"
      description="Create and track inbound POs from suppliers into warehouse locations."
      icon={FileText}
      emptyTitle="No purchase orders"
      emptyDescription="Purchase orders for replenishment will list here. Link suppliers and warehouses before raising POs."
      primaryAction={{ href: '/inventory/suppliers', label: 'Suppliers' }}
      related={[
        { href: '/warehouses', label: 'Warehouses' },
        { href: '/inventory', label: 'Stock' },
      ]}
    />
  );
}
