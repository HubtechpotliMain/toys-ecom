#!/usr/bin/env node
/**
 * Catalog & Merchant Center readiness audit.
 *
 *   node scripts/catalog-audit.mjs [--api https://api.khilonajunction.com/v1]
 *                                  [--site https://www.khilonajunction.com]
 *                                  [--json out.json] [--csv out.csv] [--md out.md]
 *                                  [--concurrency 6] [--samples 5]
 *
 * Read-only (GET only). Fetches every /products list page and every product
 * detail (/products/:slug), the category tree, the live Merchant feed, the
 * policy pages, and a handful of live PDPs (Googlebot UA) whose JSON-LD
 * Product/Offer is checked against the API. Reports per-product completeness,
 * description duplicate clusters (exact normalised hash + 5-word-shingle
 * Jaccard >= 0.8), slug/name issues, and what buildItem() in
 * app/feed/google-merchant.xml/route.ts would emit for each product.
 *
 * Every number is an observed count; nothing is inferred about products.
 * Runs on Node 22 with no dependencies.
 */
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const API = opt('api', 'https://api.khilonajunction.com/v1').replace(/\/$/, '');
const SITE = opt('site', 'https://www.khilonajunction.com').replace(/\/$/, '');
const [JSON_OUT, CSV_OUT, MD_OUT] = ['json', 'csv', 'md'].map((k) => opt(k, null));
const CONC = Number(opt('concurrency', 6));
const SAMPLES = Number(opt('samples', 5));
const UA = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html) khilona-catalog-audit';
const LIST_LIMIT = 100; // API rejects limit > 100 with 400
// ─── Fetch helpers ────────────────────────────────────────────────────────────
async function get(url, { json = true, ua = 'khilona-catalog-audit', tries = 3 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': ua, accept: json ? 'application/json' : '*/*' } });
      if (res.status >= 500 || res.status === 429) throw new Error(`HTTP ${res.status}`);
      const body = json ? await res.json().catch(() => null) : await res.text();
      return { status: res.status, body };
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 500 * (i + 1)));
    }
  }
  return { status: 0, body: null, error: String(last) };
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } // prettier-ignore
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return out;
}
// ─── Text helpers ─────────────────────────────────────────────────────────────
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };
const decode = (s) => s.replace(/&(nbsp|amp|lt|gt|quot|apos|#39);/g, (_, e) => ENT[e]);
const plain = (html) => decode(String(html ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const norm = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const hash = (t) => createHash('sha1').update(t).digest('hex').slice(0, 10);
function shingles(t, k = 5) {
  const w = t.split(' ').filter(Boolean);
  const s = new Set();
  for (let i = 0; i + k <= w.length; i++) s.add(w.slice(i, i + k).join(' '));
  return s;
}
function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  const [sm, lg] = a.size < b.size ? [a, b] : [b, a];
  for (const x of sm) if (lg.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}
function gtinValid(code) {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const d = code.split('').map(Number);
  const check = d.pop();
  const sum = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

const STOP = new Set('a an and the for with of to in on by kids kid children child toy toys set pcs pc piece pieces'.split(' '));
const TYPE_NOUNS =
  /\b(toy|toys|set|kit|game|games|puzzle|figure|figures|doll|dolls|car|cars|truck|blocks?|bricks?|ball|balls|board|book|books|plush|teddy|robot|drone|gun|blaster|kitchen|tent|bike|cycle|scooter|rattle|teether|keyboard|piano|guitar|drum|xylophone|slime|clay|dough|cube|track|train|plane|helicopter|boat|bus|jeep|tractor|excavator|bulldozer|crane|dinosaur|animal|animals|playset|playhouse|house|bag|bottle|lamp|watch|camera|phone|laptop|tablet|stroller|walker|swing|slide|cards?|chess|carrom|ludo|magnet|magnetic|tiles|beads|stickers?|colou?rs?|crayons?|paint|easel|mat|tunnel|pool|bubble|kite|top|spinner|yo-?yo|sword|mask|costume|showpiece|organizer|lunchbox|tiffin|backpack|pen|pencil|eraser|sharpener|stationery|rideon|ride-on|vehicle|vehicles|motorcycle|tank|gift)\b/i;

function nameIssues(name, ctx) {
  const issues = [];
  const letters = name.replace(/[^A-Za-z]/g, '');
  if (letters.length >= 6 && letters === letters.toUpperCase()) issues.push('all_caps');
  if (/\p{Extended_Pictographic}/u.test(name)) issues.push('emoji');
  const toks = norm(name).split(' ').filter((t) => t.length > 2 && !STOP.has(t));
  const counts = toks.reduce((m, t) => m.set(t, (m.get(t) ?? 0) + 1), new Map());
  const repeated = [...counts].filter(([, c]) => c >= 3).map(([t]) => t);
  const seps = (name.match(/[|,]/g) ?? []).length;
  if (repeated.length || seps >= 3 || name.length > 150) issues.push('keyword_stuffing');
  const ctxWords = new Set(
    norm(`${ctx.category} ${ctx.subcategory} ${ctx.productType}`)
      .split(' ')
      .filter((t) => t.length > 2 && !STOP.has(t))
      .map((t) => t.replace(/s$/, '')),
  );
  const nameWords = norm(name).split(' ').map((t) => t.replace(/s$/, ''));
  if (!TYPE_NOUNS.test(name) && !nameWords.some((w) => ctxWords.has(w))) issues.push('missing_product_type');
  return issues;
}

const slugIssues = (slug) =>
  [[/[A-Z]/.test(slug), 'uppercase'], [slug.includes('--'), 'double_hyphen'], [slug.length > 80, 'over_80_chars'], [/-\d+$/.test(slug), 'trailing_digits']] // prettier-ignore
    .filter(([hit]) => hit)
    .map(([, label]) => label);
// ─── Feed simulation (mirrors buildItem in app/feed/google-merchant.xml/route.ts) ──
const FEED_GTIN = /^\d{8}$|^\d{12,14}$/;
function simulateFeedItem(p) {
  const price = p.pricing?.sellingPrice;
  if (!p.slug || price == null) return null;
  const gtin = p.barcode && FEED_GTIN.test(p.barcode) ? p.barcode : null;
  return {
    id: p.slug,
    price: Number(price).toFixed(2),
    availability: p.inStock ? 'in stock' : 'out of stock',
    image: p.thumbnailUrl ?? null,
    brand: p.brand?.name ?? null,
    gtin,
    mpn: p.mpn ?? null,
    identifierExistsNo: !gtin && !p.mpn && !!p.brand?.name,
  };
}

function parseLiveFeed(xml) {
  const items = new Map();
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const tag = (t) => (new RegExp(`<${t}>([\\s\\S]*?)</${t}>`).exec(m[1]) ?? [])[1] ?? null;
    const id = tag('g:id');
    if (id) items.set(decode(id), { price: tag('g:price'), availability: tag('g:availability'), image: tag('g:image_link') });
  }
  return items;
}
// ─── JSON-LD ─────────────────────────────────────────────────────────────────
function findProductLd(html) {
  const found = [];
  const walk = (n) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== 'object') return;
    const t = [].concat(n['@type'] ?? []);
    if (t.includes('Product') || t.includes('ProductGroup')) found.push(n);
    if (n['@graph']) walk(n['@graph']);
  };
  let parseErrors = 0;
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1]));
    } catch {
      parseErrors++;
    }
  }
  return { products: found, parseErrors };
}
// ─── Main ────────────────────────────────────────────────────────────────────
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);

async function main() {
  const started = new Date().toISOString();
  // 1. List pages
  const first = await get(`${API}/products?page=1&limit=${LIST_LIMIT}`);
  if (first.status !== 200) throw new Error(`list page 1 → ${first.status}`);
  const total = first.body.meta?.total ?? first.body.data.length;
  const pages = Math.ceil(total / LIST_LIMIT);
  const rest = await pool(
    Array.from({ length: pages - 1 }, (_, i) => i + 2),
    CONC,
    (pg) => get(`${API}/products?page=${pg}&limit=${LIST_LIMIT}`),
  );
  const list = [first, ...rest].flatMap((r) => r.body?.data ?? []);
  const bySlug = new Map(list.map((p) => [p.slug, p]));
  console.error(`list: ${list.length} rows (${bySlug.size} unique) of meta.total ${total}, ${pages} pages`);

  // 2. Details
  const details = await pool([...bySlug.keys()], CONC, (slug) => get(`${API}/products/${encodeURIComponent(slug)}`));
  console.error(`details: ${details.filter((d) => d.status === 200).length} ok`);

  // 3. Categories, live feed, policy pages
  const cats = await get(`${API}/categories`);
  const feedRes = await get(`${SITE}/feed/google-merchant.xml`, { json: false, ua: UA });
  const liveFeed = feedRes.status === 200 ? parseLiveFeed(feedRes.body ?? '') : new Map();
  const policyPaths = ['/shipping-policy', '/returns', '/refund', '/cancellation', '/terms', '/privacy', '/contact'];
  const policies = await pool(policyPaths, CONC, async (p) => {
    const r = await get(`${SITE}${p}`, { json: false, ua: UA });
    const html = r.body ?? '';
    return { path: p, status: r.status, noindex: /<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html), bytes: html.length };
  });

  // 4. Per-product rows
  const rows = [...bySlug.values()].map((lp, i) => {
    const d = details[i]?.body?.data?.product ?? null;
    const g = d?.general ?? {};
    const media = d?.media ?? [];
    const variants = d?.variants ?? [];
    const specs = d?.specifications ?? [];
    const attrs = d?.attributes ?? [];
    const productType = specs.find((s) => /product type/i.test(s.key))?.value ?? '';
    const descText = plain(g.description);
    const barcodes = [lp.barcode, ...variants.map((v) => v.barcode)].filter(Boolean);
    const mpns = [lp.mpn, ...variants.map((v) => v.mpn)].filter(Boolean);
    const detailInStock = variants.length ? variants.some((v) => v.inventory?.inStock) : null;
    const feed = simulateFeedItem(lp);
    const live = liveFeed.get(lp.slug);
    const flagsL = lp.flags ?? {};
    const flagsD = g.flags ?? {};
    return {
      slug: lp.slug,
      name: lp.name,
      brand: lp.brand?.name ?? '',
      category: (lp.category?.name ?? '').trim(),
      category_slug: lp.category?.slug ?? '',
      subcategory: (g.subcategory?.name ?? '').trim(),
      detail_status: details[i]?.status ?? 0,
      in_stock: !!lp.inStock,
      detail_in_stock: detailInStock,
      price: lp.pricing?.sellingPrice != null ? Number(lp.pricing.sellingPrice) : null,
      mrp: lp.pricing?.mrp != null ? Number(lp.pricing.mrp) : null,
      detail_price: d?.pricing?.sellingPrice != null ? Number(d.pricing.sellingPrice) : null,
      // Detail flags are authoritative: the list endpoint maps bestSeller from isFeatured.
      best_seller: !!(d ? flagsD : flagsL).bestSeller,
      list_best_seller: !!flagsL.bestSeller,
      featured: !!(d ? flagsD : flagsL).featured,
      trending: !!(d ? flagsD : flagsL).trending,
      flags_list_detail_mismatch: ['featured', 'bestSeller', 'trending', 'newArrival', 'recommended'].some(
        (k) => d && !!flagsL[k] !== !!flagsD[k],
      ),
      title_length: lp.name.length,
      meta_title_length: d?.seo?.metaTitle ? d.seo.metaTitle.length : 0,
      has_meta_description: !!d?.seo?.metaDescription,
      has_description: descText.length > 0,
      description_length: descText.length,
      has_short_description: plain(g.shortDescription).length > 0,
      desc_cluster: '',
      image_count: media.length,
      images_missing_alt: media.filter((m) => !String(m.alt ?? '').trim()).length,
      thumbnail_present: !!lp.thumbnailUrl,
      age_min_present: lp.ageMin != null,
      age_max_present: lp.ageMax != null,
      gtin_present: barcodes.length > 0,
      gtin_valid_checksum: barcodes.some(gtinValid),
      mpn_present: mpns.length > 0,
      weight_present: variants.some((v) => v.weightGrams != null),
      dimensions_present: variants.some((v) => v.dimensions?.lengthCm != null && v.dimensions?.widthCm != null && v.dimensions?.heightCm != null),
      specs_count: specs.length,
      material_present: [...specs, ...attrs].some((s) => /material/i.test(s.key ?? s.name ?? '')),
      variant_count: variants.length,
      variant_price_spread: new Set(variants.map((v) => Number(v.pricing?.sellingPrice))).size > 1,
      review_count: d?.reviews?.summary?.reviewCount ?? lp.reviewCount ?? 0,
      return_policy_text: !!String(d?.compliance?.returnPolicy ?? '').trim(),
      country_of_origin: !!d?.compliance?.countryOfOrigin,
      manufacturer: !!d?.compliance?.manufacturer,
      slug_issues: slugIssues(lp.slug).join('|'),
      name_issues: nameIssues(lp.name, { category: lp.category?.name ?? '', subcategory: g.subcategory?.name ?? '', productType }).join('|'),
      generic_brand: /^generic$/i.test((lp.brand?.name ?? '').trim()),
      feed_would_emit: !!feed,
      feed_identifier_exists_no: !!feed?.identifierExistsNo,
      feed_gtin_emitted: !!feed?.gtin,
      feed_missing_image: !!feed && !feed.image,
      feed_price_matches_detail: feed && d ? Number(feed.price) === Number(d.pricing?.sellingPrice) : null,
      feed_availability_matches_detail: feed && detailInStock != null ? (feed.availability === 'in stock') === detailInStock : null,
      in_live_feed: !!live,
      live_feed_price_matches: live ? Number.parseFloat(live.price) === Number(lp.pricing?.sellingPrice) : null,
      _desc: norm(descText),
    };
  });

  // 5. Description clusters (union-find over exact-hash + near-duplicate)
  const parent = rows.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const unite = (a, b) => (parent[find(a)] = find(b));
  const sh = rows.map((r) => shingles(r._desc));
  const byHash = new Map();
  rows.forEach((r, i) => {
    if (!r._desc) return;
    const h = hash(r._desc);
    if (byHash.has(h)) unite(i, byHash.get(h));
    else byHash.set(h, i);
  });
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length; j++) if (find(i) !== find(j) && jaccard(sh[i], sh[j]) >= 0.8) unite(i, j);
  const groups = new Map();
  rows.forEach((r, i) => r._desc && groups.set(find(i), [...(groups.get(find(i)) ?? []), i]));
  const clusters = [...groups.values()].filter((g) => g.length > 1).sort((a, b) => b.length - a.length);
  clusters.forEach((g, ci) => g.forEach((i) => (rows[i].desc_cluster = `D${ci + 1}`)));

  // 6. Priority score
  const inStockByCat = rows.reduce((m, r) => (r.in_stock ? m.set(r.category, (m.get(r.category) ?? 0) + 1) : m), new Map());
  const maxCat = Math.max(1, ...inStockByCat.values());
  for (const r of rows) {
    const gaps = [
      !r.has_description || r.description_length < 300,
      !!r.desc_cluster,
      r.image_count < 3,
      r.images_missing_alt > 0,
      !r.gtin_present && !r.mpn_present,
      !r.weight_present || !r.dimensions_present,
      !r.material_present,
      !r.age_min_present || !r.age_max_present,
      !!r.name_issues,
      r.generic_brand,
    ];
    r.gap_count = gaps.filter(Boolean).length;
    const importance =
      (r.best_seller ? 3 : 0) + (r.featured ? 2 : 0) + (r.trending ? 1 : 0) + (r.in_stock ? 3 : 0) + 2 * ((inStockByCat.get(r.category) ?? 0) / maxCat);
    r.importance = Math.round(importance * 100) / 100;
    r.priority = Math.round(importance * r.gap_count * 100) / 100;
  }

  // 7. Live JSON-LD samples
  const pick = [];
  const add = (r) => r && !pick.includes(r) && pick.push(r);
  add(rows.filter((r) => r.best_seller && r.in_stock).sort((a, b) => b.priority - a.priority)[0]);
  add(rows.find((r) => !r.in_stock));
  add(rows.find((r) => r.variant_count > 1));
  add(rows.find((r) => r.review_count > 0));
  add(rows.find((r) => r.generic_brand && r.in_stock));
  add(rows.find((r) => r.gtin_present));
  for (const r of rows) if (pick.length < SAMPLES) add(r);
  const schema = await pool(pick.slice(0, SAMPLES), CONC, async (r) => {
    const res = await get(`${SITE}/products/${r.slug}`, { json: false, ua: UA });
    const { products, parseErrors } = findProductLd(res.body ?? '');
    const p = products[0] ?? {};
    const offers = [].concat(p.offers ?? []);
    const o = offers[0] ?? {};
    const ldPrice = o.price ?? o.lowPrice;
    const apiAvail = r.detail_in_stock ?? r.in_stock;
    return {
      slug: r.slug,
      status: res.status,
      productBlocks: products.length,
      parseErrors,
      offerType: o['@type'] ?? null,
      ldPrice: ldPrice ?? null,
      apiPrice: r.detail_price ?? r.price,
      priceMatch: ldPrice != null && Number(ldPrice) === Number(r.detail_price ?? r.price),
      priceCurrency: o.priceCurrency ?? null,
      currencyOk: o.priceCurrency === 'INR',
      availability: o.availability ?? null,
      availabilityMatch: !!o.availability && /InStock$/.test(o.availability) === !!apiAvail,
      apiReviewCount: r.review_count,
      emitsAggregateRating: !!p.aggregateRating,
      emitsReview: !!p.review,
      ratingWithoutReviews: (!!p.aggregateRating || !!p.review) && !r.review_count,
      missing: ['brand', 'gtin', 'image', 'description', 'sku']
        .filter((k) => !p[k] && !(k === 'gtin' && (p.gtin13 || p.gtin12 || p.gtin8 || p.gtin14)))
        .concat(o.shippingDetails ? [] : ['offers.shippingDetails'], o.hasMerchantReturnPolicy ? [] : ['offers.hasMerchantReturnPolicy']),
      apiHasBarcode: r.gtin_present,
    };
  });

  // 8. Summary
  const N = rows.length;
  const c = (f) => rows.filter(f).length;
  const fields = {
    has_description: c((r) => r.has_description),
    description_ge_300_chars: c((r) => r.description_length >= 300),
    has_short_description: c((r) => r.has_short_description),
    has_meta_description: c((r) => r.has_meta_description),
    thumbnail_present: c((r) => r.thumbnail_present),
    ge_3_images: c((r) => r.image_count >= 3),
    all_images_have_alt: c((r) => r.image_count > 0 && r.images_missing_alt === 0),
    age_min_and_max: c((r) => r.age_min_present && r.age_max_present),
    gtin_present: c((r) => r.gtin_present),
    gtin_valid_checksum: c((r) => r.gtin_valid_checksum),
    mpn_present: c((r) => r.mpn_present),
    weight_present: c((r) => r.weight_present),
    dimensions_present: c((r) => r.dimensions_present),
    specs_present: c((r) => r.specs_count > 0),
    material_present: c((r) => r.material_present),
    subcategory_present: c((r) => !!r.subcategory),
    return_policy_text: c((r) => r.return_policy_text),
    manufacturer_present: c((r) => r.manufacturer),
    country_of_origin: c((r) => r.country_of_origin),
  };
  const tally = (key) =>
    rows.reduce((m, r) => (r[key] ? r[key].split('|').forEach((x) => (m[x] = (m[x] ?? 0) + 1)) : 0, m), {});
  const summary = {
    ...{ generatedAt: started, api: API, site: SITE, listMetaTotal: total, products: N },
    detailFailures: c((r) => r.detail_status !== 200),
    inStock: c((r) => r.in_stock),
    bestSeller: c((r) => r.best_seller),
    listBestSeller: c((r) => r.list_best_seller),
    multiVariant: c((r) => r.variant_count > 1),
    variantPriceSpread: c((r) => r.variant_price_spread),
    emptyBrand: rows.filter((r) => !r.brand.trim()).map((r) => r.slug),
    featured: c((r) => r.featured),
    flagsListDetailMismatch: c((r) => r.flags_list_detail_mismatch),
    listDetailPriceMismatch: c((r) => r.detail_price != null && r.detail_price !== r.price),
    listDetailStockMismatch: c((r) => r.detail_in_stock != null && r.detail_in_stock !== r.in_stock),
    priceAboveMrp: c((r) => r.mrp != null && r.price > r.mrp),
    genericBrand: c((r) => r.generic_brand),
    brands: Object.entries(rows.reduce((m, r) => ((m[r.brand] = (m[r.brand] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]),
    categories: Object.entries(rows.reduce((m, r) => ((m[r.category] = (m[r.category] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]),
    apiCategoryCount: Array.isArray(cats.body?.data) ? cats.body.data.length : null,
    fieldCompleteness: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, { count: v, pct: pct(v, N) }])),
    titleLength: { over_150: c((r) => r.title_length > 150), over_70: c((r) => r.title_length > 70), under_20: c((r) => r.title_length < 20) },
    imagesMissingAltTotal: rows.reduce((s, r) => s + r.images_missing_alt, 0),
    imagesTotal: rows.reduce((s, r) => s + r.image_count, 0),
    slugIssues: tally('slug_issues'),
    nameIssues: tally('name_issues'),
    descriptionClusters: clusters.map((g, ci) => ({ id: `D${ci + 1}`, size: g.length, slugs: g.map((i) => rows[i].slug) })),
    productsInDuplicateClusters: c((r) => !!r.desc_cluster),
    feed: {
      liveStatus: feedRes.status,
      liveItems: liveFeed.size,
      simulatedItems: c((r) => r.feed_would_emit),
      identifierExistsNo: c((r) => r.feed_identifier_exists_no),
      gtinEmitted: c((r) => r.feed_gtin_emitted),
      barcodeRejectedByPattern: c((r) => r.gtin_present && !r.feed_gtin_emitted),
      missingImage: c((r) => r.feed_missing_image),
      priceMismatchVsDetail: c((r) => r.feed_price_matches_detail === false),
      availabilityMismatchVsDetail: c((r) => r.feed_availability_matches_detail === false),
      outOfStockItems: c((r) => r.feed_would_emit && !r.in_stock),
    },
    policies,
    schema,
  };
  const top20 = [...rows].filter((r) => r.gap_count > 0).sort((a, b) => b.priority - a.priority || b.gap_count - a.gap_count).slice(0, 20);

  const clean = rows.map(({ _desc, ...r }) => r);
  if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ summary, top20: top20.map((r) => r.slug), products: clean }, null, 2));
  if (CSV_OUT) {
    const cols = Object.keys(clean[0]);
    const esc = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    writeFileSync(CSV_OUT, [cols.join(','), ...clean.map((r) => cols.map((k) => esc(r[k])).join(','))].join('\n') + '\n');
  }
  if (MD_OUT) writeFileSync(MD_OUT, renderMd(summary, top20));
  console.log(JSON.stringify({ products: N, inStock: summary.inStock, clusters: clusters.length, feed: summary.feed }, null, 2));
}

function renderMd(s, top20) {
  const L = [];
  const yes = (b) => (b ? 'yes' : 'no');
  L.push(`# Catalog & Merchant Center readiness audit`, '');
  L.push(`Generated ${s.generatedAt} by \`apps/web/scripts/catalog-audit.mjs\` against \`${s.api}\` and \`${s.site}\`. GET requests only. All figures are observed counts.`, '');
  L.push(`- Products audited: **${s.products}** (list meta.total ${s.listMetaTotal}; detail fetch failures ${s.detailFailures})`);
  L.push(`- In stock: ${s.inStock} · bestSeller (detail): ${s.bestSeller} · bestSeller (list endpoint): ${s.listBestSeller} · featured: ${s.featured}`);
  L.push(`- Brand "Generic": **${s.genericBrand}** (${pct(s.genericBrand, s.products)}%)`);
  L.push(`- List vs detail disagreements: flags ${s.flagsListDetailMismatch}, price ${s.listDetailPriceMismatch}, stock ${s.listDetailStockMismatch}; selling price above MRP: ${s.priceAboveMrp}`, '');
  L.push(`## Field completeness`, '', '| Field | Products | % |', '|---|---:|---:|');
  for (const [k, v] of Object.entries(s.fieldCompleteness)) L.push(`| ${k} | ${v.count} | ${v.pct}% |`);
  L.push('', `Images: ${s.imagesTotal} total, ${s.imagesMissingAltTotal} without alt text. Title length: ${s.titleLength.over_70} over 70 chars, ${s.titleLength.over_150} over 150, ${s.titleLength.under_20} under 20.`);
  L.push('', `Slug issues: ${JSON.stringify(s.slugIssues)}. Name issues (heuristic): ${JSON.stringify(s.nameIssues)}. trailing_digits is a heuristic; review the listed slugs in the CSV before acting.`, '');
  L.push(`Brands: ${s.brands.map(([b, n]) => `${b} ${n}`).join(', ')}.`, '');
  L.push(`Categories: ${s.categories.map(([b, n]) => `${b} ${n}`).join(', ')}.`, '');
  L.push(`## Duplicate description clusters`, '', `${s.descriptionClusters.length} clusters covering ${s.productsInDuplicateClusters} products (exact normalised hash, or 5-word shingle Jaccard >= 0.8).`, '');
  for (const c of s.descriptionClusters.slice(0, 25)) L.push(`- **${c.id}** (${c.size}): ${c.slugs.slice(0, 8).join(', ')}${c.size > 8 ? ', ...' : ''}`);
  L.push('', `## Top 20 products to improve first`, '');
  L.push('Importance = bestSeller 3 + featured 2 + trending 1 + in stock 3 + up to 2 for the category\'s share of in-stock products. Priority = importance x gap count (10 gaps: thin/missing description, duplicate description, <3 images, missing alt, no GTIN/MPN, no weight/dimensions, no material, no age range, name issue, Generic brand). No Search Console data was used.', '');
  L.push('| # | Slug | Category | Stock | BS/F | Gaps | Priority | Key gaps |', '|---:|---|---|---|---|---:|---:|---|');
  top20.forEach((r, i) => {
    const g = [
      !r.has_description ? 'no desc' : r.description_length < 300 ? `desc ${r.description_length}ch` : '',
      r.desc_cluster ? `dup ${r.desc_cluster}` : '',
      r.image_count < 3 ? `${r.image_count} img` : '',
      r.images_missing_alt ? `${r.images_missing_alt} no-alt` : '',
      !r.gtin_present && !r.mpn_present ? 'no GTIN/MPN' : '',
      !r.weight_present || !r.dimensions_present ? 'no wt/dim' : '',
      !r.material_present ? 'no material' : '',
      !r.age_min_present || !r.age_max_present ? 'no age' : '',
      r.name_issues,
      r.generic_brand ? 'Generic' : '',
    ].filter(Boolean);
    L.push(`| ${i + 1} | ${r.slug} | ${r.category} | ${r.in_stock ? 'in' : 'out'} | ${r.best_seller ? 'BS' : ''}${r.featured ? ' F' : ''} | ${r.gap_count} | ${r.priority} | ${g.join('; ')} |`);
  });
  const f = s.feed;
  L.push('', `## Merchant Center risks`, '');
  L.push(`- **Live feed**: \`${s.site}/feed/google-merchant.xml\` returned HTTP ${f.liveStatus} with **${f.liveItems} items** at ${s.generatedAt.slice(0, 10)}.`);
  L.push(`- Simulated buildItem() output from the list API: ${f.simulatedItems} items; ${f.outOfStockItems} would be "out of stock".`);
  L.push(`- Identifiers: ${f.gtinEmitted} items would carry g:gtin; ${f.barcodeRejectedByPattern} have a barcode the GTIN pattern rejects; ${f.identifierExistsNo} would be sent with identifier_exists=no (no GTIN, no MPN, brand present).`);
  L.push(`- Missing g:image_link: ${f.missingImage}. Price mismatches vs PDP detail: ${f.priceMismatchVsDetail}. Availability mismatches vs PDP detail: ${f.availabilityMismatchVsDetail}.`);
  L.push(`- Variants: ${s.multiVariant} products have >1 variant, ${s.variantPriceSpread} with differing variant prices; the feed emits one item per product at the product-level price with no item_group_id.`);
  L.push(`- Empty brand name (no g:brand and no identifier_exists): ${s.emptyBrand.length ? s.emptyBrand.join(', ') : 'none'}.`);
  L.push(`- Products with brand "Generic": ${s.genericBrand}. Merchant Center treats "Generic" as no brand; these need either a real brand or brand omitted plus identifier_exists=no.`);
  L.push('', '| Policy page | HTTP | noindex |', '|---|---:|---|');
  for (const p of s.policies) L.push(`| ${p.path} | ${p.status} | ${yes(p.noindex)} |`);
  L.push('', `## Live JSON-LD schema check (Googlebot UA)`, '');
  L.push('| Slug | HTTP | Product blocks | Offer | LD price | API price | Price ok | Currency ok | Availability ok | Reviews (API) | Rating/review emitted | Missing recommended |', '|---|---:|---:|---|---:|---:|---|---|---|---:|---|---|');
  for (const x of s.schema)
    L.push(`| ${x.slug} | ${x.status} | ${x.productBlocks} | ${x.offerType ?? '-'} | ${x.ldPrice ?? '-'} | ${x.apiPrice ?? '-'} | ${yes(x.priceMatch)} | ${yes(x.currencyOk)} | ${yes(x.availabilityMatch)} | ${x.apiReviewCount} | ${x.emitsAggregateRating || x.emitsReview ? 'yes' : 'no'} | ${x.missing.join(', ') || '-'} |`);
  L.push('');
  return L.join('\n');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
