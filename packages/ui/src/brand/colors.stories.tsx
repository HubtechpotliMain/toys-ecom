import type { Meta, StoryObj } from '@storybook/react';
import React from 'react';
import { brandColors } from '@repo/config/tokens';

const swatchFamilies = [
  { name: 'joy', label: 'Joy (CTA coral)' },
  { name: 'trust', label: 'Trust (blue)' },
  { name: 'spark', label: 'Spark (highlights)' },
  { name: 'wonder', label: 'Wonder (premium)' },
  { name: 'forest', label: 'Forest (success)' },
] as const;

function ColorSwatches({ mode }: { mode: 'light' | 'dark' }) {
  React.useEffect(() => {
    document.documentElement.classList.toggle('dark', mode === 'dark');
  }, [mode]);

  const shades = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900'] as const;

  return (
    <div className="space-y-8 p-6">
      {swatchFamilies.map(({ name, label }) => {
        const scale = brandColors[name as keyof typeof brandColors];
        if (!scale || typeof scale !== 'object') return null;
        return (
          <section key={name}>
            <h3 className="mb-3 text-heading-md">{label}</h3>
            <div className="flex flex-wrap gap-2">
              {shades.map((shade) => {
                const hex = (scale as Record<string, string>)[shade];
                if (!hex) return null;
                return (
                  <div key={shade} className="w-16 text-center">
                    <div
                      className="h-12 w-16 rounded-friendly border border-border shadow-soft"
                      style={{ backgroundColor: hex }}
                    />
                    <p className="mt-1 text-tiny">{shade}</p>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
      <section>
        <h3 className="mb-3 text-heading-md">Surfaces</h3>
        <div className="flex flex-wrap gap-4">
          {['bg-surface-cloud', 'bg-surface-snow', 'bg-surface-mist'].map((cls) => (
            <div key={cls} className={`h-16 w-32 rounded-friendly border border-border ${cls}`}>
              <span className="p-2 text-tiny">{cls}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

const meta: Meta = {
  title: 'Brand/Colors',
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj;

export const Light: Story = {
  render: () => <ColorSwatches mode="light" />,
};

export const Dark: Story = {
  render: () => <ColorSwatches mode="dark" />,
};
