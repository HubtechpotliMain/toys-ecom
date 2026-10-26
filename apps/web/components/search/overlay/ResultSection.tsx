'use client';

import { useId } from 'react';
import Link from 'next/link';
import { useSearchLinkReplace } from '@/lib/search/search-navigation';
import { ArrowRight } from 'lucide-react';
import { ResultCard } from '@/components/search/overlay/ResultCard';
import type { SearchNavItem, SearchResultGroup } from '@/lib/search/search-types';
import { staggerMotion } from '@/lib/header-motion';

interface ResultSectionProps {
  group: SearchResultGroup;
  activeId: string | null;
  onSelect: (item?: SearchNavItem) => void;
  index: number;
}

export function ResultSection({ group, activeId, onSelect, index }: ResultSectionProps) {
  const replace = useSearchLinkReplace();
  const headingId = useId();
  // A CSS keyframe with a per-index delay, rather than framer-motion.
  //
  // This component was the last static path from SiteChrome to the animation
  // library (Header > HeaderDesktop > HeaderSearchInline > SearchResults >
  // ResultSection), which is why it shipped in the shared layout chunk of every
  // route — including pages with no search overlay on them at all. The delay is
  // the only genuinely dynamic value, so it stays inline; motion-reduce
  // suppresses the animation the way useReducedMotion() did.
  return (
    <section
      role="group"
      aria-labelledby={headingId}
      style={{ animationDelay: `${index * staggerMotion.staggerMs}ms` }}
      className="space-y-2 animate-rise-in motion-reduce:animate-none"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 id={headingId} className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {group.title}
        </h3>
        {group.viewAllHref ? (
          <Link
            href={group.viewAllHref}
            onClick={() => onSelect()}
            replace={replace}
            className="flex items-center gap-1 text-xs font-semibold text-joy-700 hover:text-joy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 rounded-button px-1"
          >
            {group.viewAllLabel ?? 'View all results'}
            <ArrowRight className="h-3 w-3" aria-hidden />
          </Link>
        ) : null}
      </div>
      <ul className="space-y-1" role="presentation">
        {group.items.map((item) => (
          // The input keeps focus (aria-activedescendant points here); the
          // option is the selectable thing, the link inside it is for pointers.
          <li key={item.id} id={item.id} role="option" aria-selected={activeId === item.id}>
            <ResultCard item={item} isActive={activeId === item.id} onSelect={() => onSelect(item)} />
          </li>
        ))}
      </ul>
    </section>
  );
}
