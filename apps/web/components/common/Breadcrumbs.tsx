import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
}

export function Breadcrumbs({ items }: BreadcrumbsProps) {
  return (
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
              <span className="font-medium text-surface-ink">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
