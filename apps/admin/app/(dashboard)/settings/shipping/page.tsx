import { Truck } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function SettingsShippingPage() {
  return (
    <EnterpriseModulePage
      title="Shipping Settings"
      description="Shipping zones, rates, couriers, and fulfillment defaults."
      icon={Truck}
      emptyTitle="Shipping rules not configured"
      emptyDescription="Define zones, flat-rate or weight-based fees, and default couriers here. Shipments are created from the fulfillment queue."
      primaryAction={{ href: '/fulfillment', label: 'Fulfillment' }}
      related={[
        { href: '/warehouses', label: 'Warehouses' },
        { href: '/settings', label: 'General settings' },
      ]}
    />
  );
}
