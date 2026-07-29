/**
 * Legacy seed permissions (products.read) vs controller decorators (catalog:read).
 * A required permission is satisfied if the admin owns any alias in the group.
 */
const ALIAS_GROUPS: string[][] = [
  ['catalog:read', 'products.read'],
  ['catalog:write', 'products.write'],
  ['orders:read', 'orders.read'],
  ['orders:write', 'orders.write'],
  ['customers:read', 'customers.read'],
  ['settings:read', 'settings.read'],
  ['settings:write', 'settings.write'],
];

const REQUIRED_TO_ALIASES = new Map<string, string[]>();
for (const group of ALIAS_GROUPS) {
  for (const name of group) {
    REQUIRED_TO_ALIASES.set(name, group);
  }
}

export function permissionSatisfied(owned: string[], required: string): boolean {
  const aliases = REQUIRED_TO_ALIASES.get(required) ?? [required];
  return aliases.some((p) => owned.includes(p));
}
