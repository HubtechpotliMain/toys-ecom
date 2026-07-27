import { Webhook } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function SettingsWebhooksPage() {
  return (
    <EnterpriseModulePage
      title="Webhooks"
      description="Outbound event subscriptions for orders, inventory, and catalog changes."
      icon={Webhook}
      emptyTitle="No webhook endpoints"
      emptyDescription="Register HTTPS endpoints and select event types. Delivery logs and retry controls will appear once endpoints are added."
      primaryAction={{ href: '/settings/api-keys', label: 'API keys' }}
      related={[
        { href: '/audit-logs', label: 'Audit logs' },
        { href: '/settings', label: 'General settings' },
      ]}
    />
  );
}
