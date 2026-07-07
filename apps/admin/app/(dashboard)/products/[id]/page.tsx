import { use } from 'react';
import { ProductWizard } from '@/components/products/product-wizard';

export default function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <ProductWizard mode="edit" productId={id} />;
}
