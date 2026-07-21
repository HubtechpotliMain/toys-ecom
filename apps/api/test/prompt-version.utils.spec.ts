import { describe, expect, it } from 'vitest';
import {
  canTransitionPromptStatus,
  diffPromptVersions,
  extractTemplateVariables,
  missingVariables,
} from '../src/modules/ai/prompts/prompt-version.utils';

describe('prompt version utils', () => {
  it('extracts template variables', () => {
    expect(extractTemplateVariables('Hello {{name}}', 'Slug: {{slug}}')).toEqual(['name', 'slug']);
  });

  it('validates transitions', () => {
    expect(canTransitionPromptStatus('draft', 'testing')).toBe(true);
    expect(canTransitionPromptStatus('draft', 'production')).toBe(false);
    expect(canTransitionPromptStatus('archived', 'production')).toBe(true);
  });

  it('finds missing variables', () => {
    expect(missingVariables(['a', 'b'], { a: 'x' })).toEqual(['b']);
  });

  it('diffs versions', () => {
    const changes = diffPromptVersions(
      { systemPrompt: 'a', userPromptTemplate: 'u1', temperature: '0.4', maxTokens: 100, model: 'm1', provider: 'openai' },
      { systemPrompt: 'b', userPromptTemplate: 'u1', temperature: '0.4', maxTokens: 100, model: 'm1', provider: 'openai' },
    );
    expect(changes).toHaveLength(1);
    expect(changes[0]!.field).toBe('systemPrompt');
  });
});
