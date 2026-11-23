# Database Audit — PostgreSQL + Drizzle

**Date:** 22 Nov 2026
**Method:** read-only review of `database/src/schema/**` (34 files, 324 `pgTable`s), `database/drizzle/**` (98 SQL migrations, journal, 7 snapshots), `database/scripts/run-migrate.cjs`, `database/src/index.ts`, and the API repositories.
**Not done:** no live database connection was made. Every statement about production state is marked **UNVERIFIED** unless it comes from earlier recorded operations notes.

Items marked ✅ were re-checked by hand in the code during this audit.

---

## 1. Critical findings

| ID | Priority | Finding | Evidence | Business impact |
|---|---|---|---|---|
| DB-1 ✅ | **P0** | Migration `0081_absurd_speed.sql` is a 587-line drizzle-kit diff. It contains **292 `DROP TABLE … CASCADE`** statements and **0 `CREATE TABLE`**: products, orders, transactions, invoices, audit_logs, media_assets and every `ai_*` table. It is in the journal (`meta/_journal.json`, tag at line 569). Production skipped it only because of the journal `when` regression (DB-3). | `database/drizzle/0081_absurd_speed.sql:293-584`; `run-migrate.cjs:232,256` comments | Any fresh database built by `migrate()` would destroy the schema at step 81. That covers a new environment, a CI database, a staging copy, or a disaster-recovery rebuild. |
| DB-2 | **P0** | `meta/0081_snapshot.json` describes only 23 tables, while `0080_snapshot.json` describes 315. | snapshot node counts | The next `pnpm db:generate` will diff 324 tables against 23 and emit either ~300 `CREATE TABLE` statements or another destructive diff. |
| DB-3 | P1 | Journal `when` regressions: idx 31–57 are dated 2025, below 0030 (2026-07-18), and idx 80–87 are below 0079. Drizzle's watermark silently skipped them, and they were hand-applied. The guard test compares adjacent pairs only. | `meta/_journal.json`; `database/tests/schema-drift.test.ts:155-177` | `pnpm db:migrate` looks successful while doing nothing. The production ledger has fewer rows than the journal. Earlier notes listed only 0031–0049 as skipped; 0050–0057 are also below the watermark. |
| DB-4 ✅ | P1 | Delete-then-insert without a transaction. `pim.repository.ts` has **zero** `transaction(` calls. | `apps/api/src/modules/pim/pim.repository.ts:277-295` (`replaceMedia`), `:306-324` (`replaceSpecifications`), `:326-337`, `:598-602` (`setProductCollections`) | One failed insert leaves a live product with **no images or no specifications**. |
| DB-5 ✅ | P1 | The backup script cannot back up a real database. | `apps/api/scripts/ops/backup-database.mjs:25` — `spawnSync('pg_dump',[url])` uses the default 1 MiB `maxBuffer`; the URL appears in argv; plain SQL is written to local disk; `verified: true` is hard-coded (`:43-54`). No restore script exists. | You cannot assume a usable backup exists until Railway's own backups are confirmed. |
| DB-6 | P1 | Schema-as-code drift. **44 indexes**, the `products` CHECK constraints, the `media_assets.folder_id` FK, `ai_prompt_versions UNIQUE(template_id,version)` and `uq_coupon_usage_coupon_order` exist only in SQL. | grep of SQL `CREATE INDEX` names vs TS `index()` | A regenerate would drop them. |
| DB-7 ✅ | P2 | `findProductBySlug` matches `lower(slug) = lower($1)`, but no `lower(slug)` index exists. `uq_products_slug` is case-sensitive. | `apps/api/src/modules/catalog/catalog.repository.ts:1027`; `pim/product-view.assembler.ts:61-73` | Every PDP lookup is a sequential scan, which is acceptable at about 750 rows. "Foo" and "foo" can coexist. |
| DB-8 | P2 | The guest order-tracking lookup uses `ilike(orders.orderNumber, input)` with `%`/`_` unescaped. | `orders.repository.ts:30-34`; `orders.controller.ts:17-20` | Wildcard matching on a public endpoint (order enumeration risk) and a forced sequential scan. |
| DB-9 | P2 | `otp_codes.max_attempts` is `integer` in TS and in 0080, but `varchar(3)` in 0082 and `run-migrate.cjs:836`. | as cited | The production type depends on which ran first (UNVERIFIED). |
| DB-10 | P2 | Product version restore puts back only 7 text columns. Snapshots are taken only at workflow transitions, never on ordinary edits. The version number is `max+1` computed outside a transaction. | `plm/governance/product-version.service.ts:16-20,63-76`; `plm-governance.repository.ts:212-227` | There is no true rollback of AI or bulk edits. `docs/database/08-versioning.md` claims price rollback, which the code does not do. |

---

## 2. Product data model, as relevant to AI content

