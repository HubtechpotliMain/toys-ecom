import { Users } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function CustomerGroupsPage() {
  return (
    <EnterpriseModulePage
      title="Customer Groups"
      description="Segment customers for pricing, promotions, and B2B accounts."
      icon={Users}
      emptyTitle="No customer groups"
      emptyDescription="Groups such as wholesale, VIP, or region-based segments will appear here once configured."
      primaryAction={{ href: '/customers', label: 'All customers' }}
      related={[
        { href: '/marketing/campaigns', label: 'Campaigns' },
        { href: '/marketing/promotions', label: 'Promotions' },
      ]}
    />
  );
}
