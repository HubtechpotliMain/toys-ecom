'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface LazySectionProps {
  children: ReactNode;
  className?: string;
  /** Root margin for intersection — load slightly before visible */
  rootMargin?: string;
  minHeight?: string;
}

/** Defers rendering until the section enters the viewport (reduces initial JS + layout) */
export function LazySection({
  children,
  className,
  rootMargin = '200px 0px',
  minHeight = '12rem',
}: LazySectionProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || visible) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin, threshold: 0.01 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin, visible]);

  return (
    <div ref={ref} className={cn(className)} style={!visible ? { minHeight } : undefined}>
      {visible ? children : <div aria-hidden className="h-full w-full animate-pulse rounded-xl bg-muted/40" />}
    </div>
  );
}