| Concern | Where it lives | Observation |
|---|---|---|
| SEO | `products.meta_*` (`catalog.ts:115-119`); `product_seo` (`pim.ts:296-321`: meta, OG, twitter, robots, `seo_score`, `generated_by_ai`, `approved_by`, `generated_at`, `locale`); generic `seo_metadata` (`cms.ts:456-490`) | Three stores. `PimDualWriteService` mirrors `product_seo` into `products.meta_*`. The read model prefers `product_seo` (`product-view.assembler.ts:340-361`). |
| Descriptions | `products.description`, `short_description` varchar(500); `product_content(section, items jsonb, locale, generated_by_ai)` unique (product, section, locale) (`pim.ts:205-224`) | AI writes `product_content`. Section keys are inconsistent: the AI and wizard write `box_contents`, but intelligence checks `whats_included`. |
| Specifications | `product_specifications` (free-form, no unique key); `product_attribute_values` (typed EAV, `value_number` is **varchar(60)**); legacy `product_attributes` (unused); `product_variants.attributes` jsonb | Four mechanisms. AI "specifications" replace the free-form table wholesale. |
| Facts the AI must not invent | `age_min/age_max` int (months; no `min ≤ max` CHECK); `safety_certifications` jsonb; variant `weight_grams`, `length/width/height_cm`; `product_compliance` (country of origin, manufacturer, importer, `bis_number`, licence, safety warning, **warranty**, return policy); `product_variants.barcode/mpn` | There is **no material column**. Material must come from attributes or specs. |
| Images | Legacy `product_images` (url, alt 255, width, height, blur_hash, sort_order; `variant_id` without FK); DAM `media_assets` (r2_key, mime, size, width, height, **sha256**, **phash**, alt_text, caption) (`media.ts:25-65`); `product_media` (role, sort, variant) (`pim.ts:258-290`) | Two parallel stores. The sha256 index is non-unique, and the phash btree cannot do similarity search. Alt text is global per asset, not per product. |
| Provenance / locks | Only the booleans `product_content.generated_by_ai` and `product_seo.generated_by_ai` (`pim.ts:216,313`) | **No per-field source, lock, or "edited by human" marker.** Nothing in the schema can protect a manual edit from regeneration. |
| Quality | `product_intelligence` (dimension scores + breakdown, `pim.ts:358-379`); `catalog_rules` (`pim.ts:447-479`) | The scores exist. Catalog rules are not enforced at publish (see GAP_ANALYSIS). |
| AI | 14 tables in `ai.ts`. In use: `ai_jobs`, `ai_request_logs`, `ai_generated_content`, `ai_prompt_templates`, `ai_prompt_versions`, `ai_providers`, `ai_cost_daily`. | Unused: `ai_product_descriptions`, `ai_prompt_history`, `ai_cache`, `ai_recommendations`, `ai_embeddings_metadata`. No pgvector. `ai_request_logs` stores full prompts and responses with no retention policy. |

---

## 3. Migrations and boot process

- **Files:** 98 SQL files plus 14 down files; 96 journal entries.
  - `0002` is missing. Journal idx 30 is missing.
  - There are two `0064_*` files. The orphans `0064_announcement_items.sql` and `0086_announcement_items.sql` are not in the journal.
  - Only 7 snapshots exist (0000, 0001, 0003, 0058, 0064, 0080, 0081).
- **Railway boot runs `database/scripts/run-migrate.cjs` (919 lines) every time:** `preMigrateSchema` → `migrate()` → `ensureCriticalSchema` (`:867-905`). The last step:
  - re-executes 0034, 0076, 0037 and 0070 from disk on every boot;
  - runs dozens of `ALTER TABLE … ADD COLUMN IF NOT EXISTS`, which take ACCESS EXCLUSIVE locks even when they change nothing;
  - deletes otp_codes duplicates (`:849`).
  - **No `lock_timeout`** is set, so a boot can stall traffic behind a long transaction.
- **A second entrypoint** (`database/src/migrate.ts`) runs plain `migrate()` without the self-heal steps.
- **`packages/db`** is a stale duplicate package with its own schema and journal (`0000_calm_sabra.sql`). Nothing depends on it, but running `pnpm --filter @repo/db migrate` would apply a different history to the same `DATABASE_URL`.

## 4. Connection pool, transactions and queries

- **Pool:** postgres.js, `DATABASE_POOL_MAX` default 10, `statement_timeout` 15 s, `idle_in_transaction_session_timeout` 10 s, `max_lifetime` 30 min (`database/src/index.ts:45-93`). SSL relies on `sslmode` in the URL (UNVERIFIED).
- **Transactions:** `withRetryableTransaction` (`lib/transactions.ts:30-80`) retries deadlocks and serialisation failures. It is used at about 30 sites (checkout, cart, inventory, orders, refunds, WMS, CMS, pricing). It is **not** used in PIM replace operations, the publish chain, version snapshots, or the media commit.
- **Raw SQL:** every `sql.raw` call is whitelisted or constant. **No SQL injection was found.** The LIKE patterns at `catalog.repository.ts:343,469` and `orders.repository.ts:34` are not escaped.
- **Queries:** `SELECT *` via `db.select()` is widespread (28 in catalog, 25 in pim). Combined with schema drift, one missing column breaks every read of that table; this caused the coupons and CMS publish incidents.
- **Search:** an `ILIKE` OR-chain across name, search-meta jsonb text and category EXISTS (`catalog.repository.ts:780-811`). It largely defeats the single trigram index (`0075`). No full-text search index exists.

