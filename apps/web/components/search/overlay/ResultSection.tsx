'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { ResultCard } from '@/components/search/overlay/ResultCard';
import type { SearchResultGroup } from '@/lib/search/search-types';
import { headerEaseOut, staggerMotion, tapMotion } from '@/lib/header-motion';

interface ResultSectionProps {
  group: SearchResultGroup;
  activeId: string | null;
  onSelect: () => void;
  index: number;
}

export function ResultSection({ group, activeId, onSelect, index }: ResultSectionProps) {
  const reducedMotion = useReducedMotion();

  return (
    <motion.section
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: tapMotion.duration,
        delay: reducedMotion ? 0 : index * (staggerMotion.staggerMs / 1000),
        ease: headerEaseOut,
      }}
      className="space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{group.title}</h3>
        {group.viewAllHref ? (
          <Link
            href={group.viewAllHref}
            onClick={onSelect}
            className="flex items-center gap-1 text-xs font-semibold text-joy-700 hover:text-joy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 rounded-button px-1"
          >
            View all results
            <ArrowRight className="h-3 w-3" aria-hidden />
          </Link>
        ) : null}
      </div>
      <ul className="space-y-1">
        {group.items.map((item) => (
          <li key={item.id} id={item.id}>
            <ResultCard item={item} isActive={activeId === item.id} onSelect={onSelect} />
          </li>
        ))}
      </ul>
    </motion.section>
  );
}
