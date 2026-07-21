/**
 * Shared test data factories — reusable across unit/integration/e2e.
 * Document 019 Test Data Management.
 */

let seq = 0;
const next = (prefix: string) => `${prefix}-${Date.now()}-${++seq}`;

export function buildUser(overrides: Partial<{
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
}> = {}) {
  return {
    id: overrides.id ?? next('user'),
    email: overrides.email ?? `${next('user')}@test.local`,
    firstName: overrides.firstName ?? 'Test',
    lastName: overrides.lastName ?? 'User',
    role: overrides.role ?? 'customer',
  };
}

export function buildAdmin(overrides: Partial<{
  id: string;
  email: string;
  role: string;
}> = {}) {
  return {
    id: overrides.id ?? next('admin'),
    email: overrides.email ?? `${next('admin')}@admin.local`,
    role: overrides.role ?? 'admin',
  };
}

export function buildProduct(overrides: Partial<{
  id: string;
  slug: string;
  name: string;
  price: number;
  stock: number;
}> = {}) {
  const id = overrides.id ?? next('prod');
  return {
    id,
    slug: overrides.slug ?? id,
    name: overrides.name ?? `Product ${id}`,
    price: overrides.price ?? 499,
    stock: overrides.stock ?? 100,
  };
}

export function buildOrder(overrides: Partial<{
  id: string;
  userId: string;
  status: string;
  total: number;
}> = {}) {
  return {
    id: overrides.id ?? next('order'),
    userId: overrides.userId ?? next('user'),
    status: overrides.status ?? 'pending',
    total: overrides.total ?? 999,
    items: [buildProduct()],
  };
}

export function buildCart(overrides: Partial<{
  userId: string;
  items: ReturnType<typeof buildProduct>[];
}> = {}) {
  return {
    userId: overrides.userId ?? next('user'),
    items: overrides.items ?? [buildProduct(), buildProduct()],
  };
}

export function buildCoupon(overrides: Partial<{
  code: string;
  type: string;
  value: number;
}> = {}) {
  return {
    code: overrides.code ?? `SAVE${seq}`,
    type: overrides.type ?? 'percentage',
    value: overrides.value ?? 10,
  };
}

export const fixtures = {
  guestId: () => next('guest'),
  idempotencyKey: () => next('idem'),
  pincode: '110001',
};
