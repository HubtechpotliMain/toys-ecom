/**
 * Price fields. When the catalogue holds an MRP above the selling price the
 * page shows the MRP struck through, so the feed says the same thing the way
 * Merchant Center expects it: `price` is the MRP and `sale_price` is what the
 * shopper pays. Otherwise `price` alone is the selling price.
 */
export function feedPrices(pricing: { sellingPrice?: string | number | null; mrp?: string | number | null; compareAtPrice?: string | number | null } | null | undefined): { price: string; salePrice: string | null } | null {
  const selling = Number(pricing?.sellingPrice);
  if (pricing?.sellingPrice == null || !Number.isFinite(selling) || selling <= 0) return null;
  const list = Number(pricing?.mrp ?? pricing?.compareAtPrice);
  if (Number.isFinite(list) && list > selling) {
    return { price: `${list.toFixed(2)} INR`, salePrice: `${selling.toFixed(2)} INR` };
  }
  return { price: `${selling.toFixed(2)} INR`, salePrice: null };
}
