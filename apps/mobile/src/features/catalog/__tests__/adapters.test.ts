import { productListItemToCard, toCards } from '../adapters';

const legacy = { id: 'p1', name: 'Blocks', slug: 'blocks', basePrice: '499.00', compareAtPrice: '699.00', imageUrl: 'https://cdn/x.jpg', brandName: 'Lego', isFeatured: true };
const card = { id: 'p2', slug: 'doll', name: 'Doll', brand: null, thumbnailUrl: null, thumbnail: null, pricing: { sellingPrice: '299.00', mrp: null, compareAtPrice: null, currency: 'INR', discountPercent: null }, inStock: true, flags: { featured: false, trending: false, newArrival: false, bestSeller: false, recommended: false }, averageRating: 4.5, reviewCount: 3 } as never;

describe('PDP recommendation adapter', () => {
  it('maps the legacy ProductListItem shape onto the card contract (no undefined pricing)', () => {
    const c = productListItemToCard(legacy);
    expect(c.pricing.sellingPrice).toBe('499.00');
    expect(c.pricing.compareAtPrice).toBe('699.00');
    expect(c.thumbnailUrl).toBe('https://cdn/x.jpg');
    expect(c.brand?.name).toBe('Lego');
    expect(c.flags.featured).toBe(true);
    expect(c.inStock).toBe(true);
  });

  it('passes real cards through untouched and tolerates missing blocks', () => {
    const out = toCards([legacy, card]);
    expect(out[0]!.pricing.sellingPrice).toBe('499.00');
    expect(out[1]).toBe(card);
    expect(toCards(undefined)).toEqual([]);
    expect(toCards(null)).toEqual([]);
  });
});
