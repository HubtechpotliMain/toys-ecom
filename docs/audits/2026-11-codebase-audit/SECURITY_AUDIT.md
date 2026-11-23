# Security Audit

**Date:** 22 Nov 2026

**Method:** static review of `apps/api`, `apps/web`, `apps/admin`, `.github/workflows`, Railway config and env schemas. Read-only GitHub CLI queries checked repo visibility and workflow runs.

**Not done:** no penetration testing, no requests to production auth endpoints, no `.env` files read. Items marked ✅ were re-checked by hand during this audit. **UNVERIFIED** means it depends on production configuration I cannot see.

---

## 1. Summary

The platform has a solid security baseline:

- **Request pipeline:** a global guard chain — throttler → DB rate limit → signed request → CSRF → JWT → admin auth → permissions → step-up (`apps/api/src/app.module.ts:125-136`).
- **Input validation:** a global whitelist `ValidationPipe`.
- **Admin sessions:** bound to an HttpOnly cookie with security-version checks and lockout.
- **Payment webhooks:** HMAC-verified and timing-safe.
- **Secrets:** OTPs and tokens are hashed, and no SQL injection was found.

There are still **two P0 items** — one is a security hole, the other a reliability gap — and **five P1 items** to fix first.

---

## 2. Findings

### P0 — critical

| ID | Finding | Evidence | Fix |
|---|---|---|---|
| SEC-1 ✅ | **Account takeover through the OAuth callback.** `POST /v1/auth/oauth/:provider/callback` is `@Public`. If the body has a `profile` but no `code`, `completeOAuth` only rejects it when that provider's client ID **and** secret are both configured. Otherwise `linkAndIssue` finds the user by the supplied email, links the attacker's identity and issues a session. Providers are google, apple, facebook and github, and all their credentials are optional. | `apps/api/src/modules/security/engines/oauth-engine.service.ts:74-110,160-166`; `apps/api/src/modules/auth/auth.controller.ts` ~281-300; `env.schema.ts:131-138` | Reject a client-supplied `profile` whenever `NODE_ENV=production`, and reject unconfigured providers outright. **This is a few lines and should ship before anything else.** Afterwards, check `oauth_identities` for links that were never backed by a code exchange. |
| SEC-2 ✅ | **There is no working automated database backup.** The daily **Ops Backup** workflow reports *success*, but its `Database dump`, `Upload artifact` and alert steps are **skipped** on every run, because the `DATABASE_URL` secret is not set. Zero `db-backup-*` artifacts exist. The local script `backup-database.mjs` would also fail on a real database (DATABASE_AUDIT DB-5). If the secret is ever set, the dump becomes an **unencrypted** 14-day GitHub artifact containing all customer data. The repositories are private, so the exposure would be limited to collaborators. | `.github/workflows/ops-backup.yml:50-71`; run 45007573421 (22 Nov 2026), steps skipped; `gh api …/actions/artifacts` → 0 db-backup artifacts | The owner should confirm today whether Railway's own Postgres backups or point-in-time recovery are enabled. Then replace the workflow with an encrypted (`age`/GPG) `pg_dump -Fc` uploaded to R2 with retention. Make the job **fail** when the secret is missing, and run a monthly restore drill. |

### P1 — high

