# Implementation log: Phase 0 and Track B

**Date:** 23 Nov 2026 · **Branch:** `claude/phase0-trackb` (worktree `.claude/worktrees/phase0-trackb`)

**Status:** code and tests only. Nothing is committed, deployed or run against production. No Claude credit has been spent.

## Phase 0

| Plan item | Change | Files | Test |
|---|---|---|---|
| 0.1 OAuth takeover (P0) | The callback accepts a client-supplied `profile` only when `NODE_ENV=test` and the provider has no credentials. Everywhere else a code exchange is required. | `security/engines/oauth-engine.service.ts` | `test/oauth-callback-security.spec.ts`: fails on the old code |
| 0.2 Backups (P0) | `ops-backup.yml` fails when `DATABASE_URL` is missing. It takes a `pg_dump -Fc` with the newest PGDG client, checks it has data for 100 or more tables using `pg_restore --list`, can encrypt it with `age`, can copy it to R2, and alerts on failure. `backup-database.mjs` now writes straight to a file, so it no longer hits the 1 MiB buffer; it no longer posts "verified" records for local files. | `.github/workflows/ops-backup.yml`, `apps/api/scripts/ops/backup-database.mjs` | YAML parses and the script passes a syntax check. **Neither has run**: it needs the secrets, and no `pg_dump` is available locally. |
| 0.3 Migration 0081 (P0) | `0081_absurd_speed.sql` is now `SELECT 1;`; tag and `when` are unchanged, so the production ledger is unaffected. The 0081 snapshot was rebuilt from the 0080 snapshot (315 tables). A CI test rejects `DROP TABLE` / `DROP SCHEMA` / `TRUNCATE` in any journaled migration unless it is allow-listed. | `database/drizzle/0081_*`, `database/tests/destructive-migrations.test.ts` | The guard fails on the original 0081 and passes on the fix |
| 0.4 Draft products public (P1) | The public PDP returns 404 unless `is_active`, the same rule the listing uses. Admin reads are unchanged. | `pim/product-view.assembler.ts`, `catalog/catalog.service.ts` | `test/public-pdp-visibility.spec.ts` checks the generated SQL |
| 0.5 Missing letter "s" (P1) | `/s+/g` → `/\s+/g` | `CmsPageContent.tsx`, `PolicyContent.tsx` | `apps/web/lib/__tests__/phase0-storefront-fixes.test.ts` |
| 0.6 Open redirect (P1) | New `safeRedirectPath`, used by the middleware and `LoginForm`. It also refuses `/\evil` and control characters. | `apps/web/lib/safe-redirect.ts`, `middleware.ts`, `LoginForm.tsx` | Same test file, including a middleware round-trip |
| 0.7 Rate-limit bypass (P1) | Only real probe paths skip rate limits: `/v1/health…`, `/v1/ops/health`, `/v1/ops/metrics`. | `common/guards/probe-paths.ts` + both guards | `test/probe-paths.spec.ts` |
| Wizard safety switch | "Generate All Content / Description / Highlights / FAQ / Specs / Attributes / Title" are removed from the wizard. The server refuses the live-writing job unless `AI_PRODUCT_COMPLETE_LIVE_WRITES=true`. SEO and alt text are unchanged. | `wizard-config.ts`, `EnterpriseProductWizard.tsx`, `product-complete.service.ts`, env | `test/product-complete-switch.spec.ts`, `wizard-ai-actions.test.ts` |
| 0.8 Repository cleanup | **Not done.** It touches the shared main checkout. | — | — |

## Track B (Claude content drafts)

