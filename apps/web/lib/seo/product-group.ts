/**
 * ProductGroup structured data for products sold in several variants
 * (colour, size…).
 *
 * Google reads a multi-variant product page as ONE product unless the page
 * says otherwise, so a single Offer hides the per-variant price, stock and
 * image. A ProductGroup lists each variant as its own Product with its own
 * Offer and a URL that preselects it (`?variant=<sku>`, honoured by
 * `useVariantSelection`).
 *
 * Every value comes from the variant record. Nothing is derived or guessed:
 * a variant axis this file cannot map to a schema.org property means the
 * product keeps its plain Product markup.
 */

/** Variant option code → schema.org property (also the `variesBy` URL suffix). */
const AXIS_PROPERTY: Record<string, 'color' | 'size' | 'material' | 'pattern'> = {
  color: 'color',
  colour: 'color',
  size: 'size',
  material: 'material',
  pattern: 'pattern',
};

export interface ProductGroupVariant {
  sku: string;
  barcode?: string | null;
  mpn?: string | null;
  status?: string;
  attributes: Record<string, string>;
  sellingPrice: string;
  /** The struck-through list price the page shows for this variant. */
  mrp?: string | null;
  inStock: boolean;
  imageUrl?: string | null;
}

/** Query parameter that preselects a variant on the product page. */
export const VARIANT_PARAM = 'variant';

/** A variant's value on one option axis, trimmed; '' when it has none. */
function axisValue(v: ProductGroupVariant, axis: string): string {
  return (v.attributes?.[axis] ?? '').trim();
}

function axisProperty(axis: string): string | undefined {
  return AXIS_PROPERTY[axis.toLowerCase()];
}

export function variantUrl(productUrl: string, sku: string): string {
  return `${productUrl}?${VARIANT_PARAM}=${encodeURIComponent(sku)}`;
}

/**
 * The variants worth describing: active, with a usable price, and answering
 * every option axis. Returns null when the product is effectively
 * single-variant or uses an axis with no schema.org equivalent.
 */
export function groupableVariants(
  variants: ProductGroupVariant[],
): { variants: ProductGroupVariant[]; axes: string[] } | null {
  const active = variants.filter(
    (v) => (v.status ?? 'active') === 'active' && v.sku && Number.isFinite(Number(v.sellingPrice)) && Number(v.sellingPrice) > 0,
  );
  const axes = [...new Set(active.flatMap((v) => Object.keys(v.attributes ?? {}).filter((k) => axisValue(v, k))))];
  if (axes.length === 0) return null;
  if (axes.some((a) => !axisProperty(a))) return null;

  const complete = active.filter((v) => axes.every((a) => axisValue(v, a)));
  // Two variants with identical option values are a data error, not a choice.
  const seen = new Set<string>();
  const unique = complete.filter((v) => {
    const key = axes.map((a) => axisValue(v, a).toLowerCase()).join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (unique.length < 2) return null;
  return { variants: unique, axes };
}

/**
 * Turns the page's Product markup into a ProductGroup. `product` is the
 * object `productJsonLd` returned; it is not mutated. Returns it unchanged
 * when the product is not groupable.
 */
export function productGroupJsonLd(
  product: Record<string, unknown>,
  variants: ProductGroupVariant[],
  opts: { freeShippingThreshold?: number | null; toAbsolute?: (url: string) => string } = {},
): Record<string, unknown> {
  const group = groupableVariants(variants);
  const productUrl = typeof product.url === 'string' ? product.url : null;
  if (!group || !productUrl) return product;

  const baseOffer = (product.offers ?? {}) as Record<string, unknown>;
  const abs = opts.toAbsolute ?? ((u: string) => u);
  const threshold = Number(opts.freeShippingThreshold);
  const hasThreshold = opts.freeShippingThreshold != null && Number.isFinite(threshold) && threshold >= 0;

  const hasVariant = group.variants.map((v) => {
    const price = Number(v.sellingPrice);
    const listPrice = Number(v.mrp);
    const url = variantUrl(productUrl, v.sku);
    const label = group.axes.map((a) => axisValue(v, a)).join(', ');

    // Start from the page's offer so seller, condition and return policy stay
    // identical, then replace everything that is per-variant.
    const { priceSpecification: _ps, shippingDetails: baseShipping, ...offerRest } = baseOffer;
    void _ps;
    const offer: Record<string, unknown> = {
      ...offerRest,
      url,
      price: price.toFixed(2),
      availability: v.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      ...(Number.isFinite(listPrice) && listPrice > price
        ? {
            priceSpecification: {
              '@type': 'UnitPriceSpecification',
              priceType: 'https://schema.org/StrikethroughPrice',
              price: listPrice.toFixed(2),
              priceCurrency: 'INR',
            },
          }
        : {}),
      // Free delivery is stated only for a variant that reaches the threshold
      // on its own, exactly as for a single product.
      ...(hasThreshold && price >= threshold
        ? {
            shippingDetails: baseShipping ?? {
              '@type': 'OfferShippingDetails',
              shippingRate: { '@type': 'MonetaryAmount', value: '0.00', currency: 'INR' },
              shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IN' },
            },
          }
        : {}),
    };

    const axisProps: Record<string, string> = {};
    for (const a of group.axes) {
      const prop = axisProperty(a);
      if (prop) axisProps[prop] = axisValue(v, a);
    }

    return {
      '@type': 'Product',
      '@id': `${url}#variant`,
      name: `${String(product.name)} - ${label}`,
      url,
      sku: v.sku,
      ...(v.barcode ? { gtin: v.barcode } : {}),
      ...(v.mpn ? { mpn: v.mpn } : {}),
      ...(v.imageUrl ? { image: abs(v.imageUrl) } : product.image ? { image: product.image } : {}),
      ...axisProps,
      offers: offer,
    };
  });

  // Group-level facts: everything shared. sku/gtin/mpn/offers/colour belong to
  // the variants, so they are dropped here.
  const { offers: _o, sku: _s, gtin: _g, mpn: _m, color: _c, '@type': _t, '@id': _id, ...shared } = product;
  void _o; void _s; void _g; void _m; void _c; void _t; void _id;

  return {
    ...shared,
    '@type': 'ProductGroup',
    '@id': `${productUrl}#product`,
    productGroupID: typeof product.sku === 'string' && product.sku ? `group-${product.sku}` : productUrl,
    variesBy: [...new Set(group.axes.map((a) => `https://schema.org/${axisProperty(a)}`))],
    hasVariant,
  };
}
