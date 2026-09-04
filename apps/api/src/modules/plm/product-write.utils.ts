import {
  BadRequestException,
  ConflictException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import {
  describePgError,
  isCheckViolation,
  isForeignKeyViolation,
  isInvalidTextRepresentation,
  isNotNullViolation,
  isUniqueViolation,
} from '@repo/database';

/**
 * Normalisation + error translation for every product write that originates
 * in the admin wizard (draft create, basic/seo step sync).
 *
 * Two contracts this file guarantees:
 *
 * 1. Postgres never sees a value it will reject for a *shape* reason. Optional
 *    uuid/numeric fields arrive from the browser as "" and must become NULL;
 *    a negative price must be refused here with a field error rather than
 *    bouncing off `chk_products_base_price` and surfacing as SQL.
 *
 * 2. When the database still refuses a write (slug race, stale category, …)
 *    the operator sees a sentence naming the field, never the driver message —
 *    which carries the full INSERT text and every bound parameter.
 */

export interface FieldErrors {
  [field: string]: string;
}

export class ProductValidationError extends BadRequestException {
  constructor(message: string, fieldErrors: FieldErrors) {
    super({
      message,
      error: 'PRODUCT_VALIDATION_FAILED',
      details: Object.entries(fieldErrors).map(([field, msg]) => ({ field, message: msg })),
      fieldErrors,
    });
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const FIELD_LABELS: Record<string, string> = {
  name: 'Product name',
  slug: 'Slug',
  categoryId: 'Category',
  subcategoryId: 'Subcategory',
  brandId: 'Brand',
  basePrice: 'Selling price',
  compareAtPrice: 'MRP',
  gstRate: 'GST rate',
  hsnCode: 'HSN code',
};

const label = (key: string) => FIELD_LABELS[key] ?? key;

/** Coerce wizard payloads so drizzle/postgres never see "" for numerics/UUIDs. */
export function sanitizeWizardProductData(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const errors: FieldErrors = {};

  const copyString = (key: string, { allowEmpty = false, maxLength }: { allowEmpty?: boolean; maxLength?: number } = {}) => {
    if (data[key] === undefined) return;
    if (data[key] === null) {
      out[key] = null;
      return;
    }
    const s = String(data[key]).trim();
    if (!s && !allowEmpty) return;
    if (maxLength && s.length > maxLength) {
      errors[key] = `${label(key)} must be ${maxLength} characters or fewer`;
      return;
    }
    out[key] = s;
  };

  const copyMoney = (key: string, { required = false, max }: { required?: boolean; max?: number } = {}) => {
    if (data[key] === undefined) return;
    if (data[key] === null || data[key] === '') {
      if (!required) out[key] = null;
      return;
    }
    const n = Number(data[key]);
    if (!Number.isFinite(n)) {
      errors[key] = `${label(key)} must be a number`;
      return;
    }
    if (n < 0) {
      errors[key] = `${label(key)} cannot be negative`;
      return;
    }
    if (max !== undefined && n > max) {
      errors[key] = `${label(key)} cannot exceed ${max}`;
      return;
    }
    out[key] = n.toFixed(2);
  };

  const copyUuid = (key: string) => {
    if (data[key] === undefined) return;
    if (data[key] === null || data[key] === '') {
      out[key] = null;
      return;
    }
    const s = String(data[key]).trim();
    if (!UUID_RE.test(s)) {
      errors[key] = `${label(key)} is not a valid selection — please choose it again`;
      return;
    }
    out[key] = s;
  };

  const copyBool = (key: string) => {
    if (data[key] === undefined) return;
    out[key] = Boolean(data[key]);
  };

  const copyInt = (key: string) => {
    if (data[key] === undefined || data[key] === null || data[key] === '') return;
    const n = Number(data[key]);
    if (!Number.isFinite(n)) return;
    out[key] = Math.trunc(n);
  };

  copyString('name', { maxLength: 255 });
  copyString('slug', { maxLength: 255 });
  copyString('description', { allowEmpty: true });
  copyString('shortDescription', { allowEmpty: true, maxLength: 500 });
  copyString('hsnCode', { maxLength: 20 });
  copyString('metaTitle', { allowEmpty: true, maxLength: 255 });
  copyString('metaDescription', { allowEmpty: true });
  copyString('canonicalUrl', { allowEmpty: true });
  copyString('ogImageUrl', { allowEmpty: true });
  copyUuid('categoryId');
  copyUuid('subcategoryId');
  copyUuid('brandId');
  copyMoney('basePrice', { required: true });
  copyMoney('compareAtPrice');
  copyMoney('gstRate', { max: 100 });
  copyBool('isActive');
  copyBool('isFeatured');
  copyInt('ageMin');
  copyInt('ageMax');

  if (
    out.basePrice != null &&
    out.compareAtPrice != null &&
    Number(out.compareAtPrice) > 0 &&
    Number(out.compareAtPrice) < Number(out.basePrice)
  ) {
    errors.compareAtPrice = 'MRP cannot be lower than the selling price';
  }

  if (Object.keys(errors).length) {
    throw new ProductValidationError('Some product fields are invalid', errors);
  }

  return out;
}

/** Maps a products.* constraint name to the wizard field it protects. */
const CONSTRAINT_FIELD: Record<string, { field: string; message: string; conflict?: boolean }> = {
  uq_products_slug: { field: 'slug', message: 'This slug is already in use by another product. Choose a different slug.', conflict: true },
  products_category_id_categories_id_fk: { field: 'categoryId', message: 'The selected category no longer exists. Please select a category again.' },
  products_subcategory_id_subcategories_id_fk: { field: 'subcategoryId', message: 'The selected subcategory no longer exists. Please select a subcategory again.' },
  products_brand_id_brands_id_fk: { field: 'brandId', message: 'The selected brand no longer exists. Please select a brand again.' },
  chk_products_base_price: { field: 'basePrice', message: 'Selling price cannot be negative.' },
  chk_products_status: { field: 'status', message: 'Invalid product status.' },
  product_variants_sku_unique: { field: 'sku', message: 'This SKU is already used by another variant.', conflict: true },
};

/**
 * Convert a failed product write into the exception the admin should see.
 *
 * - Known constraint → field-level 400/409 with an actionable sentence.
 * - Any other database failure → rethrown untouched so the global
 *   HttpExceptionFilter logs the driver error (with its `.cause`) server-side
 *   and returns its generic, non-leaking message.
 * - Already-shaped HTTP exceptions pass through.
 */
export function translateProductWriteError(err: unknown, fallback: string): never {
  if (err instanceof HttpException) throw err;

  const info = describePgError(err);
  const known = info?.constraint ? CONSTRAINT_FIELD[info.constraint] : undefined;

  if (known) {
    const body = {
      message: known.message,
      error: known.conflict ? 'PRODUCT_CONFLICT' : 'PRODUCT_VALIDATION_FAILED',
      details: [{ field: known.field, message: known.message }],
      fieldErrors: { [known.field]: known.message },
    };
    throw known.conflict ? new ConflictException(body) : new BadRequestException(body);
  }

  if (isUniqueViolation(err)) {
    throw new ConflictException({ message: `${fallback}: a record with these details already exists.`, error: 'PRODUCT_CONFLICT' });
  }
  if (isForeignKeyViolation(err)) {
    throw new BadRequestException({ message: `${fallback}: a selected reference (category, brand or subcategory) no longer exists. Please re-select it.`, error: 'PRODUCT_VALIDATION_FAILED' });
  }
  if (isCheckViolation(err) || isNotNullViolation(err) || isInvalidTextRepresentation(err)) {
    const column = info?.column ? ` (${info.column})` : '';
    throw new BadRequestException({ message: `${fallback}: a field has an invalid value${column}. Check the form and try again.`, error: 'PRODUCT_VALIDATION_FAILED' });
  }

  // Unknown failure: let the global filter log it with its cause and answer
  // with its generic message. Never wrap `err.message` into an HttpException —
  // for drizzle-orm that message is the full SQL text plus parameters.
  throw err;
}

export { NotFoundException };
