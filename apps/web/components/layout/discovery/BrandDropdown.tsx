'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/utils';

const catalogApiBase = () =>
  (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1').replace(/\/v1$/, '/v1');

async function fetchBrands() {
  const res = await fetch(`${catalogApiBase()}/brands?limit=12`, { next: { revalidate: 300 } });
  if (!res.ok) return [];
  const json = (await res.json()) as { data?: { name: string; slug: string }[] };
  return json.data ?? [];
}

export function BrandDropdown() {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: brands = [] } = useQuery({
    queryKey: ['nav', 'brands'],
    queryFn: fetchBrands,
    staleTime: 5 * 60 * 1000,
    enabled: open,
  });

  const cancel = () => { if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; } };
  const schedule = () => { cancel(); closeTimer.current = setTimeout(() => setOpen(false), 150); };

  return (
    <div
      className="relative"
      onMouseEnter={() => { cancel(); setOpen(true); }}
      onMouseLeave={schedule}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-4 text-[13px] font-bold tracking-[0.02em] text-[#111827] transition-colors duration-150',
          'hover:bg-white/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]/30',
          open && 'bg-white/60',
        )}
      >
        <span>Brands</span>
        <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      {open && (
        <div
          className="absolute left-0 top-full z-[1500] min-w-[200px] rounded-b-lg border border-t-0 border-gray-200 bg-white py-3 shadow-[0_14px_30px_rgba(17,24,39,0.12)]"
          onMouseEnter={cancel}
          onMouseLeave={schedule}
          role="listbox"
          aria-label="Shop by brand"
        >
          <p className="mb-2 px-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">
            Popular Brands
          </p>
          {brands.length === 0 ? (
            <div className="space-y-1 px-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-7 animate-pulse rounded bg-gray-100" />
              ))}
            </div>
          ) : (
            <ul>
              {brands.slice(0, 10).map((b) => (
                <li key={b.slug}>
                  <Link
                    href={`/brands/${b.slug}`}
                    onClick={() => setOpen(false)}
                    className="block px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-amber-50 hover:text-orange-600"
                  >
                    {b.name}
                  </Link>
                </li>
              ))}
              <li className="border-t border-gray-100 mt-2 pt-2">
                <Link
                  href="/brands"
                  onClick={() => setOpen(false)}
                  className="block px-4 py-1.5 text-xs font-semibold text-orange-500 hover:underline"
                >
                  View all brands →
                </Link>
              </li>
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
