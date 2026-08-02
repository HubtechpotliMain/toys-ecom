/**
 * Parse model output that is supposed to be JSON.
 * Gemini/OpenAI often wrap JSON in ```json fences or add preamble text.
 */
export function extractJsonPayload(raw: string): string {
  let text = (raw ?? '').trim();
  if (!text) return '';

  // Strip UTF-8 BOM / zero-width chars
  text = text.replace(/^\uFEFF/, '').replace(/[\u200B-\u200D\uFEFF]/g, '');

  // Fenced code block: ```json ... ``` or ``` ... ```
  const fence = text.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
  if (fence?.[1]) {
    text = fence[1].trim();
  }

  // If still not pure JSON, take the outermost { ... } or [ ... ]
  if (!(text.startsWith('{') || text.startsWith('['))) {
    const objStart = text.indexOf('{');
    const arrStart = text.indexOf('[');
    let start = -1;
    if (objStart >= 0 && (arrStart < 0 || objStart < arrStart)) start = objStart;
    else if (arrStart >= 0) start = arrStart;
    if (start >= 0) {
      const open = text[start];
      const close = open === '{' ? '}' : ']';
      let depth = 0;
      let inString = false;
      let escape = false;
      for (let i = start; i < text.length; i++) {
        const ch = text[i]!;
        if (inString) {
          if (escape) escape = false;
          else if (ch === '\\') escape = true;
          else if (ch === '"') inString = false;
          continue;
        }
        if (ch === '"') {
          inString = true;
          continue;
        }
        if (ch === open) depth++;
        else if (ch === close) {
          depth--;
          if (depth === 0) {
            text = text.slice(start, i + 1);
            break;
          }
        }
      }
    }
  }

  // Trailing commas before } or ]
  text = text.replace(/,\s*([}\]])/g, '$1');
  return text.trim();
}

/** Best-effort close for truncated model JSON (e.g. cut mid-string by MAX_TOKENS). */
export function repairTruncatedJson(raw: string): string {
  let text = (raw ?? '').trim();
  if (!text) return text;

  let inString = false;
  let escape = false;
  const stack: string[] = [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inString) {
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{' || ch === '[') stack.push(ch);
    else if (ch === '}' || ch === ']') stack.pop();
  }

  if (inString) text += '"';
  // Drop dangling comma / colon leftovers before closing
  text = text.replace(/,\s*$/, '').replace(/:\s*$/, ': null');
  while (stack.length) {
    const open = stack.pop();
    text += open === '{' ? '}' : ']';
  }
  return text;
}

export function parseAiJson<T = unknown>(raw: string): T {
  const payload = extractJsonPayload(raw);
  if (!payload) {
    throw new Error('AI returned empty content (expected JSON)');
  }
  try {
    return JSON.parse(payload) as T;
  } catch (firstErr) {
    try {
      return JSON.parse(repairTruncatedJson(payload)) as T;
    } catch {
      const preview = payload.slice(0, 240).replace(/\s+/g, ' ');
      throw new Error(
        `AI returned invalid JSON: ${firstErr instanceof Error ? firstErr.message : 'parse error'} | preview=${preview}`,
      );
    }
  }
}

/** Normalize common SEO key variants from models. */
export function normalizeSeoMetaFields(parsed: Record<string, unknown>): {
  meta_title?: string;
  meta_description?: string;
  focus_keyword?: string;
  canonical_url?: string;
  og_title?: string;
  og_description?: string;
  robots?: string;
  twitter_card?: string;
} {
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      const v = parsed[key];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return undefined;
  };

  return {
    meta_title: pick('meta_title', 'metaTitle', 'title', 'seo_title', 'seoTitle'),
    meta_description: pick(
      'meta_description',
      'metaDescription',
      'description',
      'seo_description',
      'seoDescription',
    ),
    focus_keyword: pick('focus_keyword', 'focusKeyword', 'keyword', 'primary_keyword'),
    canonical_url: pick('canonical_url', 'canonicalUrl', 'canonical'),
    og_title: pick('og_title', 'ogTitle'),
    og_description: pick('og_description', 'ogDescription'),
    robots: pick('robots', 'robots_directive'),
    twitter_card: pick('twitter_card', 'twitterCard'),
  };
}
