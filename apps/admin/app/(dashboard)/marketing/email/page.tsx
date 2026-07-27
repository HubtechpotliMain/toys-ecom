import { Mail } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function MarketingEmailPage() {
  return (
    <EnterpriseModulePage
      title="Email Marketing"
      description="Newsletters, transactional templates, and broadcast sends."
      icon={Mail}
      emptyTitle="No email programs"
      emptyDescription="Email lists, templates, and send history will appear here. Notifications handles transactional broadcasts today."
      primaryAction={{ href: '/notifications', label: 'Notifications' }}
      related={[
        { href: '/marketing/campaigns', label: 'Campaigns' },
        { href: '/marketing/ai', label: 'AI copy' },
      ]}
    />
  );
}