| ID | Finding | Evidence | Fix |
|---|---|---|---|
| SEC-3 | **Rate limits are effectively global for anonymous shoppers.** Browser calls go through `/api/proxy` on Vercel, so `req.ip` is the Vercel egress IP. `DbRateLimitGuard` runs before `JwtAuthGuard`, so it always keys by IP. Every guest behind one Vercel IP shares these limits: OTP send 10/min, OTP verify 5/min, order track 5/min, and search 60/min. The render key bypasses only `AppThrottlerGuard`. | `apps/web/app/api/proxy/[...path]/route.ts`; `apps/api/src/main.ts` (trust proxy 1); `app.module.ts:125-129`; `database/drizzle/0044_performance_platform.sql:97-114` | Have the proxy forward the shopper's IP in a signed header, and key both guards on it. Honour the render key in `DbRateLimitGuard` too. |
| SEC-4 | **The JWT access secret is reused for other purposes.** `apiSigningSecret` and `fieldEncryptionKey` fall back to `JWT_ACCESS_SECRET`, and so does the storefront revalidation secret, on both the API and Vercel. The web route also accepts `?secret=` in the URL. | `apps/api/src/config/config.service.ts:482-491`; `apps/api/src/common/storefront-revalidate.ts:25`; `apps/web/app/api/revalidate/route.ts:21-24` | Make `REVALIDATE_SECRET`, `API_SIGNING_SECRET` and `FIELD_ENCRYPTION_KEY` mandatory in production (`assertProductionSecrets`). Remove the fallbacks and the query-string secret. |
| SEC-5 | **OAuth email linking trusts unverified emails, and `state` is never checked** (login CSRF). | `oauth-engine.service.ts:164-166`; `auth.controller.ts` ~271-279 | Require `email_verified` from the provider, and validate `state`. |
| SEC-6 | **Public AI endpoints have no per-route throttle and no spend cap.** `gift-finder/recommend`, `search/ai`, `assistant/chat`, `support/assistant` and `support/assistant/escalate` are all `@Public`, with only the global 300/min per IP. There is no AI budget cap anywhere. | `apps/api/src/modules/ai/customer-ai.controller.ts:52-85` | Add `@Throttle` per route, a daily token and spend cap enforced in `AiGatewayService`, and a captcha or proof-of-work for anonymous chat. **This is required before any Claude key is connected.** |
| SEC-7 | **CI→API ops calls are all rejected.** `ops/ci/*` and `quality/ci/*` require `@RequireSignedRequest()`, but no workflow or script signs its requests, and `curl` without `-f` hides the 401. Deploy and backup records and failure alerts are silently lost. | `apps/api/src/modules/ops/ops.controller.ts:99-170`; `.github/workflows/{ops-backup,deploy-api,deploy-rollback}.yml`; `scripts/quality/quality-gate.mjs` | Add HMAC signing to the scripts, and use `curl -f`. |
| SEC-8 ✅ | **Draft and unpublished products are publicly readable** through `GET /v1/products/:slugOrId`, which applies no status or `is_active` filter. This also lets unreviewed AI content leak. | `apps/api/src/modules/pim/product-view.assembler.ts:61-73`; `catalog/catalog.service.ts:961` | Return 404 unless the product is active and published. Wire up the existing `verifyPreviewToken`, using a constant-time compare. |
| SEC-9 ✅ | **Open redirect** on `/login` and `/register` for signed-in users. | `apps/web/middleware.ts:202-203` | Accept only same-origin relative paths that start with `/` and not `//`. |

### P2 — medium

1. **Throttle bypass:** any path containing `/health` skips both rate-limit guards. Use exact prefix matching.
2. **Public routes that write to the database:**
   - `GET /v1/ops/health` writes a snapshot on every call.
   - Unsigned Cashfree payloads are stored before they are rejected.
   - `cms contact` takes an `@Body() Record<string,unknown>`, which bypasses whitelist validation.
   - `CAPTCHA_PROVIDER` defaults to `stub`.
3. **Step-up authentication is missing** on refunds (`payments.controller.ts:60-67`; refunds are also not attributed to an admin), `returns/*/refund`, customer, order and analytics exports. The order export has no actor in the audit log.
4. **No Content Security Policy** on web or admin (`apps/web/next.config.ts:90-104` says "No CSP here yet"). The admin access token is stored in `localStorage` (`apps/admin/lib/api-client.ts:138`).
5. **The storefront proxy relies only on SameSite=Lax** for CSRF, with no Origin check.
6. **Secrets and PII in logs:**
   - Query strings are logged, which includes email-verify tokens and `guestPhone`.
   - `auth.helpers.ts:212` logs OTPs and magic links when `RESEND_API_KEY` is missing.
   - `email-queue-processor.service.ts:128` logs recipients.
7. **Migrations can run concurrently.** Both the API and the worker run `run-migrate.cjs` and `applyPendingMigrations()` on boot, with no advisory lock.
8. **Deploy safety is weak:**
   - `deploy-rollback.yml` redeploys the *current* build instead of rolling back.
   - `deploy-web.yml` and `deploy-admin.yml` have no `needs: ci`.
   - The health gate accepts `degraded`.
   - `${{ inputs.reason }}` is interpolated directly into a shell step (script injection).
