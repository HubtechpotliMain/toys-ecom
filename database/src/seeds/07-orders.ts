import { eq } from 'drizzle-orm';
import { inventory, orderItems, orders, productVariants, products, users } from '../schema';
import type { SeedContext } from './types';

const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];

export async function seedOrders({ db }: SeedContext) {
  if (process.env['SEED_DEMO_PRODUCTS'] !== 'true' && process.env['SEED_DEMO_PRODUCTS'] !== '1') {
    console.log('[seed] orders: skipped (requires SEED_DEMO_PRODUCTS=true)');
    return;
  }
  const demoUsers = await db.select().from(users).limit(5);
  const variants = await db
    .select({
      variantId: productVariants.id,
      productId: products.id,
      sku: productVariants.sku,
      price: productVariants.price,
      productName: products.name,
    })
    .from(productVariants)
    .innerJoin(products, eq(productVariants.productId, products.id))
    .limit(10);

  if (variants.length === 0) return;

  for (let i = 0; i < 10; i++) {
    const user = demoUsers[i % demoUsers.length];
    const variant = variants[i % variants.length]!;
    const qty = 1 + (i % 3);
    const unitPrice = variant.price ?? '999';
    const lineTotal = String(Number(unitPrice) * qty);
    const status = ORDER_STATUSES[i % ORDER_STATUSES.length]!;

    const [order] = await db
      .insert(orders)
      .values({
        orderNumber: `ORD-${String(10001 + i)}`,
        userId: user?.id,
        guestPhone: user ? undefined : `9${String(100000000 + i * 7)}`,
        status,
        subtotal: lineTotal,
        discountAmount: '0',
        shippingAmount: '49',
        taxAmount: '0',
        totalAmount: String(Number(lineTotal) + 49),
        shippingAddress: {
          name: user ? `${user.firstName} ${user.lastName}` : 'Guest',
          line1: '123 MG Road',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001',
        },
        billingAddress: {
          name: user ? `${user.firstName} ${user.lastName}` : 'Guest',
          line1: '123 MG Road',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001',
        },
      })
      .onConflictDoNothing()
      .returning();

    if (!order) continue;

    await db.insert(orderItems).values({
      orderId: order.id,
      variantId: variant.variantId,
      productName: variant.productName,
      variantSku: variant.sku,
      quantity: qty,
      unitPrice,
      totalPrice: lineTotal,
      gstRate: '18',
    });
  }

  const inv = await db.select().from(inventory).limit(5);
  for (const row of inv) {
    await db
      .update(inventory)
      .set({ quantity: 100, reservedQuantity: 0 })
      .where(eq(inventory.id, row.id));
  }
}
