/**
 * Reviewed search vocabulary for an Indian toy store.
 *
 * Every entry here was checked against the live catalogue (Oct 2026) and is
 * one of three kinds — the distinction matters, so they are kept apart:
 *
 * 1. EQUIVALENT_TERMS — different words for the same thing, searchable in
 *    either direction ("rc" = "remote control", "diecast" = "die cast").
 * 2. ONE_WAY_TERMS — a query word that should ALSO find the target, but not
 *    the reverse: "gaadi" should find cars, a search for "car" should not
 *    require "gaadi". Mostly Hindi/Hinglish words for things the catalogue
 *    names in English.
 * 3. RELATED_SUGGESTIONS — NOT synonyms. A brand or product the store does
 *    not carry, mapped to the closest thing it does ("hot wheels" → die-cast
 *    cars). These are only ever offered as a suggestion on a zero-result
 *    page; merging them into results would show non-Hot-Wheels products under
 *    a "Hot Wheels" heading.
 *
 * Admin-managed synonyms (search_synonyms) are layered on top at sync time.
 */
export const EQUIVALENT_TERMS: string[][] = [
  ['rc', 'remote control', 'remote controlled', 'radio control'],
  ['diecast', 'die cast', 'die-cast'],
  ['soft toy', 'plush', 'plush toy', 'stuffed toy', 'plushie'],
  ['teddy', 'teddy bear'],
  ['walkie talkie', 'walky talky', 'walkie-talkie', 'walki talki'],
  ['keychain', 'key chain', 'keyring', 'key ring'],
  ['aeroplane', 'airplane'],
  ['kitchen set', 'kitchen play set', 'cooking set'],
  ['scooty', 'scooter'],
  ['jcb', 'excavator', 'backhoe'],
  ['building blocks', 'construction blocks'],
  ['pretend play', 'role play'],
  ['musical toy', 'music toy'],
  ['ride on', 'ride-on'],
];

export const ONE_WAY_TERMS: Record<string, string[]> = {
  gaadi: ['car'],
  gadi: ['car'],
  gaddi: ['car'],
  gudiya: ['doll'],
  gudia: ['doll'],
  bandook: ['gun'],
  bandooq: ['gun'],
  pistol: ['gun'],
  gend: ['ball'],
  ghoda: ['horse'],
  hathi: ['elephant'],
  sher: ['lion'],
  bhalu: ['teddy'],
  rail: ['train'],
  jigsaw: ['puzzle'],
  helicoptor: ['helicopter'],
  dron: ['drone'],
  figurine: ['action figure'],
  blaster: ['gun'],
  cycle: ['bicycle', 'tricycle'],
  'remote car': ['rc car'],
};

export const RELATED_SUGGESTIONS: Record<string, string[]> = {
  'hot wheels': ['die cast car', 'die cast'],
  hotwheels: ['die cast car', 'die cast'],
  matchbox: ['die cast car'],
  lego: ['building blocks'],
  nerf: ['toy gun'],
  'f1 car': ['rc racing car', 'die cast car'],
  ferrari: ['die cast car'],
  thar: ['die cast car'],
  'play doh': ['clay'],
  playdoh: ['clay'],
  'video game': ['board game'],
};

/**
 * Adult-intent words. This is a children's store: such a query gets an honest
 * zero — no partial matches ("adult" → "for kids and adults" board games), no
 * spelling suggestions, no autocomplete.
 */
// Stems, not whole words: "sextoy", "sexdoll" and "porno" are the same intent
// as "sex toy". (A leading boundary keeps "Essex" and "Sussex" out of it.)
const BLOCKED_TERMS = /\b(?:sex|porn|nude|vibrator|dildo|condom|lingerie)\w*/i;
// "board game for adults" is a family game; "adult toys" / "adult" alone is not.
const ADULT_ONLY = /^\s*adults?(\s+toys?)?\s*$|\badults?\s+(?:toys?|khilon[ae]y?)\b/i;

export function isBlockedQuery(query: string): boolean {
  return BLOCKED_TERMS.test(query) || ADULT_ONLY.test(query);
}

/**
 * Exact content of the seven rows `SynonymEngineService.seedDefaults()` wrote
 * on first boot. They were never reviewed: "doll" → "barbie, action figure"
 * made every doll search return action figures; "remote control" → "drone"
 * and "toy" → "game" were similarly wrong. Rows still matching these exactly
 * were never touched by an admin, so retiring them is safe.
 */
