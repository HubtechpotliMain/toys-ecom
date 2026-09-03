import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { shouldClearSubcategory, shouldSeedFormFromServer } from './form-hydration';

describe('shouldSeedFormFromServer', () => {
  it('seeds the first time a product is loaded', () => {
    assert.equal(
      shouldSeedFormFromServer({
        hydratedProductId: null,
        serverProductId: 'p1',
        hasUnsavedEdits: false,
      }),
      true,
    );
  });

  it('seeds when the wizard switches to a different product, even mid-edit', () => {
    assert.equal(
      shouldSeedFormFromServer({
        hydratedProductId: 'p1',
        serverProductId: 'p2',
        hasUnsavedEdits: true,
      }),
      true,
    );
  });

  it('does NOT overwrite unsaved edits when the same product refetches', () => {
    // This is the subcategory "needs two clicks" bug: the user picks a value,
    // a refetch lands, and the old code re-seeded the form from stale server
    // state — silently discarding the selection.
    assert.equal(
      shouldSeedFormFromServer({
        hydratedProductId: 'p1',
        serverProductId: 'p1',
        hasUnsavedEdits: true,
      }),
      false,
    );
  });

  it('re-seeds on an explicit refetch once the form is clean', () => {
    // e.g. after variant CRUD or an AI job completes.
    assert.equal(
      shouldSeedFormFromServer({
        hydratedProductId: 'p1',
        serverProductId: 'p1',
        hasUnsavedEdits: false,
      }),
      true,
    );
  });
});

describe('shouldClearSubcategory', () => {
  const options = [{ id: 's1' }, { id: 's2' }];

  it('keeps a subcategory that belongs to the chosen category', () => {
    assert.equal(shouldClearSubcategory(options, 's2'), false);
  });

  it('clears a subcategory that belongs to a different category', () => {
    assert.equal(shouldClearSubcategory(options, 'other'), true);
  });

  it('does nothing while the dependent list is still loading', () => {
    // Clearing here would wipe the selection the moment the category changes,
    // before the new options have arrived.
    assert.equal(shouldClearSubcategory(undefined, 's1'), false);
  });

  it('does nothing when no subcategory is selected', () => {
    assert.equal(shouldClearSubcategory(options, ''), false);
  });

  it('clears when the new category has no subcategories at all', () => {
    assert.equal(shouldClearSubcategory([], 's1'), true);
  });
});
