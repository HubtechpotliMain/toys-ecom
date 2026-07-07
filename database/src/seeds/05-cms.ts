import { blogs, faqs, pages, policies } from '../schema';
import type { SeedContext } from './types';

export async function seedCms({ db }: SeedContext) {
  await db
    .insert(pages)
    .values({
      title: 'About Us',
      slug: 'about',
      content: '<p>Khilona Junction is your premium toy destination.</p>',
      isPublished: true,
      publishedAt: new Date(),
    })
    .onConflictDoNothing();

  await db
    .insert(blogs)
    .values({
      title: 'Choosing Safe Toys for Kids',
      slug: 'choosing-safe-toys',
      content: '<p>Guide to age-appropriate and safe toys.</p>',
      excerpt: 'A parent guide to toy safety',
      isPublished: true,
      publishedAt: new Date(),
      authorName: 'Khilona Team',
    })
    .onConflictDoNothing();

  await db
    .insert(faqs)
    .values([
      {
        question: 'What is your return policy?',
        answer: 'Returns accepted within 7 days of delivery for unused items.',
        category: 'orders',
        sortOrder: 1,
        isActive: true,
      },
      {
        question: 'Do you offer free shipping?',
        answer: 'Free shipping on orders above ₹999.',
        category: 'shipping',
        sortOrder: 2,
        isActive: true,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(policies)
    .values({
      type: 'privacy',
      title: 'Privacy Policy',
      slug: 'privacy-policy',
      content: '<p>Your privacy matters to us.</p>',
      isActive: true,
      effectiveAt: new Date(),
    })
    .onConflictDoNothing();
}
