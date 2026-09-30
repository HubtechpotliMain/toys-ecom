import { z } from 'zod';

export const paginationMetaSchema = z.object({
  page: z.number().optional(),
  limit: z.number(),
  total: z.number().optional(),
  cursor: z.string().optional(),
  hasMore: z.boolean().optional(),
});

export const apiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z
    .array(
      z.object({
        field: z.string(),
        message: z.string(),
      }),
    )
    .optional(),
  meta: z.record(z.unknown()).optional(),
});

export const apiResponseSchema = <T extends z.ZodType>(dataSchema: T) =>
  z.object({
    success: z.boolean(),
    data: dataSchema.nullable(),
    meta: paginationMetaSchema.nullable().optional(),
    error: apiErrorSchema.nullable(),
  });

export type PaginationMeta = z.infer<typeof paginationMetaSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
export type ApiResponse<T> = {
  success: boolean;
  data: T | null;
  meta?: PaginationMeta | null;
  error?: ApiError | null;
};

export const addressTypeSchema = z.enum(['home', 'office', 'other']);

// India-only storefront: phone is a 10-digit mobile number (optionally
// entered with a +91/91/0 prefix, which we strip) and PIN code is the
// standard 6-digit Indian postal code (first digit 1-9, never 0).
const INDIA_MOBILE_RE = /^[6-9]\d{9}$/;
const INDIA_PINCODE_RE = /^[1-9]\d{5}$/;

/**
 * An optional address field as it really arrives.
 *
 * `addresses.email` / `line2` / `landmark` / `type` are nullable columns, and
 * `/users/me/addresses` returns the raw rows, so a saved address carries
 * `null` — which plain `.optional()` rejects ("Expected string, received
 * null"). A cleared input likewise yields `''`, which fails `.email()`.
 * Both mean "not provided", so they normalise to `undefined` before the inner
 * schema runs. Without this, an address that came back from the address book
 * could never re-validate on the client, even though every visible field was
 * filled in correctly.
 */
function optionalField<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess((v) => (v === null || v === '' ? undefined : v), schema.optional());
}

export const addressSchema = z.object({
  id: optionalField(z.string().uuid()),
  fullName: z.string().min(2).max(100),
  phone: z
    .string()
    .transform((v) => v.replace(/[\s-]/g, '').replace(/^(?:\+91|91|0)/, ''))
    .refine((v) => INDIA_MOBILE_RE.test(v), {
      message: 'Enter a valid 10-digit Indian mobile number',
    }),
  email: optionalField(z.string().email()),
  line1: z.string().min(5).max(255),
  line2: optionalField(z.string().max(255)),
  landmark: optionalField(z.string().max(255)),
  city: z.string().min(2).max(100),
  state: z.string().min(2).max(100),
  postalCode: z
    .string()
    .transform((v) => v.replace(/\s/g, ''))
    .refine((v) => INDIA_PINCODE_RE.test(v), {
      message: 'Enter a valid 6-digit PIN code',
    }),
  country: z.string().default('IN'),
  type: optionalField(addressTypeSchema),
  isDefault: z.boolean().optional(),
});

export type AddressType = z.infer<typeof addressTypeSchema>;

export type Address = z.infer<typeof addressSchema>;
