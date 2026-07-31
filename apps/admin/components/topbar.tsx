'use client';

import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { CommandPalette } from '@/components/command-palette';

export function Topbar() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center border-b border-black/[0.04] bg-[#F8F9FB]/90 px-6 backdrop-blur-md lg:px-8">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-10 w-full max-w-md items-center gap-3 rounded-[10px] border border-black/[0.06] bg-card px-3 text-sm text-muted-foreground shadow-soft transition-colors hover:border-black/10 hover:text-foreground"
        >
          <Search className="h-4 w-4 shrink-0" />
          <span className="flex-1 text-left">Search products…</span>
          <kbd className="hidden items-center gap-0.5 rounded border border-black/[0.08] bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline-flex">
            ⌘K
          </kbd>
        </button>
      </header>
      <CommandPalette open={open} onOpenChange={setOpen} />
    </>
  );
}
