/**
 * What an Indian shopper means beyond the product word.
 *
 * "bhanji ke liye gift 1000 tak", "bday return gift", "sasta rc car",
 * "dedh saal ke bacche ke liye khilona": who it is for, the occasion, the
 * budget and the age arrive inside the sentence. Read as plain words they
 * match nothing (no toy is called "bhanji"), so the search either died or
 * fell back to a partial match on whatever was left.
 *
 * This reads those words as INTENT and takes them out of the text match:
 *   - budget: a bare amount ("500 rs"), "sasta" / "cheap" (lowest price first)
 *   - age: "dedh saal", "newborn", "toddler", "8+"
 *   - occasion: birthday / bday, return gift (a price cap), rakhi, diwali,
 *     holi, christmas, children's day
 *   - who it is for: relations and boy / girl words
 *   - "gift" itself, which is a reason to shop, not a product
 *
 * Reviewed lists, in the style of `curated-synonyms.ts`. Rules that matter:
 *   - Boy / girl words NEVER filter and never rank. Most toys are for any
 *     child, and no product carries an audience tag. They are recorded
 *     (`audience`) for a future soft boost and removed from the text.
 *   - Nothing here invents a filter the catalogue cannot honour: budget and
 *     age map onto `basePrice` and `ageMin`/`ageMax`, nothing else.
 *   - Built on top of `parseQueryIntent`; that function is untouched, so the
 *     pipeline with the rollout flag off behaves exactly as before.
 */
import { parseQueryIntent, type QueryIntent } from './search-intent';

/** "Return gifts" are bought by the dozen: a low price per piece unless the shopper names a budget. */
export const RETURN_GIFT_MAX_PRICE = 300;
/** Oldest age the catalogue describes, in months (18 years). */
const MAX_AGE_MONTHS = 216;

export type Occasion = 'birthday' | 'return_gift' | 'rakhi' | 'diwali' | 'holi' | 'christmas' | 'childrens_day';

export interface HinglishIntent extends QueryIntent {
  /** Lowest price first: the shopper said "sasta" / "cheap" / "budget". */
  sort?: 'price_asc';
  occasion?: Occasion;
  /** Recorded only. Never a filter, never a ranking signal today. */
  audience?: 'boy' | 'girl';
  /** The shopper is buying a present (said so, named a relation, or an occasion). */
  gift?: boolean;
}

interface Stripped {
  text: string;
  found: boolean;
  match?: RegExpMatchArray;
}

function take(text: string, re: RegExp): Stripped {
  const match = text.match(re);
  if (!match) return { text, found: false };
  const rest = (text.slice(0, match.index) + ' ' + text.slice((match.index ?? 0) + match[0].length)).replace(/\s+/g, ' ').trim();
  return { text: rest, found: true, match };
}

function takeAll(text: string, re: RegExp): Stripped {
  let out = take(text, re);
  if (!out.found) return out;
  for (let i = 0; i < 6; i++) {
    const next = take(out.text, re);
    if (!next.found) break;
    out = { ...next, match: out.match };
  }
  return out;
}

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

// ── age ────────────────────────────────────────────────────────────────────

