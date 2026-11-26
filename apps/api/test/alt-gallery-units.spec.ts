import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { classifyClaudeError } from '../src/modules/ai/claude/alt-gallery/claude-errors';
import { claudeCostUsd, claudePriceFor } from '../src/modules/ai/claude/claude-pricing';
import { estimateTokenCost, ratesFor } from '../src/modules/ai/cost/token-pricing';
import {
  ImagePrepareError,
  PREPARE_MAX_EDGE,
  downloadImage,
  pickSourceUrl,
  prepareImageBuffer,
  redirectAllowed,
} from '../src/modules/ai/services/image-prepare';
import {
  ALT_GALLERY_DATA_GUARD,
  ALT_GALLERY_SYSTEM,
  altGalleryJsonSchema,
  buildGalleryRequest,
  parseGalleryMessage,
  summariseRequest,
  type AltGalleryOutput,
} from '../src/modules/ai/claude/alt-gallery/alt-gallery.prompt';
import { altErrors, checkGallery, cleanAlt, mergeRetry } from '../src/modules/ai/claude/alt-gallery/alt-gallery.validate';
import { altStatus, isFilenameLike, productAltStatus, weakReasons } from '../src/modules/ai/claude/alt-gallery/alt-quality';
import { estimateGalleryUsd } from '../src/modules/ai/claude/alt-gallery/alt-gallery.service';

const apiErr = (status: number, type: string | null, message: string, headers: Record<string, string> = {}) =>
  Object.assign(new Error(message), { status, headers, error: type ? { type: 'error', error: { type, message } } : undefined });

