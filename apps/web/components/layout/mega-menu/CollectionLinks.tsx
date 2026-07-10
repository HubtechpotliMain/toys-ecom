import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { StationCollection } from '@/lib/mega-menu-stations';

interface CollectionLinksProps {
  collections: StationCollection[];
  platformId: string;
}

export function CollectionLinks({ collections, platformId }: CollectionLinksProps) {
  if (collections.length === 0) return null;

  return (
    <ul className="mt-4 space-y-1.5 border-t border-border/30 pt-4" aria-label={`${platformId} collections`}>
      {collections.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            className={cn(
              'group/link flex items-center gap-1.5 rounded-button py-1 text-[15px] font-medium text-surface-ink-muted',
              'transition-colors duration-swift ease-delight',
              'hover:text-joy-700',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-1',
            )}
          >
            <span className="truncate">{item.label}</span>
            <ArrowRight
              className="h-3.5 w-3.5 shrink-0 opacity-0 transition-[opacity,transform] duration-swift group-hover/link:translate-x-0.5 group-hover/link:opacity-100 group-focus-visible/link:opacity-100"
              aria-hidden
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
