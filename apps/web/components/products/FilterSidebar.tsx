'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState, useCallback, useMemo } from 'react';
import { ChevronDown, ChevronUp, Search, MapPin } from 'lucide-react';
import { cn } from '@/lib/utils';

// ─── Types ──────────────────────────────────────────────────────────────────

interface FacetItem {
  slug: string;
  name: string;
}

interface FilterSidebarProps {
  brands?: FacetItem[];
  ages?: FacetItem[];
  className?: string;
  /** Category/products have a real age dimension + discount-range backend
   *  filter; search only has brand/price/availability wired to Meilisearch
   *  today (see search.service.ts buildFilter). Showing Age/Discount there
   *  would be a filter that silently does nothing — worse than not having it. */
  showAgeAndDiscount?: boolean;
}

// ─── Static filter data ──────────────────────────────────────────────────────

// Exported so ActiveFilters (the removable-chip row shown above the product
// grid) can render the same human-readable labels instead of raw slugs.
export const PRICE_RANGES = [
  { label: '₹0 to ₹250', min: '0', max: '250' },
  { label: '₹250 to ₹500', min: '250', max: '500' },
  { label: '₹500 to ₹1000', min: '500', max: '1000' },
  { label: '₹1000 to ₹2000', min: '1000', max: '2000' },
  { label: '₹2000 to ₹5000', min: '2000', max: '5000' },
  { label: '₹5000 and above', min: '5000', max: '' },
];

export const DISCOUNT_RANGES = [
  { label: 'Upto 10%', value: '10' },
  { label: '10% - 20%', value: '20' },
  { label: '20% - 30%', value: '30' },
  { label: '30% - 40%', value: '40' },
  { label: 'More than 40%', value: '40plus' },
];

const INITIAL_BRAND_COUNT = 10;

// ─── Sub-components ──────────────────────────────────────────────────────────

