/** Helpers for Variant Lifecycle Manager — client-side only where noted. */

export type DraftValue = {
  /** Server id when synced; temp ids are `draft:...` */
  id: string;
  value: string;
  sortOrder: number;
  /** Present when renaming an existing server value */
  serverId?: string;
  /** Original server label before rename */
  originalValue?: string;
  isNew?: boolean;
  removed?: boolean;
};

export type DraftOption = {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
  values: DraftValue[];
  /** True when option exists only in draft (not yet on server) */
  isNew?: boolean;
};

export const VARIATION_PRESETS = [
  { code: 'color', name: 'Color', hint: 'Red • Blue • Green' },
  { code: 'size', name: 'Size', hint: 'S • M • L' },
  { code: 'material', name: 'Material', hint: 'Wood • Plastic' },
] as const;

export const COLOR_SUGGESTIONS = ['Red', 'Blue', 'Black', 'White', 'Yellow', 'Green', 'Pink', 'Orange', 'Purple', 'Brown'];
export const SIZE_SUGGESTIONS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
export const MATERIAL_SUGGESTIONS = ['Wood', 'Plastic', 'Metal', 'Fabric', 'Rubber'];

const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '2XL', '3XL', '4XL'];

const COLOR_HEX: Record<string, string> = {
  red: '#EF4444',
  blue: '#3B82F6',
  black: '#111827',
  white: '#F9FAFB',
  yellow: '#EAB308',
  green: '#22C55E',
  pink: '#EC4899',
  orange: '#F97316',
  purple: '#A855F7',
  brown: '#92400E',
  gray: '#6B7280',
  grey: '#6B7280',
  navy: '#1E3A8A',
  sky: '#0EA5E9',
  'sky blue': '#0EA5E9',
};

