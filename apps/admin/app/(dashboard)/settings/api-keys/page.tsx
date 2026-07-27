import { Key } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function SettingsApiKeysPage() {
  return (
    <EnterpriseModulePage
      title="API Keys"
      description="Programmatic access keys for integrations and headless clients."
      icon={Key}
      emptyTitle="No API keys issued"
      emptyDescription="Create and rotate API keys with scoped permissions. Keys are stored hashed — only shown once at creation."
      primaryAction={{ href: '/settings/webhooks', label: 'Webhooks' }}
      related={[
        { href: '/audit-logs', label: 'Audit logs' },
        { href: '/settings/security', label: 'Security' },
      ]}
    />
  );
}
