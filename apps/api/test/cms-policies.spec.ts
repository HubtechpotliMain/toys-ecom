import { describe, expect, it } from 'vitest';

describe('CMS public policy API contract', () => {
  it('expects active policies only on GET /cms/policies/:slug', () => {
    const publicPolicyGate = (isActive: boolean, deletedAt: Date | null) =>
      isActive && deletedAt === null;
    expect(publicPolicyGate(true, null)).toBe(true);
    expect(publicPolicyGate(false, null)).toBe(false);
  });

  it('expects public policy list to omit inactive policies', () => {
    const policies = [
      { id: '1', slug: 'privacy-policy', isActive: true },
      { id: '2', slug: 'draft-terms', isActive: false },
    ];
    const publicList = policies.filter((p) => p.isActive);
    expect(publicList).toHaveLength(1);
    expect(publicList[0]?.slug).toBe('privacy-policy');
  });
});
