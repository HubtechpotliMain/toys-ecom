/**
 * Shape check for `test/search/golden-queries.json`. Strict on purpose: a
 * misspelt key (`pined`) or a term that matches everything (`re:`) would
 * quietly turn a guard into a pass.
 */
import { EXPECTATION_TYPES, GROUPS, isPositive, termMatcher, type Expectation } from './golden-score';

const QUERY_KEYS = new Set([
  'id', 'q', 'group', 'expect', 'maxPrice', 'ageMonths', 'noCorrection', 'clean', 'minTotal', 'pinned', 'surface', 'step', 'source', 'note',
]);
const EXPECT_KEYS: Record<Expectation['type'], string[]> = {
  mustContainTerm: ['type', 'terms'],
  mustReturnCategory: ['type', 'categories'],
  mustCorrectTo: ['type', 'corrected', 'terms', 'categories'],
  zeroWithRelated: ['type'],
  mustNotContain: ['type', 'terms'],
  honestZero: ['type'],
};

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isPositiveNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.every(isText);

function termProblem(term: string): string | null {
  if (term.startsWith('re:') && !term.slice(3).trim()) return 'an empty pattern matches everything';
  try {
    if (termMatcher(term).test('')) return 'matches the empty string, so it matches everything';
  } catch {
    return 'is not a valid pattern';
  }
  return null;
}

/** Returns human-readable problems; an empty list means the file is usable. */
export function validateGoldenSet(input: unknown): string[] {
  const problems: string[] = [];
  if (!Array.isArray(input)) return ['the file must be a JSON array'];
  const ids = new Set<string>();
  const texts = new Set<string>();

  input.forEach((raw, i) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return void problems.push(`#${i}: not an object`);
    const q = raw as Record<string, unknown>;
    const at = `#${i} (${typeof q.id === 'string' ? q.id : 'no id'})`;
    const say = (message: string) => void problems.push(`${at}: ${message}`);

    for (const key of Object.keys(q)) if (!QUERY_KEYS.has(key)) say(`unknown key "${key}"`);

    if (typeof q.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(q.id)) say('id must be kebab-case');
    else if (ids.has(q.id)) say('duplicate id');
    else ids.add(q.id);

    if (typeof q.q !== 'string' || !q.q.length) say('q is required');
    if (q.surface !== undefined && q.surface !== 'search' && q.surface !== 'autocomplete') say(`unknown surface "${String(q.surface)}"`);
    const textKey = `${q.surface ?? 'search'}|${String(q.q)}`;
    if (texts.has(textKey)) say(`duplicate query text "${String(q.q)}"`);
    texts.add(textKey);

    if (typeof q.group !== 'string' || !(GROUPS as readonly string[]).includes(q.group)) say(`unknown group "${String(q.group)}"`);
    if (!isText(q.source)) say('source is required');
    for (const key of ['pinned', 'clean', 'noCorrection'] as const) {
      if (q[key] !== undefined && typeof q[key] !== 'boolean') say(`${key} must be true or false`);
    }
    if (q.step !== undefined && !isText(q.step)) say('step must be text');
    if (q.note !== undefined && typeof q.note !== 'string') say('note must be text');
    if (q.minTotal !== undefined && !(isPositiveNumber(q.minTotal) && Number.isInteger(q.minTotal))) say('minTotal must be a positive whole number');
    if (q.maxPrice !== undefined && !isPositiveNumber(q.maxPrice)) say('maxPrice must be a positive number');
    if (q.ageMonths !== undefined) {
      const a = q.ageMonths;
      const ok = Array.isArray(a) && a.length === 2 && a.every((n) => typeof n === 'number' && n >= 0) && a[0] <= a[1];
      if (!ok) say('ageMonths must be [min, max] in months');
    }

    const e = q.expect as Record<string, unknown> | undefined;
    const type = e && typeof e === 'object' ? (e.type as Expectation['type']) : undefined;
    if (!type || !(EXPECTATION_TYPES as readonly string[]).includes(type)) return say('unknown expectation type');
    for (const key of Object.keys(e!)) if (!EXPECT_KEYS[type].includes(key)) say(`"${key}" does not belong to ${type}`);

    if ((type === 'mustContainTerm' || type === 'mustNotContain') && !isTextList(e!.terms)) say('terms must be a non-empty list of text');
    if (type === 'mustReturnCategory' && !isTextList(e!.categories)) say('categories must be a non-empty list of slugs');
    if (type === 'mustCorrectTo') {
      if (!isText(e!.corrected)) say('corrected is required');
      if (e!.terms !== undefined && !isTextList(e!.terms)) say('terms must be a non-empty list of text');
      if (e!.categories !== undefined && !isTextList(e!.categories)) say('categories must be a non-empty list of slugs');
    }
    if (isTextList(e!.terms)) {
      for (const term of e!.terms) {
        const problem = termProblem(term);
        if (problem) say(`term "${term}" ${problem}`);
      }
    }

    if (!isPositive(type) && (q.clean !== undefined || q.minTotal !== undefined || q.maxPrice !== undefined || q.ageMonths !== undefined)) {
      say('clean, minTotal, maxPrice and ageMonths only apply to queries that expect products');
    }
    if (q.pinned === true && q.step !== undefined) say('a working-list query cannot be waiting for a step');
  });
  return problems;
}
