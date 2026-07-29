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
   * Heading → 12px → subtitle → 28px → filters → (consumer adds 28px before content)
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
  const subtitleGap = rhythm === 'rail' ? 'mt-3' : 'mt-2';
  const childrenGap = rhythm === 'rail' ? 'mt-7' : 'mt-8 md:mt-10';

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
            subtitleGap,
            'max-w-2xl text-body-md text-muted-foreground',
            align === 'center' && 'mx-auto',
          )}
        >
          {subtitle}
        </p>
      ) : null}
      {children ? <div className={childrenGap}>{children}</div> : null}
    </div>
  );
}