describe('classifyClaudeError', () => {
  it('retries rate limits, overload and server errors, and keeps retry-after', () => {
    const rl = classifyClaudeError(apiErr(429, 'rate_limit_error', 'Too many requests', { 'retry-after': '12' }));
    expect(rl).toMatchObject({ kind: 'rate_limit', retryable: true, permanent: false, retryAfterMs: 12_000 });
    expect(classifyClaudeError(apiErr(529, 'overloaded_error', 'Overloaded'))).toMatchObject({ kind: 'overloaded', retryable: true, permanent: false });
    expect(classifyClaudeError(apiErr(500, 'api_error', 'Internal'))).toMatchObject({ kind: 'server', retryable: true });
  });

  it('stops the run on auth errors and on an exhausted credit balance', () => {
    expect(classifyClaudeError(apiErr(401, 'authentication_error', 'invalid x-api-key'))).toMatchObject({ kind: 'auth', permanent: true });
    expect(classifyClaudeError(apiErr(403, 'permission_error', 'forbidden'))).toMatchObject({ kind: 'auth', permanent: true });
    const credit = classifyClaudeError(apiErr(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.'));
    expect(credit).toMatchObject({ kind: 'billing', permanent: true, retryable: false });
    expect(credit.message).toMatch(/Claude credit exhausted/);
  });

  it('treats our own 402 spend cap as permanent, and other 400s as a per-product failure', () => {
    expect(classifyClaudeError(Object.assign(new Error('Claude spend cap reached'), { status: 402 }))).toMatchObject({ kind: 'spend_cap', permanent: true });
    expect(classifyClaudeError(apiErr(400, 'invalid_request_error', 'image too large'))).toMatchObject({ kind: 'invalid_request', permanent: false, retryable: false });
  });
});

describe('Claude pricing', () => {
  it('prices Opus 5.5 at $4 / $20 per million and refuses unknown models instead of using Gemini rates', () => {
    expect(claudeCostUsd('claude-opus-5-5', { inputTokens: 1_000_000, outputTokens: 1_000_000, cacheReadTokens: 0, cacheWriteTokens: 0 })).toBeCloseTo(24, 6);
    expect(claudePriceFor('claude-sonnet-5-5')).toMatchObject({ input: 2, output: 10 });
    expect(() => claudePriceFor('claude-opus-9-typo')).toThrow(/No Claude price/);
    expect(ratesFor('claude-opus-5-5')).toMatchObject({ input: 4, output: 20 });
    // Gateway estimator: an unknown Claude id is counted at the top Claude rate, never at Gemini rates.
    expect(estimateTokenCost('claude-typo-model', 1_000_000, 0)).toBeGreaterThanOrEqual(4);
    expect(estimateTokenCost('gemini-3.6-flash', 1_000_000, 0)).toBeCloseTo(0.1, 6);
  });

  it('estimates a 4-photo product at a few cents on Opus 5.5', () => {
    const usd = estimateGalleryUsd('claude-opus-5-5', 4);
    expect(usd).toBeGreaterThan(0.02);
    expect(usd).toBeLessThan(0.08);
  });
});

async function png(width: number, height: number, opts: { alpha?: boolean; orientation?: number } = {}) {
  let img = sharp({ create: { width, height, channels: opts.alpha ? 4 : 3, background: opts.alpha ? { r: 255, g: 0, b: 0, alpha: 0 } : { r: 200, g: 30, b: 30 } } }).png();
  if (opts.orientation) img = img.withMetadata({ orientation: opts.orientation });
  return img.toBuffer();
}

describe('image preparation', () => {
  it('fits the long edge inside 1024 px, outputs JPEG and never enlarges', async () => {
    const big = await prepareImageBuffer(await png(3000, 2000), 'https://x/y.png');
    expect(big).toMatchObject({ mimeType: 'image/jpeg', width: PREPARE_MAX_EDGE, height: 683 });
    expect(Buffer.from(big.data, 'base64').subarray(0, 2).toString('hex')).toBe('ffd8');
    const small = await prepareImageBuffer(await png(600, 400), 'https://x/y.png');
    expect(small).toMatchObject({ width: 600, height: 400 });
  });

  it('applies EXIF rotation and flattens transparency on white', async () => {
    const rotated = await prepareImageBuffer(await png(1200, 400, { orientation: 6 }), 'u');
    expect(rotated.height).toBeGreaterThan(rotated.width);
    const flat = await prepareImageBuffer(await png(300, 300, { alpha: true }), 'u');
    const { data } = await sharp(Buffer.from(flat.data, 'base64')).raw().toBuffer({ resolveWithObject: true });
    expect(data[0]).toBeGreaterThan(245); // white, not black
  });

  it('refuses tiny images and files that are not images', async () => {
    await expect(prepareImageBuffer(await png(150, 120), 'u')).rejects.toMatchObject({ code: 'too_small' });
    await expect(prepareImageBuffer(Buffer.from('definitely not an image'), 'u')).rejects.toMatchObject({ code: 'unsupported' });
  });

  it('prefers the 1280 px rendition and never picks AVIF', () => {
    expect(pickSourceUrl({ url: 'https://o/a.png', variants: { avif: 'https://o/a.avif', large: 'https://o/a-1280.jpg' } })).toBe('https://o/a-1280.jpg');
    expect(pickSourceUrl({ url: 'https://o/a.png', variants: { avif: 'https://o/a.avif' } })).toBe('https://o/a.png');
  });

  it('follows redirects only to the same host or our media hosts, and keeps https / no private hosts', async () => {
    expect(redirectAllowed('https://pub-1.r2.dev/a', 'https://pub-1.r2.dev/b')).toBe(true);
    expect(redirectAllowed('https://pub-1.r2.dev/a', 'https://media.khilonajunction.com/b')).toBe(true);
    expect(redirectAllowed('https://pub-1.r2.dev/a', 'https://evil.example.com/b')).toBe(false);
    expect(redirectAllowed('https://pub-1.r2.dev/a', 'http://pub-1.r2.dev/b')).toBe(false);
    expect(redirectAllowed('https://pub-1.r2.dev/a', 'https://192.168.1.4/b')).toBe(false);

    const body = await png(400, 400);
    const calls: string[] = [];
    const fetchImpl = (async (u: string) => {
      calls.push(u);
      if (u.endsWith('/start')) return new Response(null, { status: 302, headers: { location: 'https://evil.example.com/x' } });
      if (u.endsWith('/ok')) return new Response(null, { status: 301, headers: { location: '/final' } });
      return new Response(body, { status: 200, headers: { 'content-type': 'image/png' } });
    }) as unknown as typeof fetch;
    await expect(downloadImage('https://pub-1.r2.dev/start', { fetchImpl })).rejects.toMatchObject({ code: 'download_failed' });
    await expect(downloadImage('https://pub-1.r2.dev/ok', { fetchImpl })).resolves.toHaveLength(body.length);
    await expect(downloadImage('http://pub-1.r2.dev/x', { fetchImpl })).rejects.toBeInstanceOf(ImagePrepareError);
    await expect(downloadImage('https://localhost/x', { fetchImpl })).rejects.toMatchObject({ code: 'unsupported' });
  });

  it('stops reading past 15 MB and maps 404 to not_found', async () => {
    const huge = (async () => new Response(new Uint8Array(16 * 1024 * 1024), { status: 200 })) as unknown as typeof fetch;
    await expect(downloadImage('https://pub-1.r2.dev/big', { fetchImpl: huge })).rejects.toMatchObject({ code: 'unsupported' });
    const missing = (async () => new Response('nope', { status: 404 })) as unknown as typeof fetch;
    await expect(downloadImage('https://pub-1.r2.dev/gone', { fetchImpl: missing })).rejects.toMatchObject({ code: 'not_found' });
  });
});

const prepared = { mimeType: 'image/jpeg' as const, data: 'QUJD', width: 1024, height: 768, sourceUrl: 'https://x', bytes: 3 };
const facts = { name: 'Monster Truck Friction Car', brand: 'Speedo Toys', category_path: ['Vehicles', 'Cars'], age_range: '3 to 6 years', gender: null, variants: ['Colour: Red, Blue'], key_attributes: [{ name: 'Material', value: 'Plastic' }] };

describe('prompt building', () => {
  const req = buildGalleryRequest({
    model: 'claude-opus-5-5',
    effort: 'medium',
    system: ALT_GALLERY_SYSTEM,
    input: { facts, images: [1, 2].map((n) => ({ imageId: `img-${n}`, position: n, currentAlt: null, image: prepared })), totalImages: 2 },
  });

  it('sends system at top level, effort + JSON schema in output_config, and no temperature or thinking', () => {
    expect(typeof req.system).toBe('string');
    expect(req.system).toContain('Khilona Junction');
    expect(req.system).toContain(ALT_GALLERY_DATA_GUARD);
    expect(req.output_config).toMatchObject({ effort: 'medium', format: { type: 'json_schema' } });
    expect(req).not.toHaveProperty('temperature');
    expect(req).not.toHaveProperty('thinking');
    expect(req.max_tokens).toBeGreaterThanOrEqual(4096);
  });

  it('labels each image before its base64 block and puts the facts last', () => {
    const blocks = req.messages[0]!.content as Array<{ type: string; text?: string; source?: { type: string; media_type: string } }>;
    expect(blocks.map((b) => b.type)).toEqual(['text', 'image', 'text', 'image', 'text']);
    expect(blocks[0]!.text).toBe('Image 1 (image_id: img-1)');
    expect(blocks[1]!.source).toMatchObject({ type: 'base64', media_type: 'image/jpeg' });
    expect(blocks[4]!.text).toContain('"Monster Truck Friction Car"');
  });

  it('uses a schema that structured outputs accepts', () => {
    const s = JSON.stringify(altGalleryJsonSchema());
    expect(s).toContain('"additionalProperties":false');
    expect(s).not.toMatch(/maxLength|minLength|minimum|maximum/);
    const item = (altGalleryJsonSchema() as { properties: { images: { items: { required: string[] } } } }).properties.images.items;
    expect(item.required.sort()).toEqual(['alt_text', 'confidence', 'decorative', 'image_id', 'issues', 'note_for_reviewer', 'view'].sort());
  });

  it('summarises a request without any base64', () => {
    const s = JSON.stringify(summariseRequest(req));
    expect(s).not.toContain('QUJD');
    expect(s).toContain('base64_chars');
  });

  it('reads the text block and ignores thinking blocks', () => {
    const text = JSON.stringify({ images: [] });
    const out = parseGalleryMessage({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '', signature: 's' } as never, { type: 'text', text, citations: null } as never] });
    expect(out).toEqual({ images: [] });
    expect(() => parseGalleryMessage({ stop_reason: 'max_tokens', content: [] })).toThrow(/cut off/);
    expect(() => parseGalleryMessage({ stop_reason: 'refusal', content: [] })).toThrow(/declined/);
  });
});

