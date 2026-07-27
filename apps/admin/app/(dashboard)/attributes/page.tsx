import { Palette } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function AttributesPage() {
  return (
    <EnterpriseModulePage
      title="Attributes"
      description="Enterprise attribute system for defining product facets, filters, and variant dimensions. Requires attributes:read permission."
      icon={Palette}
      emptyTitle="No attribute definitions yet"
      emptyDescription="Attribute schemas (color, size, age range, material, etc.) will appear here once configured. Attributes drive category filters, variant matrices, and storefront faceted search."
      primaryAction={{ href: '/products', label: 'Manage products' }}
      related={[
        { href: '/categories', label: 'Categories' },
        { href: '/products', label: 'Products' },
      ]}
    />
  );
}
