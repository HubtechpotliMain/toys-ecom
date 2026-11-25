import { afterEach, describe, expect, it, vi } from 'vitest';

const R2 = 'https://pub-464047ea22fc4a1fa55c05f30301a867.r2.dev';
const MEDIA = 'https://media.khilonajunction.com';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

function stubApi(body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })),
  );
}

describe('media host rewrite in apiFetch', () => {
  it('points every r2.dev image in an API response at the media origin', async () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_ORIGIN', `${MEDIA}/`);
    stubApi({
      success: true,
      data: {
        brands: [{ name: 'Lego', logoUrl: `${R2}/uploads/lego.png` }],
        product: { thumbnailUrl: `${R2}/uploads/a.webp`, thumbnail: { small: `${R2}/variants/x/small-1.jpeg` } },
        blog: { body: `<img src="${R2}/uploads/post.jpg">` },
        external: 'https://example.com/r2.dev/not-ours.png',
      },
    });
    const { apiFetch } = await import('../api-client');
    const res = await apiFetch<Record<string, never>>('/anything');
    const text = JSON.stringify(res.data);
    expect(text).not.toContain('r2.dev/uploads');
    expect(text).not.toContain('r2.dev/variants');
    expect(text).toContain(`${MEDIA}/uploads/lego.png`);
    expect(text).toContain(`${MEDIA}/variants/x/small-1.jpeg`);
    expect(text).toContain(`<img src=\\"${MEDIA}/uploads/post.jpg\\">`);
    expect(text).toContain('https://example.com/r2.dev/not-ours.png');
  });

  it('changes nothing when the media origin is not configured', async () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_ORIGIN', '');
    stubApi({ success: true, data: { logoUrl: `${R2}/uploads/lego.png` } });
    const { apiFetch } = await import('../api-client');
    const res = await apiFetch<{ logoUrl: string }>('/brands/lego');
    expect(res.data!.logoUrl).toBe(`${R2}/uploads/lego.png`);
  });

  it('still reports a non-JSON body as an invalid API response', async () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_ORIGIN', MEDIA);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>502</html>', { status: 502 })));
    const { apiFetch } = await import('../api-client');
    await expect(apiFetch('/x')).rejects.toMatchObject({ message: 'Invalid API response', status: 502 });
  });
});
