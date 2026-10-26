import { tokenize } from './search-normalize';

/**
 * Structured intent read out of a free-text query — "gift for 5 year old",
 * "rc car under 500", "remote wali gaadi 1000 se kam".
 *
 * Deliberately small and deterministic: two patterns (a price ceiling/floor
 * and a child's age) that map onto real, filterable fields (`basePrice`,
 * `ageMin`/`ageMax` in months). Anything this cannot read with confidence is
 * left in the query as plain words rather than guessed at.
 */
export interface QueryIntent {
  /** What is left to match as text once the intent phrases are removed. */
  text: string;
  minPrice?: number;
  maxPrice?: number;
  /** Child's age in months — the unit the catalogue stores ages in. */
  ageMonths?: { min: number; max: number };
  /** Human-readable chips for the results page ("Under ₹500", "Age 5 years"). */
  labels: string[];
}

const CURRENCY = String.raw`(?:₹|rs\.?|inr|rupees?)?\s*`;
const AMOUNT = String.raw`(\d{2,6})(?:\s*(?:₹|rs\.?|rupees?|\/-))?`;

const MAX_PRICE_PATTERNS: RegExp[] = [
  new RegExp(String.raw`\b(?:under|below|less than|upto|up to|within|max|maximum|budget)\s*${CURRENCY}${AMOUNT}`, 'i'),
  // Hinglish: "500 se kam", "500 ke andar", "500 tak"
  new RegExp(String.raw`${CURRENCY}${AMOUNT}\s*(?:se kam|ke andar|ke neeche|tak)\b`, 'i'),
];
const MIN_PRICE_PATTERNS: RegExp[] = [
  new RegExp(String.raw`\b(?:above|over|more than|min|minimum|starting)\s*${CURRENCY}${AMOUNT}`, 'i'),
  new RegExp(String.raw`${CURRENCY}${AMOUNT}\s*(?:se zyada|se upar)\b`, 'i'),
];
const RANGE_PATTERN = new RegExp(
  String.raw`\b(?:between\s*)?(?:₹|rs\.?)\s*(\d{2,6})\s*(?:-|to|and)\s*(?:₹|rs\.?)?\s*(\d{2,6})\b`,
  'i',
);

// "for 5 year old", "5 years", "5 yr old", "age 5", "5 saal", "18 months", "3-5 years"
const AGE_RANGE_PATTERN = /\b(?:for\s+)?(?:age\s+)?(\d{1,2})\s*(?:-|to)\s*(\d{1,2})\s*(?:years?|yrs?|saal)(?:\s*old)?\b/i;
const AGE_YEARS_PATTERN = /\b(?:for\s+(?:a\s+)?)?(?:(?:age|aged)\s+)?(\d{1,2})\s*(?:years?|yrs?|yr|saal|sal)(?:\s*-?\s*old)?(?:\s+(?:kids?|child|baby|boy|girl|boys|girls))?\b/i;
const AGE_PREFIX_PATTERN = /\b(?:age|aged)\s+(\d{1,2})\b/i;
const AGE_MONTHS_PATTERN = /\b(?:for\s+(?:a\s+)?)?(\d{1,2})\s*(?:months?|mnths?|mahine)(?:\s*-?\s*old)?\b/i;

const MAX_CHILD_AGE_YEARS = 16;

function strip(text: string, match: RegExpMatchArray): string {
  return (text.slice(0, match.index) + ' ' + text.slice((match.index ?? 0) + match[0].length))
    .replace(/\s+/g, ' ')
    .trim();
}

function inr(n: number) {
  return `₹${n.toLocaleString('en-IN')}`;
}

export function parseQueryIntent(query: string): QueryIntent {
  let text = query;
  const intent: QueryIntent = { text, labels: [] };

  const range = text.match(RANGE_PATTERN);
  if (range) {
    const a = Number(range[1]);
    const b = Number(range[2]);
    intent.minPrice = Math.min(a, b);
    intent.maxPrice = Math.max(a, b);
    intent.labels.push(`${inr(intent.minPrice)} – ${inr(intent.maxPrice)}`);
    text = strip(text, range);
  } else {
    for (const re of MAX_PRICE_PATTERNS) {
      const m = text.match(re);
      if (m) {
        intent.maxPrice = Number(m[1]);
        intent.labels.push(`Under ${inr(intent.maxPrice)}`);
        text = strip(text, m);
        break;
      }
    }
    for (const re of MIN_PRICE_PATTERNS) {
      const m = text.match(re);
      if (m) {
        intent.minPrice = Number(m[1]);
        intent.labels.push(`Above ${inr(intent.minPrice)}`);
        text = strip(text, m);
        break;
      }
    }
  }

  const ageRange = text.match(AGE_RANGE_PATTERN);
  const ageMonths = !ageRange ? text.match(AGE_MONTHS_PATTERN) : null;
  const ageYears = !ageRange && !ageMonths ? text.match(AGE_YEARS_PATTERN) ?? text.match(AGE_PREFIX_PATTERN) : null;
  if (ageRange) {
    const lo = Math.min(Number(ageRange[1]), Number(ageRange[2]));
    const hi = Math.max(Number(ageRange[1]), Number(ageRange[2]));
    if (hi <= MAX_CHILD_AGE_YEARS) {
      intent.ageMonths = { min: lo * 12, max: hi * 12 + 11 };
      intent.labels.push(`Age ${lo}–${hi} years`);
      text = strip(text, ageRange);
    }
  } else if (ageMonths) {
    const m = Number(ageMonths[1]);
    if (m > 0 && m <= 36) {
      intent.ageMonths = { min: m, max: m };
      intent.labels.push(`Age ${m} months`);
      text = strip(text, ageMonths);
    }
  } else if (ageYears) {
    const y = Number(ageYears[1]);
    if (y > 0 && y <= MAX_CHILD_AGE_YEARS) {
      intent.ageMonths = { min: y * 12, max: y * 12 + 11 };
      intent.labels.push(`Age ${y} ${y === 1 ? 'year' : 'years'}`);
      text = strip(text, ageYears);
    }
  }

  // "gift for" with the age removed leaves a dangling "for".
  intent.text = text.replace(/\b(?:for|ke liye|ka|ki|ke)\s*$/i, '').trim();
  return intent;
}

/**
 * Words that carry no product meaning on a toy store — every item is a toy for
 * kids — plus Hinglish fillers ("remote WALI car", "bachon KE LIYE"). They are
 * dropped only while at least one meaningful word remains, so a bare "toys"
 * still searches for "toys".
 */
const GENERIC_WORDS = new Set([
  'toy', 'toys', 'khilona', 'khilone', 'khilonay', 'kids', 'kid', 'children', 'child', 'childrens',
  'bachon', 'bacchon', 'bacho', 'baccho', 'bachcho', 'bacche', 'bache',
  'wala', 'wali', 'wale', 'vala', 'vali', 'vale', 'ke', 'liye', 'ka', 'ki', 'ko', 'aur',
  'for', 'the', 'a', 'an', 'of', 'with', 'and', 'best', 'buy', 'online', 'india', 'new',
]);

export function stripGenericWords(text: string): string {
  const words = text.split(' ').filter(Boolean);
  const kept = words.filter((w) => !GENERIC_WORDS.has(tokenize(w)[0] ?? ''));
  return kept.length > 0 ? kept.join(' ') : text;
}

export function isGenericWord(token: string) {
  return GENERIC_WORDS.has(token);
}
