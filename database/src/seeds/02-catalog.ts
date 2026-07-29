import {
  brands,
  categories,
  productImages,
  products,
  productVariants,
  subcategories,
} from '../schema';
import type { SeedContext } from './types';

const CATEGORY_NAMES = [
  'Action Figures',
  'Building Blocks',
  'Dolls & Plush',
  'Educational Toys',
  'Outdoor Play',
  'Puzzles & Games',
  'Remote Control',
  'Arts & Crafts',
  'Baby Toys',
  'Collectibles',
];

const BRAND_NAMES = [
  'BrickMaster',
  'PlayVerse',
  'TinyTots',
  'HeroCraft',
  'WonderKids',
  'SmartPlay',
  'FunForge',
  'JoyBlocks',
  'StarToys',
  'LittleLegends',
  'MegaMinds',
  'CuddleCo',
  'SpeedRacers',
  'ArtSpark',
  'NaturePlay',
  'BrainBoost',
  'GalaxyToys',
  'MiniMech',
  'RainbowFun',
  'ClassicToys',
];

function slugify(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export async function seedCatalog({ db }: SeedContext) {
  const categoryRecords = [];
  for (let i = 0; i < CATEGORY_NAMES.length; i++) {
    const name = CATEGORY_NAMES[i]!;
    const [cat] = await db
      .insert(categories)
      .values({
        name,
        slug: slugify(name),
        description: `${name} for all ages`,
        isActive: true,
        sortOrder: i + 1,
      })
      .onConflictDoNothing()
      .returning();
    if (cat) categoryRecords.push(cat);
  }

  if (categoryRecords[0]) {
    await db
      .insert(subcategories)
      .values({
        categoryId: categoryRecords[0].id,
        name: 'Superheroes',
        slug: 'superheroes',
        isActive: true,
      })
      .onConflictDoNothing();
  }

  const brandRecords = [];
  for (const name of BRAND_NAMES) {
    const [brand] = await db
      .insert(brands)
      .values({
        name,
        slug: slugify(name),
        description: `${name} — trusted toy brand`,
        isActive: true,
      })
      .onConflictDoNothing()
      .returning();
    if (brand) brandRecords.push(brand);
  }

  let productCount = 0;
  // Demo catalog is opt-in — never re-pollute production with "Demo Product N".
  if (process.env['SEED_DEMO_PRODUCTS'] !== 'true' && process.env['SEED_DEMO_PRODUCTS'] !== '1') {
    console.log('[seed] catalog: skipping demo products (set SEED_DEMO_PRODUCTS=true to enable)');
    return { categoryRecords, brandRecords, productCount };
  }

  for (let i = 0; i < 50; i++) {
    const category = categoryRecords[i % categoryRecords.length];
    const brand = brandRecords[i % brandRecords.length];
    if (!category) continue;

    const name = `Demo Product ${i + 1}`;
    const slug = `demo-product-${i + 1}`;
    const [product] = await db
      .insert(products)
      .values({
        categoryId: category.id,
        brandId: brand?.id,
        name,
        slug,
        description: `Description for ${name}. A premium toy for kids.`,
        shortDescription: `Short description for ${name}`,
        basePrice: String(499 + i * 50),
        compareAtPrice: String(599 + i * 50),
        hsnCode: '9503',
        gstRate: '18.00',
        isActive: true,
        isFeatured: i < 10,
        ageMin: 36,
        ageMax: 144,
        metaTitle: `${name} | Khilona Junction`,
        metaDescription: `Buy ${name} online at Khilona Junction`,
      })
      .onConflictDoNothing()
      .returning();

    if (!product) continue;
    productCount++;

    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: product.id,
        sku: `DEMO-${String(i + 1).padStart(4, '0')}`,
        price: String(499 + i * 50),
        compareAtPrice: String(599 + i * 50),
        weightGrams: 500 + i * 10,
        attributes: { color: i % 2 === 0 ? 'Blue' : 'Red' },
        isDefault: true,
      })
      .onConflictDoNothing()
      .returning();

    await db
      .insert(productImages)
      .values({
        productId: product.id,
        url: `https://placehold.co/800x800/2563eb/white?text=Product+${i + 1}`,
        alt: name,
        sortOrder: 0,
        width: 800,
        height: 800,
      })
      .onConflictDoNothing();

    if (variant) {
      await db
        .insert(productVariants)
        .values({
          productId: product.id,
          sku: `DEMO-${String(i + 1).padStart(4, '0')}-V2`,
          price: String(549 + i * 50),
          weightGrams: 550 + i * 10,
          attributes: { color: 'Green' },
          isDefault: false,
        })
        .onConflictDoNothing();
    }
  }

  return { categoryRecords, brandRecords, productCount };
}
