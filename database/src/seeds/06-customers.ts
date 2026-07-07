import { eq } from 'drizzle-orm';
import { hashSync } from 'bcryptjs';
import {
  addresses,
  customerPreferences,
  roles,
  users,
} from '../schema';
import type { SeedContext } from './types';

const DEMO_CUSTOMERS = [
  { email: 'alice@example.com', firstName: 'Alice', lastName: 'Sharma' },
  { email: 'bob@example.com', firstName: 'Bob', lastName: 'Patel' },
  { email: 'carol@example.com', firstName: 'Carol', lastName: 'Singh' },
  { email: 'dave@example.com', firstName: 'Dave', lastName: 'Kumar' },
  { email: 'eve@example.com', firstName: 'Eve', lastName: 'Reddy' },
];

export async function seedCustomers({ db }: SeedContext) {
  const [customerRole] = await db
    .select()
    .from(roles)
    .where(eq(roles.name, 'customer'))
    .limit(1);

  if (!customerRole) return;

  const passwordHash = hashSync('Customer@123', 12);

  for (const customer of DEMO_CUSTOMERS) {
    const [user] = await db
      .insert(users)
      .values({
        email: customer.email,
        passwordHash,
        firstName: customer.firstName,
        lastName: customer.lastName,
        roleId: customerRole.id,
        status: 'active',
        marketingOptIn: true,
      })
      .onConflictDoNothing()
      .returning();

    if (!user) continue;

    await db
      .insert(addresses)
      .values({
        userId: user.id,
        fullName: `${customer.firstName} ${customer.lastName}`,
        phone: '9876543210',
        line1: '123 MG Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400001',
        country: 'IN',
        isDefault: true,
      })
      .onConflictDoNothing();

    await db
      .insert(customerPreferences)
      .values({
        userId: user.id,
        notificationEmail: true,
        language: 'en',
      })
      .onConflictDoNothing();
  }
}
