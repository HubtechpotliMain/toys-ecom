import type { PDPView, ProductViewVariant } from '@repo/types';
import { calculateDiscount, formatPrice } from '@/lib/format';

export function getDisplayPrice(product: PDPView, variant?: ProductViewVariant | null) {
  const price = variant?.pricing?.sellingPrice ?? product.pricing?.sellingPrice ?? '0';
  const compareAt = variant?.pricing?.compareAtPrice ?? product.pricing?.compareAtPrice ?? null;
  const discount = calculateDiscount(price, compareAt);
  const savings = compareAt ? parseFloat(compareAt) - parseFloat(price) : 0;
  return { price, compareAt, discount, savings: savings > 0 ? savings : 0 };
}

export function formatAgeRange(ageMin: number | null, ageMax: number | null): string | null {
  if (ageMin == null && ageMax == null) return null;
  const minY = ageMin != null ? Math.floor(ageMin / 12) : 0;
  const maxY = ageMax != null ? Math.floor(ageMax / 12) : null;
  if (maxY != null) return `${minY}–${maxY} years`;
  return `${minY}+ years`;
}

export function formatSavings(amount: number) {
  return formatPrice(amount);
}

export function variantInStock(v: ProductViewVariant | undefined | null) {
  return Boolean(v?.inventory?.inStock);
}

/**
 * Split a long catalogue/SEO product name into a short display title plus the
 * qualifiers it was carrying.
 *
 * Catalogue names are written for search, e.g.
 *   "Diecast Racing Car 1:32 Scale with Pull-Back Action, Sound & Lights |
 *    Alloy Toy Car for Kids & Collectors"
 * which on a 375px viewport wrapped to six lines and pushed the price below
 * the fold. The head of the name ("Diecast Racing Car") is what the shopper
 * needs to identify the product; the rest are specs, which read far better as
 * a single quiet highlights line.
 *
 * The full, unmodified name is still what goes to <title>, JSON-LD, Open
 * Graph, the cart, and the accessible name of the heading — this only changes
 * what is *visually* emphasised.
 */
export function splitProductTitle(name: string): { display: string; highlights: string[] } {
  const trimmed = name.trim();
  // Segment on the separators catalogue titles actually use, in the order a
  // copywriter reaches for them.
  const segments = trimmed
    .split(/\s*[|·–—]\s*|\s*,\s*|\s+with\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) return { display: trimmed, highlights: [] };

  let display = segments[0]!;
  const rest = segments.slice(1);

  // A head segment can still be long on its own ("Diecast Racing Car 1:32
  // Scale"). Keep it to five words and push the tail into highlights so the
  // heading stays at most two lines on a phone.
  const words = display.split(/\s+/);
  if (words.length > 5) {
    display = words.slice(0, 5).join(' ');
    rest.unshift(words.slice(5).join(' '));
  }

  const highlights: string[] = [];
  for (const segment of rest) {
    const cleaned = segment.replace(/^(for|and|&)\s+/i, '').trim();
    if (!cleaned) continue;
    // Two-to-four short chips read as specs; anything longer reads as prose
    // and belongs in the description instead.
    if (cleaned.split(/\s+/).length > 6) continue;
    if (highlights.some((h) => h.toLowerCase() === cleaned.toLowerCase())) continue;
    highlights.push(cleaned);
    if (highlights.length === 3) break;
  }

  return { display, highlights };
}
