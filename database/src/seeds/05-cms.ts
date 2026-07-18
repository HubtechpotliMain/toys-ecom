import { and, asc, eq, isNull } from 'drizzle-orm';
import {
  blogs,
  categories,
  faqs,
  homepageCategoryItems,
  homepageSections,
  pages,
  policies,
} from '../schema';
import type { SeedContext } from './types';

const SHOP_BY_CATEGORY_CONFIG = {
  enabled: true,
  heading: 'Shop by Category',
  subtitle: 'Choose your next destination and discover toys for every imagination.',
  maxCategories: 10,
  desktopColumns: 5,
  tabletColumns: 4,
  mobileColumns: 3,
  padding: 'py-16 md:py-24',
  background: 'bg-background',
};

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

  const existingSection = await db
    .select({ id: homepageSections.id })
    .from(homepageSections)
    .where(eq(homepageSections.type, 'shop_by_category'))
    .limit(1);

  let sectionId = existingSection[0]?.id;

  if (!sectionId) {
    const [section] = await db
      .insert(homepageSections)
      .values({
        type: 'shop_by_category',
        title: SHOP_BY_CATEGORY_CONFIG.heading,
        config: JSON.stringify(SHOP_BY_CATEGORY_CONFIG),
        sortOrder: 30,
        isActive: true,
      })
      .returning({ id: homepageSections.id });
    sectionId = section?.id;
  }

  if (sectionId) {
    const activeCategories = await db
      .select({ id: categories.id })
      .from(categories)
      .where(and(isNull(categories.deletedAt), eq(categories.isActive, true)))
      .orderBy(asc(categories.sortOrder))
      .limit(SHOP_BY_CATEGORY_CONFIG.maxCategories);

    for (let i = 0; i < activeCategories.length; i++) {
      const category = activeCategories[i]!;
      await db
        .insert(homepageCategoryItems)
        .values({
          sectionId,
          categoryId: category.id,
          sortOrder: i,
        })
        .onConflictDoNothing();
    }
  }
}
