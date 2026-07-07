import type { Meta, StoryObj } from '@storybook/react';

const meta: Meta = {
  title: 'Brand/Typography',
  parameters: { layout: 'padded' },
};

export default meta;
type Story = StoryObj;

export const CommerceRoles: Story = {
  render: () => (
    <div className="mx-auto max-w-md space-y-6 rounded-friendly border border-border bg-surface-snow p-comfort shadow-soft">
      <div>
        <p className="mb-1 text-label text-muted-foreground">text-section-title</p>
        <h2 className="text-section-title">New arrivals</h2>
      </div>
      <div>
        <p className="mb-1 text-label text-muted-foreground">text-product-name</p>
        <h3 className="text-product-name">
          Wooden Building Blocks Set — 100 Pieces Educational Toy for Kids Ages 3+
        </h3>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-price">₹1,299</span>
        <span className="text-price-compare">₹1,599</span>
        <span className="text-discount">-19%</span>
      </div>
      <div className="space-y-1">
        <p className="text-body-lg">Body large — comfortable reading for descriptions.</p>
        <p className="text-body-md">Body medium — default paragraph text.</p>
        <p className="text-body-sm text-muted-foreground">Body small — secondary information.</p>
        <p className="text-label uppercase text-muted-foreground">Label — metadata</p>
      </div>
    </div>
  ),
};

export const DisplayScale: Story = {
  render: () => (
    <div className="space-y-4 p-6">
      <p className="text-display-xl font-display">Display XL</p>
      <p className="text-display-lg font-display">Display LG</p>
      <p className="text-heading-lg">Heading LG</p>
      <p className="text-heading-md">Heading MD</p>
    </div>
  ),
};
