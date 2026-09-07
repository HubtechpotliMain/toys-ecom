/**
 * Pure helpers for gifting form seed — kept free of React for node:test.
 */
import { normalizeStringArray } from '@/lib/normalize-string-array';

/** Server occasions (array | legacy string | junk) → comma-separated input. */
export function giftOccasionsInputFromList(occasions: unknown): string {
  return normalizeStringArray(occasions).join(', ');
}

/** Comma-separated input → list for PUT /pim/products/:id/gifting. */
export function parseGiftOccasionsInput(text: string): string[] {
  return normalizeStringArray(text);
}
