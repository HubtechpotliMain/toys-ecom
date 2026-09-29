'use client';

/**
 * Structured editor for a collection's automatic-membership rules.
 *
 * `collections.rules` is a free-form JSONB column and both collection forms
 * exposed it as a raw JSON textarea, so the only way to build an automatic
 * collection was to know the key names by heart — and a typo produced a page
 * that silently resolved to zero products. These are the keys
 * catalog.service.resolveRuleBasedProducts actually reads; anything else in
 * the object is preserved untouched (see `mergeRules`) so a rule written by a
 * future build is never dropped by saving through this form.
 */

export interface CollectionRules {
  minDiscountPercent?: number;
  priceMin?: number;
  priceMax?: number;
  categorySlug?: string;
  brandSlug?: string;
  featured?: boolean;
  inStock?: boolean;
  sort?: string;
  limit?: number;
}

/**
 * `collections.collection_type` values the admin offers. Everything except
 * `manual` takes its products from rules when no product has been hand-picked.
 * The column is a plain varchar(30), so this list is presentation only — an
 * older row carrying a type not listed here still loads and saves unchanged.
 */
export const COLLECTION_TYPE_OPTIONS = [
  { value: 'manual', label: 'Manual — hand-picked products' },
  { value: 'rule_based', label: 'Automatic — products matching rules' },
  { value: 'campaign', label: 'Campaign / Offer — time-bound promotion' },
  { value: 'trending', label: 'Trending' },
  { value: 'festival', label: 'Festival' },
  { value: 'marketing', label: 'Marketing' },
];

/** Types whose membership is decided by rules rather than the product picker. */
export const RULE_DRIVEN_TYPES = new Set([
  'rule_based',
  'campaign',
  'trending',
  'festival',
  'marketing',
]);

const SORTS = [
  { value: '', label: 'Newest (default)' },
  { value: 'discount', label: 'Biggest discount first' },
  { value: 'popular', label: 'Bestselling first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'rating', label: 'Customer rating' },
];

/** Parse a stored rules object, tolerating nulls and non-objects. */
export function parseRules(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

/**
 * Apply the edited fields over the stored object, dropping only the keys the
 * operator cleared. Keys this form does not know about survive.
 */
export function mergeRules(
  stored: Record<string, unknown>,
  edited: CollectionRules,
): Record<string, unknown> {
  const next = { ...stored };
  for (const [key, value] of Object.entries(edited)) {
    if (value === undefined || value === '' || value === false) delete next[key];
    else next[key] = value;
  }
  return next;
}

const inputClass =
  'h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

interface Props {
  value: CollectionRules;
  onChange: (next: CollectionRules) => void;
  /** Matching product count from a preview query, when one has run. */
  matchCount?: number;
  disabled?: boolean;
}

export function CollectionRulesFields({ value, onChange, matchCount, disabled }: Props) {
  const set = <K extends keyof CollectionRules>(key: K, next: CollectionRules[K]) =>
    onChange({ ...value, [key]: next });

  const numberField = (
    key: 'minDiscountPercent' | 'priceMin' | 'priceMax' | 'limit',
    label: string,
    placeholder: string,
    hint?: string,
  ) => (
    <div>
      <label className="mb-1 block text-sm font-medium" htmlFor={`rule-${key}`}>
        {label}
      </label>
      <input
        id={`rule-${key}`}
        type="number"
        min={0}
        className={inputClass}
        placeholder={placeholder}
        disabled={disabled}
        value={value[key] ?? ''}
        onChange={(e) => {
          const raw = e.target.value;
          const n = Number(raw);
          set(key, raw === '' || !Number.isFinite(n) ? undefined : n);
        }}
      />
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );

  return (
    <fieldset className="space-y-4 rounded-md border bg-muted/20 p-4" disabled={disabled}>
      <legend className="px-1 text-sm font-semibold">Automatic rules</legend>
      <p className="text-xs text-muted-foreground">
        Products matching every rule below are shown automatically. Hand-picked products always
        win: if this collection has any products assigned in the picker, the rules are ignored.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        {numberField(
          'minDiscountPercent',
          'Minimum discount %',
          'e.g. 20',
          'Discount off MRP, same calculation the storefront badge uses.',
        )}
        {numberField('limit', 'Maximum products', 'e.g. 60', 'Capped at 100.')}
        {numberField('priceMin', 'Minimum price (₹)', 'e.g. 199')}
        {numberField('priceMax', 'Maximum price (₹)', 'e.g. 999')}

        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="rule-categorySlug">
            Category slug
          </label>
          <input
            id="rule-categorySlug"
            className={inputClass}
            placeholder="e.g. remote-control-rc-toys"
            value={value.categorySlug ?? ''}
            onChange={(e) => set('categorySlug', e.target.value.trim() || undefined)}
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="rule-brandSlug">
            Brand slug
          </label>
          <input
            id="rule-brandSlug"
            className={inputClass}
            placeholder="e.g. hot-wheels"
            value={value.brandSlug ?? ''}
            onChange={(e) => set('brandSlug', e.target.value.trim() || undefined)}
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="rule-sort">
            Order products by
          </label>
          <select
            id="rule-sort"
            className={inputClass}
            value={value.sort ?? ''}
            onChange={(e) => set('sort', e.target.value || undefined)}
          >
            {SORTS.map((s) => (
              <option key={s.value || 'default'} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-5">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={value.inStock ?? false}
            onChange={(e) => set('inStock', e.target.checked || undefined)}
          />
          In stock only
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={value.featured ?? false}
            onChange={(e) => set('featured', e.target.checked || undefined)}
          />
          Featured products only
        </label>
      </div>

      {matchCount !== undefined ? (
        <p className="text-sm font-medium">
          {matchCount === 0 ? (
            <span className="text-destructive">
              No products match these rules — this collection would render an empty page.
            </span>
          ) : (
            <span className="text-emerald-600">{matchCount} products match these rules.</span>
          )}
        </p>
      ) : null}
    </fieldset>
  );
}
