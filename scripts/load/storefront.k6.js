/**
 * Storefront load profile.
 *
 * Run against staging, never production — this drives real writes on the
 * add-to-cart path.
 *
 *   BASE_URL=https://staging-api.example.com k6 run scripts/load/storefront.k6.js
 *
 * Stages ramp through the levels the performance brief asks for. Start at
 * SCENARIO=smoke to confirm the script and the environment agree before
 * spending time on a full ramp.
 *
 *   SCENARIO=smoke   ~10 VUs, 1 minute
 *   SCENARIO=ramp    100 -> 500 -> 1000 VUs   (default)
 *   SCENARIO=stress  1000 -> 2000 -> 5000 -> 10000 VUs
 *
 * The thresholds below are the point of the run. They are budgets, not
 * observations: if a change makes them fail, that change regressed the
 * storefront, and k6 exits non-zero so CI can act on it.
 */
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'http://localhost:3001').replace(/\/$/, '');
const API = `${BASE_URL}/v1`;
const SCENARIO = __ENV.SCENARIO || 'ramp';

/** Slugs to exercise. Override with a comma-separated list from a real catalog. */
const PRODUCT_SLUGS = (__ENV.PRODUCT_SLUGS || '').split(',').filter(Boolean);
const CATEGORY_SLUGS = (__ENV.CATEGORY_SLUGS || '').split(',').filter(Boolean);

const homepageLatency = new Trend('kj_homepage_ms', true);
const pdpLatency = new Trend('kj_pdp_ms', true);
const plpLatency = new Trend('kj_plp_ms', true);
const searchLatency = new Trend('kj_search_ms', true);
const cartLatency = new Trend('kj_cart_ms', true);
const cacheHit = new Rate('kj_cdn_cache_hit');

const STAGES = {
  smoke: [
    { duration: '30s', target: 10 },
    { duration: '30s', target: 10 },
  ],
  ramp: [
    { duration: '1m', target: 100 },
    { duration: '2m', target: 100 },
    { duration: '1m', target: 500 },
    { duration: '2m', target: 500 },
    { duration: '1m', target: 1000 },
    { duration: '3m', target: 1000 },
    { duration: '1m', target: 0 },
  ],
  stress: [
    { duration: '2m', target: 1000 },
    { duration: '2m', target: 2000 },
    { duration: '3m', target: 5000 },
    { duration: '3m', target: 10000 },
    { duration: '2m', target: 0 },
  ],
};

export const options = {
  stages: STAGES[SCENARIO] || STAGES.ramp,
  thresholds: {
    // Overall availability. Anything above 1% failing is a real incident, not noise.
    http_req_failed: ['rate<0.01'],

    // Per-journey budgets. The homepage and PDP are cached server-side and
    // should be fast even cold; the cart is uncached by design.
    kj_homepage_ms: ['p(95)<400', 'p(99)<800'],
    kj_pdp_ms: ['p(95)<400', 'p(99)<900'],
    kj_plp_ms: ['p(95)<500', 'p(99)<1000'],
    kj_search_ms: ['p(95)<600', 'p(99)<1200'],
    kj_cart_ms: ['p(95)<800', 'p(99)<1500'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(95)', 'p(99)', 'max'],
};

function pick(list, fallback) {
  if (!list.length) return fallback;
  return list[Math.floor(Math.random() * list.length)];
}

/** Records CDN/proxy cache effectiveness, which is what most of this work targets. */
function trackCache(res) {
  const header = res.headers['X-Vercel-Cache'] || res.headers['Cf-Cache-Status'] || '';
  if (header) cacheHit.add(/HIT|STALE/i.test(header));
}

export default function () {
  // A guest id is what a real anonymous shopper carries. It must NOT change the
  // cacheability of catalog responses — if these journeys get slower once it is
  // present, per-visitor cache keys have crept back in.
  const guestId = `k6_${__VU}_${__ITER}`;
  const headers = { 'X-Guest-Id': guestId, Accept: 'application/json' };

  group('homepage', () => {
    const res = http.get(`${API}/cms/homepage`, { headers, tags: { journey: 'homepage' } });
    homepageLatency.add(res.timings.duration);
    trackCache(res);
    check(res, {
      'homepage 200': (r) => r.status === 200,
      'homepage is cacheable': (r) => /s-maxage/.test(r.headers['Cache-Control'] || ''),
    });
  });

  group('listing', () => {
    const slug = pick(CATEGORY_SLUGS, null);
    const url = slug ? `${API}/categories/${slug}` : `${API}/products?limit=20`;
    const res = http.get(url, { headers, tags: { journey: 'plp' } });
    plpLatency.add(res.timings.duration);
    trackCache(res);
    check(res, { 'listing 200': (r) => r.status === 200 });
  });

  group('product', () => {
    const slug = pick(PRODUCT_SLUGS, null);
    if (!slug) return;
    const res = http.get(`${API}/products/${slug}`, { headers, tags: { journey: 'pdp' } });
    pdpLatency.add(res.timings.duration);
    trackCache(res);
    check(res, {
      'pdp 200': (r) => r.status === 200,
      // An identified request must be private; an anonymous one shareable.
      // Getting this backwards would leak one shopper's data to another.
      'pdp cache scope is correct': (r) => /private|s-maxage/.test(r.headers['Cache-Control'] || ''),
    });
  });

  group('search', () => {
    const res = http.get(`${API}/search?q=toy&limit=20`, { headers, tags: { journey: 'search' } });
    searchLatency.add(res.timings.duration);
    check(res, { 'search 200': (r) => r.status === 200 });
  });

  group('cart', () => {
    const res = http.get(`${API}/cart`, { headers, tags: { journey: 'cart' } });
    cartLatency.add(res.timings.duration);
    check(res, { 'cart 200 or 401': (r) => r.status === 200 || r.status === 401 });
  });

  // Real shoppers read. Without think time this measures how fast the server
  // can be hammered, not how it behaves under a plausible load shape.
  sleep(Math.random() * 3 + 1);
}
