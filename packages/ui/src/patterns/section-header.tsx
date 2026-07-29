import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
  align?: 'left' | 'center';
  titleId?: string;
}

/**
 * Title + View all share one row; subtitle sits under the title.
 * Extra bottom margin gives breathing room before product rails.
 */
export function SectionHeader({ title, subtitle, action, className, align = 'left', titleId }: SectionHeaderProps) {
  return (
    <div
      className={cn(
        'mb-8 md:mb-10',
        align === 'center' && 'text-center',
        className,
      )}
    >
      <div
        className={cn(
          'flex items-center justify-between gap-4',
          align === 'center' && 'flex-col sm:flex-col',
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
    </div>
  );
}
