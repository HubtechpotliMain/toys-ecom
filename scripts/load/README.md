# Load testing

## Before you run anything

**Never point these at production.** The storefront profile drives the
add-to-cart path, which writes. Use staging with a representative catalog — a
run against ten seeded products tells you nothing about how the real query plans
behave.

Install k6: <https://grafana.com/docs/k6/latest/set-up/install-k6/>

## Establishing the baseline

The performance work in this repository was measured from source and from build
output, not from a running system. Before optimising further, capture what the
deployed system actually does:

```bash
# 1. Confirm the script and environment agree
SCENARIO=smoke BASE_URL=https://staging-api.example.com k6 run scripts/load/storefront.k6.js

# 2. The real baseline
BASE_URL=https://staging-api.example.com \
PRODUCT_SLUGS=wooden-train-set,plush-elephant,rc-racer \
CATEGORY_SLUGS=soft-toys,educational \
k6 run --out json=baseline.json scripts/load/storefront.k6.js
```

Capture alongside it, from the same window:

- Railway API CPU, memory and **event-loop lag**
- Postgres CPU, connection count, and `pg_stat_statements` top queries by total time
- Redis command rate and hit ratio
- Queue depth and failed-job count

Without those four, a k6 number tells you that something is slow but not what.

## Reading the result

The thresholds in the script are budgets, not observations. k6 exits non-zero
when one fails, so this can gate a deploy.

Two checks matter more than the latency numbers:

- **`pdp cache scope is correct`** — an anonymous product request must be
  shareable (`s-maxage`) and an identified one must be `private`. If this
  fails, one shopper's personalised response can be served to another.
- **`kj_cdn_cache_hit`** — the point of most of this work. A low hit rate on
  homepage and PDP means something reintroduced a per-visitor cache key.

## Claims this evidence can support

State concurrency only as "sustained N VUs at P95 X ms with an error rate below
Y on <date>, against <environment>". A peak VU count on its own says nothing:
10,000 VUs with a 40% error rate is not capacity.

## Interpreting a failure

| Symptom | Look at first |
| --- | --- |
| P95 rises with VUs, CPU flat | Postgres connections — the pool is 10 by default |
| P99 spikes on a sawtooth | Cache stampede; check single-flight is in the path |
| Errors cluster at one VU step | Rate limiting, or the pool self-deadlock in checkout |
| Latency fine, event-loop lag high | CPU work on the request path — likely `sharp`; split the worker service |
| Homepage slow, PDP fast | Homepage cache not warming; check `catalog:homepage:v1` |
