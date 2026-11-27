import { describe, expect, it } from 'vitest';
import { flagUpsertBody, toFeatureFlags } from './feature-flags';

describe('feature flags page contract', () => {
  it('reads isEnabled from the API rows', () => {
    expect(
      toFeatureFlags([
        { key: 'manual_shipping.enabled', name: 'Manual shipping', isEnabled: true, description: null },
        { key: 'cod_enabled', name: '', isEnabled: false },
        { nope: 1 },
      ]),
    ).toEqual([
      { key: 'manual_shipping.enabled', name: 'Manual shipping', enabled: true, description: null },
      { key: 'cod_enabled', name: 'cod_enabled', enabled: false, description: null },
    ]);
    expect(toFeatureFlags({ a: true })).toEqual([{ key: 'a', name: 'a', enabled: true, description: null }]);
    expect(toFeatureFlags(null)).toEqual([]);
  });

  it('sends key, a name and isEnabled (what the feature_flags table needs)', () => {
    expect(flagUpsertBody({ key: ' manual_shipping.enabled ' }, true)).toEqual({ key: 'manual_shipping.enabled', name: 'manual_shipping.enabled', isEnabled: true });
    expect(flagUpsertBody({ key: 'x', name: 'X flag', description: 'd' }, false)).toEqual({ key: 'x', name: 'X flag', description: 'd', isEnabled: false });
  });
});
