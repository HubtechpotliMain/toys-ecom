import { describe, expect, it } from 'vitest';

import type { BannerItemDto } from '@repo/types';
import { resolveBannerAlt, resolveHref, shouldOpenInNewTab } from './BannerCard';

const makeItem = (overrides: Partial<BannerItemDto> = {}): BannerItemDto => ({
  id: 'banner-1',
  slotId: 'slot-1',
  title: 'Spring Sale',
  subtitle: null,
  description: null,
  badge: null,
  offerTag: null,
  discountLabel: null,
  desktopImageUrl: 'https://example.com/banner.jpg',
  tabletImageUrl: null,
  mobileImageUrl: null,
  desktopAssetId: null,
  tabletAssetId: null,
  mobileAssetId: null,
  button1Text: 'Shop now',
  button1Link: null,
  button2Text: null,
  button2Link: null,
  linkType: 'custom',
  linkTargetId: null,
  linkUrl: null,
  openInNewTab: false,
  textColor: null,
  overlayColor: null,
  overlayOpacity: null,
  textAlign: 'center',
  verticalAlign: 'center',
  ctaStyle: 'primary',
  animation: 'fade',
  sortOrder: 0,
  status: 'active',
  startsAt: null,
  endsAt: null,
  ...overrides,
});

describe('banner alt text', () => {
  it('prefers admin copy and never falls back to the bare word "Banner"', () => {
    expect(resolveBannerAlt(makeItem({ title: ' Diwali Toy Sale ' }))).toBe('Diwali Toy Sale');
    expect(resolveBannerAlt(makeItem({ title: '', subtitle: 'Up to 40% off' }))).toBe('Up to 40% off');
    expect(resolveBannerAlt(makeItem({ title: null, badge: 'New' }))).toBe('New');
    const fallback = resolveBannerAlt(makeItem({ title: '  ', subtitle: null }));
    expect(fallback).toContain('Khilona Junction');
    expect(fallback).not.toBe('Banner');
  });
});

describe('banner navigation', () => {
  it('resolves internal commerce destinations to same-tab app routes', () => {
    expect(resolveHref(makeItem({ linkType: 'product', linkTargetId: 'prod-123' }))).toBe(
      '/products/prod-123',
    );
    expect(resolveHref(makeItem({ linkType: 'category', linkTargetId: 'cat-456' }))).toBe(
      '/categories/cat-456',
    );
    expect(resolveHref(makeItem({ linkType: 'collection', linkTargetId: 'col-789' }))).toBe(
      '/collections/col-789',
    );
    expect(resolveHref(makeItem({ linkType: 'custom', linkUrl: '/toys/specials' }))).toBe(
      '/toys/specials',
    );
  });

  it('keeps internal destinations in the same tab and external links in a new tab', () => {
    expect(
      shouldOpenInNewTab(makeItem({ linkType: 'product', linkTargetId: 'prod-123', openInNewTab: true })),
    ).toBe(false);
    expect(
      shouldOpenInNewTab(makeItem({ linkType: 'category', linkTargetId: 'cat-456', openInNewTab: true })),
    ).toBe(false);
    expect(
      shouldOpenInNewTab(makeItem({ linkType: 'collection', linkTargetId: 'col-789', openInNewTab: true })),
    ).toBe(false);
    expect(shouldOpenInNewTab(makeItem({ linkType: 'custom', linkUrl: '/toys/specials' }))).toBe(false);
    expect(shouldOpenInNewTab(makeItem({ linkType: 'custom', linkUrl: 'https://example.com' }))).toBe(true);
    expect(shouldOpenInNewTab(makeItem({ linkType: 'external', linkUrl: 'https://example.com' }))).toBe(
      true,
    );
  });
});
