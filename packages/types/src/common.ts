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

export const addressSchema = z.object({
  id: z.string().uuid().optional(),
  fullName: z.string().min(2).max(100),
  phone: z.string().min(10).max(15),
  email: z.string().email().optional(),
  line1: z.string().min(5).max(255),
  line2: z.string().max(255).optional(),
  landmark: z.string().max(255).optional(),
  city: z.string().min(2).max(100),
  state: z.string().min(2).max(100),
  postalCode: z.string().min(5).max(10),
  country: z.string().default('IN'),
  type: addressTypeSchema.optional(),
  isDefault: z.boolean().optional(),
});

export type AddressType = z.infer<typeof addressTypeSchema>;

export type Address = z.infer<typeof addressSchema>;