export function compareKey(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function colorHex(value: string): string | null {
  const key = compareKey(value);
  if (COLOR_HEX[key]) return COLOR_HEX[key]!;
  for (const [name, hex] of Object.entries(COLOR_HEX)) {
    if (key.includes(name)) return hex;
  }
  return null;
}

export function naturalValueSort(a: string, b: string, optionCode?: string) {
  if (optionCode === 'size' || /size/i.test(optionCode ?? '')) {
    const ai = SIZE_ORDER.indexOf(a.toUpperCase());
    const bi = SIZE_ORDER.indexOf(b.toUpperCase());
    if (ai >= 0 || bi >= 0) return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
  }
  if (optionCode === 'color' || /color/i.test(optionCode ?? '')) {
    const ai = COLOR_SUGGESTIONS.findIndex((c) => compareKey(c) === compareKey(a));
    const bi = COLOR_SUGGESTIONS.findIndex((c) => compareKey(c) === compareKey(b));
    if (ai >= 0 || bi >= 0) return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
  }
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

export function suggestionsFor(code: string): string[] {
  if (code === 'color') return COLOR_SUGGESTIONS;
  if (code === 'size') return SIZE_SUGGESTIONS;
  if (code === 'material') return MATERIAL_SUGGESTIONS;
  return [];
}

export type ComboPreview = {
  key: string;
  parts: Array<{ code: string; name: string; value: string }>;
  label: string;
};

/** Cartesian product of active draft values (client-only). */
export function cartesianCombos(options: DraftOption[]): ComboPreview[] {
  const axes = options
    .map((o) => ({
      code: o.code,
      name: o.name,
      values: o.values
        .filter((v) => !v.removed)
        .slice()
        .sort((a, b) => naturalValueSort(a.value, b.value, o.code)),
    }))
    .filter((o) => o.values.length > 0);

  if (!axes.length) return [];

  const combos: ComboPreview[] = [];
  const walk = (idx: number, acc: Array<{ code: string; name: string; value: string }>) => {
    if (idx === axes.length) {
      const key = acc.map((p) => `${p.code}:${compareKey(p.value)}`).sort().join('|');
      combos.push({
        key,
        parts: acc,
        label: acc.map((p) => p.value).join(' / '),
      });
      return;
    }
    const axis = axes[idx]!;
    for (const v of axis.values) {
      walk(idx + 1, [...acc, { code: axis.code, name: axis.name, value: v.value }]);
    }
  };
  walk(0, []);
  return combos;
}

export function existingComboKeys(
  variants: Array<{ attributes?: Record<string, unknown> | null }>,
): Set<string> {
  const keys = new Set<string>();
  for (const v of variants) {
    const attrs = v.attributes ?? {};
    const parts = Object.entries(attrs)
      .filter(([k]) => !k.startsWith('_'))
      .map(([code, value]) => `${code}:${compareKey(String(value))}`)
      .sort();
    if (parts.length) keys.add(parts.join('|'));
  }
  return keys;
}

export function customerSaves(mrp: string | null | undefined, selling: string | null | undefined) {
  const m = Number(mrp);
  const s = Number(selling);
  if (!Number.isFinite(m) || !Number.isFinite(s) || m <= 0 || s <= 0 || m <= s) return null;
  const amount = Math.round((m - s) * 100) / 100;
  const pct = Math.round(((m - s) / m) * 100);
  return { amount, pct };
}

export function variantLabel(attributes: Record<string, unknown> | null | undefined, sku: string) {
  if (!attributes || !Object.keys(attributes).length) return sku;
  const parts = Object.entries(attributes)
    .filter(([k]) => !k.startsWith('_'))
    .map(([, v]) => String(v));
  return parts.length ? parts.join(' / ') : sku;
}

export function slugifyCode(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 50) || 'custom';
}

export type DraftDiff = {
  renames: Array<{ valueId: string; oldValue: string; newValue: string }>;
  adds: Array<{ optionId: string; value: string; optionName: string }>;
  removes: Array<{ valueId: string; value: string; optionName: string }>;
  newCombos: ComboPreview[];
  existingUnaffected: number;
};

export function computeDraftDiff(
  liveOptions: DraftOption[],
  draftOptions: DraftOption[],
  existingVariants: Array<{ attributes?: Record<string, unknown> | null }>,
): DraftDiff {
  const liveById = new Map<string, DraftValue & { optionId: string; optionName: string }>();
  for (const o of liveOptions) {
    for (const v of o.values) {
      liveById.set(v.id, { ...v, optionId: o.id, optionName: o.name });
    }
  }

  const renames: DraftDiff['renames'] = [];
  const adds: DraftDiff['adds'] = [];
  const removes: DraftDiff['removes'] = [];

  for (const o of draftOptions) {
    for (const v of o.values) {
      if (v.removed && v.serverId) {
        removes.push({ valueId: v.serverId, value: v.originalValue ?? v.value, optionName: o.name });
        continue;
      }
      if (v.isNew && !v.removed) {
        adds.push({ optionId: o.id.startsWith('draft:') ? o.id : o.id, value: v.value, optionName: o.name });
        continue;
      }
      if (v.serverId && v.originalValue && compareKey(v.originalValue) !== compareKey(v.value)) {
        renames.push({ valueId: v.serverId, oldValue: v.originalValue, newValue: v.value });
      }
    }
  }

  // Removals of live values missing from draft entirely
  const draftServerIds = new Set<string>();
  for (const o of draftOptions) {
    for (const v of o.values) {
      if (v.serverId && !v.removed) draftServerIds.add(v.serverId);
      if (!v.isNew && !v.removed) draftServerIds.add(v.id);
    }
  }
  for (const [id, live] of liveById) {
    if (!draftServerIds.has(id) && !removes.some((r) => r.valueId === id)) {
      removes.push({ valueId: id, value: live.value, optionName: live.optionName });
    }
  }

  const allCombos = cartesianCombos(draftOptions.filter((o) => o.values.some((v) => !v.removed)));
  const existing = existingComboKeys(existingVariants);
  const newCombos = allCombos.filter((c) => !existing.has(c.key));

  return {
    renames,
    adds: adds.filter((a) => !a.optionId.startsWith('draft:')),
    removes,
    newCombos,
    existingUnaffected: existing.size,
  };
}