const entry = (id: string, alt: string, over: Partial<AltGalleryOutput['images'][number]> = {}): AltGalleryOutput['images'][number] => ({
  image_id: id,
  alt_text: alt,
  decorative: false,
  view: 'main',
  confidence: 'high',
  issues: [],
  note_for_reviewer: '',
  ...over,
});

describe('validators', () => {
  const name = 'Monster Truck Friction Car';

  it('accepts a good alt and cleans quotes and the trailing full stop', () => {
    expect(cleanAlt('  "Red monster truck friction car with big black tyres, front view."  ')).toBe('Red monster truck friction car with big black tyres, front view');
    expect(altErrors('Red monster truck friction car with big black tyres, front view', name)).toEqual([]);
  });

  it.each([
    ['Truck', 'too_short'],
    ['x'.repeat(151), 'too_long'],
    ['Monster truck friction car', 'same_as_name'],
    ['Image of a red monster truck with black tyres', 'forbidden_prefix'],
    ['Product image red monster truck with black tyres', 'forbidden_prefix'],
    ['Red monster truck with black tyres 🚗 on white', 'emoji'],
    ['Red monster truck <b>with</b> black tyres on white', 'html'],
    ['Red monster truck, see www.example.com for more', 'url'],
    ['Red monster truck at the best price ₹499 today', 'price_or_offer'],
    ['Red monster truck, buy now with a big discount', 'price_or_offer'],
    ['Monster Truck gallery photo 1 (ab12cd34)', 'stub_pattern'],
    ['RED MONSTER TRUCK WITH BLACK TYRES ON WHITE', 'all_caps'],
    ['Red monster truck with black tyres #toys #rc', 'hashtag'],
  ])('rejects %j as %s', (alt, error) => {
    expect(altErrors(alt, name)).toContain(error);
  });

  it('needs every sent image_id exactly once and rejects unknown ids', () => {
    const c = checkGallery({ images: [entry('img-1', 'Red monster truck friction car with big black tyres, front view'), entry('img-9', 'Something else entirely in this picture'), entry('img-1', 'A second answer for the same picture here')] }, { productName: name, imageIds: ['img-1', 'img-2'] });
    expect(c.ok).toBe(false);
    expect(c.missingIds).toEqual(['img-2']);
    expect(c.unexpectedIds).toEqual(['img-9', 'img-1']);
    expect(c.fixInstructions.join(' ')).toMatch(/img-2: no entry/);
  });

  it('rejects duplicates within the product, case-insensitively and across earlier chunks', () => {
    const c = checkGallery(
      { images: [entry('img-1', 'Red monster truck with black tyres on white'), entry('img-2', 'red  monster truck with BLACK tyres on white')] },
      { productName: name, imageIds: ['img-1', 'img-2'] },
    );
    expect(c.images[1]!.errors).toContain('duplicate');
    const later = checkGallery({ images: [entry('img-13', 'Underside of the truck showing the friction motor')] }, { productName: name, imageIds: ['img-13'], earlierAlts: ['Underside of the truck showing the friction motor'] });
    expect(later.images[0]!.errors).toContain('duplicate');
  });

  it('allows decorative images with empty alt, and flags claims for a person to check', () => {
    const c = checkGallery(
      { images: [entry('img-1', 'Red monster truck in a box printed with Non-toxic and 3+'), entry('img-2', 'anything', { decorative: true })] },
      { productName: name, imageIds: ['img-1', 'img-2'], mainImageId: 'img-1' },
    );
    expect(c.ok).toBe(true);
    expect(c.images[0]!.warnings).toContain('check_claim');
    expect(c.images[1]).toMatchObject({ alt: '', decorative: true, errors: [] });
  });

  it('merges a retry: keeps the good first answers, takes fixed ones, and sends the rest to a person', () => {
    const ids = ['img-1', 'img-2', 'img-3'];
    const first = checkGallery({ images: [entry('img-1', 'Red monster truck with big black tyres, front view'), entry('img-2', 'Truck'), entry('img-3', 'Image of the truck box')] }, { productName: name, imageIds: ids });
    const retry = checkGallery({ images: [entry('img-1', 'Changed text that should be ignored for image one'), entry('img-2', 'Side view of the truck showing the friction wheels'), entry('img-3', 'Photo of the truck box')] }, { productName: name, imageIds: ids });
    const m = mergeRetry(first, retry, ids);
    expect(m.accepted.map((a) => [a.imageId, a.alt])).toEqual([
      ['img-1', 'Red monster truck with big black tyres, front view'],
      ['img-2', 'Side view of the truck showing the friction wheels'],
    ]);
    expect(m.manual).toEqual([expect.objectContaining({ imageId: 'img-3', reason: expect.stringContaining('forbidden_prefix') })]);
  });
});

