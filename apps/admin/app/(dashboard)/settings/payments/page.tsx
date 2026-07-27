import { CircleDollarSign } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function SettingsPaymentsPage() {
  return (
    <EnterpriseModulePage
      title="Payment Settings"
      description="Payment gateways, capture modes, and refund policies."
      icon={CircleDollarSign}
      emptyTitle="Payment providers not listed"
      emptyDescription="Configure Razorpay, COD, and other gateways here. Order payment status is visible on each order detail page."
      primaryAction={{ href: '/orders', label: 'Orders' }}
      related={[
        { href: '/orders/refunds', label: 'Refunds' },
        { href: '/settings', label: 'General settings' },
      ]}
    />
  );
}
