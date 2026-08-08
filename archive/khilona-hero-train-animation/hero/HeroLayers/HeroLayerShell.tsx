import { memo, type ReactNode } from 'react';
import type { HeroLayerName } from '@/components/hero/hero-debug';
import { cn } from '@/lib/utils';

interface HeroLayerShellProps {
  zIndex: number;
  layer: HeroLayerName;
  className?: string;
  children?: ReactNode;
  decorative?: boolean;
}

export const HeroLayerShell = memo(function HeroLayerShell({
  zIndex,
  layer,
  className,
  children,
  decorative = true,
}: HeroLayerShellProps) {
  return (
    <div
      data-hero-layer={layer}
      className={cn('absolute inset-0', decorative && 'pointer-events-none', className)}
      style={{ zIndex }}
      aria-hidden={decorative ? true : undefined}
    >
      {children}
    </div>
  );
});
