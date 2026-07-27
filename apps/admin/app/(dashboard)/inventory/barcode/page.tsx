import { ScanBarcode } from 'lucide-react';
import { EnterpriseModulePage } from '@/components/enterprise-module-page';

export default function InventoryBarcodePage() {
  return (
    <EnterpriseModulePage
      title="Barcode & SKU Labels"
      description="Generate and print barcodes for variants across warehouses."
      icon={ScanBarcode}
      emptyTitle="Barcode tooling not connected"
      emptyDescription="Scan-to-pick and label printing will be available here. Assign SKUs and barcodes per variant from the product editor."
      primaryAction={{ href: '/inventory', label: 'Stock' }}
      related={[
        { href: '/warehouses', label: 'Warehouses' },
        { href: '/products', label: 'Products' },
      ]}
    />
  );
}
