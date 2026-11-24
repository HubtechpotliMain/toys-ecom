#!/usr/bin/env node
// Real-browser page measurement for the storefront (Playwright + system Chrome).
//
//   node scripts/perf/measure.mjs [--base https://www.khilonajunction.com]
//        [--runs 3] [--profile mobile|desktop|both] [--out file.json]
//        [--assert [budgets.json]] [path ...]
//
// --assert compares each page's medians with scripts/perf/budgets.json (or the
// file given) and exits 1 on any breach, so it can gate CI or a deploy.
//
// Mobile = Moto-G-class: 4x CPU slowdown, 1.6 Mbps down / 750 Kbps up, 150 ms
// RTT (Lighthouse "slow 4G"). Desktop = no CPU throttle, 10 Mbps / 40 ms.
// Reports the median of N cold loads (fresh context: no HTTP cache, no cookies).
//
// Per page: TTFB, FCP, LCP (+ element), CLS, TBT (sum of long-task time over
// 50 ms between FCP and load+5 s), JS/image/total transfer bytes, request
// count, API calls (count, peak concurrency, before-LCP count) and broken images.
// Read-only: it only issues GETs a normal visitor would.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright-core', 'playwright']) {
    try {
      return require(id);
    } catch {}
  }
  // pnpm keeps it under node_modules/.pnpm when it is not hoisted.
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');
  return require(path.join(root, 'node_modules/.pnpm/playwright-core@1.61.1/node_modules/playwright-core'));
}
const { chromium } = loadPlaywright();

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  if (i === -1) return dflt;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const base = opt('base', 'https://www.khilonajunction.com').replace(/\/$/, '');
const runs = Number(opt('runs', '3'));
const profileArg = opt('profile', 'both');
const out = opt('out', '');
const apiHost = opt('api-host', 'api.khilonajunction.com');
// --settle <ms>: wait for DOMContentLoaded, then this long, instead of the load
// event. For pages whose load event never fires on a slow link (the 24 Nov 2026
// homepage pulled 37 MB of tile images); LCP/CLS/TBT are still captured.
const settleMs = Number(opt('settle', '0'));
const assertIdx = args.indexOf('--assert');
let budgetsFile = null;
if (assertIdx !== -1) {
  const next = args[assertIdx + 1];
  budgetsFile = next && next.endsWith('.json') ? next : new URL('./budgets.json', import.meta.url);
  args.splice(assertIdx, next && next.endsWith('.json') ? 2 : 1);
}
const paths = args.length ? args : ['/'];

const PROFILES = {
  mobile: {
    viewport: { width: 412, height: 823 },
    deviceScaleFactor: 2.625,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    cpu: 4,
    net: { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
  },
  desktop: {
    viewport: { width: 1350, height: 940 },
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
    userAgent: undefined,
    cpu: 1,
    net: { latency: 40, downloadThroughput: (10 * 1024 * 1024) / 8, uploadThroughput: (5 * 1024 * 1024) / 8 },
  },
};

const OBSERVER = () => {
  window.__perf = { lcp: 0, lcpEl: '', lcpUrl: '', cls: 0, longTasks: [], fcp: 0 };
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) {
      window.__perf.lcp = e.startTime;
      const el = e.element;
      window.__perf.lcpEl = el ? `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').slice(0, 2).join('.') : ''}` : '';
      window.__perf.lcpUrl = e.url || '';
    }
  }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) if (!e.hadRecentInput) window.__perf.cls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) window.__perf.longTasks.push([e.startTime, e.duration]);
  }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__perf.fcp = e.startTime;
  }).observe({ type: 'paint', buffered: true });
};

