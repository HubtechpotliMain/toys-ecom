import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { JsonLd } from '@/components/seo/JsonLd';
import { breadcrumbJsonLd } from '@/lib/json-ld';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  /**
   * Emit a BreadcrumbList JSON-LD block derived from THESE items. Keeping the
   * schema and the visible trail in one place guarantees they never disagree
   * — the category and brand pages used to hand-build a second list without
   * "Home" while the product page included it.
   */
  withJsonLd?: boolean;
  /** Path of the current page — used as the last item's URL in the schema. */
  currentPath?: string;
}

export function Breadcrumbs({ items, withJsonLd = false, currentPath }: BreadcrumbsProps) {
  const schema = withJsonLd
    ? breadcrumbJsonLd([
        { name: 'Home', href: '/' },
        ...items.map((item, i) => ({
          name: item.label,
          href: item.href ?? (i === items.length - 1 && currentPath ? currentPath : ''),
        })),
      ])
    : null;

  return (
    <>
      {schema ? <JsonLd data={schema} /> : null}
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-surface-ink-muted">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link href="/" className="transition-colors hover:text-surface-ink">
              Home
            </Link>
          </li>
          {items.map((item, i) => (
            <li key={i} className="flex items-center gap-1">
              <ChevronRight className="h-3.5 w-3.5 text-surface-ink-muted/60" aria-hidden />
              {item.href ? (
                <Link href={item.href} className="transition-colors hover:text-surface-ink">
                  {item.label}
                </Link>
              ) : (
                <span className="font-medium text-surface-ink" aria-current="page">
                  {item.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </>
  );
}
