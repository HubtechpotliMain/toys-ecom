import sharp from 'sharp';
import { isPrivateHost } from './image-fetch';

/**
 * Turns a catalogue image into what a vision model should see: a JPEG whose
 * long edge is at most 1024 px. At that size Claude spends roughly
 * ceil(w/28) × ceil(h/28) ≈ 1,300 tokens per photo, which is plenty of detail
 * for alt text, and a 37 MB PNG original can no longer fail the request.
 *
 * The URL always comes from our own database (callers resolve it from an
 * image id); nothing a browser sends is ever fetched. The download keeps the
 * rules of image-fetch.ts: https only, no private hosts, bounded size and
 * time. Redirects are followed only to the same host or our media/CDN hosts.
 */
export const PREPARE_MAX_EDGE = 1024;
export const PREPARE_MIN_EDGE = 200;
const DOWNLOAD_MAX_BYTES = 15 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 20_000;
const MAX_REDIRECTS = 3;
/** Refuse decoding bombs: 100 megapixels is far above any real product photo. */
const MAX_INPUT_PIXELS = 100_000_000;

export type PrepareFailure = 'not_found' | 'too_small' | 'unsupported' | 'download_failed' | 'timeout';

export class ImagePrepareError extends Error {
  constructor(
    readonly code: PrepareFailure,
    message: string,
  ) {
    super(message);
    this.name = 'ImagePrepareError';
  }
}

export interface PreparedImage {
  mimeType: 'image/jpeg';
  /** base64, no newlines */
  data: string;
  width: number;
  height: number;
  sourceUrl: string;
  bytes: number;
}

export interface ImageCandidate {
  /** The original upload. */
  url: string;
  /** DAM renditions keyed by variant type (large/webp are 1280 px). */
  variants?: Partial<Record<string, string | null | undefined>>;
}

/**
 * The URL to download: the 1280 px rendition when it exists (smaller, already
 * rotated), else the original. AVIF is never chosen; it is converted anyway,
 * but the WebP/JPEG renditions decode faster and more reliably.
 */
export function pickSourceUrl(c: ImageCandidate): string {
  const v = c.variants ?? {};
  return v.large || v.webp || v.medium || c.url;
}

function hostOf(url: string | null | undefined): string | null {
  try {
    return url ? new URL(url).hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

/** Hosts a redirect may lead to: the original host, our R2 public host, and our own domain. */
export function redirectAllowed(fromUrl: string, toUrl: string, extraHosts: string[] = []): boolean {
  const to = hostOf(toUrl);
  if (!to) return false;
  if (new URL(toUrl).protocol !== 'https:' || isPrivateHost(to)) return false;
  if (to === hostOf(fromUrl)) return true;
  if (extraHosts.map((h) => h.toLowerCase()).includes(to)) return true;
  return to === 'khilonajunction.com' || to.endsWith('.khilonajunction.com') || to.endsWith('.r2.dev');
}

async function readCapped(res: Response): Promise<Buffer> {
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > DOWNLOAD_MAX_BYTES) throw new ImagePrepareError('unsupported', 'Image is larger than 15 MB');
  if (!res.body) return Buffer.from(await res.arrayBuffer());
  const reader = res.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > DOWNLOAD_MAX_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new ImagePrepareError('unsupported', 'Image is larger than 15 MB');
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

export async function downloadImage(
  url: string,
  opts: { fetchImpl?: typeof fetch; extraHosts?: string[] } = {},
): Promise<Buffer> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let parsed: URL;
    try {
      parsed = new URL(current);
    } catch {
      throw new ImagePrepareError('not_found', 'Image URL is not valid');
    }
    if (parsed.protocol !== 'https:' || isPrivateHost(parsed.hostname)) {
      throw new ImagePrepareError('unsupported', 'Image URL must be a public https URL');
    }
    let res: Response;
    try {
      res = await fetchImpl(parsed.toString(), { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS), redirect: 'manual' });
    } catch (err) {
      const name = (err as { name?: string })?.name;
      if (name === 'TimeoutError' || name === 'AbortError') throw new ImagePrepareError('timeout', 'Image download timed out');
      throw new ImagePrepareError('download_failed', `Image download failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      const next = location ? new URL(location, parsed).toString() : null;
      if (!next || !redirectAllowed(current, next, opts.extraHosts)) {
        throw new ImagePrepareError('download_failed', 'Image redirected to a host that is not allowed');
      }
      current = next;
      continue;
    }
    if (res.status === 404 || res.status === 410) throw new ImagePrepareError('not_found', `Image not found (${res.status})`);
    if (!res.ok) throw new ImagePrepareError('download_failed', `Image download failed (${res.status})`);
    return readCapped(res);
  }
  throw new ImagePrepareError('download_failed', 'Too many redirects');
}

/** Rotate by EXIF, fit inside 1024 px (never enlarge), flatten on white, JPEG q85. */
export async function prepareImageBuffer(input: Buffer, sourceUrl: string): Promise<PreparedImage> {
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' }).metadata();
  } catch {
    throw new ImagePrepareError('unsupported', 'File is not an image this server can read');
  }
  const rotated = (meta.orientation ?? 1) >= 5;
  const w = (rotated ? meta.height : meta.width) ?? 0;
  const h = (rotated ? meta.width : meta.height) ?? 0;
  if (!w || !h) throw new ImagePrepareError('unsupported', 'Image has no readable size');
  if (Math.max(w, h) < PREPARE_MIN_EDGE) throw new ImagePrepareError('too_small', `Image is only ${w}×${h} px`);

  const { data, info } = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' })
    .rotate()
    .resize({ width: PREPARE_MAX_EDGE, height: PREPARE_MAX_EDGE, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return { mimeType: 'image/jpeg', data: data.toString('base64'), width: info.width, height: info.height, sourceUrl, bytes: data.length };
}

/**
 * Per-job memory cache, so a retry (or an asset shared by two products in the
 * same job) is downloaded once. Never written to disk.
 */
export class PreparedImageCache {
  private readonly map = new Map<string, Promise<PreparedImage>>();

  constructor(private readonly opts: { fetchImpl?: typeof fetch; extraHosts?: string[] } = {}) {}

  get(candidate: ImageCandidate): Promise<PreparedImage> {
    const url = pickSourceUrl(candidate);
    let hit = this.map.get(url);
    if (!hit) {
      hit = this.load(candidate, url);
      // Failures are not cached: the next job (or a manual retry) tries again.
      hit.catch(() => this.map.delete(url));
      this.map.set(url, hit);
    }
    return hit;
  }

  private async load(candidate: ImageCandidate, url: string): Promise<PreparedImage> {
    try {
      return await prepareImageBuffer(await downloadImage(url, this.opts), url);
    } catch (err) {
      // A missing rendition should not hide a good original.
      if (url !== candidate.url && err instanceof ImagePrepareError && err.code !== 'too_small') {
        return prepareImageBuffer(await downloadImage(candidate.url, this.opts), candidate.url);
      }
      throw err;
    }
  }

  get size() {
    return this.map.size;
  }
}
