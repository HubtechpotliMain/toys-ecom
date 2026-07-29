import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  /** Filters / chips — sits under subtitle with intentional rhythm */
  children?: ReactNode;
  className?: string;
  align?: 'left' | 'center';
  titleId?: string;
}

/**
 * Rhythm: title row → subtitle → 32–40px → filters → 24px (via children wrapper / section) → content
 */
export function SectionHeader({
  title,
  subtitle,
  action,
  children,
  className,
  align = 'left',
  titleId,
}: SectionHeaderProps) {
  return (
    <div className={cn(align === 'center' && 'text-center', className)}>
      <div
        className={cn(
          'flex items-center justify-between gap-4',
          align === 'center' && 'flex-col',
        )}
      >
        <h2 id={titleId} className="text-section-title">
          {title}
        </h2>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {subtitle ? (
        <p
          className={cn(
            'mt-2 max-w-2xl text-body-md text-muted-foreground',
            align === 'center' && 'mx-auto',
          )}
        >
          {subtitle}
        </p>
      ) : null}
      {children ? <div className="mt-8 md:mt-10">{children}</div> : null}
    </div>
  );
}
