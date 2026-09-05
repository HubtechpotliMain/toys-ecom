import * as SecureStore from 'expo-secure-store';
import { tokenStore } from '../token-store';
import { guestId } from '../guest-id';

describe('token store (SecureStore only)', () => {
  it('round-trips a session and clears it completely', async () => {
    await tokenStore.save({ accessToken: 'a', refreshToken: 'r', expiresInSeconds: 900, user: { id: 'u', email: 'e@x', firstName: 'F', lastName: 'L', role: 'customer' } });
    const loaded = await tokenStore.load();
    expect(loaded?.refreshToken).toBe('r');
    expect(loaded?.accessToken).toBe('a');
    expect(loaded?.user?.id).toBe('u');
    expect(loaded?.accessExpiresAt).toBeGreaterThan(Date.now());
    await tokenStore.clear();
    expect(await tokenStore.load()).toBeNull();
  });

  it('writes the refresh token before the access token and uses device-only keychain accessibility', async () => {
    const setSpy = SecureStore.setItemAsync as jest.Mock;
    setSpy.mockClear();
    await tokenStore.save({ accessToken: 'a', refreshToken: 'r', expiresInSeconds: 900 });
    expect(setSpy.mock.calls[0]![0]).toBe('kj.session.refresh');
    expect(setSpy.mock.calls[1]![0]).toBe('kj.session.access');
    for (const call of setSpy.mock.calls) expect(call[2]).toEqual({ keychainAccessible: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY' });
  });

  it('treats a corrupt user snapshot as no user, not as a crash', async () => {
    await SecureStore.setItemAsync('kj.session.refresh', 'r');
    await SecureStore.setItemAsync('kj.session.user', '{not json');
    const loaded = await tokenStore.load();
    expect(loaded?.refreshToken).toBe('r');
    expect(loaded?.user).toBeNull();
  });
});

describe('guest id', () => {
  it('mints a guest_<uuid> once, persists it, and rotates on demand', async () => {
    const first = await guestId.get();
    expect(first).toMatch(/^guest_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await guestId.get()).toBe(first);
    const rotated = await guestId.rotate();
    expect(rotated).not.toBe(first);
    expect(guestId.peek()).toBe(rotated);
  });
});