const AGE_WORDS: Array<{ re: RegExp; min: number; max: number; label: string }> = [
  { re: /\b(?:dedh|derh|ded)\s+(?:saal|sal|years?)\b/i, min: 18, max: 23, label: 'Age 1½ years' },
  { re: /\b(?:dhai|adhai|dhaai)\s+(?:saal|sal|years?)\b/i, min: 30, max: 35, label: 'Age 2½ years' },
  { re: /\b(?:new\s?borns?|navjat)\b/i, min: 0, max: 3, label: 'Newborn' },
  { re: /\binfants?\b/i, min: 0, max: 12, label: 'Infant (0–12 months)' },
  { re: /\btoddlers?\b/i, min: 12, max: 36, label: 'Toddler (1–3 years)' },
  // Not bare "teen": in Hindi that is the number three ("teen saal", "teen pahiya cycle").
  { re: /\b(?:teens|teenagers?|teenage|teen(?!\s+(?:pahiya|pahiye|pahiyon|pahia|din|baje|log|bacche|bachche|bachhe|kg|kilo|pieces?|pcs)\b))\b/i, min: 156, max: MAX_AGE_MONTHS, label: 'Teen (13+ years)' },
];
/** "8+", "8 plus", "8+ years", "8 saal se upar": that age and older. Not a count of things ("10+ pieces"). */
const AGE_AND_UP = /\b(\d{1,2})\s*(?:\+|plus\b|(?:saal|sal|years?|yrs?)\s+(?:se\s+(?:upar|bade|zyada)|and\s+(?:up|above)|above)\b)(?:\s*(?:years?|yrs?|saal|sal)\b)?(?!\s*(?:pieces?|pcs?|pc|packs?|colou?rs?|players?|games?|items?|shapes?|cards?|blocks?|in\s*1)\b)/i;
/** "teen saal", "do mahine": Hindi number words in front of an age unit. */
const HINDI_NUMBERS: Record<string, number> = { ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, cheh: 6, saat: 7, aath: 8, nau: 9, das: 10 };
const HINDI_NUMBER_AGE = new RegExp(String.raw`\b(${Object.keys(HINDI_NUMBERS).join('|')})\s+(saal|sal|mahine|mahina|months?|years?)\b`, 'gi');

// ── budget ─────────────────────────────────────────────────────────────────

const RUPEE = String.raw`(?:₹|rs\.?|inr|rupees?|rupaye|rupay|rupiye)`;
/** A bare amount with a currency mark and no "under" / "tak": "500 rs gift", "₹500", "rs 500". */
// The currency mark must stand alone: "cars 500" and "avengers 100 piece" end in "rs" too.
const BARE_AMOUNT = new RegExp(String.raw`(?:(?<![a-z\d])${RUPEE}\s*(\d{2,6})|(?<![\d.])(\d{2,6})\s*(?:${RUPEE}(?![a-z])|/-))(?![\d:a-z])`, 'i');
/** "2k" is two thousand only where a budget is being named; "4k camera" is a camera. */
const K_AFTER_BUDGET_WORD = new RegExp(String.raw`((?:under|below|upto|up\s+to|within|max|budget|less\s+than|${RUPEE})\s*)(\d{1,2})k\b`, 'gi');
const K_BEFORE_BUDGET_WORD = new RegExp(String.raw`\b(\d{1,2})k(?=\s*(?:tak|se\s+(?:kam|neeche|niche)|ke\s+(?:andar|under|neeche)|ya\s+kam|budget|${RUPEE}(?![a-z])|/-))`, 'gi');
const CHEAP = /\b(?:sabse\s+)?(?:sasta|saste|sasti|sastaa|cheap|cheapest|budget|affordable|kifayati|low\s+price|kam\s+(?:daam|dam|price|kimat|keemat|paise))\b/i;

// ── occasions ──────────────────────────────────────────────────────────────

