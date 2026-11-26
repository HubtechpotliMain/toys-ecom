import type { ContentPackFacts } from '../content-pack.task';
import type { AltGalleryFacts } from './alt-gallery.prompt';
import type { AltGalleryOutput, AltView } from './alt-gallery.prompt';
import type { CheckedImage } from './alt-gallery.validate';
import type { AltTarget } from './alt-gallery.repository';

const PLACEHOLDER_BRANDS = ['generic', 'unbranded', 'no brand', 'none', 'n/a', 'na', 'other', 'others', 'unknown'];
/** Attribute names worth showing the model: what a photo can confirm or a parent would search for. */
const USEFUL = /material|piece|part|battery|batteries|power|dimension|size|length|width|height|colou?r|scale|feature|type|theme|character|gender|wheel|remote|light|sound/i;

/**
 * Verified catalogue facts for the alt prompt, from the same assembled view
 * the content pack uses (AI-written sections already excluded there).
 */
export function altFactsFromContentPack(f: ContentPackFacts): AltGalleryFacts {
  const brand = f.brand && !PLACEHOLDER_BRANDS.includes(f.brand.trim().toLowerCase()) ? f.brand.trim() : null;
  const rows = [...(f.specifications ?? []), ...(f.attributes ?? []).map((a) => ({ name: a.name, value: `${a.value}${a.unit ? ` ${a.unit}` : ''}` }))];
  const gender = rows.find((r) => /gender/i.test(r.name))?.value ?? null;
  const options = ((f.variants as { options?: Record<string, string[]> } | null)?.options ?? {}) as Record<string, string[]>;
  const variants = Object.entries(options).map(([axis, values]) => `${axis}: ${values.join(', ')}`);
  const seen = new Set<string>();
  const key_attributes = rows
    .filter((r) => r.name && r.value && USEFUL.test(r.name) && !/gender/i.test(r.name))
    .filter((r) => {
      const k = r.name.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 12)
    .map((r) => ({ name: r.name, value: String(r.value).slice(0, 120) }));
  return {
    name: f.name,
    brand,
    category_path: [f.category, f.subcategory].filter((c): c is string => Boolean(c)),
    age_range: f.age_range?.label ?? null,
    gender,
    variants,
    key_attributes,
  };
}

/** Maps the gallery view onto the older review queue's role names, so both screens read the same drafts. */
const ROLE_OF: Record<AltView, string> = {
  main: 'main',
  angle: 'side_view',
  packaging: 'packaging',
  in_use: 'lifestyle',
  detail: 'detail',
  contents: 'other',
  size_or_dimensions: 'size_reference',
  infographic: 'other',
  other: 'other',
};

export interface GalleryDraftPayload extends Record<string, unknown> {
  engine: 'gallery';
  alt: string;
  productId: string;
  decorative: boolean;
  view: AltView;
  role: string;
  confidence: AltGalleryOutput['images'][number]['confidence'];
  matchesProduct: boolean;
  issue: string | null;
  issues: string[];
  /** Old-queue flags, so its "clean" rule still works on these drafts. */
  flags: string[];
  warnings: string[];
  note: string;
  target: { kind: AltTarget['kind']; id: string; position: number; url: string; thumbUrl: string | null };
  currentAlt: string | null;
  usageCount: number;
  needsManualReason?: string;
  jobId?: string | null;
  runId?: string | null;
}

export function draftPayload(
  productId: string,
  target: AltTarget,
  img: CheckedImage | null,
  extra: { needsManualReason?: string; jobId?: string | null; runId?: string | null } = {},
): GalleryDraftPayload {
  const issues = img?.issues ?? [];
  const flags: string[] = [];
  if (issues.length) flags.push('image_issue');
  if (issues.includes('wrong_product')) flags.push('does_not_match_product');
  if (img?.confidence === 'low') flags.push('low_confidence');
  if (img?.warnings.includes('check_claim')) flags.push('unsupported_claim');
  if (extra.needsManualReason) flags.push('needs_manual');
  return {
    engine: 'gallery',
    alt: img?.alt ?? '',
    productId,
    decorative: img?.decorative ?? false,
    view: img?.view ?? 'other',
    role: ROLE_OF[img?.view ?? 'other'],
    confidence: img?.confidence ?? 'low',
    matchesProduct: !issues.includes('wrong_product'),
    issue: issues.length ? issues.join(', ') : null,
    issues,
    flags,
    warnings: img?.warnings ?? [],
    note: img?.note ?? '',
    target: { kind: target.kind, id: target.id, position: target.position, url: target.url, thumbUrl: target.variants.small ?? target.variants.thumbnail ?? null },
    currentAlt: target.currentAlt,
    usageCount: target.usageCount,
    ...(extra.needsManualReason ? { needsManualReason: extra.needsManualReason } : {}),
    jobId: extra.jobId ?? null,
    runId: extra.runId ?? null,
  };
}
