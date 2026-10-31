/**
 * Canonical legal / contact identity for Khilona Junction.
 * The legal fields come from the shared BusinessIdentity so the storefront,
 * invoices and emails can never disagree.
 * Prefer importing these over hardcoding address / phone / GST on pages.
 */

import { BUSINESS_IDENTITY, legalEntityLine } from '@repo/types';

export const COMPANY = {
  brandName: BUSINESS_IDENTITY.brandName,
  legalEntity: BUSINESS_IDENTITY.legalName,
  underLine: legalEntityLine(),
  addressLine: BUSINESS_IDENTITY.registeredAddress,
  addressShort: 'C-52A LGF Kalkaji, New Delhi 110019',
  phoneDisplay: '+91 99114 75599',
  phoneTel: '+919911475599',
  gstin: BUSINESS_IDENTITY.gstin,
  emailCare: 'care@khilonajunction.com',
  hours: 'Mon–Sat, 10:00–19:00 IST',
} as const;
