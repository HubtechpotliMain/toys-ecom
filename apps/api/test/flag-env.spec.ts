import { describe, expect, it } from 'vitest';
import { parseFlagValue } from '../src/common/utils/feature-flags';
import { envSchema } from '../src/config/env.schema';

const FLAGS = ['SEARCH_HINGLISH_V2', 'SEARCH_LLM_REWRITE', 'SEARCH_HYBRID', 'PLP_CONTINUOUS_SCROLL', 'HOME_FEED_ENABLED'] as const;

describe('a mistyped rollout flag', () => {
  it('never stops the API from starting: the environment is accepted whatever the flag says', () => {
    for (const value of ['5.5', '-1', '101', '050', '50%', 'yes', 'enable', '  ', 'ON', ' 50 ']) {
      const issues = envSchema.safeParse(Object.fromEntries(FLAGS.map((f) => [f, value])));
      const flagIssues = issues.success ? [] : issues.error.issues.filter((i) => FLAGS.includes(i.path[0] as (typeof FLAGS)[number]));
      expect(flagIssues, value).toEqual([]);
    }
  });

  it('means OFF, the safe position, unless it is exactly on, true or a whole percentage', () => {
    for (const value of ['5.5', '-1', '101', '050x', '50%', 'yes', 'enable']) expect(parseFlagValue(value, 'on'), value).toBe('off');
    expect(parseFlagValue('ON', 'off')).toBe('on');
    expect(parseFlagValue('true', 'off')).toBe('on');
    expect(parseFlagValue(' 50 ', 'off')).toBe(50);
    expect(parseFlagValue('100', 'off')).toBe('on');
    expect(parseFlagValue('0', 'on')).toBe('off');
  });
});