## 5. Data integrity

- **Good:** money is `numeric(12,2)` everywhere; timestamps are all `timestamptz`; most uniques are partial on `deleted_at IS NULL`.
- **Weak:**
  - Status columns are free `varchar` with no CHECK (the products CHECK is SQL-only).
  - `brand_pim_defaults.default_gst_rate` is varchar.
  - No `age_min ≤ age_max` or variant `price ≥ 0` CHECK.
  - `coupons.code`, `product_variants.sku` and `admin_users.email` use plain uniques despite soft delete.
  - Polymorphic `entity_id` columns (SEO, AI, audit, media usage) have no FK.

## 6. Customer data (PII)

- **Plaintext:** users (email, phone, name), addresses, order shipping and billing JSON, invoices, email/SMS/WhatsApp queues, search logs, and `ai_request_logs.response` (which includes customer chat with the shopping assistant).
- **Hashed or encrypted:** passwords, OTPs, refresh tokens, admin sessions, API keys, admin TOTP (AES-GCM), OAuth tokens.
- **No retention or TTL** exists for any log table.

## 7. Recommendations

| # | Priority | Change | Files | Complexity | Tests |
|---|---|---|---|---|---|
| 1 | P0 | Replace the body of `0081_absurd_speed.sql` with `SELECT 1;`, keeping the tag and `when`. Rebuild `0081_snapshot.json` from the current schema, or create a fresh baseline. Add a CI check that fails on `DROP TABLE` in any journaled migration without an allowlist. | `database/drizzle/0081_absurd_speed.sql`, `meta/0081_snapshot.json`, `database/tests/` | S | New grep test; existing `schema-drift.test.ts` |
| 2 | P0 | Prove a clean build. Run all migrations against an empty Postgres or PGlite in CI, and assert the table count equals the TS model count. | `database/tests/migrate-seed.test.ts`, `.github/workflows` | M | The test itself |
| 3 | P1 | Wrap `replaceMedia`, `replaceSpecifications`, `setProductCollections`, `setBrandScopes` and the reorder loops in `withRetryableTransaction`. | `pim.repository.ts`, `catalog.repository.ts` | S | Failure-injection unit tests |
| 4 | P1 | Rewrite the backup script: streaming `pg_dump -Fc`, password via environment rather than argv, encrypted upload to R2 with retention, `verified` only after `pg_restore --list`. Schedule a restore drill. | `apps/api/scripts/ops/backup-database.mjs`, `docs/runbooks` | M | Restore drill into a scratch database |
| 5 | P1 | Add per-field provenance for AI-writable fields: `source` (manual / ai / import), `locked`, `ai_generated_at` and `prompt_version_id` on `product_seo` and `product_content`, plus an `product_field_provenance` side table for specs, alt text and FAQs. **This is the database foundation for "never overwrite manual edits".** | new migration; `pim.ts` | M | Migration replay test on PGlite |
| 6 | P1 | Snapshot every PIM table (`product_seo`, `product_content`, `product_media`, specs, attribute values, compliance) before any AI or bulk write. Restore all snapshotted fields, and compute the version number inside a transaction. | `product-version.service.ts`, `plm-governance.repository.ts` | M | Snapshot → modify → restore round-trip |
| 7 | P2 | Bring the TS schema to parity with production. Add the 44 indexes, CHECKs and FKs, and make `otp_codes.max_attempts` consistently integer. | `database/src/schema/*` | M | Schema-drift test against a copy of production |
| 8 | P2 | Add a unique index on `products(lower(slug)) WHERE deleted_at IS NULL` and normalise slugs on write. Make guest order tracking an exact match, and validate the DTO. | migration, `catalog.repository.ts`, `orders.repository.ts` | S | Unit tests |
| 9 | P2 | Set `lock_timeout` in the boot migrator. Move the per-boot replays and the OTP delete into one-off migrations. | `run-migrate.cjs` | M | Boot test against PGlite |
| 10 | P3 | Choose one SEO store (`product_seo`) and one image store (`product_media`); deprecate the others. Delete `packages/db`, the orphan migrations and `database/e.when))`. Add retention jobs for `ai_request_logs`, `search_logs` and the queue tables. | several | M | — |

**Never run any of these against production without a verified backup.** Apply them first to a copy, then record the ledger row with `created_at = <journal when>`, as described in `database/tests/schema-drift.test.ts`.
