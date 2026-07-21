import {
  banners,
  coupons,
  marketingAutomationSteps,
  marketingAutomationWorkflows,
  marketingSegments,
  promotions,
} from '../schema';
import type { SeedContext } from './types';

export async function seedMarketing({ db }: SeedContext) {
  await db
    .insert(coupons)
    .values([
      {
        code: 'WELCOME10',
        description: '10% off first order',
        type: 'percentage',
        category: 'first_order',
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
      promotionType: 'seasonal',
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

  // Event-driven segments
  await db.insert(marketingSegments).values([
    { name: 'New Customers', slug: 'new-customers', description: 'Registered in last 30 days', segmentType: 'dynamic', isActive: true },
    { name: 'Returning Customers', slug: 'returning-customers', description: 'Placed at least one order', segmentType: 'dynamic', isActive: true },
    { name: 'Cart Abandoners', slug: 'cart-abandoners', description: 'Abandoned cart in last 7 days', segmentType: 'dynamic', isActive: true },
  ]).onConflictDoNothing();

  // Welcome automation workflow (event-driven)
  const [welcomeWorkflow] = await db.insert(marketingAutomationWorkflows).values({
    name: 'Welcome Onboarding',
    slug: 'welcome-onboarding',
    description: 'Welcome email + segment on registration',
    triggerEvent: 'customer.registered',
    status: 'active',
    isActive: true,
  }).onConflictDoNothing().returning();

  if (welcomeWorkflow) {
    await db.insert(marketingAutomationSteps).values([
      {
        workflowId: welcomeWorkflow.id,
        stepType: 'add_to_segment',
        stepConfig: { segmentSlug: 'new-customers' },
        sortOrder: 0,
      },
      {
        workflowId: welcomeWorkflow.id,
        stepType: 'send_notification',
        stepConfig: {
          title: 'Welcome to Khilona Junction, {{firstName}}!',
          message: 'Thanks for joining us. Explore our curated toys and enjoy WELCOME10 on your first order.',
          emailSubject: 'Welcome to Khilona Junction 🎁',
          emailBody: '<p>Hi {{firstName}},</p><p>Welcome to Khilona Junction! Use code <strong>WELCOME10</strong> for 10% off your first order.</p>',
          linkUrl: '/products',
        },
        sortOrder: 1,
      },
    ]).onConflictDoNothing();
  }
}
