import { describe, expect, it } from 'vitest';
import { FLAGS_OFF, fnv1a, isFlagOn, readFlagValues, rolloutBucket } from '../flags';

describe('rollout flags on the storefront', () => {
  it('puts a visitor in the same bucket as the API does', () => {
    // The same four values are pinned in apps/api/test/search-hindi.spec.ts.
    expect(fnv1a('a')).toBe(0xe40c292c);
    expect(rolloutBucket('PLP_CONTINUOUS_SCROLL', 'guest_abc')).toBe(37);
    expect(rolloutBucket('HOME_FEED_ENABLED', 'guest_abc')).toBe(9);
    expect(rolloutBucket('SEARCH_HINGLISH_V2', 'guest_0f8fad5b-d9cb-469f-a165-70867728950e')).toBe(85);
    expect(rolloutBucket('PLP_CONTINUOUS_SCROLL', 'guest_0f8fad5b-d9cb-469f-a165-70867728950e')).toBe(32);
  });

  it('is on, off, or on for a stable share of visitors', () => {
    expect(isFlagOn('on', 'X', null)).toBe(true);
    expect(isFlagOn('off', 'X', 'guest_abc')).toBe(false);
    // guest_abc is bucket 37 for this flag.
    expect(isFlagOn(37, 'PLP_CONTINUOUS_SCROLL', 'guest_abc')).toBe(false);
    expect(isFlagOn(38, 'PLP_CONTINUOUS_SCROLL', 'guest_abc')).toBe(true);
    // A visitor with no id is the last to get a feature.
    expect(isFlagOn(99, 'PLP_CONTINUOUS_SCROLL', undefined)).toBe(false);
  });

  it('reads the values the API sends', () => {
    expect(readFlagValues({ flags: { PLP_CONTINUOUS_SCROLL: 'on', HOME_FEED_ENABLED: 25 } })).toEqual({ PLP_CONTINUOUS_SCROLL: 'on', HOME_FEED_ENABLED: 25 });
    expect(readFlagValues({ flags: { PLP_CONTINUOUS_SCROLL: 100, HOME_FEED_ENABLED: 0 } })).toEqual({ PLP_CONTINUOUS_SCROLL: 'on', HOME_FEED_ENABLED: 'off' });
  });

  it('treats anything unreadable as off', () => {
    for (const bad of [null, undefined, 'on', {}, { flags: null }, { flags: 'on' }, { flags: { PLP_CONTINUOUS_SCROLL: 'yes', HOME_FEED_ENABLED: '50' } }, { flags: { PLP_CONTINUOUS_SCROLL: 12.5, HOME_FEED_ENABLED: -3 } }]) {
      expect(readFlagValues(bad), JSON.stringify(bad)).toEqual(FLAGS_OFF);
    }
    // An old API that sends no flags at all: everything stays off.
    expect(readFlagValues({ free_shipping_threshold: '499' })).toEqual(FLAGS_OFF);
  });
});