| Plan item | What was built | Files |
|---|---|---|
| B1 Adapter | `ClaudeClientService` uses the official `@anthropic-ai/sdk` 1.12.0. **Deviation:** Claude is *not* added to the gateway's failover chain, because a gateway fallback would bypass the spend cap and could spend the credit on customer chat. All Claude calls go through `ClaudeContentService`. | `ai/claude/claude-client.service.ts`, `apps/api/package.json`, lockfile |
| B2 Task + schema | `product_content_pack` uses a zod (v4) schema. It is sent as `output_config.format` (JSON schema) with `effort: 'high'` and no sampling parameters, then re-validated with zod. | `ai/claude/content-pack.task.ts`, `content-pack.drafts.ts` |
| B3 Prompt + validator | The prompt `content_pack.v1` is in code, not the database. It states the no-invention rules from CLAUDE_API_ARCHITECTURE §2.6 and contains no per-request data, so it can be cached. Facts come from the assembled product view; content an earlier AI run wrote is excluded. A deterministic validator flags ages, materials, measurements, batteries, certifications, warranty, origin, safety superlatives, prices and HTML that the structured facts do not support. | `content-pack.task.ts`, `claims.validator.ts` |
| B4 Cost + cap | Claude prices cover cache reads and writes and the batch discount; unknown models throw. The cap (`AI_CLAUDE_BUDGET_USD`, default $90) is checked against recorded spend plus the reservations of open batches before every call or batch. Calls are logged to `ai_request_logs` with `provider = 'claude'`; cache tokens go in `metadata`. No migration was needed. | `claude-pricing.ts`, `claude.repository.ts` |
| B5 Batch runner | Submits one Message Batch for any product list or for "all active products". It stores the batch in `ai_jobs` with status `submitted`, which the AI worker never claims. "Check" collects results **by `custom_id`**, writes drafts once, and records the actual cost. | `claude-content.service.ts`, `claude.repository.ts` |
| B5 Approve | Approval now handles `key_features`, `faqs` and `focus_keyword` (through PIM), and treats `missing_facts` as a note. The audit log records the value being replaced for every content type. | `services/ai-content.service.ts` |
| B6 Eval | A script runs the content pack on a fixed list of products for each model without writing anything. It produces a blind CSV for staff, a key file and a cost summary, and has a `--dry-run` cost mode. **Not run yet.** | `apps/api/scripts/ai-eval/run-content-eval.mjs` |
| B8 Review UI | New admin page `/ai/claude-drafts` with spend, the whole-catalogue estimate and submit, batch status with a Check button, and a review queue. Each field shows the live value beside the draft, the fact-check flags and Approve / Edit / Reject. | `app/(dashboard)/ai/claude-drafts/page.tsx`, `components/ai/claude-draft-field.tsx`, `lib/api/claude.ts`, nav |

Admin endpoints are under `/v1/admin/ai/claude/*`:
- `budget`
- `content-pack`
- `batches/plan`, `batches/plan-all`
- `batches`, `batches/all`
- `batches/:id/refresh`
- `review`
- `drafts/:id/approve`, `drafts/:id/reject`

None of them writes to a product except approve.

## Verification

| Package | Tests | Typecheck |
|---|---|---|
| API | 1366 passed, 12 skipped | clean |
| Database | 158 passed | clean |
| Web | 350 passed | clean |
| Admin (`test:unit`) | 287 vitest + 66 node:test passed | clean |

## Before deploy (owner)

1. GitHub secrets: `DATABASE_URL` (a read-only role is enough) and `BACKUP_AGE_RECIPIENT`. Optionally add `BACKUP_R2_*`. Then run Ops Backup once by hand and confirm the artifact.
2. Railway (API and worker): `ANTHROPIC_API_KEY`, `AI_CLAUDE_ENABLED=true`. Optionally `AI_CLAUDE_BUDGET_USD` and `CLAUDE_CONTENT_MODEL`.
3. Leave `AI_PRODUCT_COMPLETE_LIVE_WRITES` unset.
4. After deploy: a product with `is_active = false` now returns 404 publicly. A product that is active but in `status = draft` stays visible, as it already was in the listing.
5. Still open from 0.1: audit `oauth_identities` for links created through the profile path.
