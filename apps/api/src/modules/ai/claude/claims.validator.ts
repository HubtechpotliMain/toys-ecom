import type { ContentPackFacts } from './content-pack.task';

/**
 * Deterministic fact-grounding checks for AI product copy.
 *
 * Regulated or checkable claims (ages, materials, sizes, weights, batteries,
 * certifications, warranty, origin) must be backed by the product's structured
 * facts. Safety superlatives are never allowed. This runs on every draft and
 * again when a reviewer opens it, so a claim the model invented is flagged
 * before anyone can approve it.
 *
 * It errs towards flagging: a false alarm costs a reviewer a glance, a missed
 * invented claim can mislead a parent.
 */
export interface ClaimIssue {
  kind:
    | 'age'
    | 'material'
    | 'measurement'
    | 'battery'
    | 'certification'
    | 'warranty'
    | 'origin'
    | 'safety_claim'
    | 'price_or_offer'
    | 'html';
  snippet: string;
  message: string;
}

const MATERIALS = [
  'wood', 'wooden', 'plastic', 'abs', 'metal', 'steel', 'aluminium', 'aluminum', 'cotton', 'polyester',
  'plush', 'silicone', 'rubber', 'foam', 'eva', 'cardboard', 'paper', 'fabric', 'felt', 'bamboo',
  'glass', 'ceramic', 'nylon', 'pvc', 'resin', 'mdf', 'plywood', 'pine', 'beech',
];

const CERTIFICATIONS = ['bis', 'isi', 'ce', 'en 71', 'en71', 'astm', 'iso', 'fda', 'bpa'];

const SAFETY_CLAIMS =
  /\b(100\s*%\s*safe|completely safe|totally safe|perfectly safe|safest|child[- ]safe|kid[- ]safe|baby[- ]safe|non[- ]?toxic|toxin[- ]free|chemical[- ]free|bpa[- ]free|harmless|hazard[- ]free|lead[- ]free)\b/i;

const PRICE_OR_OFFER =
  /(₹|\brs\.?\s*\d|\binr\b|\bdiscount|\b\d+\s*%\s*off\b|\bfree (delivery|shipping)\b|\bcash on delivery\b|\blimited (time|stock)\b|\bbest ?seller\b)/i;

const MEASUREMENT = /\b(\d+(?:\.\d+)?)\s*(mm|cm|m|inch(?:es)?|ft|g|gm|gms|grams?|kg|ml|l|litres?|liters?|pieces|pcs)\b/gi;

const AGE =
  /\b(\d{1,2})\s*(?:\+|plus)?\s*(?:-|–|to)?\s*(\d{1,2})?\s*\+?\s*(years?|yrs?|months?)\b|\bages?\s+(\d{1,2})\b/gi;

function norm(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ');
}

function factsText(facts: ContentPackFacts): string {
  // Structured facts only. existing_copy is deliberately excluded: it may itself
  // contain earlier invented claims.
  const { existing_copy: _ignored, ...structured } = facts;
  return norm(JSON.stringify(structured));
}

function snippetAround(text: string, index: number, length: number): string {
  return text.slice(Math.max(0, index - 30), Math.min(text.length, index + length + 30)).trim();
}

function hasWord(haystack: string, word: string): boolean {
  return new RegExp(`(^|[^a-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i').test(haystack);
}

export function validateCopy(text: string, facts: ContentPackFacts): ClaimIssue[] {
  const issues: ClaimIssue[] = [];
  const body = text ?? '';
  const lower = norm(body);
  const known = factsText(facts);

  if (/<[a-z!/][^>]*>/i.test(body)) {
    issues.push({ kind: 'html', snippet: body.slice(0, 60), message: 'Contains HTML; fields must be plain text.' });
  }

  const safety = SAFETY_CLAIMS.exec(body);
  if (safety) {
    issues.push({
      kind: 'safety_claim',
      snippet: snippetAround(body, safety.index, safety[0].length),
      message: `"${safety[0]}" is a safety claim; it may only repeat wording from the compliance facts.`,
    });
  }

  const price = PRICE_OR_OFFER.exec(body);
  if (price) {
    issues.push({
      kind: 'price_or_offer',
      snippet: snippetAround(body, price.index, price[0].length),
      message: 'Mentions a price, discount, offer or delivery promise; these change and must not be in product copy.',
    });
  }

  for (const m of body.matchAll(AGE)) {
    const nums = [m[1], m[2], m[4]].filter(Boolean).map(Number);
    const isMonths = /month/i.test(m[3] ?? '');
    const min = facts.age_range?.min_years;
    const max = facts.age_range?.max_years;
    const allowed = new Set<number>();
    if (min != null) {
      allowed.add(min);
      allowed.add(Math.round(min * 12));
    }
    if (max != null) {
      allowed.add(max);
      allowed.add(Math.round(max * 12));
    }
    const grounded = nums.every((n) => allowed.has(n) || known.includes(`${n} ${isMonths ? 'month' : 'year'}`));
    if (!facts.age_range || !grounded) {
      issues.push({
        kind: 'age',
        snippet: snippetAround(body, m.index ?? 0, m[0].length),
        message: facts.age_range
          ? `Age "${m[0].trim()}" does not match the product's age range.`
          : `States an age ("${m[0].trim()}") but the product has no age range.`,
      });
    }
  }

  for (const mat of MATERIALS) {
    if (hasWord(lower, mat) && !hasWord(known, mat) && !(mat === 'wooden' && hasWord(known, 'wood'))) {
      issues.push({ kind: 'material', snippet: mat, message: `Mentions "${mat}" but no material fact says so.` });
    }
  }

  for (const cert of CERTIFICATIONS) {
    if (hasWord(lower, cert) && !hasWord(known, cert)) {
      issues.push({ kind: 'certification', snippet: cert.toUpperCase(), message: `Mentions ${cert.toUpperCase()} but no compliance fact does.` });
    }
  }

  for (const m of body.matchAll(MEASUREMENT)) {
    const num = m[1]!;
    if (!known.includes(num)) {
      issues.push({
        kind: 'measurement',
        snippet: snippetAround(body, m.index ?? 0, m[0].length),
        message: `"${m[0].trim()}" is not in the product's specifications.`,
      });
    }
  }

  if (/\bbatter(y|ies)\b|\baa+\b|\brechargeable\b/i.test(body) && !/batter|rechargeable|\baa+\b/.test(known)) {
    issues.push({ kind: 'battery', snippet: 'battery', message: 'Mentions batteries but no fact does.' });
  }
  if (/\b(warranty|guarantee[ed]?)\b/i.test(body) && !/warranty|guarantee/.test(known)) {
    issues.push({ kind: 'warranty', snippet: 'warranty', message: 'Mentions a warranty or guarantee but no fact does.' });
  }
  const origin = /\bmade in ([a-z]+)\b/i.exec(body);
  if (origin && !known.includes(origin[1]!.toLowerCase())) {
    issues.push({ kind: 'origin', snippet: origin[0], message: `"${origin[0]}" is not in the compliance facts.` });
  }

  return issues;
}
