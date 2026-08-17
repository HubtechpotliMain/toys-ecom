import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
  align?: 'left' | 'center';
  titleId?: string;
  /**
   * Controls spacing rhythm below subtitle/before children.
   *
   * 'default' — standard section header used by Best Sellers, Trending etc.
   *   title → subtitle: mt-1.5 (6px)
   *   subtitle/title → children: mt-4 mobile, mt-5 md (children = tabs, filters etc.)
   *
   * 'rail'   — featured rail with chip filters, slightly tighter.
   *   title → subtitle: mt-2 (8px)
   *   subtitle → filters: mt-5 mobile, mt-6 md
   */
  rhythm?: 'default' | 'rail';
}

export function SectionHeader({
  title,
  subtitle,
  action,
  children,
  className,
  align = 'left',
  titleId,
  rhythm = 'default',
}: SectionHeaderProps) {
  const subtitleGap = rhythm === 'rail' ? 'mt-2' : 'mt-1.5';
  const childrenGap = rhythm === 'rail' ? 'mt-4 md:mt-5' : 'mt-4 md:mt-5';

  return (
    <div className={cn(align === 'center' && 'text-center', className)}>
      {/* Title row — items-start so View All doesn't float mid-title on wrap */}
      <div
        className={cn(
          'flex items-start justify-between gap-3',
          align === 'center' && 'flex-col items-center',
        )}
      >
        <h2 id={titleId} className="text-section-title min-w-0 flex-1">
          {title}
        </h2>
        {action ? (
          <div className="shrink-0 self-start pt-0.5">{action}</div>
        ) : null}
      </div>
      {subtitle ? (
        <p
          className={cn(
            subtitleGap,
            'text-body-sm text-muted-foreground',
            align === 'center' && 'mx-auto max-w-2xl',
          )}
        >
          {subtitle}
        </p>
      ) : null}
      {children ? <div className={childrenGap}>{children}</div> : null}
    </div>
  );
}
