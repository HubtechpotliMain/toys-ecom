import { eq } from 'drizzle-orm';
import { hashSync } from 'bcryptjs';
import { createDatabase } from './index';
import { getDatabaseUrl } from './load-env';
import {
  roles,
  permissions,
  rolePermissions,
  adminRoles,
  adminPermissions,
  adminRolePermissions,
  adminUsers,
  categories,
  subcategories,
  brands,
  products,
  productVariants,
  productImages,
  inventory,
  settings,
  featureFlags,
} from './schema';

async function seed() {
  const connectionString = getDatabaseUrl();
  const { db, client } = createDatabase(connectionString);

  console.log('Seeding database...');

  const [customerRole] = await db
    .insert(roles)
    .values({ name: 'customer', description: 'Default customer role' })
    .onConflictDoNothing()
    .returning();

  let adminRoleRecord = (
    await db
      .insert(adminRoles)
      .values({ name: 'super_admin', description: 'Full system access' })
      .onConflictDoNothing()
      .returning()
  )[0];

  if (!adminRoleRecord) {
    [adminRoleRecord] = await db
      .select()
      .from(adminRoles)
      .where(eq(adminRoles.name, 'super_admin'))
      .limit(1);
  }

  const permissionNames = [
    { name: 'products.read', module: 'products' },
    { name: 'products.write', module: 'products' },
    { name: 'orders.read', module: 'orders' },
    { name: 'orders.write', module: 'orders' },
    { name: 'customers.read', module: 'customers' },
    { name: 'settings.write', module: 'settings' },
  ];

  for (const perm of permissionNames) {
    const [p] = await db
      .insert(adminPermissions)
      .values({ name: perm.name, description: perm.name, module: perm.module })
      .onConflictDoNothing()
      .returning();

    if (p && adminRoleRecord) {
      await db
        .insert(adminRolePermissions)
        .values({ roleId: adminRoleRecord.id, permissionId: p.id })
        .onConflictDoNothing();
    }
  }

  const passwordHash = hashSync('Admin@123456', 12);
  if (adminRoleRecord) {
    await db
      .insert(adminUsers)
      .values({
        email: 'admin@toyecom.com',
        passwordHash,
        firstName: 'Super',
        lastName: 'Admin',
        roleId: adminRoleRecord.id,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: adminUsers.email,
        set: {
          passwordHash,
          roleId: adminRoleRecord.id,
          isActive: true,
          updatedAt: new Date(),
        },
      });
  }

  const [actionFigures] = await db
    .insert(categories)
    .values({
      name: 'Action Figures',
      slug: 'action-figures',
      description: 'Heroes, villains, and adventure toys',
      isActive: true,
      sortOrder: 1,
    })
    .onConflictDoNothing()
    .returning();

  const [buildingBlocks] = await db
    .insert(categories)
    .values({
      name: 'Building Blocks',
      slug: 'building-blocks',
      description: 'Creative construction toys',
      isActive: true,
      sortOrder: 2,
    })
    .onConflictDoNothing()
    .returning();

  if (actionFigures) {
    await db
      .insert(subcategories)
      .values({
        categoryId: actionFigures.id,
        name: 'Superheroes',
        slug: 'superheroes',
        isActive: true,
      })
      .onConflictDoNothing();
  }

  const [legoBrand] = await db
    .insert(brands)
    .values({
      name: 'BrickMaster',
      slug: 'brickmaster',
      description: 'Premium building block sets',
      isActive: true,
    })
    .onConflictDoNothing()
    .returning();

  if (actionFigures && legoBrand) {
    const [product] = await db
      .insert(products)
      .values({
        categoryId: actionFigures.id,
        brandId: legoBrand.id,
        name: 'Space Explorer Robot',
        slug: 'space-explorer-robot',
        description: 'Build and play with this amazing space robot toy set.',
        shortDescription: 'Interactive robot building set for ages 6+',
        basePrice: '1299.00',
        compareAtPrice: '1599.00',
        hsnCode: '9503',
        gstRate: '18.00',
        isActive: true,
        isFeatured: true,
        metaTitle: 'Space Explorer Robot | Toy E-com',
        metaDescription: 'Premium space robot building toy for kids ages 6 and up.',
      })
      .returning();

    if (product) {
      const [variant] = await db
        .insert(productVariants)
        .values({
          productId: product.id,
          sku: 'SER-001',
          price: '1299.00',
          compareAtPrice: '1599.00',
          weightGrams: 850,
          attributes: { color: 'Blue', size: 'Standard' },
          isDefault: true,
        })
        .returning();

      await db.insert(productImages).values({
        productId: product.id,
        url: 'https://placehold.co/800x800/2563eb/white?text=Space+Robot',
        alt: 'Space Explorer Robot',
        sortOrder: 0,
      });

      if (variant) {
        await db.insert(inventory).values({
          variantId: variant.id,
          quantity: 100,
          reservedQuantity: 0,
          lowStockThreshold: 10,
        });
      }
    }
  }

  if (buildingBlocks) {
    await db
      .insert(products)
      .values({
        categoryId: buildingBlocks.id,
        name: 'Castle Builder Set',
        slug: 'castle-builder-set',
        description: '500-piece medieval castle building set.',
        shortDescription: 'Build your own castle',
        basePrice: '2499.00',
        isActive: true,
        isFeatured: true,
      })
      .onConflictDoNothing();
  }

  await db
    .insert(settings)
    .values([
      { key: 'store_name', value: 'Toy E-com', type: 'string', isPublic: true },
      { key: 'store_email', value: 'support@toyecom.com', type: 'string', isPublic: true },
      { key: 'gstin', value: '07AAMCT2923C1Z9', type: 'string', isPublic: true },
      { key: 'free_shipping_threshold', value: '200', type: 'number', isPublic: true },
      { key: 'delivery_sla_days', value: '5', type: 'number', isPublic: false },
    ])
    .onConflictDoNothing();

  await db
    .insert(featureFlags)
    .values([
      { key: 'google_login', name: 'Google Login', isEnabled: false },
      { key: 'recommendations', name: 'Product Recommendations', isEnabled: true },
    ])
    .onConflictDoNothing();

  console.log('Seed complete.');
  console.log('Admin login: admin@toyecom.com / Admin@123456');
  await client.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
