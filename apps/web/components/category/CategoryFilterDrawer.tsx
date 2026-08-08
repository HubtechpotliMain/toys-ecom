'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@repo/ui/sheet';

import type { PlpFacetOptions } from './PlpToolbar';
import styles from './category-filter-drawer.module.css';

interface CategoryFilterDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  facets: PlpFacetOptions;
}

const PRICE_PRESETS = [
  { label: 'Under ₹499', min: undefined, max: 499 },
  { label: '₹500 – ₹999', min: 500, max: 999 },
  { label: '₹1000 – ₹1999', min: 1000, max: 1999 },
  { label: '₹2000+', min: 2000, max: undefined },
] as const;

export function CategoryFilterDrawer({
  open,
  onOpenChange,
  facets,
}: CategoryFilterDrawerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [brand, setBrand] = useState(searchParams.get('brand') ?? '');
  const [age, setAge] = useState(searchParams.get('age') ?? '');
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') ?? '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') ?? '');

  // Sync draft when drawer opens
  const onOpen = useCallback(
    (next: boolean) => {
      if (next) {
        setBrand(searchParams.get('brand') ?? '');
        setAge(searchParams.get('age') ?? '');
        setMinPrice(searchParams.get('minPrice') ?? '');
        setMaxPrice(searchParams.get('maxPrice') ?? '');
      }
      onOpenChange(next);
    },
    [onOpenChange, searchParams],
  );

  const apply = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    if (brand) params.set('brand', brand);
    else params.delete('brand');
    if (age) params.set('age', age);
    else params.delete('age');
    if (minPrice) params.set('minPrice', minPrice);
    else params.delete('minPrice');
    if (maxPrice) params.set('maxPrice', maxPrice);
    else params.delete('maxPrice');
    params.delete('page');
    const qs = params.toString();
    router.push(qs ? `?${qs}` : '?', { scroll: false });
    onOpenChange(false);
  }, [age, brand, maxPrice, minPrice, onOpenChange, router, searchParams]);

  const clear = useCallback(() => {
    setBrand('');
    setAge('');
    setMinPrice('');
    setMaxPrice('');
    const params = new URLSearchParams(searchParams.toString());
    params.delete('brand');
    params.delete('age');
    params.delete('minPrice');
    params.delete('maxPrice');
    params.delete('page');
    const qs = params.toString();
    router.push(qs ? `?${qs}` : '?', { scroll: false });
    onOpenChange(false);
  }, [onOpenChange, router, searchParams]);

  const presetActive = useMemo(() => {
    return PRICE_PRESETS.find(
      (p) =>
        String(p.min ?? '') === minPrice && String(p.max ?? '') === maxPrice,
    );
  }, [maxPrice, minPrice]);

  return (
    <Sheet open={open} onOpenChange={onOpen}>
      <SheetContent side="right" className={styles.sheet}>
        <SheetHeader>
          <SheetTitle>Filters</SheetTitle>
        </SheetHeader>

        <div className={styles.body}>
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>Age</h3>
            <div className={styles.chipGrid}>
              <button
                type="button"
                className={`${styles.facetChip}${!age ? ` ${styles.facetChipActive}` : ''}`}
                onClick={() => setAge('')}
              >
                All ages
              </button>
              {facets.ages.map((item) => (
                <button
                  key={item.slug}
                  type="button"
                  className={`${styles.facetChip}${age === item.slug ? ` ${styles.facetChipActive}` : ''}`}
                  onClick={() => setAge(item.slug)}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </section>

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>Price</h3>
            <div className={styles.chipGrid}>
              {PRICE_PRESETS.map((p) => {
                const active =
                  presetActive?.label === p.label ||
                  (String(p.min ?? '') === minPrice &&
                    String(p.max ?? '') === maxPrice);
                return (
                  <button
                    key={p.label}
                    type="button"
                    className={`${styles.facetChip}${active ? ` ${styles.facetChipActive}` : ''}`}
                    onClick={() => {
                      setMinPrice(p.min != null ? String(p.min) : '');
                      setMaxPrice(p.max != null ? String(p.max) : '');
                    }}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            <div className={styles.priceInputs}>
              <Input
                type="number"
                inputMode="numeric"
                placeholder="Min"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                aria-label="Minimum price"
              />
              <span className={styles.priceSep}>–</span>
              <Input
                type="number"
                inputMode="numeric"
                placeholder="Max"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                aria-label="Maximum price"
              />
            </div>
          </section>

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>Brand</h3>
            <div className={styles.chipGrid}>
              <button
                type="button"
                className={`${styles.facetChip}${!brand ? ` ${styles.facetChipActive}` : ''}`}
                onClick={() => setBrand('')}
              >
                All brands
              </button>
              {facets.brands.map((item) => (
                <button
                  key={item.slug}
                  type="button"
                  className={`${styles.facetChip}${brand === item.slug ? ` ${styles.facetChipActive}` : ''}`}
                  onClick={() => setBrand(item.slug)}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className={styles.footer}>
          <Button type="button" variant="ghost" onClick={clear}>
            Clear all
          </Button>
          <Button type="button" onClick={apply}>
            Show results
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
