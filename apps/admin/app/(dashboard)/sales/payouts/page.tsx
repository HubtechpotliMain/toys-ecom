import { CircleDollarSign } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function SalesPayoutsPage() {
  return (
    <EnterpriseModulePage
      title="Payouts"
      description="Seller and marketplace payout batches, settlement reports, and reconciliation."
      icon={CircleDollarSign}
      emptyTitle="No payout batches"
      emptyDescription="Payout schedules and transfer history will list here when marketplace settlements are enabled."
      primaryAction={{ href: '/analytics/sales', label: 'Revenue analytics' }}
      related={[
        { href: '/orders', label: 'Orders' },
        { href: '/settings/payments', label: 'Payments' },
      ]}
    />
  );
}
