import { BadRequestException } from '@nestjs/common';
import type { AiImagePart } from '../gateway/gateway.types';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 4 * 1024 * 1024;
const TIMEOUT_MS = 10_000;

export function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase();
  return (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.internal') ||
    /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h) ||
    h === '[::1]'
  );
}

/**
 * Download a product image so a vision model can inspect it. Used only from
 * admin/background AI jobs — never on storefront requests. HTTPS only, no
 * private hosts, size- and time-bounded.
 */
export async function fetchImageForVision(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<AiImagePart> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new BadRequestException('Image URL is not valid');
  }
  if (parsed.protocol !== 'https:' || isPrivateHost(parsed.hostname)) {
    throw new BadRequestException('Image URL must be a public https URL');
  }

  const res = await fetchImpl(parsed.toString(), {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: 'error',
  });
  if (!res.ok) throw new BadRequestException(`Image download failed (${res.status})`);

  const mimeType = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (!ALLOWED_MIME.has(mimeType)) {
    throw new BadRequestException(`Unsupported image type: ${mimeType || 'unknown'}`);
  }
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > MAX_BYTES) throw new BadRequestException('Image is too large for AI analysis');

  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new BadRequestException('Image is too large for AI analysis');
  return { mimeType, data: buf.toString('base64') };
}