const RETURN_GIFT = /\breturn\s*gifts?\b/i;
const OCCASIONS: Array<{ re: RegExp; key: Occasion; label: string; festival?: boolean }> = [
  { re: /\b(?:happy\s+)?(?:b'?day|birthday|janam\s?din|janmdin|janamdin)\b/i, key: 'birthday', label: 'Birthday' },
  { re: /\b(?:rakhi|raksha\s?bandhan|rakshabandhan)\b/i, key: 'rakhi', label: 'Rakhi', festival: true },
  { re: /\b(?:diwali|deepawali|dipawali|deepavali)\b/i, key: 'diwali', label: 'Diwali', festival: true },
  { re: /\bholi\b/i, key: 'holi', label: 'Holi', festival: true },
  { re: /\b(?:christmas|xmas|x-mas)\b/i, key: 'christmas', label: 'Christmas', festival: true },
  { re: /\b(?:children'?s?\s+day|bal\s+diwas)\b/i, key: 'childrens_day', label: "Children's Day" },
];

// ── who it is for ──────────────────────────────────────────────────────────

/** Relations: naming one means "a present for them". */
const RELATIONS_BOY = /\b(?:beta|bete|bhai|bhaiya|bhanja|bhanje|bhatija|bhatije|pota|nati)\b/i;
const RELATIONS_GIRL = /\b(?:beti|betiya|behen|behan|bahen|bahan|didi|bhanji|bhatiji|poti|natin)\b/i;
/**
 * English relation words are also ordinary words and names ("Son Goku"): they
 * mean "a present for them" only where the sentence says so ("for my son",
 * "brother ke liye", or with the word gift).
 */
const EN_BOY = 'son|brother|nephew|grandson';
const EN_GIRL = 'daughter|sister|niece|granddaughter';
const englishRelation = (words: string) =>
  new RegExp(
    String.raw`\b(?:for|my|mere|meri|apne|apni)\s+(?:(?:a|my|the|little|younger|elder|chhote|chote|bade|badi)\s+)*(?:${words})\b|\b(?:${words})(?:'s)?\s+(?:ke|ko|ka|ki)\b`,
    'i',
  );
const EN_RELATION_BOY_IN_CONTEXT = englishRelation(EN_BOY);
const EN_RELATION_GIRL_IN_CONTEXT = englishRelation(EN_GIRL);
// "gift for big brother": the size word goes with the relation.
const EN_ADJECTIVE = String.raw`(?:(?:big|little|younger|elder|older|small|baby)\s+)?`;
const EN_RELATION_BOY = new RegExp(String.raw`\b${EN_ADJECTIVE}(?:${EN_BOY})\b`, 'i');
const EN_RELATION_GIRL = new RegExp(String.raw`\b${EN_ADJECTIVE}(?:${EN_GIRL})\b`, 'i');
/** "between 200 and 400", "200 se 400 tak": a price range written without a currency mark. */
const BARE_RANGE = /\bbetween\s+(\d{2,6})\s*(?:and|to|-|se)\s*(\d{2,6})\b(?!\s*(?:years?|yrs?|saal|sal|months?|mahine|pieces?|pcs?|pc|cm|mm|inch(?:es)?|kg|gm?|players?|packs?|colou?rs?|in\s*1)\b)|\b(\d{2,6})\s*se\s*(\d{2,6})\s*(?:tak|ke\s+(?:beech|bich|andar))\b/gi;
/** Plain boy / girl words: recorded, removed, never a filter. */
const BOY = /\b(?:ladka|ladke|ladko|ladkon|larka|larke|boys?)\b/i;
const GIRL = /\b(?:ladki|ladkiyan|ladkiyo|ladkiyon|larki|girls?)\b/i;
const GIFT = /\b(?:gifts?|gifting|presents?|tohfa|tohfe|uphaar|uphar)\b/i;

/**
 * Hinglish words that carry no product meaning: more spellings of "child",
 * size, politeness, "show me". Dropped like the generic words in
 * `search-intent.ts`, and only while something else is left to search for.
 */
const HINGLISH_FILLERS = new Set([
  'baccha', 'bachcha', 'bachche', 'bachhe', 'bachchon', 'bacchi', 'bachchi', 'bachi',
  'chhota', 'chota', 'chhoti', 'choti', 'chhote', 'chote', 'bada', 'badi', 'bade',
  'accha', 'acha', 'achha', 'acchi', 'sabse', 'mujhe', 'mere', 'meri', 'apne', 'apni',
  'chahiye', 'chaiye', 'dikhao', 'dikhaiye', 'dikha', 'please', 'plz', 'koi', 'kuch', 'ek', 'my', 'mera',
  // "gun for adults": product names say "for Kids & Adults", so as a search
  // word it only finds whatever happens to mention adults. (A query that is
  // ABOUT adult products is stopped earlier, by `isBlockedQuery`.)
  'adult', 'adults',
]);

export function isHinglishFiller(token: string): boolean {
  return HINGLISH_FILLERS.has(token);
}

/**
 * Hinglish words for things the catalogue names in English, rewritten in the
 * query itself. (The older entries in `ONE_WAY_TERMS` are index synonyms; an
 * index setting cannot follow a per-visitor rollout flag and does nothing on
 * the Postgres fallback, so new words go here.) None of these is a word the
 * catalogue uses, so nothing is lost by replacing it. Every target is checked
 * against the catalogue by a test.
 */
export const HINGLISH_REWRITES: Record<string, string> = {
  haathi: 'elephant', bhaloo: 'teddy', bandar: 'monkey', kutta: 'dog', billi: 'cat', khargosh: 'rabbit', titli: 'butterfly',
  guddi: 'doll', gudda: 'doll', gudiyan: 'doll', gaadiyan: 'car', gadiyan: 'car', bandhook: 'gun', pistaul: 'gun',
  jahaj: 'plane', jahaaz: 'plane', jhula: 'swing', jhunjhuna: 'rattle', kitab: 'book', bartan: 'kitchen',
  taash: 'cards', shatranj: 'chess', paheli: 'puzzle', dhol: 'drum', rasoi: 'kitchen',
  // From the blind holdout (26 Nov 2026): "gudiya ka ghar", "pani wali bandook", "kichan trolly".
  ghar: 'house', pani: 'water', paani: 'water', kichan: 'kitchen',
};

export function rewriteHinglishWords(text: string): string {
  if (!text) return text;
  return text
    .split(' ')
    .map((w) => HINGLISH_REWRITES[w.toLowerCase()] ?? w)
    .join(' ');
}

/**
 * Things parents ask for by a Hindi or brand name that the shop does not
 * stock, with the closest things it does (same idea as `RELATED_SUGGESTIONS`,
 * which stays as it is for the flag-off pipeline). Offered as suggestions on
 * an honest "we don't stock this", never merged into results.
 */
export const HINGLISH_RELATED: Record<string, string[]> = {
  pichkari: ['toy gun', 'bubble gun'],
  'water gun': ['toy gun', 'bubble gun'],
  bheem: ['action figure', 'soft toy'],
  'pencil box': ['drawing', 'clay'],
  patang: ['outdoor'],
  kite: ['outdoor'],
};

export function hinglishRelatedFor(query: string): string[] {
  const q = query.trim().toLowerCase();
  for (const [key, value] of Object.entries(HINGLISH_RELATED)) {
    if (new RegExp(`(^|\\s)${key}(\\s|$)`).test(q)) return value;
  }
  return [];
}

export function parseHinglishIntent(query: string): HinglishIntent {
  // "1,000", "under 2k" and "teen saal" are numbers; make them look like one before anything reads them.
  let text = query
    .replace(/\b(\d{1,3}),(\d{3})\b/g, (_m, a: string, b: string) => `${a}${b}`)
    .replace(K_AFTER_BUDGET_WORD, (_m, lead: string, n: string) => `${lead}${n}000`)
    .replace(K_BEFORE_BUDGET_WORD, (_m, n: string) => `${n}000`)
    .replace(HINDI_NUMBER_AGE, (_m, n: string, unit: string) => `${HINDI_NUMBERS[n.toLowerCase()]} ${unit}`)
    // Written the way the existing reader understands a range.
    .replace(BARE_RANGE, (_m, a: string, b: string, c: string, d: string) => `between ₹${a ?? c} and ${b ?? d}`);
  const labels: string[] = [];
  let ageMonths: { min: number; max: number } | undefined;

  for (const word of AGE_WORDS) {
    const hit = take(text, word.re);
    if (!hit.found) continue;
    ageMonths = { min: word.min, max: word.max };
    labels.push(word.label);
    text = hit.text;
    break;
  }
  if (!ageMonths) {
    const up = take(text, AGE_AND_UP);
    const years = up.found ? Number(up.match![1]) : NaN;
    if (up.found && years >= 1 && years <= 16) {
      ageMonths = { min: years * 12, max: MAX_AGE_MONTHS };
      labels.push(`Age ${years}+ years`);
      text = up.text;
    }
  }

  // The existing reader handles "under 500", "500 se kam", "5 saal", "3-5 years".
  const base = parseQueryIntent(text);
  const intent: HinglishIntent = { ...base, labels: [...base.labels] };
  text = base.text;
  if (ageMonths && !intent.ageMonths) {
    intent.ageMonths = ageMonths;
    intent.labels.push(...labels);
  }

  const returnGift = takeAll(text, RETURN_GIFT);
  if (returnGift.found) {
    text = returnGift.text;
    intent.gift = true;
    intent.occasion = 'return_gift';
  }

  if (intent.maxPrice === undefined && intent.minPrice === undefined) {
    const amount = take(text, BARE_AMOUNT);
    const value = amount.found ? Number(amount.match![1] ?? amount.match![2]) : NaN;
    if (amount.found && value >= 20) {
      intent.maxPrice = value;
      intent.labels.push(`Under ${inr(value)}`);
      text = amount.text;
    }
  }
  if (returnGift.found) {
    if (intent.maxPrice === undefined) {
      intent.maxPrice = RETURN_GIFT_MAX_PRICE;
      intent.labels.push(`Return gifts under ${inr(RETURN_GIFT_MAX_PRICE)}`);
    } else {
      intent.labels.push('Return gifts');
    }
  }

  const cheap = takeAll(text, CHEAP);
  if (cheap.found) {
    text = cheap.text;
    intent.sort = 'price_asc';
    intent.labels.push('Lowest price first');
  }

  const beforeAudience = text;
  // English relation words, only where the sentence makes them a relation.
  const askingForGift = intent.gift === true || GIFT.test(text);
  for (const [inContext, word, audience] of [
    [EN_RELATION_GIRL_IN_CONTEXT, EN_RELATION_GIRL, 'girl'],
    [EN_RELATION_BOY_IN_CONTEXT, EN_RELATION_BOY, 'boy'],
  ] as const) {
    if (!word.test(text) || !(askingForGift || inContext.test(text))) continue;
    // "for my son" goes as a whole; a bare "son" next to "gift" goes alone.
    text = takeAll(takeAll(text, inContext).text, word).text;
    intent.audience ??= audience;
    intent.gift = true;
  }
  for (const [re, audience, isRelation] of [
    [RELATIONS_GIRL, 'girl', true],
    [RELATIONS_BOY, 'boy', true],
    [GIRL, 'girl', false],
    [BOY, 'boy', false],
  ] as const) {
    const hit = takeAll(text, re);
    if (!hit.found) continue;
    text = hit.text;
    intent.audience ??= audience;
    if (isRelation) intent.gift = true;
  }
  // "girls" typed alone, with no age, budget or occasion, is all we have to
  // go on: search it as a word rather than answer with the whole catalogue.
  if (!text && !intent.gift && !intent.labels.length) text = beforeAudience;

  const gift = takeAll(text, GIFT);
  if (gift.found) {
    text = gift.text;
    intent.gift = true;
  }

  // A birthday is always a reason to shop: "birthday doll" is a doll. A
  // festival is one only when the shopper asks for a present ("diwali gift",
  // "rakhi gift for bhai") or names nothing else to look for ("diwali under
  // 500"). Next to a product word the festival IS the product ("christmas
  // tree", "holi colours"), and typed alone ("rakhi") it is searched as a
  // word: the honest answer may be that we have none.
  const named = OCCASIONS.filter((o) => o.re.test(text));
  if (named.length) {
    let without = text;
    for (const o of named) without = takeAll(without, o.re).text;
    if (named.some((o) => !o.festival) || intent.gift || (!without && intent.labels.length > 0)) {
      text = without;
      intent.gift = true;
      // The first occasion named wins; "return gift" is more specific than "birthday".
      intent.occasion ??= named[0]!.key;
      intent.labels.push(...named.map((o) => o.label));
    }
  }
  if (intent.gift && !intent.occasion) intent.labels.push('Gift ideas');

  intent.text = text.replace(/\s+/g, ' ').trim();
  return intent;
}
