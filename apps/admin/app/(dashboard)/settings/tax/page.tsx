import { Receipt } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function SettingsTaxPage() {
  return (
    <EnterpriseModulePage
      title="Tax Settings"
      description="GST/VAT rates, tax classes, and inclusive vs exclusive pricing rules."
      icon={Receipt}
      emptyTitle="Tax configuration not loaded"
      emptyDescription="Tax zones, rates, and product tax classes will be managed here. General store settings may include default tax behavior."
      primaryAction={{ href: '/settings', label: 'General settings' }}
      related={[
        { href: '/orders', label: 'Orders' },
        { href: '/analytics/sales', label: 'Revenue' },
      ]}
    />
  );
}
