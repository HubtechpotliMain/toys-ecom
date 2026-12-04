/**
 * Adapts the JSON schema the Claude engines already send (zodOutputFormat:
 * every field required, additionalProperties false, nullable as anyOf with
 * null) to OpenAI Structured Outputs strict mode.
 *
 * Strict mode needs every property listed in `required` and
 * `additionalProperties: false` on every object, and does not accept
 * allOf / not / if / then / else / dependentRequired / dependentSchemas
 * (developers.openai.com structured-outputs guide, checked 4 Dec 2026).
 * Those keywords are dropped; the reply is re-validated with zod anyway.
 */
const DROP = new Set(['$schema', 'allOf', 'not', 'if', 'then', 'else', 'dependentRequired', 'dependentSchemas', 'default']);

export function toOpenAiStrictSchema(schema: Record<string, unknown>): Record<string, unknown> {
  return walk(schema) as Record<string, unknown>;
}

function walk(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(walk);
  if (!node || typeof node !== 'object') return node;
  const src = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(src)) {
    if (DROP.has(k)) continue;
    out[k] = k === 'properties' && v && typeof v === 'object'
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([pk, pv]) => [pk, walk(pv)]))
      : walk(v);
  }
  // zod's safe-integer bounds are noise (and sometimes land in `description`).
  if (out.type === 'integer' && typeof out.description === 'string' && /^\{minimum: -?\d+, maximum: \d+\}$/.test(out.description)) {
    delete out.description;
  }
  if (Array.isArray(out.enum) && !out.type && out.enum.every((e) => typeof e === 'string')) out.type = 'string';
  if (out.type === 'object' && out.properties && typeof out.properties === 'object') {
    out.additionalProperties = false;
    out.required = Object.keys(out.properties as Record<string, unknown>);
  }
  return out;
}
