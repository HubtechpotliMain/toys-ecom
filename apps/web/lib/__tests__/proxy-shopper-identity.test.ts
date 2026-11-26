import { describe, expect, it } from 'vitest';
import { applyShopperIdentity } from '../proxy-shopper-identity';

const KEY = 'k'.repeat(48);

describe('applyShopperIdentity', () => {
  it('names the shopper address from CF-Connecting-IP when the key is set', () => {
    const out = new Headers();
    applyShopperIdentity(out, new Headers({ 'cf-connecting-ip': '49.36.10.20' }), KEY);
    expect(out.get('X-Storefront-Render-Key')).toBe(KEY);
    expect(out.get('X-Storefront-Client-IP')).toBe('49.36.10.20');
  });

  it('drops x-storefront-* headers a browser sent, with or without the key', () => {
    const forged = { 'x-storefront-render-key': 'guess', 'x-storefront-client-ip': '1.2.3.4', accept: 'application/json' };
    const withoutKey = new Headers(forged);
    applyShopperIdentity(withoutKey, new Headers({ 'cf-connecting-ip': '49.36.10.20' }), undefined);
    expect(withoutKey.has('x-storefront-render-key')).toBe(false);
    expect(withoutKey.has('x-storefront-client-ip')).toBe(false);
    expect(withoutKey.get('accept')).toBe('application/json');

    const withKey = new Headers(forged);
    applyShopperIdentity(withKey, new Headers({ 'cf-connecting-ip': '49.36.10.20' }), KEY);
    expect(withKey.get('x-storefront-render-key')).toBe(KEY);
    expect(withKey.get('x-storefront-client-ip')).toBe('49.36.10.20');
  });

  it('sends nothing when Cloudflare gave no client address', () => {
    const out = new Headers();
    applyShopperIdentity(out, new Headers(), KEY);
    expect(out.has('X-Storefront-Render-Key')).toBe(false);
    expect(out.has('X-Storefront-Client-IP')).toBe(false);
  });
});
