'use client';

import { cn } from '@repo/ui/utils';

export function SectionCard({
  title,
  description,
  children,
  open,
  onToggle,
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  open?: boolean;
  onToggle?: () => void;
  className?: string;
}) {
  const collapsible = typeof open === 'boolean' && onToggle;
  return (
    <div className={cn('rounded-lg border border-border bg-card shadow-sm', className)}>
      <button
        type="button"
        className={cn(
          'flex w-full items-start justify-between gap-3 px-4 py-3 text-left',
          !collapsible && 'cursor-default',
        )}
        onClick={collapsible ? onToggle : undefined}
        disabled={!collapsible}
      >
        <div>
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {description ? <p className="mt-0.5 text-xs text-muted-foreground">{description}</p> : null}
        </div>
        {collapsible ? (
          <span className="text-xs text-muted-foreground">{open ? '▼' : '▶'}</span>
        ) : null}
      </button>
      {(!collapsible || open) && <div className="border-t border-border px-4 py-4">{children}</div>}
    </div>
  );
}
