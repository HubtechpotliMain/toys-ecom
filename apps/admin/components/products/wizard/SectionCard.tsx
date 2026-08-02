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
          'flex min-h-[72px] w-full items-center justify-between gap-3 px-8 py-5 text-left',
          !collapsible && 'cursor-default',
        )}
        onClick={collapsible ? onToggle : undefined}
        disabled={!collapsible}
      >
        <div>
          <h3 className="text-base font-semibold text-foreground">{title}</h3>
          {description ? <p className="mt-1 text-xs text-muted-foreground">{description}</p> : null}
        </div>
        {collapsible ? (
          <span className="text-xs text-muted-foreground">{open ? '▼' : '▶'}</span>
        ) : null}
      </button>
      {(!collapsible || open) && (
        <div className="border-t border-border px-8 py-8">{children}</div>
      )}
    </div>
  );
}