export const LEGACY_SEEDED_SYNONYMS: Record<string, string[]> = {
  toy: ['toys', 'plaything', 'game'],
  lego: ['blocks', 'building blocks', 'construction toy'],
  doll: ['dolls', 'barbie', 'action figure'],
  puzzle: ['jigsaw', 'brain teaser'],
  gift: ['present', 'birthday gift'],
  kids: ['children', 'child', 'toddlers'],
  'remote control': ['rc', 'remote car', 'drone'],
};

export function isLegacySeededSynonym(term: string, synonyms: unknown): boolean {
  const legacy = LEGACY_SEEDED_SYNONYMS[term];
  if (!legacy || !Array.isArray(synonyms)) return false;
  return legacy.length === synonyms.length && legacy.every((s, i) => s === synonyms[i]);
}

/**
 * Meilisearch synonyms are directional (`a: [b]` means a query for `a` also
 * matches `b`). An equivalence group becomes every member → all others.
 */
export function buildMeiliSynonyms(
  adminRows: Array<{ term: string; synonyms: unknown }> = [],
): Record<string, string[]> {
  const map = new Map<string, Set<string>>();
  const add = (from: string, to: string) => {
    const a = from.trim().toLowerCase();
    const b = to.trim().toLowerCase();
    if (!a || !b || a === b) return;
    const set = map.get(a) ?? new Set<string>();
    set.add(b);
    map.set(a, set);
  };
  for (const group of EQUIVALENT_TERMS) {
    for (const a of group) for (const b of group) add(a, b);
  }
  for (const [from, tos] of Object.entries(ONE_WAY_TERMS)) for (const to of tos) add(from, to);
  for (const row of adminRows) {
    if (isLegacySeededSynonym(row.term, row.synonyms)) continue;
    for (const to of toStringList(row.synonyms)) add(row.term, to);
  }
  return Object.fromEntries([...map].map(([k, v]) => [k, [...v]]));
}

/**
 * Singular ↔ plural pairs for every word of the category and subcategory
 * names ("collectible" ↔ "collectibles", "game" ↔ "games"). Meilisearch has no
 * stemming: without these, "collectibles" reaches the "Collectible Toys"
 * category only as a one-typo match and ranks below any product that happens
 * to carry the exact plural as a keyword. Taxonomy words only — they are the
 * shop's own vocabulary, short, and reviewed by whoever named the category.
 */
export function pluralSynonyms(taxonomyNames: string[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const add = (a: string, b: string) => {
    (out[a] ??= []).includes(b) || out[a]!.push(b);
    (out[b] ??= []).includes(a) || out[b]!.push(a);
  };
  for (const name of taxonomyNames) {
    for (const raw of name.toLowerCase().split(/[^a-z]+/)) {
      if (raw.length < 4 || /(ss|us|is)$/.test(raw)) continue;
      if (raw.endsWith('s')) add(raw, raw.slice(0, -1));
      else add(raw, `${raw}s`);
    }
  }
  return out;
}

/** Zero-result recovery: closest things the store does carry. */
export function relatedSuggestionsFor(query: string): string[] {
  const q = query.trim().toLowerCase();
  if (RELATED_SUGGESTIONS[q]) return RELATED_SUGGESTIONS[q]!;
  for (const [key, value] of Object.entries(RELATED_SUGGESTIONS)) {
    if (q.includes(key)) return value;
  }
  return [];
}

/** Phrases for the spelling corrector's run-together detection. */
export function curatedPhrases(): string[] {
  const phrases = new Set<string>();
  for (const group of EQUIVALENT_TERMS) for (const t of group) phrases.add(t);
  for (const [k, v] of Object.entries(ONE_WAY_TERMS)) {
    phrases.add(k);
    v.forEach((t) => phrases.add(t));
  }
  Object.keys(RELATED_SUGGESTIONS).forEach((k) => phrases.add(k));
  return [...phrases];
}

/**
 * `product_search_meta.synonyms` is typed `string[]` but production rows hold
 * comma-separated strings ("baby keyboard, kids glockenspiel") written by an
 * older wizard. Accept both.
 */
export function toStringList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string').map((s) => s.trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
  return [];
}
