import { test } from 'node:test';
import assert from 'node:assert/strict';
import { giftOccasionsInputFromList, parseGiftOccasionsInput } from './wizard-gifting';

test('giftOccasionsInputFromList is join-safe for malformed JSONB', () => {
  assert.equal(giftOccasionsInputFromList(['birthday', 'diwali']), 'birthday, diwali');
  assert.equal(giftOccasionsInputFromList('birthday, rakhi'), 'birthday, rakhi');
  assert.equal(giftOccasionsInputFromList({}), '');
  assert.equal(giftOccasionsInputFromList(null), '');
});

test('parseGiftOccasionsInput round-trips', () => {
  assert.deepEqual(parseGiftOccasionsInput('birthday, diwali'), ['birthday', 'diwali']);
  assert.deepEqual(parseGiftOccasionsInput(giftOccasionsInputFromList(['a', 'b'])), ['a', 'b']);
});
