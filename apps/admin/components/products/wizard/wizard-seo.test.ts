import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  googleChannelStatus,
  keywordInputFromList,
  parseKeywordInput,
  seoFieldsFromProductView,
  seoPayloadFromFields,
  validateSeoFields,
} from './wizard-seo';

const valid = {
  metaTitle: 'Electric Kids Ride On Car — Khilona Junction',
  metaDescription: 'Battery-powered ride-on car for kids aged 3–8 with remote control, LED lights and music.',
  focusKeyword: 'kids ride on car',
  canonicalUrl: '/products/electric-kids-ride-on-car',
  ogTitle: '',
  ogDescription: '',
  robots: 'index,follow',
  twitterCard: 'summary_large_image',
};

test('seoFieldsFromProductView: seeds every field from product.seo, defaults when absent', () => {
  const f = seoFieldsFromProductView({ metaTitle: 'Electric Kids Ride On Car', robots: null, twitterCard: 'summary' });
  assert.equal(f.metaTitle, 'Electric Kids Ride On Car');
  assert.equal(f.metaTitle.length, 25);
  assert.equal(f.metaDescription, '');
  assert.equal(f.robots, 'index,follow');
  assert.equal(f.twitterCard, 'summary');
  const empty = seoFieldsFromProductView(null);
  assert.equal(empty.metaTitle, '');
  assert.equal(empty.twitterCard, 'summary_large_image');
});

test('seoFieldsFromProductView: a cleared server value hydrates as empty, not the previous text', () => {
  assert.equal(seoFieldsFromProductView({ metaTitle: null }).metaTitle, '');
});

test('seoPayloadFromFields: blanks become null so the API stores NULL, never ""', () => {
  const p = seoPayloadFromFields({ ...valid, ogTitle: '   ', focusKeyword: '' });
  assert.equal(p.ogTitle, null);
  assert.equal(p.focusKeyword, null);
  assert.equal(p.metaTitle, valid.metaTitle);
});

test('validateSeoFields: passes valid input and reports the first concrete problem', () => {
  assert.equal(validateSeoFields(valid), null);
  assert.match(validateSeoFields({ ...valid, metaTitle: 'x'.repeat(61) }) ?? '', /60 characters/);
  assert.match(validateSeoFields({ ...valid, metaDescription: 'x'.repeat(161) }) ?? '', /160 characters/);
  assert.match(validateSeoFields({ ...valid, canonicalUrl: 'products/x' }) ?? '', /Canonical URL/);
  assert.equal(validateSeoFields({ ...valid, canonicalUrl: 'https://khilonajunction.com/products/x' }), null);
  assert.match(validateSeoFields({ ...valid, twitterCard: 'player' }) ?? '', /Twitter card/);
});

test('googleChannelStatus: explains why the channel is a warning', () => {
  assert.deepEqual(googleChannelStatus(valid), { ok: true, reason: null });
  const short = googleChannelStatus({ metaTitle: 'Electric Kids Ride On Car', metaDescription: '' });
  assert.equal(short.ok, false);
  assert.match(short.reason ?? '', /under 30 characters/);
  assert.match(short.reason ?? '', /description is empty/);
  const empty = googleChannelStatus({ metaTitle: '', metaDescription: valid.metaDescription });
  assert.match(empty.reason ?? '', /title is empty/);
});

test('parseKeywordInput: comma list → trimmed, de-duplicated, order-preserving; empty stays empty', () => {
  assert.deepEqual(parseKeywordInput('RC Car, Remote Control Car, Kids RC Car'), [
    'RC Car',
    'Remote Control Car',
    'Kids RC Car',
  ]);
  assert.deepEqual(parseKeywordInput(' rc car ,RC CAR,, ,खिलौना, toy  car '), ['rc car', 'खिलौना', 'toy car']);
  assert.deepEqual(parseKeywordInput(''), []);
  assert.deepEqual(parseKeywordInput(' , , '), []);
});

test('keywordInputFromList round-trips with parseKeywordInput', () => {
  const list = ['RC Car', 'Remote Control Car'];
  assert.equal(keywordInputFromList(list), 'RC Car, Remote Control Car');
  assert.deepEqual(parseKeywordInput(keywordInputFromList(list)), list);
  assert.equal(keywordInputFromList(null), '');
});

test('keywordInputFromList never calls .join on a non-array (legacy JSONB)', () => {
  assert.equal(keywordInputFromList({}), '');
  assert.equal(keywordInputFromList('RC Car, STEM'), 'RC Car, STEM');
  assert.equal(keywordInputFromList(12), '');
  assert.equal(keywordInputFromList(['ok', 1 as unknown as string]), 'ok');
});
