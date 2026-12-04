import { sql } from 'drizzle-orm';
import type { AiProvider } from '../provider-selection/provider-selection.types';

type Exec = { execute: (q: ReturnType<typeof sql>) => Promise<unknown> };

let providerColumnMissing = false;

const isMissingColumn = (err: unknown) => /column .*provider.* does not exist/i.test(err instanceof Error ? err.message : String(err));

function markMissing() {
  if (providerColumnMissing) return;
  providerColumnMissing = true;
  console.warn('[draft-provider] ai_generated_content.provider is missing; run migration 0100. Drafts are saved and listed without a provider.');
}

const idList = (ids: string[]) => sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `);

/** The provider a model id belongs to, for drafts written before 0100 (or when the column is missing). */
export function providerFromModel(model: string | null | undefined): AiProvider | null {
  const m = (model ?? '').trim().toLowerCase();
  if (!m) return null;
  if (m.startsWith('claude')) return 'claude';
  if (m.startsWith('gpt-') || m.startsWith('chatgpt') || /^o\d/.test(m)) return 'openai';
  return null;
}

/**
 * Records which provider wrote these drafts (ai_generated_content.provider,
 * migration 0100). Done as a separate statement, outside the insert, so a
 * database that has not run 0100 yet still saves the drafts: the column is
 * deliberately not in the Drizzle schema, which would add it to every INSERT.
 */
export async function tagDraftProvider(db: Exec, ids: string[], provider: AiProvider): Promise<void> {
  if (!ids.length || providerColumnMissing) return;
  try {
    await db.execute(sql`update ai_generated_content set provider = ${provider} where id in (${idList(ids)})`);
  } catch (err) {
    if (isMissingColumn(err)) return markMissing();
    throw err;
  }
}

/** draft id -> provider for the drafts that have one recorded. Empty when 0100 has not run. */
export async function readDraftProviders(db: Exec, ids: string[]): Promise<Map<string, AiProvider>> {
  const out = new Map<string, AiProvider>();
  if (!ids.length || providerColumnMissing) return out;
  try {
    const res = (await db.execute(sql`select id, provider from ai_generated_content where id in (${idList(ids)}) and provider is not null`)) as unknown;
    const rows = (Array.isArray(res) ? res : ((res as { rows?: unknown[] })?.rows ?? [])) as Array<{ id: unknown; provider: unknown }>;
    for (const r of rows) {
      if (r.provider === 'claude' || r.provider === 'openai') out.set(String(r.id), r.provider);
    }
  } catch (err) {
    if (isMissingColumn(err)) markMissing();
    else throw err;
  }
  return out;
}

/** The provider shown on a draft: the recorded one, else derived from its model id. */
export function draftProvider(recorded: Map<string, AiProvider>, id: string, model: string | null | undefined): AiProvider | null {
  return recorded.get(id) ?? providerFromModel(model);
}
