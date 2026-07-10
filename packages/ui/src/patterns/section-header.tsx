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

export function SectionHeader({ title, subtitle, action, className, align = 'left', titleId }: SectionHeaderProps) {
  return (
    <div
      className={cn(
        'mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between',
        align === 'center' && 'items-center text-center sm:flex-col',
        className,
      )}
    >
      <div>
        <h2 id={titleId} className="text-section-title">{title}</h2>
        {subtitle && <p className="mt-2 max-w-2xl text-body-md text-muted-foreground">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
