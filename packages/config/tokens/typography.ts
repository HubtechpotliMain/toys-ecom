export const fontFamily = {
  display: 'var(--font-display), system-ui, sans-serif',
  sans: 'var(--font-sans), system-ui, sans-serif',
  mono: 'var(--font-mono), ui-monospace, monospace',
} as const;

export const fontSize = {
  'display-xl': ['3rem', { lineHeight: '1.1', fontWeight: '700', letterSpacing: '-0.02em' }],
  'display-lg': ['2.25rem', { lineHeight: '1.15', fontWeight: '700', letterSpacing: '-0.02em' }],
  'heading-lg': ['1.5rem', { lineHeight: '1.3', fontWeight: '600' }],
  'heading-md': ['1.25rem', { lineHeight: '1.35', fontWeight: '600' }],
  'body-lg': ['1.125rem', { lineHeight: '1.6', fontWeight: '400' }],
  'body-md': ['1rem', { lineHeight: '1.6', fontWeight: '400' }],
  'body-sm': ['0.875rem', { lineHeight: '1.5', fontWeight: '400' }],
  label: ['0.75rem', { lineHeight: '1.4', fontWeight: '500', letterSpacing: '0.05em' }],
  tiny: ['0.6875rem', { lineHeight: '1.4', fontWeight: '500' }],
  'product-name': ['0.875rem', { lineHeight: '1.35', fontWeight: '600' }],
  price: ['1rem', { lineHeight: '1.2', fontWeight: '700' }],
  'price-compare': ['0.75rem', { lineHeight: '1.4', fontWeight: '400' }],
  discount: ['0.75rem', { lineHeight: '1.4', fontWeight: '600' }],
  'section-title': ['2.25rem', { lineHeight: '1.15', fontWeight: '700', letterSpacing: '-0.02em' }],
};

export const fontWeight = {
  normal: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;
