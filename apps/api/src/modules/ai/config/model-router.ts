/**
 * Route Gemini traffic by business task.
 * Fast (3.5 Flash): high-volume content / SEO / bulk.
 * Smart (3.6 Flash): customer-facing chat / recommendations / reasoning.
 */

export type GeminiModelTier = 'fast' | 'smart';

/** Modules that always use the smart (higher-reasoning) model. */
const SMART_MODULES = new Set([
  'cx',
  'support',
  'search', // NL intent benefits from smarter parsing
]);

/** Features that always use smart, even in mixed modules. */
const SMART_FEATURES = new Set([
  'shopping_assistant',
  'product_assistant',
  'gift_finder',
  'faq_assistant',
  'nl_intent',
  'recommend',
  'recommendation',
  'compare',
  'comparison',
  'chat',
  'image_analysis',
  'analyze_image',
  'vision',
]);

/** Features that force fast (content generation). */
const FAST_FEATURES = new Set([
  'product_meta',
  'page_meta',
  'product_meta_bulk',
  'content_pack',
  'product_alt',
  'asset_metadata',
  'campaign_copy',
  'email_copy',
  'locale',
  'translate',
  'faq',
  'tags',
  'bulk',
]);

/**
 * Decide which Gemini model tier to use for a gateway request.
 * Explicit request.model from callers still wins later in resolveModelForProvider
 * unless it is a deprecated ID.
 */
export function resolveGeminiTier(module: string, feature: string): GeminiModelTier {
  const mod = (module || '').toLowerCase();
  const feat = (feature || '').toLowerCase();

  if (SMART_FEATURES.has(feat)) return 'smart';
  if (FAST_FEATURES.has(feat)) return 'fast';
  if (SMART_MODULES.has(mod)) return 'smart';

  // Default: content / admin / marketing / media / seo / product / translation → fast
  if (
    mod === 'seo' ||
    mod === 'product' ||
    mod === 'marketing' ||
    mod === 'media' ||
    mod === 'image' ||
    mod === 'translation' ||
    mod === 'cms'
  ) {
    return 'fast';
  }

  // Unknown customer-ish modules → smart; everything else → fast (cheaper default)
  if (mod === 'assistant' || mod === 'chat' || mod === 'recommendations') return 'smart';
  return 'fast';
}
