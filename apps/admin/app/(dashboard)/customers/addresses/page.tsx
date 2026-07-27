import { Home } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function CustomerAddressesPage() {
  return (
    <EnterpriseModulePage
      title="Customer Addresses"
      description="Cross-customer view of saved shipping and billing addresses."
      icon={Home}
      emptyTitle="No address directory"
      emptyDescription="Addresses are stored on customer profiles. Use the customers list to open a profile and manage saved addresses."
      primaryAction={{ href: '/customers', label: 'Customers' }}
      related={[{ href: '/orders', label: 'Orders' }]}
    />
  );
}
