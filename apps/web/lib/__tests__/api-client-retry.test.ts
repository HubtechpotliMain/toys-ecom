import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * A product page that is not yet cached renders from one API read. One 429 or
 * 503 on that read used to send the shopper to "Something went wrong"; a
 * server-side read now retries transient failures inside a time budget.
 */

const ok = (data: unknown = { ok: 1 }) =>
  new Response(JSON.stringify({ success: true, data }), { status: 200 });
const fail = (status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ success: false, error: { message: `status ${status}` } }), { status, headers });

function stubFetchSequence(steps: Array<Response | Error>) {
  const calls: Headers[] = [];
  const fn = vi.fn(async (_url: string, init: RequestInit) => {
    calls.push(new Headers(init.headers));
    const step = steps[Math.min(calls.length - 1, steps.length - 1)];
    if (!step) throw new Error('no response scripted');
    if (step instanceof Error) throw step;
    return step.clone();
  });
  vi.stubGlobal('fetch', fn);
  return { fn, calls };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function run<T>(p: Promise<T>) {
  // Let every backoff elapse without waiting for real time.
  const settled = p.then(
    (v) => ({ v }),
    (e: unknown) => ({ e }),
  );
  await vi.advanceTimersByTimeAsync(20_000);
  return settled;
}

describe('apiFetch server read retry', () => {
  it('retries a 429 and returns the next good response', async () => {
    vi.useFakeTimers();
    const { fn, calls } = stubFetchSequence([fail(429, { 'retry-after': '1' }), ok()]);
    const { apiFetch } = await import('../api-client');
    const r = await run(apiFetch('/products/a-toy'));
    expect(r).toEqual({ v: expect.objectContaining({ data: { ok: 1 } }) });
    expect(fn).toHaveBeenCalledTimes(2);
    // The retry must be a distinct request, or render de-duplication would
    // replay the failed one.
    expect(calls[0]?.has('X-Retry-Attempt')).toBe(false);
    expect(calls[1]?.get('X-Retry-Attempt')).toBe('1');
  });

  it('retries 502/503 and a network error up to three attempts', async () => {
    vi.useFakeTimers();
    const { fn } = stubFetchSequence([fail(503), new TypeError('fetch failed'), ok()]);
    const { apiFetch } = await import('../api-client');
    const r = await run(apiFetch('/products/a-toy'));
    expect(r).toEqual({ v: expect.objectContaining({ data: { ok: 1 } }) });
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('gives up after three attempts with the last error', async () => {
    vi.useFakeTimers();
    const { fn } = stubFetchSequence([fail(502), fail(503), fail(503)]);
    const { apiFetch, ApiClientError } = await import('../api-client');
    const r = (await run(apiFetch('/products/a-toy'))) as { e: unknown };
    expect(r.e).toBeInstanceOf(ApiClientError);
    expect(r.e).toMatchObject({ status: 503 });
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('never retries a real answer such as a 404', async () => {
    vi.useFakeTimers();
    const { fn } = stubFetchSequence([fail(404), ok()]);
    const { apiFetch } = await import('../api-client');
    const r = (await run(apiFetch('/products/gone'))) as { e: unknown };
    expect(r.e).toMatchObject({ status: 404 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('never repeats a write', async () => {
    vi.useFakeTimers();
    const { fn } = stubFetchSequence([fail(503), ok()]);
    const { apiFetch } = await import('../api-client');
    const r = (await run(apiFetch('/orders', { method: 'POST', body: {} }))) as { e: unknown };
    expect(r.e).toMatchObject({ status: 503 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('leaves browser calls to their own retry UI', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { location: { origin: 'https://www.khilonajunction.com' } });
    const { fn } = stubFetchSequence([fail(503), ok()]);
    const { apiFetch } = await import('../api-client');
    const r = (await run(apiFetch('/products/a-toy'))) as { e: unknown };
    expect(r.e).toMatchObject({ status: 503 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('does not start a retry it has no time to finish', async () => {
    vi.useFakeTimers();
    const { serverReadWithRetry, ApiClientError } = await import('../api-client');
    let attempts = 0;
    const p = serverReadWithRetry(async () => {
      attempts += 1;
      await new Promise((r) => setTimeout(r, 1_000));
      throw new ApiClientError('busy', 503);
    }, 3_000);
    const r = (await run(p)) as { e: unknown };
    expect(r.e).toMatchObject({ status: 503 });
    expect(attempts).toBe(1);
  });
});
