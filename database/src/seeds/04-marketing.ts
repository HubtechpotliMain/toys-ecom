import { banners, coupons, promotions } from '../schema';
import type { SeedContext } from './types';

export async function seedMarketing({ db }: SeedContext) {
  await db
    .insert(coupons)
    .values([
      {
        code: 'WELCOME10',
        description: '10% off first order',
        type: 'percentage',
        value: '10',
        minOrderAmount: '500',
        maxDiscount: '200',
        usageLimit: 1000,
        isActive: true,
      },
      {
        code: 'FLAT100',
        description: '₹100 off orders above ₹999',
        type: 'fixed',
        value: '100',
        minOrderAmount: '999',
        isActive: true,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(promotions)
    .values({
      name: 'Summer Sale',
      slug: 'summer-sale',
      description: 'Seasonal promotion',
      discountType: 'percentage',
      discountValue: '15',
      isActive: true,
    })
    .onConflictDoNothing();

  await db
    .insert(banners)
    .values({
      title: 'Welcome to Khilona Junction',
      imageUrl: 'https://placehold.co/1200x400/1e40af/white?text=Summer+Sale',
      linkUrl: '/collections/summer-sale',
      sortOrder: 0,
      isActive: true,
    })
    .onConflictDoNothing();
}
