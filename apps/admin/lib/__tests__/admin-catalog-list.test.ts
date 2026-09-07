import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
  ADMIN_CATALOG_LIST_LIMIT,
  clampAdminListLimit,
  normalizeAdminCollectionList,
} from '../admin-catalog-list';
import { normalizeStringArray } from '../normalize-string-array';

describe('normalizeAdminCollectionList', () => {
  it('accepts a bare array (current API contract)', () => {
    const rows = normalizeAdminCollectionList([
      { id: '1', name: 'Summer' },
      { id: '2', name: 'STEM' },
    ]);
    assert.equal(rows.length, 2);
    assert.equal(rows[0]?.name, 'Summer');
  });

  it('accepts legacy { items } envelopes', () => {
    const rows = normalizeAdminCollectionList({
      items: [{ id: '1', name: 'Summer' }],
    });
    assert.equal(rows.length, 1);
  });

  it('never treats an HTTP error body as collections', () => {
    assert.deepEqual(
      normalizeAdminCollectionList({
        success: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: 'Validation failed' },
      }),
      [],
    );
    assert.deepEqual(normalizeAdminCollectionList(null), []);
    assert.deepEqual(normalizeAdminCollectionList({}), []);
  });
});

describe('clampAdminListLimit', () => {
  it('caps at ADMIN_CATALOG_LIST_LIMIT so clients cannot reintroduce the 400', () => {
    assert.equal(clampAdminListLimit(200), 200);
    assert.equal(clampAdminListLimit(500), ADMIN_CATALOG_LIST_LIMIT);
    assert.equal(clampAdminListLimit(undefined), 50);
  });
});

describe('normalizeStringArray (admin boundary)', () => {
  it('makes .join safe for every malformed keywords shape', () => {
    for (const bad of [null, undefined, {}, 'cars,toys', 12, ['ok']]) {
      const out = normalizeStringArray(bad);
      assert.equal(typeof out.join(', '), 'string');
    }
    assert.equal(normalizeStringArray({}).join(', '), '');
    assert.equal(normalizeStringArray('cars, toys').join(', '), 'cars, toys');
  });
});
