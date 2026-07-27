import { Megaphone } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function MarketingCampaignsPage() {
  return (
    <EnterpriseModulePage
      title="Campaigns"
      description="Multi-channel marketing campaigns with scheduling and audience targeting."
      icon={Megaphone}
      emptyTitle="No campaigns"
      emptyDescription="Campaigns will list here once created. Use AI Marketing or promotions to draft offers first."
      primaryAction={{ href: '/marketing', label: 'Marketing hub' }}
      related={[
        { href: '/marketing/email', label: 'Email' },
        { href: '/marketing/ai', label: 'AI Marketing' },
      ]}
    />
  );
}
