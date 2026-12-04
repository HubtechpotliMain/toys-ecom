import type Anthropic from '@anthropic-ai/sdk';
import { sql } from 'drizzle-orm';
import { tagDraftProvider } from './claude.repository';
import { ALT_TEXT_PROMPT_VERSION, AltTextSchema, checkAltTexts, type AltDraftPayload, type AltTextFacts, type CheckedAlt } from './alt-text.task';
import type { AiProvider } from '../provider-selection/provider-selection.types';

type Row = Record<string, unknown>;
type Db = { execute: (q: ReturnType<typeof sql>) => Promise<unknown> };

export const ALT_DRAFT_ENTITY = 'media_asset';
export const ALT_DRAFT_TYPE = 'alt_text';

/**
 * Reads one alt-text answer (Claude Message or an OpenAI result through
 * asMessageLike) and runs the claim and quality checks on it. The checks are
 * the same whichever provider wrote it.
 */
export function parseAltTextAnswer(message: Pick<Anthropic.Message, 'content' | 'stop_reason'>, facts: AltTextFacts): CheckedAlt[] {
  if (message.stop_reason === 'refusal') throw new Error('Model declined these photos');
  if (message.stop_reason === 'max_tokens') throw new Error('Output was cut off (max_tokens)');
  const text = message.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Output was not valid JSON');
  }
  const parsed = AltTextSchema.safeParse(json);
  if (!parsed.success) throw new Error(`Output did not match the schema: ${parsed.error.message.slice(0, 200)}`);
  return checkAltTexts(parsed.data, facts);
}

/** Writes drafts for one request's results. An image that already has alt text or a draft is skipped. */
export async function writeAltTextDrafts(
  db: Db,
  productId: string,
  facts: AltTextFacts,
  checked: CheckedAlt[],
  by: { model: string; provider: AiProvider },
): Promise<number> {
  const ids: string[] = [];
  for (const c of checked) {
    const assetId = facts.images.find((i) => i.index === c.index)?.assetId;
    if (!assetId) continue;
    const payload: AltDraftPayload = {
      alt: c.alt,
      productId,
      role: c.role,
      confidence: c.confidence,
      matchesProduct: c.matchesProduct,
      issue: c.issue,
      flags: c.flags,
    };
    const res = (await db.execute(sql`
      INSERT INTO ai_generated_content (entity_type, entity_id, content_type, content, status, model, prompt_version)
      SELECT ${ALT_DRAFT_ENTITY}, ${assetId}::uuid, ${ALT_DRAFT_TYPE}, ${JSON.stringify(payload)}, 'draft', ${by.model.slice(0, 50)}, ${ALT_TEXT_PROMPT_VERSION}
      WHERE EXISTS (SELECT 1 FROM media_assets ma WHERE ma.id = ${assetId}::uuid AND COALESCE(TRIM(ma.alt_text), '') = '')
        AND NOT EXISTS (
          SELECT 1 FROM ai_generated_content d
          WHERE d.entity_type = ${ALT_DRAFT_ENTITY} AND d.entity_id = ${assetId}::uuid
            AND d.content_type = ${ALT_DRAFT_TYPE} AND d.status = 'draft')
      RETURNING id`)) as unknown;
    const rows = (Array.isArray(res) ? res : ((res as { rows?: Row[] })?.rows ?? [])) as Row[];
    for (const r of rows) if (r.id) ids.push(String(r.id));
  }
  await tagDraftProvider(db, ids, by.provider);
  return ids.length;
}
