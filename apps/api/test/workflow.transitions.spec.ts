import { describe, it, expect } from 'vitest';
import { bulkOperationTypes, productStatusValues } from '@repo/types';
import { WORKFLOW_TRANSITIONS } from '../src/modules/plm/governance/governance.types';

describe('workflow transitions', () => {
  it('allows draft to pending approval', () => {
    expect(WORKFLOW_TRANSITIONS.draft).toContain('pending_approval');
  });

  it('allows pending approval to approved or changes requested', () => {
    expect(WORKFLOW_TRANSITIONS.pending_approval).toContain('approved');
    expect(WORKFLOW_TRANSITIONS.pending_approval).toContain('changes_requested');
  });

  it('includes governance product statuses', () => {
    expect(productStatusValues).toContain('changes_requested');
    expect(productStatusValues).toContain('scheduled');
  });
});

describe('bulk operations', () => {
  it('includes core governance operations', () => {
    expect(bulkOperationTypes).toContain('publish');
    expect(bulkOperationTypes).toContain('archive');
    expect(bulkOperationTypes).toContain('status_change');
  });
});
