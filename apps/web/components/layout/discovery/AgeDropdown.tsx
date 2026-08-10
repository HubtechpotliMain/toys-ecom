'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AGE_BANDS } from '@/lib/navigation';

export function AgeDropdown() {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
          'hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]/30',
          open && 'bg-white/80',
        )}
      >
        <span>By Age</span>
        <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      {open && (
        <div
          className="absolute left-0 top-full z-[1500] min-w-[180px] rounded-b-lg border border-t-0 border-gray-200 bg-white py-3 shadow-[0_14px_30px_rgba(17,24,39,0.12)]"
          onMouseEnter={cancel}
          onMouseLeave={schedule}
          role="listbox"
          aria-label="Shop by age"
        >
          <p className="mb-2 px-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">
            Shop by Age
          </p>
          <ul>
            {AGE_BANDS.map((b) => (
              <li key={b.href}>
                <Link
                  href={b.href}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-amber-50 hover:text-orange-600"
                >
                  <span className="text-base leading-none">{b.emoji}</span>
                  {b.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
