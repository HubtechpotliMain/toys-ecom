/**
 * Centralized phone number normalization for Indian customers.
 *
 * Canonical E.164: +919876543210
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

  const trimmed = input.trim();

  // Remove all non-digit characters except leading +
  let digits = trimmed.replace(/[^\d]/g, '');
  let plus = trimmed.includes('+') ? '+' : '';

  // Normalize country code
  if (digits.startsWith('91') && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith('919') && digits.length === 13) {
    digits = digits.slice(2);
  } else if (digits.length === 13 && digits.startsWith('91')) {
    digits = digits.slice(2);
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
