import { describe, expect, it } from 'vitest';
import { MAX_BATCH_ITEMS, parseBatchItems, runBatch } from '../src/modules/cx/recommendations-batch';

describe('parseBatchItems', () => {
  it('parses strategy:limit pairs, keyed exactly as sent', () => {
    expect(parseBatchItems('related:8,frequently_bought_together:3')).toEqual([
      { key: 'related:8', strategy: 'related', limit: 8 },
      { key: 'frequently_bought_together:3', strategy: 'frequently_bought_together', limit: 3 },
    ]);
  });

  it('defaults and clamps limits, drops malformed names and duplicates', () => {
    expect(parseBatchItems('trending, trending:8 ,x:5,DROP TABLE:1,same_brand:500,also_bought:0')).toEqual([
      { key: 'trending:8', strategy: 'trending', limit: 8 },
      { key: 'same_brand:24', strategy: 'same_brand', limit: 24 },
      { key: 'also_bought:8', strategy: 'also_bought', limit: 8 },
    ]);
  });

  it('accepts at most eight items and nothing from empty input', () => {
    const many = Array.from({ length: 20 }, (_, i) => `strategy_${String.fromCharCode(97 + i)}:4`).join(',');
    expect(parseBatchItems(many)).toHaveLength(MAX_BATCH_ITEMS);
    expect(parseBatchItems('')).toEqual([]);
    expect(parseBatchItems(undefined)).toEqual([]);
  });
});

describe('runBatch', () => {
  it('isolates failures per item', async () => {
    const items = parseBatchItems('related:8,same_brand:8');
    const out = await runBatch(items, async (i) => {
      if (i.strategy === 'same_brand') throw new Error('boom');
      return { block: i.strategy, products: [] };
    });
    expect(out).toEqual({
      'related:8': { block: 'related', products: [] },
      'same_brand:8': { error: true },
    });
  });
});
