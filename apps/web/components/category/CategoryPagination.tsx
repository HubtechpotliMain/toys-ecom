import Link from 'next/link';
import styles from './category-pagination.module.css';

interface CategoryPaginationProps {
  page: number;
  limit: number;
  total: number;
  /** Current query params (already URL-encoded values), used to build page links. */
  searchParams: Record<string, string | string[] | undefined>;
}

function buildHref(
  searchParams: Record<string, string | string[] | undefined>,
  page: number,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === 'page') continue;
    const v = Array.isArray(value) ? value[0] : value;
    if (v) params.set(key, v);
  }
  if (page > 1) params.set('page', String(page));
  const qs = params.toString();
  return qs ? `?${qs}` : '?';
}

/** Windowed page list: first, last, current ±1, with ellipsis gaps. */
function pageWindow(current: number, totalPages: number): (number | 'gap')[] {
  const pages = new Set<number>([1, totalPages, current, current - 1, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);

  const result: (number | 'gap')[] = [];
  let prev = 0;
  for (const p of sorted) {
    if (prev && p - prev > 1) result.push('gap');
    result.push(p);
    prev = p;
  }
  return result;
}

export function CategoryPagination({ page, limit, total, searchParams }: CategoryPaginationProps) {
  const totalPages = Math.ceil(total / limit);
  if (totalPages <= 1) return null;

  const prevHref = page > 1 ? buildHref(searchParams, page - 1) : null;
  const nextHref = page < totalPages ? buildHref(searchParams, page + 1) : null;

  return (
    <nav className={styles.nav} aria-label="Product pages">
      {prevHref ? (
        <Link href={prevHref} className={styles.step} aria-label="Previous page" scroll={false}>
          Prev
        </Link>
      ) : (
        <span className={`${styles.step} ${styles.stepDisabled}`} aria-hidden>
          Prev
        </span>
      )}

      <ul className={styles.pages}>
        {pageWindow(page, totalPages).map((p, i) =>
          p === 'gap' ? (
            <li key={`gap-${i}`} className={styles.gap} aria-hidden>
              …
            </li>
          ) : (
            <li key={p}>
              <Link
                href={buildHref(searchParams, p)}
                className={`${styles.page}${p === page ? ` ${styles.pageActive}` : ''}`}
                aria-current={p === page ? 'page' : undefined}
                scroll={false}
              >
                {p}
              </Link>
            </li>
          ),
        )}
      </ul>

      {nextHref ? (
        <Link href={nextHref} className={styles.step} aria-label="Next page" scroll={false}>
          Next
        </Link>
      ) : (
        <span className={`${styles.step} ${styles.stepDisabled}`} aria-hidden>
          Next
        </span>
      )}
    </nav>
  );
}
