import { eq } from 'drizzle-orm';
import { inventory, inventoryLocations, productVariants, warehouses } from '../schema';
import type { SeedContext } from './types';

export async function seedWarehouse({ db }: SeedContext) {
  const [warehouse] = await db
    .insert(warehouses)
    .values({
      name: 'Mumbai Fulfillment Center',
      code: 'WH-MUM',
      address: {
        line1: 'Warehouse 7, Bhiwandi',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '421302',
        country: 'IN',
      },
      isDefault: true,
      isActive: true,
    })
    .onConflictDoNothing()
    .returning();

  const wh =
    warehouse ??
    (await db.select().from(warehouses).where(eq(warehouses.code, 'WH-MUM')).limit(1))[0];
  if (!wh) return;

  const variants = await db.select().from(productVariants).limit(50);
  for (const variant of variants) {
    await db
      .update(inventory)
      .set({ warehouseId: wh.id, quantity: 100 })
      .where(eq(inventory.variantId, variant.id));

    await db
      .insert(inventoryLocations)
      .values({
        warehouseId: wh.id,
        variantId: variant.id,
        quantity: 100,
      })
      .onConflictDoNothing();
  }
}