describe('weak alt detection', () => {
  const name = 'Kitchen Set 36 Pieces';
  it.each([
    [null, 'missing'],
    ['   ', 'missing'],
    ['Kitchen set 36 pieces', 'same_as_name'],
    ['IMG_2045.jpg', 'filename_like'],
    ['WhatsApp Image 2024-03-01 at 10.22.11', 'filename_like'],
    ['3f9a6c1be2d04a7f', 'filename_like'],
    ['kitchen-set-1', 'filename_like'],
    ['Pink set', 'too_short'],
    ['Kitchen Set gallery photo 2 (ab12cd34)', 'stub'],
  ])('%j is weak: %s', (alt, reason) => {
    expect(weakReasons(alt, name, [alt])).toContain(reason);
  });

  it('flags the same alt on two photos and leaves a good one alone', () => {
    const dup = 'Pink toy kitchen set with stove and utensils on white';
    expect(weakReasons(dup, name, [dup, dup])).toContain('duplicate_in_product');
    expect(weakReasons('Pink toy kitchen set with a stove, sink and fridge, front view', name, ['x'])).toEqual([]);
    expect(isFilenameLike('Red car with lights')).toBe(false);
    expect(altStatus([])).toBe('good');
    expect(productAltStatus(['good', 'weak'])).toBe('weak');
    expect(productAltStatus(['weak', 'missing'])).toBe('missing');
  });
});
