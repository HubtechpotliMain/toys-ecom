import Link from 'next/link';
import type { PDPView } from '@repo/types';
import { buildRelatedLinks } from '@/lib/product-view/related-links';

interface ProductRelatedLinksProps {
  product: PDPView;
}

/**
 * Server-rendered links to related products and to the listings this product
 * sits in. The carousels further down load in the browser on scroll, so this
 * is the only place the page's HTML links to other products. Plain text links,
 * no images and no client JavaScript.
 */
export function ProductRelatedLinks({ product }: ProductRelatedLinksProps) {
  const { browse, products } = buildRelatedLinks(product);
  if (!browse.length && !products.length) return null;

  return (
    <nav aria-label="Related toys and categories" className="space-y-4">
      <h2 className="font-display text-lg font-bold text-surface-ink md:text-xl">More toys to explore</h2>
      {browse.length ? (
        <ul className="flex flex-wrap gap-2">
          {browse.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="inline-flex min-h-11 items-center rounded-full border border-surface-ink/15 px-4 text-sm font-medium text-surface-ink hover:border-surface-ink/40"
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {products.length ? (
        <ul className="grid gap-x-8 sm:grid-cols-2">
          {products.map((link) => (
            <li key={link.href} className="border-b border-surface-ink/8">
              <Link
                href={link.href}
                prefetch={false}
                className="block py-3 text-sm text-surface-ink underline-offset-4 hover:underline"
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </nav>
  );
}
