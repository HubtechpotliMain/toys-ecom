export interface PackageLineItem {
  variantId: string;
  quantity: number;
  variantSku?: string | null;
}

export interface PackageVariantDims {
  id: string;
  weightGrams: number | null;
  lengthCm: string | null;
  widthCm: string | null;
  heightCm: string | null;
}

export interface EstimatedPackage {
  weightKg: number;
  length: number;
  breadth: number;
  height: number;
  /** SKUs (or variant ids) with no usable weight — never silently defaulted. */
  itemsMissingWeight: string[];
  /** SKUs (or variant ids) with an incomplete L/W/H set. */
  itemsMissingDims: string[];
}

/**
 * Estimate the carton for an order.
 *
 * Dimensions used to be `Math.max` of each axis across the variants, which
 * describes a box big enough for the SINGLE largest item and nothing else — ten
 * 10x10x10 items shipped as one 10x10x10 carton while the weight correctly
 * summed to ten units. Couriers bill on max(actual, volumetric), so every
 * multi-item order was quoted against a carton far smaller than the one actually
 * handed over, and Shiprocket re-bills the seller after weight reconciliation.
 *
 * The model keeps the largest footprint (a carton can never be narrower than its
 * widest item) and derives the height needed to hold the summed volume of every
 * unit, floored at the tallest single item. Still an estimate — real packing
 * comes from the packing job, which overrides this entirely — but it no longer
 * understates by a factor of the item count.
 *
 * Missing data is reported rather than defaulted, so the caller can refuse to
 * hand the courier fabricated numbers.
 *
 * Pure and dependency-free so it can be unit tested without the Nest container.
 */
export function estimatePackage(
  items: PackageLineItem[],
  variants: Array<{ variant: PackageVariantDims }>,
): EstimatedPackage {
  const variantById = new Map(variants.map((v) => [v.variant.id, v.variant]));
  let totalWeightGrams = 0;
  let totalVolumeCm3 = 0;
  let maxL = 0;
  let maxW = 0;
  let maxH = 0;
  const itemsMissingWeight: string[] = [];
  const itemsMissingDims: string[] = [];

  for (const item of items) {
    const v = variantById.get(item.variantId);
    const qty = Math.max(1, item.quantity ?? 1);
    const label = item.variantSku ?? item.variantId;

    const grams = Math.max(0, Number(v?.weightGrams ?? 0));
    if (grams <= 0) itemsMissingWeight.push(label);
    totalWeightGrams += grams * qty;

    const l = Math.max(0, Number(v?.lengthCm ?? 0));
    const w = Math.max(0, Number(v?.widthCm ?? 0));
    const h = Math.max(0, Number(v?.heightCm ?? 0));
    if (l <= 0 || w <= 0 || h <= 0) itemsMissingDims.push(label);

    maxL = Math.max(maxL, l);
    maxW = Math.max(maxW, w);
    maxH = Math.max(maxH, h);
    totalVolumeCm3 += l * w * h * qty;
  }

  const length = maxL > 0 ? maxL : 0;
  const breadth = maxW > 0 ? maxW : 0;
  const stackedHeight =
    length > 0 && breadth > 0 ? Math.ceil((totalVolumeCm3 / (length * breadth)) * 100) / 100 : 0;
  const height = Math.max(maxH, stackedHeight);

  return {
    weightKg: totalWeightGrams / 1000,
    length,
    breadth,
    height,
    itemsMissingWeight,
    itemsMissingDims,
  };
}

/** Shiprocket rejects anything but a bare 10-digit Indian mobile number. */
export function normalizeIndianMobile(raw: string | undefined | null): string | null {
  const cleaned = (raw ?? '').replace(/[\s-]/g, '').replace(/^(?:\+91|91|0)/, '');
  return /^[6-9]\d{9}$/.test(cleaned) ? cleaned : null;
}
