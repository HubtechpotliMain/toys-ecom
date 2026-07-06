import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { addresses, createDatabase, roles, users } from '@repo/db';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class UsersRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findById(id: string) {
    return this.db.select().from(users).where(and(eq(users.id, id), isNull(users.deletedAt))).limit(1);
  }

  findRole(id: string) {
    return this.db.select().from(roles).where(eq(roles.id, id)).limit(1);
  }

  updateProfile(id: string, data: Partial<typeof users.$inferInsert>) {
    return this.db.update(users).set({ ...data, updatedAt: new Date() }).where(eq(users.id, id)).returning();
  }

  listAddresses(userId: string) {
    return this.db.select().from(addresses).where(and(eq(addresses.userId, userId), isNull(addresses.deletedAt)));
  }

  createAddress(data: typeof addresses.$inferInsert) {
    return this.db.insert(addresses).values(data).returning();
  }

  updateAddress(id: string, userId: string, data: Partial<typeof addresses.$inferInsert>) {
    return this.db.update(addresses).set({ ...data, updatedAt: new Date() }).where(and(eq(addresses.id, id), eq(addresses.userId, userId))).returning();
  }

  deleteAddress(id: string, userId: string) {
    return this.db.update(addresses).set({ deletedAt: new Date() }).where(and(eq(addresses.id, id), eq(addresses.userId, userId)));
  }

  clearDefaultAddresses(userId: string) {
    return this.db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, userId));
  }
}

