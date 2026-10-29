import { describe, expect, it } from 'vitest';
import { buildGeminiGenerateParams } from '../src/modules/ai/providers/gemini.mapper';
import { fetchImageForVision } from '../src/modules/ai/services/image-fetch';

describe('vision input', () => {
  it('attaches images to the last user message for Gemini', () => {
    const params = buildGeminiGenerateParams(
      {
        messages: [{ role: 'user', content: 'Describe' }],
        images: [{ mimeType: 'image/png', data: 'QUJD' }],
      },
      'gemini-3.5-flash',
    );
    const parts = params.contents[0]!.parts;
    expect(parts).toHaveLength(2);
    expect(parts[1]).toEqual({ inlineData: { mimeType: 'image/png', data: 'QUJD' } });
  });
});

describe('fetchImageForVision', () => {
  const ok = (type: string, body = 'abc', extra: Record<string, string> = {}) =>
    (async () =>
      new Response(body, { status: 200, headers: { 'content-type': type, ...extra } })) as unknown as typeof fetch;

  it('rejects non-https and private hosts', async () => {
    await expect(fetchImageForVision('http://cdn.example.com/a.jpg', ok('image/jpeg'))).rejects.toThrow();
    await expect(fetchImageForVision('https://127.0.0.1/a.jpg', ok('image/jpeg'))).rejects.toThrow();
    await expect(fetchImageForVision('https://localhost/a.jpg', ok('image/jpeg'))).rejects.toThrow();
  });

  it('rejects non-image content and oversize images', async () => {
    await expect(fetchImageForVision('https://cdn.example.com/a', ok('text/html'))).rejects.toThrow(
      /Unsupported/,
    );
    await expect(
      fetchImageForVision(
        'https://cdn.example.com/a.jpg',
        ok('image/jpeg', 'x', { 'content-length': String(10 * 1024 * 1024) }),
      ),
    ).rejects.toThrow(/too large/);
  });

  it('returns base64 for a valid image', async () => {
    const img = await fetchImageForVision('https://cdn.example.com/a.jpg', ok('image/jpeg', 'ABC'));
    expect(img).toEqual({ mimeType: 'image/jpeg', data: Buffer.from('ABC').toString('base64') });
  });
});
