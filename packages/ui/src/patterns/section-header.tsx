import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  /** Extra content under subtitle (e.g. filter pills) — counts toward the 40px gap before content */
  children?: ReactNode;
  className?: string;
  align?: 'left' | 'center';
  titleId?: string;
}

/** Title + View all one row · subtitle · optional filters · then 40px to content */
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
    <div
      className={cn(
        'mb-10',
        align === 'center' && 'text-center',
        className,
      )}
    >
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
      {children ? <div className="mt-4">{children}</div> : null}
    </div>
  );
}
