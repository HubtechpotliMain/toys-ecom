/** Retry delays: 1s → 2s → 5s, then hold at 5s for further attempts. */
export const RETRY_DELAYS_MS = [1_000, 2_000, 5_000] as const;

export const MAX_AUTO_RETRIES = 3;

export function getRetryDelay(attemptIndex: number): number {
  return RETRY_DELAYS_MS[Math.min(attemptIndex, RETRY_DELAYS_MS.length - 1)] ?? 5_000;
}

export async function settleAll<T extends Record<string, () => Promise<unknown>>>(
  fetchers: T,
): Promise<{ [K in keyof T]: SettledResult<Awaited<ReturnType<T[K]>>> }> {
  const keys = Object.keys(fetchers) as (keyof T)[];
  const results = await Promise.allSettled(keys.map((key) => fetchers[key]!()));

  const settled = {} as { [K in keyof T]: SettledResult<Awaited<ReturnType<T[K]>>> };

  keys.forEach((key, i) => {
    const result = results[i]!;
    if (result.status === 'fulfilled') {
      settled[key] = { ok: true, data: result.value as Awaited<ReturnType<T[typeof key]>>, error: null };
    } else {
      const reason = result.reason;
      settled[key] = {
        ok: false,
        data: null,
        error: reason instanceof Error ? reason.message : String(reason ?? 'Request failed'),
      };
    }
  });

  return settled;
}

export type SettledResult<T> =
  | { ok: true; data: T; error: null }
  | { ok: false; data: null; error: string };
