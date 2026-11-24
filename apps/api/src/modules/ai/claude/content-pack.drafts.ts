import type Anthropic from '@anthropic-ai/sdk';
import { ContentPackSchema, type ContentPack } from './content-pack.task';

/**
 * Draft content types written by the content pack. Each one maps to exactly
 * one product field in AiContentService.approve, so approving a draft can only
 * ever change that field.
 */
export const CONTENT_PACK_DRAFT_TYPES = [
  'meta_title',
  'meta_description',
  'focus_keyword',
  'short_description',
  'description',
  'key_features',
  'faqs',
  'missing_facts',
] as const;
export type ContentPackDraftType = (typeof CONTENT_PACK_DRAFT_TYPES)[number];

export class ContentPackRejected extends Error {}

/** Read and schema-check the model's JSON. Throws ContentPackRejected when unusable. */
export function parseContentPack(message: Pick<Anthropic.Message, 'content' | 'stop_reason'>): ContentPack {
  if (message.stop_reason === 'refusal') throw new ContentPackRejected('Model declined to write this product');
  if (message.stop_reason === 'max_tokens') throw new ContentPackRejected('Output was cut off (max_tokens)');
  const text = message.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ContentPackRejected('Output was not valid JSON');
  }
  const parsed = ContentPackSchema.safeParse(json);
  if (!parsed.success) throw new ContentPackRejected(`Output did not match the schema: ${parsed.error.message.slice(0, 300)}`);
  return tidy(parsed.data);
}

function plain(s: string): string {
  return s.replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

function lines(list: string[] | undefined, max: number): string[] {
  return (list ?? []).map((s) => plain(s).replace(/\s*\n+\s*/g, ' ')).filter(Boolean).slice(0, max);
}

function tidy(p: ContentPack): ContentPack {
  return {
    seo_title: plain(p.seo_title),
    meta_description: plain(p.meta_description),
    focus_keyword: plain(p.focus_keyword),
    short_description: plain(p.short_description),
    description: plain(p.description),
    key_features: p.key_features
      .map((f) => ({ title: plain(f.title), description: plain(f.description) }))
      .filter((f) => f.title)
      .slice(0, 8),
    faqs: p.faqs
      .map((f) => ({ question: plain(f.question), answer: plain(f.answer) }))
      .filter((f) => f.question && f.answer)
      .slice(0, 8),
    why_parents_love: lines(p.why_parents_love, 6),
    learning_benefits: lines(p.learning_benefits, 5),
    skills: lines(p.skills, 6),
    safety: lines(p.safety, 6),
    care: lines(p.care, 5),
    box_contents: lines(p.box_contents, 12),
    specifications: (p.specifications ?? [])
      .map((s) => ({ name: plain(s.name).slice(0, 80), value: plain(s.value).slice(0, 300), basis: s.basis }))
      .filter((s) => s.name && s.value)
      .slice(0, 20),
    missing_facts: p.missing_facts.map(plain).filter(Boolean).slice(0, 20),
  };
}

export function contentPackToDrafts(
  productId: string,
  pack: ContentPack,
  meta: { model: string; promptVersion: string },
) {
  const fields: Array<[ContentPackDraftType, string]> = [
    ['meta_title', pack.seo_title],
    ['meta_description', pack.meta_description],
    ['focus_keyword', pack.focus_keyword],
    ['short_description', pack.short_description],
    ['description', pack.description],
    ['key_features', pack.key_features.length ? JSON.stringify(pack.key_features) : ''],
    ['faqs', pack.faqs.length ? JSON.stringify(pack.faqs) : ''],
    ['missing_facts', pack.missing_facts.length ? JSON.stringify(pack.missing_facts) : ''],
  ];
  return fields
    .filter(([, content]) => content.trim())
    .map(([contentType, content]) => ({ productId, contentType, content, ...meta }));
}
