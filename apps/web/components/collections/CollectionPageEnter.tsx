'use client';

import { useEffect, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { COLLECTION_PAGE_ENTER } from '@/components/collections/collection-page.motion';

interface CollectionPageEnterProps {
  children: ReactNode;
}

/**
 * Soft boarding enter for collection landings.
 * Does not block navigation — animates after the route has already rendered.
 */
export function CollectionPageEnter({ children }: CollectionPageEnterProps) {
  const reducedMotion = useReducedMotion() === true;

  useEffect(() => {
    const heading = document.getElementById('collection-heading');
    if (!heading) return;
    heading.focus({ preventScroll: true });
  }, []);

  if (reducedMotion) {
    return <div>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: COLLECTION_PAGE_ENTER.translateY }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: COLLECTION_PAGE_ENTER.durationMs / 1000,
        ease: 'easeOut',
      }}
    >
      {children}
    </motion.div>
  );
}
