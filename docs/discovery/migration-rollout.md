# Discovery Migration Rollout

## Phase 1 (foundation)

1. Run migration `0004_discovery.sql`
2. Seed pilot dimensions (age, interest, occasion, budget)
3. Deploy API with discovery module
4. Deploy web with Explore nav (no redirects required)

## Backward compatibility

- `/categories` and `/categories/[slug]` remain functional
- `/collections/[slug]` unchanged
- `/products?brand=` unchanged
- Homepage sections updated to link to `/explore/age/*` instead of `?age=`

## No breaking API changes

Existing `GET /homepage`, `GET /products`, `GET /collections` responses extended, not removed.