9. **Upload hardening:**
   - The customer presign URL does not bind `ContentLength`.
   - The presigned path skips magic-byte checks.
   - The commit endpoint trusts the client-supplied `publicUrl` and `sha256`.
   - SVG is allowed on the public bucket with no sanitiser.
10. **The CORS Vercel preview regex** with credentials would match a Vercel project someone else creates (`config/cors.utils.ts`).
11. **Sessions are long-lived:** 180 days for admins, and 180-day remember-me for customers.
12. **AI prompt-injection detection only logs** (`AI_STRICT_SECURITY` is off by default). Full prompts and responses, including customer chat, are stored without PII scrubbing. The SSRF guard on image fetches checks hostnames literally (`apps/api/src/modules/ai/services/image-fetch.ts:8-17`).

### P3 — low

- **OTP generation:** modulo bias, unsalted SHA-256, and a non-constant-time compare. All are mitigated by the 10-minute expiry and 5-attempt limit.
- **Logout:** clearing cookies ignores `COOKIE_DOMAIN`.
- **`GET /v1/ops/metrics`** is public.
- **WhatsApp alerts** are queued, but nothing consumes the queue.
- **`security-owasp.yml`** runs `pnpm audit … || true`, so it never fails.
- **Repository hygiene:**
  - About 61 untracked 0-byte junk files exist, created by a tool hook's shell redirect.
  - Several junk files with shell metacharacters in their names are **committed**: `apps/web/$(curl`, `apps/api/src/modules/shipping/({,`, root `now()`.
  - `.swarm/memory.db` (SQLite) is committed.
  - `patch_api.js` is committed and has a hard-coded path and a syntax error.
  - All of these should be removed in one reviewed commit.

---

## 3. Questions answered

| Area | Status |
|---|---|
| API key protection | **Implemented.** `OPENAI_API_KEY` and `GEMINI_API_KEY` are server-only. No `.env` file is tracked. No `NEXT_PUBLIC_*` variable carries a secret. `.npmrc*` and `.mcp.json` contain no tokens. |
| Database security | **Partial.** Parameterised queries throughout, and no injection found. PII is stored in plaintext (relying on disk encryption). No log retention. Backups: SEC-2. |
| Input validation | **Implemented, with gaps.** Global whitelist pipe. `Record<string,unknown>` bodies on webhooks, `cms contact` and `checkout confirm-cod` bypass it. |
| Authentication | **Implemented, with defects.** Customer: JWT plus rotating refresh tokens with reuse detection. Admin: strong. OAuth: SEC-1 and SEC-5. |
| Authorization | **Implemented.** No IDOR found. Customer resources are scoped to their owner. Admin permissions are resolved from the database. Every `/admin/*` route I checked has `@AdminOnly`. |
| Rate limiting | **Needs improvement.** SEC-3, SEC-6, P2-1. |
| Webhook verification | **Implemented.** Cashfree: HMAC over timestamp plus raw body, 300 s window, deduplication, amount check. Shiprocket: constant-time token check plus payload-hash idempotency. Webhooks do not reject future timestamps. |
| SQL injection | **No issue found.** Every `sql.raw` call takes whitelisted or constant input. |
| Customer data protection | **Partial.** See P2-6 and the PII notes in DATABASE_AUDIT §6. |

---

## 4. AI-specific security rules for the new Claude integration

These are the rules that let an LLM help **without** having unrestricted production access:

1. **The model never gets database or deployment credentials.** Claude returns JSON only. A NestJS service validates it against a zod schema and writes it through the existing `PimService` methods. Those methods add audit, provenance and version snapshots.
2. **Allow-list of AI-writable fields.** SEO title, meta description, short and long description, selling points, FAQs, image alt text, and search keywords.
   - **Never writable by AI:** price, MRP, stock, slug and URL, status and `is_active`, category, age range, compliance and warranty, specifications. AI may only *suggest* specifications, and a human must approve them.
3. **Anthropic API key:** stored as a Railway secret on the API and worker services only. Server-side calls only. Use a separate key for evaluation runs, and set a spend limit in the Anthropic Console.
4. **Prompt-injection hygiene:** product data from suppliers or CSV files goes inside clearly delimited data blocks, never into system instructions. Turn on `AI_STRICT_SECURITY` for customer-facing chat.
5. **PII:** never send customer data to the model in content-generation jobs. Redact phone and email patterns before writing `ai_request_logs`. Set a 90-day retention period.
