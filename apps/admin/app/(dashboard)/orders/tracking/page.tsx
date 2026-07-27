import { Search } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function OrdersTrackingPage() {
  return (
    <EnterpriseModulePage
      title="Shipment Tracking"
      description="Track AWB and courier status for outbound orders."
      icon={Search}
      emptyTitle="No tracking events loaded"
      emptyDescription="Shipment tracking is managed from fulfillment and individual order pages. Open an order to view AWB, courier, and live tracking updates."
      primaryAction={{ href: '/fulfillment', label: 'Fulfillment queue' }}
      related={[
        { href: '/orders', label: 'Orders' },
        { href: '/fulfillment', label: 'Shipments' },
      ]}
    />
  );
}
