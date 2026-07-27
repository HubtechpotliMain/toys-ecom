import { Layers } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function VariantsPage() {
  return (
    <EnterpriseModulePage
      title="Variants"
      description="Product variant overview. The variant matrix (SKU combinations, pricing, and inventory) is managed per product in the PLM wizard."
      icon={Layers}
      emptyTitle="Variants are managed per product"
      emptyDescription="There is no global variant list. Open a product to define attributes, generate the variant matrix, set prices, and assign barcodes for each SKU."
      primaryAction={{ href: '/products', label: 'Browse products' }}
      related={[{ href: '/inventory', label: 'Stock levels' }]}
    />
  );
}
