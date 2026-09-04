/**
 * Product age bounds are stored in MONTHS (products.age_min / age_max,
 * discovery age-band metadata). Before the September 2026 discovery fix no
 * published product carried an age, so the card/PDP labels that print the
 * raw numbers as years were never exercised; once the bands were backfilled
 * they rendered "Ages 36–60". This is the single formatter for both.
 */

/** Sentinel the "Adults & Collectibles" band uses for an open upper bound. */
const OPEN_ENDED_MONTHS = 600;

function years(months: number): string {
  const y = months / 12;
  const rounded = Math.round(y * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export interface AgeLabelOptions {
  /** 'card' → "Ages 3–5" / 'pdp' → "3–5 Years" */
  style?: 'card' | 'pdp';
}

export function formatAgeRangeMonths(
  minMonths: number | null | undefined,
  maxMonths: number | null | undefined,
  opts: AgeLabelOptions = {},
): string | null {
  const style = opts.style ?? 'card';
  const min = minMonths ?? null;
  const max = maxMonths != null && maxMonths < OPEN_ENDED_MONTHS ? maxMonths : null;
  const openEnded = maxMonths != null && maxMonths >= OPEN_ENDED_MONTHS;
  if (min == null && max == null && !openEnded) return null;

  const prefix = style === 'card' ? 'Ages ' : '';
  const yearsSuffix = style === 'card' ? '' : ' Years';

  // Entirely within the first year: months are what parents look for.
  if (min != null && max != null && max <= 12) {
    return style === 'card' ? `Ages ${min}–${max} months` : `${min}–${max} Months`;
  }
  if (min == null && max != null && max <= 12) {
    return style === 'card' ? `Ages up to ${max} months` : `Up to ${max} Months`;
  }

  if (min != null && (max == null || openEnded)) {
    return `${prefix}${years(min)}+${yearsSuffix}`;
  }
  if (min == null && max != null) {
    return style === 'card' ? `Ages up to ${years(max)}` : `Up to ${years(max)} Years`;
  }
  if (min != null && max != null) {
    if (min === max) return style === 'card' ? `Age ${years(min)}` : `${years(min)} Years`;
    const lo = min < 12 ? `${min} months` : years(min);
    return `${prefix}${lo}–${years(max)}${yearsSuffix}`;
  }
  return null;
}
