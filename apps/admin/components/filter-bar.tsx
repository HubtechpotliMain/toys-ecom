'use client';

import { useState, type ReactNode } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/utils';

export interface FilterBarProps {
  /** Full-width search row rendered above the controls. */
  search?: ReactNode;
  children?: ReactNode;
  /** Buttons pinned to the right of the control row (export, refresh…). */
  actions?: ReactNode;
  /** Rendered as a "Clear filters" button when any filter is set. */
  onClear?: () => void;
  activeCount?: number;
  /**
   * Collapse the control row behind a "Filters" button below `lg`.
   *
   * A screen with eight filters stacks to most of a phone viewport, pushing the
   * list itself off-screen. Search and the actions stay visible; only the
   * secondary controls fold away, and they start expanded when a filter is
   * already applied so an active filter is never hidden.
   */
  collapsibleOnMobile?: boolean;
  className?: string;
}

/**
 * Container for a list page's search + filter controls.
 *
 * Filters used to be a bare `flex-wrap` of native selects floating on the page
 * background, so it was never obvious where filtering ended and data began —
 * and nothing told the operator that three filters were still applied.
 */
export function FilterBar({
  search,
  children,
  actions,
  onClear,
  activeCount = 0,
  collapsibleOnMobile = false,
  className,
}: FilterBarProps) {
  const [openOnMobile, setOpenOnMobile] = useState(false);
  const showControls = !collapsibleOnMobile || openOnMobile || activeCount > 0;

  return (
    <div
      className={cn(
        'mb-4 space-y-3 rounded-[12px] border border-black/[0.06] bg-card p-4 shadow-soft',
        className,
      )}
    >
      {/* The search box is the primary control here, so it gets more room than
          the shared component's default `max-w-sm`. */}
      {search && <div className="[&_>div]:max-w-xl">{search}</div>}
      {collapsibleOnMobile && children ? (
        <Button
          variant="outline"
          size="sm"
          className="h-10 w-full gap-1.5 lg:hidden"
          aria-expanded={showControls}
          onClick={() => setOpenOnMobile((v) => !v)}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {showControls ? 'Hide filters' : 'Filters'}
          {activeCount > 0 ? (
            <span className="rounded-full bg-primary px-1.5 text-[11px] text-primary-foreground">
              {activeCount}
            </span>
          ) : null}
        </Button>
      ) : null}
      {(children || actions || onClear) && (
        <div className="flex flex-wrap items-center gap-2">
          <div
            className={cn(
              'flex flex-wrap items-center gap-2',
              collapsibleOnMobile && !showControls && 'hidden lg:flex',
            )}
          >
            {children}
          </div>
          <div className="ml-auto flex items-center gap-2">
            {onClear && activeCount > 0 && (
              <Button variant="ghost" size="sm" onClick={onClear} className="h-10 gap-1.5">
                <X className="h-3.5 w-3.5" />
                Clear {activeCount} filter{activeCount === 1 ? '' : 's'}
              </Button>
            )}
            {actions}
          </div>
        </div>
      )}
    </div>
  );
}

export interface FilterFieldProps {
  label: string;
  children: ReactNode;
  className?: string;
}

/** Labelled filter control — a bare select gives no clue what it filters. */
export function FilterField({ label, children, className }: FilterFieldProps) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1', className)}>
      <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  );
}
