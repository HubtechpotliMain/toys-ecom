import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { pushNotifications } from '../push';
import { api } from '@/core/api/client';
import { kv } from '@/core/storage/mmkv';

const calls: { url: string; method: string; body: unknown }[] = [];

function ok(data: unknown) {
  return new Response(JSON.stringify({ success: true, data, error: null }), { status: 200, headers: { 'content-type': 'application/json' } });
}

beforeEach(async () => {
  calls.length = 0;
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined });
    return ok({ id: 'd1' });
  }) as unknown as typeof fetch;
  (Constants.expoConfig!.extra as Record<string, unknown>)['eas'] = { projectId: 'proj-1' };
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
  await api.clearSession();
});

async function signIn() {
  await api.setSession({ accessToken: 'a', refreshToken: 'r', expiresIn: 900, user: { id: 'u1', email: 'u@x.com', firstName: 'U', lastName: null, role: 'customer' } as never });
}

describe('push registration', () => {
  it('never registers a device for a guest', async () => {
    await pushNotifications.syncRegistration();
    expect(calls).toHaveLength(0);
  });

  it('registers once with device metadata and skips the repeat within a day', async () => {
    await signIn();
    await pushNotifications.syncRegistration();
    await pushNotifications.syncRegistration();
    const regs = calls.filter((c) => c.url.endsWith('/notifications/devices') && c.method === 'POST');
    expect(regs).toHaveLength(1);
    const body = regs[0]!.body as Record<string, unknown>;
    expect(body['expoPushToken']).toBe('ExponentPushToken[testtesttesttest]');
    expect(['ios', 'android']).toContain(body['platform']);
    expect(body['deviceId']).toBeTruthy();
    expect(body['appVersion']).toMatch(/^1\.0\.0\+/);
    expect(kv.getString('kj.push.token')).toBe('ExponentPushToken[testtesttesttest]');
  });

  it('re-registers when Expo rotates the token or when forced', async () => {
    await signIn();
    await pushNotifications.syncRegistration();
    (Notifications.getExpoPushTokenAsync as jest.Mock).mockResolvedValueOnce({ data: 'ExponentPushToken[rotatedrotatedrot]' });
    await pushNotifications.syncRegistration();
    await pushNotifications.syncRegistration({ force: true });
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(3);
  });

  it('does nothing without permission or without an EAS project id (no crash, no request)', async () => {
    await signIn();
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'denied' });
    await pushNotifications.syncRegistration();
    expect(calls).toHaveLength(0);
    delete (Constants.expoConfig!.extra as Record<string, unknown>)['eas'];
    await pushNotifications.syncRegistration();
    expect(calls).toHaveLength(0);
  });

  it('unregister revokes the stored token while still authenticated and forgets it locally', async () => {
    await signIn();
    await pushNotifications.syncRegistration();
    await pushNotifications.unregister();
    const del = calls.find((c) => c.method === 'DELETE');
    expect(del?.url).toMatch(/\/notifications\/devices\/ExponentPushToken%5Btesttesttesttest%5D$/);
    expect(kv.getString('kj.push.token')).toBeUndefined();
    // A second unregister has nothing to do.
    calls.length = 0;
    await pushNotifications.unregister();
    expect(calls).toHaveLength(0);
  });

  it('extracts only a string url from a notification tap payload', () => {
    const make = (data: unknown) => ({ notification: { request: { content: { data } } } }) as never;
    expect(pushNotifications.urlFromResponse(make({ url: 'https://www.khilonajunction.com/account/orders/abc' }))).toBe('https://www.khilonajunction.com/account/orders/abc');
    expect(pushNotifications.urlFromResponse(make({ url: 42 }))).toBeNull();
    expect(pushNotifications.urlFromResponse(make({}))).toBeNull();
    expect(pushNotifications.urlFromResponse(null)).toBeNull();
  });
});
