# Bulk Upload Launch Gate

**Do not begin large-scale catalog uploads until every box below is checked.**

## Code complete (engineering)

- [x] Phase A — Wizard write paths (specs, media, general, pricing/variants, content, compliance, relationships)
- [x] Phase B — Generate Complete Product (draft-only AI)
- [x] Phase C — Storefront renders care / returns / compliance / gift / FAQs
- [x] Phase D — SEO fields emitted + image sitemap + review schema
- [x] Phase E — searchMeta indexed + facets API (requires Meili env)
- [x] Phase F — Intelligence scores + recommendations
- [x] ADR-011 + migrations `0061`, `0062`
- [x] api / web / admin typecheck clean

## Ops before smoke

- [ ] Apply DB migrations `0061_upload_completeness_mpn_spec_group`, `0062_product_writer_prompt`
- [ ] Set `MEILISEARCH_HOST` (+ `SEARCH_ENABLED=true`) on staging/prod
- [ ] Reindex products into Meilisearch

## Three-persona smoke ([PRODUCTION_SMOKE_TEST.md](./PRODUCTION_SMOKE_TEST.md))

- [ ] Parent — find → decide → cart → checkout  
- [ ] Catalog — create → AI draft → health → preview → publish  
- [ ] Ops — price / stock / SEO / publish fix / recover  

## Freeze

Only after smoke is all green:

```bash
git tag -a architecture-freeze-v1 -m "V1 platform: ProductView + pre-upload lifecycle complete; three-persona smoke green"
```

- [ ] `architecture-freeze-v1` created  
- [ ] Bulk catalog upload **authorized**

## Explicitly not authorized yet

Until the Freeze section is complete, treat bulk upload as **blocked**.
