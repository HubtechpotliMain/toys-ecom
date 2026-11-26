import Link from 'next/link';
import { cmsApi, seoApi } from '@/lib/api';
import { categoryHasGuides, guidesForCategory, type CategoryGuide } from '@/lib/seo/category-guides';
import type { Category, Subcategory } from '@/lib/api-types';
import type { SearchView } from '@repo/types';
import { JsonLd } from '@/components/seo/JsonLd';
import { faqJsonLd } from '@/lib/json-ld';
import { categoryContentFor } from '@/lib/seo/category-content';

interface CategorySeoFooterProps {
  category: { id: string; name: string; slug: string };
  subcategory: { name: string; slug: string } | null;
  subcategories: Subcategory[];
  products: SearchView[];
  allCategories: Category[];
  /**
   * True only on page 1 of the clean category URL (no subcategory, filter,
   * sort or page). The buying guide and its fallback FAQs render there and
   * nowhere else, so the copy lives at exactly one URL.
   */
  showGuide?: boolean;
}

/**
 * The internal-linking and FAQ block that closes every category and
 * subcategory listing.
 *
 * Every link here has a semantic reason to exist — sibling categories,
 * sibling subcategories, the brands actually present in this listing, and
 * admin-authored FAQs — so the crawl graph grows along product relationships
 * rather than as a random "related" mesh. Rendered server-side so the links
 * and the FAQPage schema are in the initial HTML.
 *
 * The FAQ fetch is best-effort: the public endpoint returning an error must
 * never blank a category page.
 */
export async function CategorySeoFooter({
  category,
  subcategory,
  subcategories,
  products,
  allCategories,
  showGuide = false,
}: CategorySeoFooterProps) {
  const name = (subcategory ?? category).name.trim();
  const categoryPath = `/categories/${category.slug}`;
  const content = showGuide && !subcategory ? categoryContentFor(category.slug) : null;

  let faqs: Array<{ question: string; answer: string }> = [];
  try {
    const res = await seoApi.getFaqs('category', category.id);
    faqs = (res.data ?? [])
      .filter((f) => f.isActive !== false && f.question?.trim() && f.answer?.trim())
      .map((f) => ({ question: f.question.trim(), answer: f.answer.trim() }));
  } catch {
    faqs = [];
  }
  // Admin-authored FAQs win; the written fallback is used only when there are none.
  if (faqs.length === 0 && content) faqs = content.faqs;

  // Buying guides: only on the category itself, and only posts the CMS lists
  // as published. Best-effort, like the FAQ fetch.
  let guides: CategoryGuide[] = [];
  if (!subcategory && categoryHasGuides(category.slug)) {
    try {
      const res = await cmsApi.getBlogs();
      guides = guidesForCategory(category.slug, res.data ?? []);
    } catch {
      guides = [];
    }
  }

  const siblingCategories = allCategories
    .filter((c) => c.slug.toLowerCase() !== category.slug.toLowerCase())
    .slice(0, 8);

  const siblingSubcategories = subcategory
    ? subcategories.filter((s) => s.slug.toLowerCase() !== subcategory.slug.toLowerCase()).slice(0, 12)
    : [];

  const brandMap = new Map<string, { name: string; slug: string }>();
  for (const p of products) {
    if (p.brand?.slug && p.brand.name && !brandMap.has(p.brand.slug)) {
      brandMap.set(p.brand.slug, { name: p.brand.name, slug: p.brand.slug });
    }
  }
  const brands = [...brandMap.values()].slice(0, 8);

  const hasAnything =
    content !== null ||
    guides.length > 0 ||
    faqs.length > 0 ||
    siblingCategories.length > 0 ||
    siblingSubcategories.length > 0 ||
    brands.length > 0;
  if (!hasAnything) return null;

  const linkClass =
    'rounded-full border border-surface-ink/10 bg-surface-snow px-3 py-1.5 text-sm text-surface-ink transition-colors hover:border-surface-ink/30 hover:bg-surface-mist';

  return (
    <>
    {content ? (
      <section aria-labelledby="category-buying-guide" className="mt-12 max-w-3xl border-t border-surface-ink/8 pt-8">
        <h2 id="category-buying-guide" className="font-display text-xl font-bold text-surface-ink">
          {content.guideTitle}
        </h2>
        {content.sections.map((s) => (
          <div key={s.heading} className="mt-4">
            <h3 className="text-base font-semibold text-surface-ink">{s.heading}</h3>
            <p className="mt-1 text-sm leading-relaxed text-surface-ink-muted">{s.body}</p>
          </div>
        ))}
        <p className="mt-4 text-sm text-surface-ink-muted">
          Delivery and returns: <Link href="/policies/shipping-policy" className="underline underline-offset-4">shipping policy</Link>
          {' · '}
          <Link href="/returns" className="underline underline-offset-4">returns</Link>
        </p>
      </section>
    ) : null}
    <section aria-labelledby="category-seo-footer" className="mt-12 space-y-8 border-t border-surface-ink/8 pt-8">
      <h2 id="category-seo-footer" className="sr-only">
        More ways to shop {name}
      </h2>

      {guides.length > 0 ? (
        <div>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-[0.08em] text-surface-ink-muted">
            Buying guides for {name}
          </h3>
          <ul className="flex flex-col gap-2">
            {guides.map((g) => (
              <li key={g.slug}>
                <Link href={g.href} className="text-sm font-medium text-surface-ink underline-offset-4 hover:underline">
                  {g.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {siblingSubcategories.length > 0 ? (
        <div>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-[0.08em] text-surface-ink-muted">
            More in {category.name.trim()}
          </h3>
          <ul className="flex flex-wrap gap-2">
            {siblingSubcategories.map((s) => (
              <li key={s.id}>
                <Link href={`${categoryPath}/${s.slug.toLowerCase()}`} className={linkClass}>
                  {s.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {brands.length > 0 ? (
        <div>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-[0.08em] text-surface-ink-muted">
            Brands in {name}
          </h3>
          <ul className="flex flex-wrap gap-2">
            {brands.map((b) => (
              <li key={b.slug}>
                <Link href={`/brands/${b.slug}`} className={linkClass}>
                  {b.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {siblingCategories.length > 0 ? (
        <div>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-[0.08em] text-surface-ink-muted">
            Explore other categories
          </h3>
          <ul className="flex flex-wrap gap-2">
            {siblingCategories.map((c) => (
              <li key={c.id}>
                <Link href={`/categories/${c.slug.toLowerCase()}`} className={linkClass}>
                  {c.name.trim()}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {faqs.length > 0 ? (
        <div className="max-w-3xl">
          <JsonLd data={faqJsonLd(faqs)} />
          <h3 className="mb-3 font-display text-lg font-bold text-surface-ink">
            {name}: frequently asked questions
          </h3>
          <div className="divide-y divide-surface-ink/8 rounded-xl border border-surface-ink/8">
            {faqs.map((f) => (
              <details key={f.question} className="group px-4 py-3">
                <summary className="cursor-pointer list-none text-sm font-medium text-surface-ink">
                  {f.question}
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-surface-ink-muted">{f.answer}</p>
              </details>
            ))}
          </div>
        </div>
      ) : null}
    </section>
    </>
  );
}
