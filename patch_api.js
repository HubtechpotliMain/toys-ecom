
const fs = require('fs');
const content = fs.readFileSync('c:/Toy E com/apps/web/lib/api.ts', 'utf8');

const replacement = \export const pricingApi = {
  validateCoupon: (code: string, subtotal: number, token?: string) =>
    apiFetch<{ code: string; discount: string; type: string }>('/coupons/validate', {
      method: 'POST',
      body: { code, subtotal },
      token,
    }),

  availableCoupons: (token?: string) =>
    apiFetch<Array<{
      code: string;
      description: string | null;
      type: string;
      value: string;
      minOrderAmount: string | null;
      maxDiscount: string | null;
      expiresAt: string | null;
      perUserLimit: number | null;
      usageLimit: number | null;
      usageCount: number;
    }>>('/coupons/available', {
      token,
    }),
};\;

const targetRegex = /export const pricingApi = \{[\s\S]*?validateCoupon:[\s\S]*?\}\);?\n\};/g;

if (!targetRegex.test(content)) {
  console.log('Target not found');
  process.exit(1);
}

const newContent = content.replace(targetRegex, replacement);
fs.writeFileSync('c:/Toy E com/apps/web/lib/api.ts', newContent);
console.log('Fixed api.ts');

