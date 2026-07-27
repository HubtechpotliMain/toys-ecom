import { Share2 } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function MarketingReferralsPage() {
  return (
    <EnterpriseModulePage
      title="Referrals"
      description="Refer-a-friend programs, referral codes, and reward tracking."
      icon={Share2}
      emptyTitle="No referral program"
      emptyDescription="Referral rules and reward ledgers will display here when the referral module is enabled."
      primaryAction={{ href: '/marketing', label: 'Marketing hub' }}
      related={[
        { href: '/coupons', label: 'Coupons' },
        { href: '/customers', label: 'Customers' },
      ]}
    />
  );
}
