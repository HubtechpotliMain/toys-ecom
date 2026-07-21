import { describe, expect, it } from 'vitest';
import { ContractEngineService } from '../../src/modules/quality/engines/contract-engine.service';

/**
 * Contract tests — Frontend ↔ Backend ↔ AI/Search/Marketing/Notifications.
 */
const SAMPLE_PAYLOADS: Record<string, Record<string, unknown>> = {
  'web-api-catalog': { id: '1', slug: 'toy', name: 'Toy', hits: [] },
  'web-api-auth': {
    tokens: { accessToken: 'a', refreshToken: 'r' },
    user: { id: 'u1', email: 'a@b.com' },
  },
  'api-search': { hits: [], query: 'lego' },
  'api-ai': { content: 'hello' },
  'api-marketing': { code: 'SAVE10' },
  'api-notifications': { events: ['order.placed'] },
};

describe('API contracts @contract', () => {
  const stored = new Map<string, string>();

  const contracts = Object.entries(SAMPLE_PAYLOADS).map(([slug, sample]) => ({
    slug,
    name: slug,
    consumer: 'test',
    provider: 'test',
    schema: {
      requiredFields: Object.keys(sample).filter((k) => k !== 'hits' && k !== 'events'),
    },
    lastStatus: 'unknown',
    isActive: true,
  }));

  // Fix schemas to match required fields properly
  contracts[0]!.schema.requiredFields = ['id', 'slug', 'name'];
  contracts[1]!.schema.requiredFields = ['tokens', 'user'];
  contracts[2]!.schema.requiredFields = ['hits', 'query'];
  contracts[3]!.schema.requiredFields = ['content'];
  contracts[4]!.schema.requiredFields = ['code'];
  contracts[5]!.schema.requiredFields = [];

  const engine = new ContractEngineService({
    listContracts: async () => contracts,
    updateContractStatus: async (slug: string, status: string) => {
      stored.set(slug, status);
      return [];
    },
  } as never);

  it('validates all registered consumer-provider contracts', async () => {
    const summary = await engine.validateAll(SAMPLE_PAYLOADS);
    expect(summary.total).toBe(6);
    expect(summary.failed).toBe(0);
    expect(summary.passed).toBe(6);
  });

  it('fails when provider payload breaks contract', async () => {
    const result = await engine.validate('web-api-auth', { tokens: {} });
    expect(result.ok).toBe(false);
  });
});