function FilterSection({
  id,
  title,
  expanded,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div style={{ borderBottom: '1px solid #e5e7eb', paddingBottom: '12px', marginBottom: '0' }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={`filter-${id}`}
        style={{
          display: 'flex',
          width: '100%',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 0 8px',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          fontFamily: 'inherit',
          color: '#111827',
        }}
      >
        <span
          style={{
            fontSize: '12px',
            fontWeight: 700,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            color: '#374151',
          }}
        >
          {title}
        </span>
        {expanded ? (
          <ChevronUp style={{ width: 14, height: 14, color: '#6b7280', flexShrink: 0 }} />
        ) : (
          <ChevronDown style={{ width: 14, height: 14, color: '#6b7280', flexShrink: 0 }} />
        )}
      </button>
      {expanded && (
        <div id={`filter-${id}`}>
          {children}
        </div>
      )}
    </div>
  );
}

function FilterCheckbox({
  label,
  checked,
  onChange,
  count,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  count?: number;
}) {
  return (
    <label
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '8px',
        padding: '3px 0',
        cursor: 'pointer',
        userSelect: 'none',
        minWidth: 0,
      }}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{
          width: 14,
          height: 14,
          flex: '0 0 auto',
          marginTop: 2,
          accentColor: 'hsl(var(--color-joy-500))',
          cursor: 'pointer',
        }}
      />
      <span
        style={{
          fontSize: '12px',
          color: checked ? 'hsl(var(--color-joy-500))' : '#374151',
          fontWeight: checked ? 600 : 400,
          lineHeight: 1.4,
          flex: 1,
          minWidth: 0,
          wordBreak: 'break-word',
        }}
      >
        {label}
      </span>
      {count !== undefined && (
        <span style={{ fontSize: '11px', color: '#9ca3af', flexShrink: 0, marginLeft: 4 }}>({count})</span>
      )}
    </label>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function FilterSidebar({
  brands = [],
  ages = [],
  className,
  showAgeAndDiscount = true,
}: FilterSidebarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    age: true,
    brand: true,
    price: true,
    discount: false,
    availability: false,
  });
  const [pincode, setPincode] = useState('');
  const [brandSearch, setBrandSearch] = useState('');
  const [showAllBrands, setShowAllBrands] = useState(false);
  const [showAllAges, setShowAllAges] = useState(false);

  const toggle = (id: string) =>
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  // ── URL helpers ──────────────────────────────────────────────────────────

  const setParam = useCallback(
    (key: string, value: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) params.set(key, value);
      else params.delete(key);
      params.delete('page');
      router.push(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  const toggleMulti = useCallback(
    (key: string, value: string, checked: boolean) => {
      const params = new URLSearchParams(searchParams.toString());
      const current = params.get(key)?.split(',').filter(Boolean) ?? [];
      if (checked) {
        if (!current.includes(value)) current.push(value);
      } else {
        const idx = current.indexOf(value);
        if (idx > -1) current.splice(idx, 1);
      }
      if (current.length > 0) params.set(key, current.join(','));
      else params.delete(key);
      params.delete('page');
      router.push(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  const clearAll = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    const sort = params.get('sort');
    const q = params.get('q');
    Array.from(params.keys()).forEach((k) => params.delete(k));
    if (sort) params.set('sort', sort);
    if (q) params.set('q', q);
    const qs = params.toString();
    router.push(qs ? `?${qs}` : '?', { scroll: false });
  }, [router, searchParams]);

  // ── Active filter count ──────────────────────────────────────────────────

  const activeCount = useMemo(() => {
    let n = 0;
    if (searchParams.get('brand')) n++;
    if (searchParams.get('age')) n++;
    if (searchParams.get('minPrice') || searchParams.get('maxPrice')) n++;
    if (searchParams.get('discount')) n++;
    if (searchParams.get('inStock')) n++;
    return n;
  }, [searchParams]);

  // ── Derived state ────────────────────────────────────────────────────────

  const selectedBrand = searchParams.get('brand') ?? '';
  const selectedAge = searchParams.get('age') ?? '';
  const minPrice = searchParams.get('minPrice') ?? '';
  const maxPrice = searchParams.get('maxPrice') ?? '';
  const selectedDiscount = searchParams.get('discount') ?? '';
  const inStock = searchParams.get('inStock') === '1';

  const filteredBrands = useMemo(
    () =>
      brandSearch
        ? brands.filter((b) =>
            b.name.toLowerCase().includes(brandSearch.toLowerCase()),
          )
        : brands,
    [brands, brandSearch],
  );

  const visibleBrands = showAllBrands
    ? filteredBrands
    : filteredBrands.slice(0, INITIAL_BRAND_COUNT);

  const visibleAges = showAllAges ? ages : ages.slice(0, 8);

  // ── Selected price range helper ──────────────────────────────────────────

  function isPriceRangeActive(r: (typeof PRICE_RANGES)[0]) {
    return r.min === minPrice && r.max === maxPrice;
  }

  function selectPriceRange(r: (typeof PRICE_RANGES)[0]) {
    const params = new URLSearchParams(searchParams.toString());
    if (isPriceRangeActive(r)) {
      params.delete('minPrice');
      params.delete('maxPrice');
    } else {
      if (r.min) params.set('minPrice', r.min);
      else params.delete('minPrice');
      if (r.max) params.set('maxPrice', r.max);
      else params.delete('maxPrice');
    }
    params.delete('page');
    router.push(`?${params.toString()}`, { scroll: false });
  }

  return (
    <div
      className={cn(className)}
      style={{
        background: '#fff',
        border: '1px solid #e5e7eb',
        borderRadius: 6,
        width: '100%',
        minWidth: 0,
      }}
    >
      {/* ── Pincode checker ── */}
      <div
        style={{
          padding: '12px 12px 10px',
          borderBottom: '1px solid #e5e7eb',
          background: '#fafafa',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            marginBottom: 8,
          }}
        >
          <MapPin style={{ width: 13, height: 13, color: 'hsl(var(--color-joy-500))', flexShrink: 0 }} />
          <span
            style={{ fontSize: '11px', fontWeight: 700, color: '#374151', letterSpacing: '0.03em', textTransform: 'uppercase' }}
          >
            Check Delivery Details
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 14,
              height: 14,
              borderRadius: '50%',
              border: '1px solid #9ca3af',
              fontSize: 9,
              color: '#6b7280',
              cursor: 'default',
              flexShrink: 0,
            }}
            title="Enter your pincode to check delivery availability"
          >
            ?
          </span>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="Enter Pin Code"
            value={pincode}
            onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            aria-label="Enter pincode to check delivery"
            style={{
              flex: '1 1 120px',
              minWidth: 0,
              height: 32,
              border: '1px solid #d1d5db',
              borderRadius: 3,
              padding: '0 8px',
              fontSize: 12,
              outline: 'none',
              fontFamily: 'inherit',
              background: '#fff',
            }}
          />
          <button
            type="button"
            style={{
              height: 32,
              padding: '0 12px',
              background: 'hsl(var(--color-joy-500))',
              color: '#fff',
              border: 'none',
              borderRadius: 3,
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
              letterSpacing: '0.02em',
              fontFamily: 'inherit',
            }}
          >
            CHECK
          </button>
        </div>
      </div>

      {/* ── Filter by header ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 12px 8px',
          borderBottom: '1px solid #e5e7eb',
        }}
      >
        <span
          style={{ fontSize: '12px', fontWeight: 700, color: '#374151', letterSpacing: '0.04em', textTransform: 'uppercase' }}
        >
          Filter By
          {activeCount > 0 && (
            <span
              style={{
                marginLeft: 6,
                background: 'hsl(var(--color-joy-500))',
                color: '#fff',
                fontSize: 10,
                fontWeight: 700,
                borderRadius: 99,
                padding: '1px 6px',
              }}
            >
              {activeCount}
            </span>
          )}
        </span>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={clearAll}
            style={{
              fontSize: '11px',
              color: 'hsl(var(--color-joy-500))',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              fontFamily: 'inherit',
              padding: 0,
              fontWeight: 600,
              textDecoration: 'underline',
            }}
          >
            Clear All
          </button>
        )}
      </div>

      {/* ── Filter sections ── */}
      <div style={{ padding: '0 12px' }}>

        {/* Age */}
        {showAgeAndDiscount && ages.length > 0 && (
          <FilterSection id="age" title="Age Group" expanded={!!expanded.age} onToggle={() => toggle('age')}>
            <div style={{ paddingBottom: 8 }}>
              {visibleAges.map((a) => (
                <FilterCheckbox
                  key={a.slug}
                  label={a.name}
                  checked={selectedAge === a.slug}
                  onChange={(chk) =>
                    setParam('age', chk ? a.slug : null)
                  }
                />
              ))}
              {ages.length > 8 && (
                <button
                  type="button"
                  onClick={() => setShowAllAges((v) => !v)}
                  style={{
                    marginTop: 4,
                    fontSize: 11,
                    color: 'hsl(var(--color-joy-500))',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '2px 0',
                    fontFamily: 'inherit',
                    fontWeight: 600,
                  }}
                >
                  {showAllAges ? 'See Less ▲' : `See More (${ages.length - 8}) ▼`}
                </button>
              )}
            </div>
          </FilterSection>
        )}

        {/* Brands */}
        {brands.length > 0 && (
          <FilterSection id="brand" title="Brands" expanded={!!expanded.brand} onToggle={() => toggle('brand')}>
            <div style={{ paddingBottom: 8 }}>
              {/* Brand search */}
              <div style={{ position: 'relative', marginBottom: 8 }}>
                <Search
                  style={{
                    position: 'absolute',
                    left: 7,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: 12,
                    height: 12,
                    color: '#9ca3af',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  type="text"
                  placeholder="Search by brand"
                  value={brandSearch}
                  onChange={(e) => setBrandSearch(e.target.value)}
                  aria-label="Search brands"
                  style={{
                    width: '100%',
                    height: 30,
                    border: '1px solid #d1d5db',
                    borderRadius: 3,
                    paddingLeft: 24,
                    paddingRight: 8,
                    fontSize: 12,
                    outline: 'none',
                    fontFamily: 'inherit',
                    background: '#fafafa',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
              {visibleBrands.map((b) => (
                <FilterCheckbox
                  key={b.slug}
                  label={b.name}
                  checked={selectedBrand === b.slug}
                  onChange={(chk) =>
                    setParam('brand', chk ? b.slug : null)
                  }
                />
              ))}
              {filteredBrands.length > INITIAL_BRAND_COUNT && !brandSearch && (
                <button
                  type="button"
                  onClick={() => setShowAllBrands((v) => !v)}
                  style={{
                    marginTop: 4,
                    fontSize: 11,
                    color: 'hsl(var(--color-joy-500))',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '2px 0',
                    fontFamily: 'inherit',
                    fontWeight: 600,
                  }}
                >
                  {showAllBrands
                    ? 'See Less ▲'
                    : `See More (${filteredBrands.length - INITIAL_BRAND_COUNT}) ▼`}
                </button>
              )}
              {brandSearch && filteredBrands.length === 0 && (
                <p style={{ fontSize: 12, color: '#9ca3af', margin: '4px 0' }}>No brands found</p>
              )}
            </div>
          </FilterSection>
        )}

        {/* Discount */}
        {showAgeAndDiscount && (
        <FilterSection id="discount" title="Discount" expanded={!!expanded.discount} onToggle={() => toggle('discount')}>
          <div style={{ paddingBottom: 8 }}>
            {DISCOUNT_RANGES.map((d) => (
              <FilterCheckbox
                key={d.value}
                label={d.label}
                checked={selectedDiscount === d.value}
                onChange={(chk) => setParam('discount', chk ? d.value : null)}
              />
            ))}
          </div>
        </FilterSection>
        )}

        {/* Price */}
        <FilterSection id="price" title="Price" expanded={!!expanded.price} onToggle={() => toggle('price')}>
          <div style={{ paddingBottom: 8 }}>
            {PRICE_RANGES.map((r) => (
              <FilterCheckbox
                key={r.label}
                label={r.label}
                checked={isPriceRangeActive(r)}
                onChange={() => selectPriceRange(r)}
              />
            ))}
          </div>
        </FilterSection>

        {/* Availability */}
        <FilterSection id="availability" title="Availability" expanded={!!expanded.availability} onToggle={() => toggle('availability')}>
          <div style={{ paddingBottom: 10 }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                cursor: 'pointer',
                padding: '3px 0',
                userSelect: 'none',
              }}
            >
              <input
                type="checkbox"
                checked={inStock}
                onChange={(e) => setParam('inStock', e.target.checked ? '1' : null)}
                style={{
                  width: 14,
                  height: 14,
                  accentColor: 'hsl(var(--color-joy-500))',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              />
              <span style={{ fontSize: 12, color: '#374151' }}>Exclude out of stock items</span>
            </label>
          </div>
        </FilterSection>

      </div>
    </div>
  );
}
