import { api } from '@/core/api/client';
import { guestId } from '@/core/auth/guest-id';
import { tokenStore } from '@/core/auth/token-store';
import { useAuthStore } from '../store';

const session = {
  user: { id: 'u1', email: 'p@example.com', firstName: 'Priya', lastName: 'S', role: 'customer' },
  tokens: { accessToken: 'acc', refreshToken: 'ref', expiresIn: 900 },
  refreshTtlMs: 180 * 86400000,
  transport: 'bearer' as const,
};

const calls: { url: string; method: string; body: unknown; headers: Record<string, string> }[] = [];

beforeEach(async () => {
  calls.length = 0;
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body as string) : undefined, headers: init.headers as Record<string, string> });
    return new Response(JSON.stringify({ success: true, data: [], error: null }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  await api.clearSession();
  await guestId.rotate();
  useAuthStore.setState({ status: 'guest', user: null, pendingRedirect: null });
});

describe('auth store — guest to user transition', () => {
  it('stores tokens, merges the guest cart and wishlist with the OLD guest id, then rotates it', async () => {
    const before = await guestId.get();
    await useAuthStore.getState().completeSignIn(session, 'otp');
    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAuthStore.getState().user?.id).toBe('u1');
    expect((await tokenStore.load())?.refreshToken).toBe('ref');
    const cartMerge = calls.find((c) => c.url.endsWith('/cart/merge'));
    const wishMerge = calls.find((c) => c.url.endsWith('/wishlist/merge'));
    expect(cartMerge?.body).toEqual({ guestId: before });
    expect(wishMerge?.body).toEqual({ guestId: before });
    expect(cartMerge?.headers['Authorization']).toBe('Bearer acc');
    expect(await guestId.get()).not.toBe(before);
  });

  it('signOut revokes this session server-side, clears storage and rotates the guest id', async () => {
    await useAuthStore.getState().completeSignIn(session, 'otp');
    const guestBefore = await guestId.get();
    calls.length = 0;
    await useAuthStore.getState().signOut();
    const logout = calls.find((c) => c.url.endsWith('/auth/logout'));
    expect(logout?.body).toEqual({ refreshToken: 'ref' });
    expect(logout?.headers['Authorization']).toBe('Bearer acc');
    expect(useAuthStore.getState().status).toBe('guest');
    expect(await tokenStore.load()).toBeNull();
    expect(await guestId.get()).not.toBe(guestBefore);
  });

  it('signOut still clears local state when the server is unreachable', async () => {
    await useAuthStore.getState().completeSignIn(session, 'otp');
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    await useAuthStore.getState().signOut();
    expect(useAuthStore.getState().status).toBe('guest');
    expect(api.isAuthenticated).toBe(false);
  });

  it('restore() rebuilds the signed-in state from SecureStore without a network call', async () => {
    await tokenStore.save({ accessToken: 'a', refreshToken: 'r', expiresInSeconds: 900, user: session.user });
    calls.length = 0;
    await useAuthStore.getState().restore();
    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAuthStore.getState().user?.email).toBe('p@example.com');
    // The background refresh is fire-and-forget; the restore itself did not await any request.
    expect(calls.filter((c) => !c.url.endsWith('/auth/refresh') && !c.url.endsWith('/users/me')).length).toBe(0);
  });
});
