import { describe, expect, it } from 'vitest';
import { BUSINESS_IDENTITY, LEGACY_BUSINESS_IDENTITY } from '@repo/types';
import { organizationJsonLd } from '../json-ld';
import { COMPANY } from '../company';

/**
 * The storefront's machine-readable seller identity must be the same
 * BusinessIdentity the tax invoices print, never the retired entity.
 */
describe('Organization / OnlineStore identity', () => {
  const org = organizationJsonLd() as Record<string, unknown> & { address: Record<string, string> };

  it('names the current legal entity and GSTIN from BusinessIdentity', () => {
    expect(org.legalName).toBe(BUSINESS_IDENTITY.legalName);
    expect(org.taxID).toBe(BUSINESS_IDENTITY.gstin);
    expect(COMPANY.gstin).toBe(BUSINESS_IDENTITY.gstin);
  });

  it('never carries the retired identity', () => {
    const json = JSON.stringify(org);
    expect(json).not.toMatch(/techpotli/i);
    expect(json).not.toContain(LEGACY_BUSINESS_IDENTITY.gstin);
  });

  it('keeps the structured address in step with the registered address', () => {
    const { streetAddress, addressLocality, postalCode } = org.address;
    for (const part of [streetAddress, addressLocality, postalCode]) {
      expect(BUSINESS_IDENTITY.registeredAddress).toContain(part);
    }
  });
});
