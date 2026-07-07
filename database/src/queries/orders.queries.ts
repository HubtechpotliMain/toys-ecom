import { and, desc, eq, lt } from 'drizzle-orm';
import type { Database } from '../index';
import { orderItems, orders } from '../schema';

export async function listOrdersCursor(
  db: Database,
  userId: string,
  cursor: string | undefined,
  limit: number,
) {
  const conditions = [eq(orders.userId, userId)];
  if (cursor) {
    conditions.push(lt(orders.createdAt, new Date(cursor)));
  }

  const rows = await db
    .select({
      order: orders,
      itemCount: orderItems.id,
    })
    .from(orders)
    .leftJoin(orderItems, eq(orderItems.orderId, orders.id))
    .where(and(...conditions))
    .orderBy(desc(orders.createdAt))
    .limit(limit + 1);

  const orderMap = new Map<string, (typeof rows)[0]['order'] & { items: number }>();
  for (const row of rows) {
    const existing = orderMap.get(row.order.id);
    if (existing) {
      existing.items += row.itemCount ? 1 : 0;
    } else {
      orderMap.set(row.order.id, { ...row.order, items: row.itemCount ? 1 : 0 });
    }
  }

  const items = Array.from(orderMap.values());
  const hasMore = items.length > limit;
  const data = hasMore ? items.slice(0, limit) : items;
  const nextCursor = hasMore ? data[data.length - 1]?.createdAt?.toISOString() : undefined;

  return { data, nextCursor, hasMore };
}