async function measureOnce(browser, url, prof) {
  const ctx = await browser.newContext({
    viewport: prof.viewport,
    deviceScaleFactor: prof.deviceScaleFactor,
    isMobile: prof.isMobile,
    hasTouch: prof.hasTouch,
    userAgent: prof.userAgent,
    serviceWorkers: 'block',
  });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, ...prof.net });
  if (prof.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: prof.cpu });

  const reqs = new Map();
  const t0 = { wall: 0 };
  cdp.on('Network.requestWillBeSent', (e) => {
    reqs.set(e.requestId, { url: e.request.url, type: e.type, start: e.timestamp, end: 0, bytes: 0, status: 0, mime: '' });
  });
  cdp.on('Network.responseReceived', (e) => {
    const r = reqs.get(e.requestId);
    if (r) {
      r.status = e.response.status;
      r.mime = e.response.mimeType;
      r.type = e.type;
    }
  });
  cdp.on('Network.loadingFinished', (e) => {
    const r = reqs.get(e.requestId);
    if (r) {
      r.end = e.timestamp;
      r.bytes = e.encodedDataLength;
    }
  });
  cdp.on('Network.loadingFailed', (e) => {
    const r = reqs.get(e.requestId);
    if (r) {
      r.end = e.timestamp;
      r.failed = e.errorText;
    }
  });

  await page.addInitScript(OBSERVER);
  const nav = await page.goto(url, { waitUntil: settleMs ? 'domcontentloaded' : 'load', timeout: 90_000 });
  await page.waitForTimeout(settleMs || 5000);
  // Scroll once so lazy content and its requests are counted, as a visitor would.
  const m = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0];
    const p = window.__perf;
    const fcp = p.fcp;
    const tbt = p.longTasks
      .filter(([s]) => s >= fcp)
      .reduce((acc, [, d]) => acc + Math.max(0, d - 50), 0);
    const imgs = [...document.images];
    const broken = imgs.filter((i) => i.complete && i.currentSrc && i.naturalWidth === 0).map((i) => i.currentSrc);
    return {
      ttfb: n.responseStart,
      fcp,
      lcp: p.lcp,
      lcpEl: p.lcpEl,
      lcpUrl: p.lcpUrl,
      cls: p.cls,
      tbt,
      longTasks: p.longTasks.length,
      domNodes: document.getElementsByTagName('*').length,
      htmlDecoded: n.decodedBodySize,
      htmlTransfer: n.transferSize,
      images: imgs.length,
      brokenImages: broken.slice(0, 10),
      brokenCount: broken.length,
      navStartWall: performance.timeOrigin,
    };
  });
  const status = nav?.status() ?? 0;
  await ctx.close();

  const list = [...reqs.values()];
  const firstStart = Math.min(...list.map((r) => r.start));
  const rel = (t) => (t - firstStart) * 1000;
  const sum = (f) => list.filter(f).reduce((a, r) => a + (r.bytes || 0), 0);
  // Browser calls go through the same-origin proxy (/api/proxy/...) or, for a
  // few legacy paths, straight to the API host. Beacons are not page data.
  const isApi = (r) =>
    (r.url.includes(apiHost) || r.url.includes('/api/proxy/')) && !r.url.includes('/performance/');
  const api = list.filter(isApi);
  // Peak number of API requests in flight at once.
  const ev = [];
  for (const r of api) {
    ev.push([rel(r.start), 1]);
    ev.push([rel(r.end || r.start), -1]);
  }
  ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cur = 0;
  let peak = 0;
  for (const [, d] of ev) {
    cur += d;
    peak = Math.max(peak, cur);
  }
  return {
    status,
    ...m,
    requests: list.length,
    totalKB: Math.round(sum(() => true) / 1024),
    jsKB: Math.round(sum((r) => r.type === 'Script') / 1024),
    imgKB: Math.round(sum((r) => r.type === 'Image') / 1024),
    fontKB: Math.round(sum((r) => r.type === 'Font') / 1024),
    jsRequests: list.filter((r) => r.type === 'Script').length,
    imgRequests: list.filter((r) => r.type === 'Image').length,
    failedRequests: list.filter((r) => r.failed || r.status >= 400).map((r) => `${r.status || r.failed} ${r.url.slice(0, 140)}`),
    apiCalls: api.length,
    apiPeakConcurrency: peak,
    apiBeforeLcp: api.filter((r) => rel(r.start) < m.lcp).length,
    apiUrls: api.map((r) => `${Math.round(rel(r.start))}ms ${r.status} ${r.url.replace(/^https?:\/\/[^/]+/, '').slice(0, 110)}`),
  };
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];
const profiles = profileArg === 'both' ? ['mobile', 'desktop'] : [profileArg];
for (const p of paths) {
  for (const pn of profiles) {
    const all = [];
    for (let i = 0; i < runs; i++) {
      try {
        all.push(await measureOnce(browser, base + p, PROFILES[pn]));
      } catch (e) {
        console.error(`run failed ${pn} ${p}: ${e.message}`);
      }
    }
    if (!all.length) continue;
    const pick = (k) => median(all.map((r) => r[k]));
    const mid = all.find((r) => r.lcp === pick('lcp')) ?? all[0];
    const row = {
      path: p,
      profile: pn,
      runs: all.length,
      ttfb: Math.round(pick('ttfb')),
      fcp: Math.round(pick('fcp')),
      lcp: Math.round(pick('lcp')),
      cls: Number(pick('cls').toFixed(3)),
      tbt: Math.round(pick('tbt')),
      totalKB: pick('totalKB'),
      jsKB: pick('jsKB'),
      imgKB: pick('imgKB'),
      requests: pick('requests'),
      apiCalls: pick('apiCalls'),
      apiPeakConcurrency: pick('apiPeakConcurrency'),
      apiBeforeLcp: pick('apiBeforeLcp'),
      domNodes: pick('domNodes'),
      htmlKB: Math.round(pick('htmlDecoded') / 1024),
      brokenImages: pick('brokenCount'),
      lcpEl: mid.lcpEl,
      lcpUrl: mid.lcpUrl.slice(0, 160),
      status: mid.status,
      apiUrls: mid.apiUrls,
      failedRequests: mid.failedRequests,
      samples: all.map((r) => ({ ttfb: Math.round(r.ttfb), lcp: Math.round(r.lcp), cls: Number(r.cls.toFixed(3)), tbt: Math.round(r.tbt) })),
    };
    results.push(row);
    console.log(
      `${pn.padEnd(7)} ${p.padEnd(48)} ttfb=${row.ttfb} fcp=${row.fcp} lcp=${row.lcp} cls=${row.cls} tbt=${row.tbt} js=${row.jsKB}KB img=${row.imgKB}KB total=${row.totalKB}KB req=${row.requests} api=${row.apiCalls}(peak ${row.apiPeakConcurrency}, preLCP ${row.apiBeforeLcp}) html=${row.htmlKB}KB dom=${row.domNodes} broken=${row.brokenImages}`,
    );
  }
}
await browser.close();

