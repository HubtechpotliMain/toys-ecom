import { describe, expect, it } from 'vitest';
import * as schema from '../src/schema';

describe('schema relations', () => {
  it('exports core catalog tables', () => {
    expect(schema.products).toBeDefined();
    expect(schema.productVariants).toBeDefined();
    expect(schema.productImages).toBeDefined();
  });

  it('exports order extension tables', () => {
    expect(schema.orderStatusHistory).toBeDefined();
    expect(schema.refunds).toBeDefined();
    expect(schema.returns).toBeDefined();
  });

  it('exports enterprise modules', () => {
    expect(schema.aiGeneratedContent).toBeDefined();
    expect(schema.eventTracking).toBeDefined();
    expect(schema.emailQueue).toBeDefined();
    expect(schema.backgroundJobs).toBeDefined();
  });
});
