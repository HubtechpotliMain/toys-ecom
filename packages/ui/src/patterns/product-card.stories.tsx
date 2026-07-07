import type { Meta, StoryObj } from '@storybook/react';
import { ProductCard } from '../patterns/product-card';
import { EmptyStateIllustrated } from '../patterns/empty-state-illustrated';
import { ShoppingBag } from 'lucide-react';

const meta: Meta<typeof ProductCard> = {
  title: 'Patterns/ProductCard',
  component: ProductCard,
  parameters: { layout: 'padded' },
};

export default meta;
type Story = StoryObj<typeof ProductCard>;

const sampleImage =
  'https://images.unsplash.com/photo-1558060370-d644479cb6f7?w=400&h=400&fit=crop';

export const Default: Story = {
  args: {
    href: '/products/wooden-blocks',
    name: 'Wooden Building Blocks Set',
    price: '₹1,299',
    comparePrice: '₹1,599',
    discountLabel: '-19%',
    brandName: 'FunCraft',
    imageUrl: sampleImage,
    featured: true,
  },
};

export const Grid: Story = {
  render: () => (
    <div className="grid max-w-4xl grid-cols-2 gap-breathe md:grid-cols-3">
      {[1, 2, 3].map((i) => (
        <ProductCard
          key={i}
          href={`/products/item-${i}`}
          name={`Toy Product ${i}`}
          price="₹999"
          imageUrl={sampleImage}
          brandName="Khilona"
        />
      ))}
    </div>
  ),
};

export const EmptyCart: Story = {
  render: () => (
    <EmptyStateIllustrated
      title="Your cart is empty"
      description="Add some toys to get started!"
      icon={ShoppingBag}
      primaryAction={{ label: 'Shop now', href: '#' }}
    />
  ),
};
