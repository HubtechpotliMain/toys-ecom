import { eq } from 'drizzle-orm';
import { productRelations, productSpecifications, products, productVideos } from '../schema';
import type { SeedContext } from './types';

const SAMPLE_PDP = {
  perfectFor: ['Birthday gifts', 'Return gifts', 'STEM learning', 'Festival celebrations'],
  developmentBenefits: [
    { title: 'Creativity', description: 'Encourages imaginative play and storytelling', icon: 'palette' },
    { title: 'Motor Skills', description: 'Builds fine and gross motor coordination', icon: 'hand' },
    { title: 'STEM Skills', description: 'Introduces early science and engineering concepts', icon: 'flask' },
    { title: 'Problem Solving', description: 'Develops logical thinking through play', icon: 'puzzle' },
  ],
  sizeComparison: {
    label: 'Fits in your palm',
    description: 'Approximate size of an adult hand — easy to carry and store',
    imageUrl: 'https://placehold.co/400x200/e2e8f0/64748b?text=Size+Guide',
  },
  boxContents: [
    { name: 'Main toy unit', quantity: 1 },
    { name: 'Instruction manual', quantity: 1 },
    { name: 'Sticker sheet', quantity: 1 },
  ],
  parentHighlights: [
    'Keeps kids engaged for hours',
    'Durable build quality',
    'Great value for money',
  ],
  highlights: [
    { title: 'Premium Quality', description: 'Made with child-safe, non-toxic materials' },
    { title: 'Easy Assembly', description: 'Quick setup — ready to play in minutes' },
  ],
  faqs: [
    { question: 'Is this toy safe for toddlers?', answer: 'Yes, it meets Indian toy safety standards. Always supervise children under 3.' },
    { question: 'What batteries are required?', answer: 'Most variants do not require batteries. Check the specifications tab for details.' },
  ],
};

export async function seedPdpContent({ db }: SeedContext) {
  if (process.env['SEED_DEMO_PRODUCTS'] !== 'true' && process.env['SEED_DEMO_PRODUCTS'] !== '1') {
    console.log('[seed] pdp-content: skipped (requires SEED_DEMO_PRODUCTS=true)');
    return { pdpProducts: 0 };
  }
  const pilotSlugs = ['demo-product-1', 'demo-product-2', 'demo-product-3', 'demo-product-4', 'demo-product-5'];
  const allPilots = [];
  for (const slug of pilotSlugs) {
    const [p] = await db.select().from(products).where(eq(products.slug, slug)).limit(1);
    if (p) allPilots.push(p);
  }

  for (const product of allPilots) {
    await db.update(products).set({ pdpContent: SAMPLE_PDP }).where(eq(products.id, product.id));

    await db.insert(productSpecifications).values([
      { productId: product.id, specKey: 'Material', specValue: 'ABS Plastic, child-safe', sortOrder: 0 },
      { productId: product.id, specKey: 'Dimensions', specValue: '25 × 15 × 10 cm', sortOrder: 1 },
      { productId: product.id, specKey: 'Weight', specValue: '450 g', sortOrder: 2 },
      { productId: product.id, specKey: 'Country of Origin', specValue: 'India', sortOrder: 3 },
    ]).onConflictDoNothing();

    await db.insert(productVideos).values({
      productId: product.id,
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      thumbnailUrl: `https://placehold.co/800x450/1e40af/white?text=Product+Video`,
      title: 'Product demo',
      sortOrder: 0,
    }).onConflictDoNothing();
  }

  if (allPilots.length >= 2) {
    await db.insert(productRelations).values({
      productId: allPilots[0]!.id,
      relatedProductId: allPilots[1]!.id,
      type: 'similar',
      sortOrder: 0,
    }).onConflictDoNothing();
    await db.insert(productRelations).values({
      productId: allPilots[0]!.id,
      relatedProductId: allPilots[2]?.id ?? allPilots[1]!.id,
      type: 'also_bought',
      sortOrder: 0,
    }).onConflictDoNothing();
  }

  return { pdpProducts: allPilots.length };
}
