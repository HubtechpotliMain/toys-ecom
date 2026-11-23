import type { PDPView } from '@repo/types';
import { publishableBrandName } from '@/lib/brand';

export interface RelatedLink {
  href: string;
  label: string;
}

export interface RelatedLinkGroups {
  /** Listing pages this product belongs to: subcategory, category, brand. */
  browse: RelatedLink[];
  /** Other products, taken from the recommendations the API already returned. */
  products: RelatedLink[];
}

const MAX_PRODUCT_LINKS = 8;

interface LinkableProduct {
  slug?: string | null;
  name?: string | null;
}

/**
 * Builds the crawlable internal links for a product page from data the page
 * already has. The recommendation carousels load in the browser after scroll,
 * so without this block the server HTML of a product page links to no other
 * product. Nothing here is generated copy: labels are real product, category
 * and brand names.
 */
export function buildRelatedLinks(product: PDPView): RelatedLinkGroups {
  const browse: RelatedLink[] = [];
  const category = product.general.category;
  const subcategory = product.general.subcategory ?? null;
  const categoryPath = category?.slug ? `/categories/${category.slug.toLowerCase()}` : null;

  if (categoryPath && subcategory?.slug && subcategory.name) {
    browse.push({ href: `${categoryPath}/${subcategory.slug.toLowerCase()}`, label: subcategory.name });
  }
  if (categoryPath && category?.name) {
    browse.push({ href: categoryPath, label: category.name });
  }
  const brand = product.general.brand;
  const brandName = publishableBrandName(brand?.name);
  if (brand?.slug && brandName) {
    browse.push({ href: `/brands/${brand.slug.toLowerCase()}`, label: `${brandName} toys` });
  }

  const recs = product.recommendations;
  const pools: LinkableProduct[][] = [
    recs?.related ?? [],
    recs?.frequentlyBoughtTogether ?? [],
    recs?.sameBrand ?? [],
    recs?.ageProgression ?? [],
  ];
  const seen = new Set<string>([product.slug]);
  const products: RelatedLink[] = [];
  for (const pool of pools) {
    for (const item of pool) {
      if (products.length >= MAX_PRODUCT_LINKS) break;
      const slug = item.slug?.trim();
      const name = item.name?.trim();
      if (!slug || !name || seen.has(slug)) continue;
      seen.add(slug);
      products.push({ href: `/products/${slug}`, label: name });
    }
  }

  return { browse, products };
}
