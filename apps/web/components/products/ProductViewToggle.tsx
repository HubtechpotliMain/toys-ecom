'use client';

import { LayoutGrid, List } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useProductView, type ProductView } from '@/hooks/use-product-view';
import styles from './product-view-toggle.module.css';

interface ProductViewToggleProps {
  className?: string;
}

/**
 * Grid/List switcher for category + search listings. Reads/writes the same
 * `khilona-product-view` preference the listing itself reads, so this can be
 * mounted anywhere on the page (e.g. inside the sort/filter toolbar) without
 * prop-drilling the view mode down to the product grid.
 */
export function ProductViewToggle({ className }: ProductViewToggleProps) {
  const { view, setView } = useProductView();

  const options: Array<{ value: ProductView; label: string; icon: typeof LayoutGrid }> = [
    { value: 'grid', label: 'Grid view', icon: LayoutGrid },
    { value: 'list', label: 'List view', icon: List },
  ];

  return (
    <div className={cn(styles.toggle, className)} role="group" aria-label="Product view">
      {options.map(({ value, label, icon: Icon }) => {
        const active = view === value;
        return (
          <button
            key={value}
            type="button"
            className={cn(styles.btn, active && styles.btnActive)}
            aria-pressed={active}
            aria-label={label}
            onClick={() => setView(value)}
          >
            <Icon className={styles.icon} aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
