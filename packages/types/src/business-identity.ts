/**
 * The single source of truth for the seller identity printed on invoices,
 * credit notes, the storefront (contact page, footer, JSON-LD) and emails.
 *
 * It is code, not a database setting, on purpose: a change of legal identity is
 * a compliance event that should go through review and a deploy (and so be in
 * git history), not a field anyone with `settings:write` can overwrite and
 * silently change what every new tax invoice says. Historical documents are
 * protected separately — each invoice and credit note stores a snapshot of the
 * identity it was issued under, so editing this file never rewrites the past.
 */

export interface BusinessIdentity {
  /** Name printed as the supplier on tax documents. */
  legalName: string;
  /** Customer-facing brand. */
  brandName: string;
  /** Name the business trades under, where it differs from the legal name. */
  tradeName: string;
  /** Stored and displayed exactly as registered. */
  gstin: string;
  registeredAddress: string;
  /** First two digits of the GSTIN. */
  stateCode: string;
  stateName: string;
}

export type SellerSnapshot = BusinessIdentity & {
  /** Which identity version produced this snapshot. */
  version: string;
};

/**
 * Items that must be confirmed against the GST registration certificate before
 * production use. They are surfaced in the admin view rather than silently
 * assumed.
 */
export const BUSINESS_IDENTITY_PENDING_VERIFICATION = [
  'Legal name: confirm "Matosia Infotech" is the legal name on the GST certificate and not only the trade name (a proprietorship is registered under the proprietor\'s name).',
  'Constitution of business, PAN and proprietor name are not recorded here and are not printed on invoices.',
  'Place-of-business address on the GST certificate matches the registered office below.',
] as const;

export const BUSINESS_IDENTITY_VERSION = '2026-10-matosia-infotech';

export const BUSINESS_IDENTITY: BusinessIdentity = {
  legalName: 'Matosia Infotech',
  brandName: 'Khilona Junction',
  tradeName: 'Khilona Junction',
  gstin: '07EPFPK1839K1ZL',
  registeredAddress: 'C-52A, LGF, Kalkaji, New Delhi 110019',
  stateCode: '07',
  stateName: 'Delhi',
};

/**
 * The identity in force before the migration. It is NOT used for any new
 * document. It exists so that an invoice issued before invoices carried a
 * snapshot is still reproduced under the identity it was really issued with,
 * and so stale copies of the old identity cached in the CMS can be recognised
 * and replaced.
 */
export const LEGACY_BUSINESS_IDENTITY: BusinessIdentity = {
  legalName: 'TECHPOTLI E-COMMERCE PRIVATE LIMITED',
  brandName: 'Khilona Junction',
  tradeName: 'Khilona Junction',
  gstin: '07AAMCT2923C1Z9',
  registeredAddress: 'C-52A, LGF, Kalkaji, New Delhi 110019',
  stateCode: '07',
  stateName: 'Delhi',
};

/** Every GSTIN that has been shown to customers under this brand and is now retired. */
export const RETIRED_GSTINS: ReadonlySet<string> = new Set([
  '07AAMCT2923C1Z9',
  // Earlier mis-keyed registration (14 characters) that migration 0091 corrected.
  '07EPFK1839K1ZL',
  '29AAAAA0000A1Z5',
]);

/** True when free text still names the retired legal entity. */
export function mentionsRetiredEntity(text: string | null | undefined): boolean {
  return /techpotli/i.test(text ?? '');
}

/** Structural GSTIN check. Does not verify the registration with any authority. */
export function isValidGstin(gstin: string | null | undefined): boolean {
  return /^\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}$/.test((gstin ?? '').trim().toUpperCase());
}

/** `07EPFPK1839K1ZL` → `07`. The first two digits are the state code. */
export function stateCodeFromGstin(gstin: string | null | undefined): string | null {
  const match = (gstin ?? '').trim().match(/^(\d{2})/);
  return match ? match[1]! : null;
}

export function snapshotBusinessIdentity(identity: BusinessIdentity = BUSINESS_IDENTITY): SellerSnapshot {
  return { ...identity, version: BUSINESS_IDENTITY_VERSION };
}

/** Storefront line: "Khilona Junction is a brand of Matosia Infotech". */
export function legalEntityLine(identity: BusinessIdentity = BUSINESS_IDENTITY): string {
  return `${identity.brandName} is a brand of ${identity.legalName}`;
}