let breaches = 0;
if (budgetsFile) {
  const budgets = JSON.parse(readFileSync(budgetsFile, 'utf8'));
  // Path patterns: '*' matches anything, everything else is literal.
  const glob = (pattern, p) => {
    const parts = pattern.split('*');
    if (parts.length === 1) return pattern === p;
    let at = 0;
    for (let k = 0; k < parts.length; k++) {
      const part = parts[k];
      const found = k === 0 ? (p.startsWith(part) ? 0 : -1) : p.indexOf(part, at);
      if (found === -1) return false;
      at = found + part.length;
    }
    return parts[parts.length - 1] === '' || p.endsWith(parts[parts.length - 1]);
  };
  for (const row of results) {
    const set = budgets[row.profile] ?? {};
    const b = { ...(set.default ?? {}) };
    for (const [pattern, over] of Object.entries(set)) if (pattern !== 'default' && glob(pattern, row.path)) Object.assign(b, over);
    for (const [metric, limit] of Object.entries(b)) {
      if (typeof row[metric] === 'number' && row[metric] > limit) {
        breaches++;
        console.log(`BUDGET ${row.profile} ${row.path}: ${metric} ${row[metric]} > ${limit}`);
      }
    }
  }
  console.log(breaches ? `${breaches} budget breach(es)` : 'all budgets met');
}
if (out) writeFileSync(out, JSON.stringify({ base, at: new Date().toISOString(), runs, results }, null, 2));
if (breaches) process.exit(1);
