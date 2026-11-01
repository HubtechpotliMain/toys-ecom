/**
 * Centralized phone number normalization for Indian customers.
 *
 * Canonical E.164: +919876543210
 *
 * Every write to `users.phone` goes through here. The unique index on that
 * column compares raw strings, so before this was enforced on the profile
 * path one mobile number could own `+919876543210`, `9876543210` and
 * `09876543210` as three separate accounts.
 */

export type PhoneValidationResult =
  | { valid: true; normalized: string }
  | { valid: false; error: string };

const INDIAN_PHONE_REGEX = /^\+?91[\s\-]?[6-9]\d{9}$/;
const TEN_DIGIT_REGEX = /^[6-9]\d{9}$/;

export function validatePhone(input: string): PhoneValidationResult {
  if (!input || typeof input !== 'string') {
    return { valid: false, error: 'Please enter a valid mobile number.' };
  }

  let digits = input.trim().replace(/[^\d]/g, '');

  // Strip the country code (+91 / 91) or the domestic trunk prefix (0). A
  // 10-digit mobile starts with 6-9, so neither prefix is ever ambiguous.
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (digits.length !== 10) {
    return { valid: false, error: 'Mobile number must be 10 digits.' };
  }

  if (!TEN_DIGIT_REGEX.test(digits)) {
    return { valid: false, error: 'Please enter a valid Indian mobile number starting with 6, 7, 8, or 9.' };
  }

  const normalized = `+91${digits}`;

  if (!INDIAN_PHONE_REGEX.test(normalized)) {
    return { valid: false, error: 'Invalid mobile number format.' };
  }

  return { valid: true, normalized };
}

/** `+919876543210` for any accepted spelling of an Indian mobile, else null. */
export function toIndianE164(input: string | null | undefined): string | null {
  const result = validatePhone(input ?? '');
  return result.valid ? result.normalized : null;
}

/**
 * The digit strings a stored phone can reduce to (after stripping everything
 * but digits) and still be this number: `9876543210`, `919876543210`,
 * `09876543210`. Mirrors the prefixes validatePhone() strips, so a lookup by
 * these forms finds exactly the rows that validatePhone() would normalise to
 * `e164` — including legacy rows written before every path normalised.
 */
export function storedPhoneDigitForms(e164: string): [string, string, string] {
  const tenDigits = e164.slice(3);
  return [tenDigits, `91${tenDigits}`, `0${tenDigits}`];
}

export function formatPhoneForDisplay(normalizedPhone: string): string {
  if (!normalizedPhone.startsWith('+91')) return normalizedPhone;
  const digits = normalizedPhone.slice(3);
  const first5 = digits.slice(0, 5);
  const last5 = digits.slice(5);
  return `+91 ${first5} ${last5}`;
}

export function maskPhone(normalizedPhone: string): string {
  if (!normalizedPhone.startsWith('+91') || normalizedPhone.length < 12) {
    return normalizedPhone.slice(0, 3) + '****' + normalizedPhone.slice(-2);
  }
  const digits = normalizedPhone.slice(3);
  return `+91 ${digits.slice(0, 2)}XXXX${digits.slice(-2)}`;
}
