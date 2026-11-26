import { useId } from 'react';

interface SearchSectionProps {
  title: string;
  children: React.ReactNode;
}

/**
 * A titled block of the search screen shown before anything is typed. The
 * screen is one listbox (the input's `aria-controls`), so a block is a group
 * of options, named by its heading.
 */
export function SearchSection({ title, children }: SearchSectionProps) {
  const headingId = useId();
  return (
    <div role="group" aria-labelledby={headingId} className="space-y-3">
      <h3 id={headingId} className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {title}
      </h3>
      {children}
    </div>
  );
}

/**
 * One thing that can be chosen with the arrow keys: the element
 * `aria-activedescendant` points at. The button or link inside it is for
 * taps and clicks and stays out of the tab order, like the suggestion rows.
 */
export function EmptyOption({
  id,
  active,
  className,
  children,
}: {
  id: string;
  active: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div id={id} role="option" aria-selected={active} className={className}>
      {children}
    </div>
  );
}
