# Executive Summary — Khilona Junction Codebase Audit & AI Transformation Plan

**Date:** 22 Nov 2026 · **Phase:** 1 of 3 (audit only — nothing has been changed) · **Status:** awaiting owner approval

**Scope:** the full monorepo:
- `apps/api`: NestJS, 42 modules
- `apps/web`: Next.js storefront
- `apps/admin`: Next.js admin
- `apps/mobile`: Expo
- `database`: Drizzle, 324 tables, 98 migrations
- CI/CD

Plus 14 read-only requests to the live site and read-only GitHub workflow queries.

**Not done:**
- no production database access;
- no `.env` reads;
- no penetration testing;
- no Lighthouse/CrUX runs (tooling unavailable).

---

## 1. The headline

Khilona Junction already has more AI infrastructure than the brief assumed. Its weaknesses are **safety and automation**, not missing parts.

- **What already exists:**
  - A provider-independent AI gateway, with database-versioned prompts, failover, circuit breaker, kill switch, request/token logs and a job queue.
  - A draft-and-approve review queue for SEO.
  - Vision-based alt text.
  - A transactional product create.
  - Quality-gated publishing.
  - A strong technical-SEO base.
- **What it runs on today:** OpenAI *and* Google Gemini — not only ChatGPT. A Claude slot exists but is an unimplemented placeholder.
- **The core problems:**
  1. **Nothing is automatic.** Every AI generation is a button press. No upload, update or publish event triggers processing.
  2. **The "Generate complete" AI path writes straight to live products, with no review.** Its prompt asks for safety, warranty and specification text with no rule against inventing it, so AI can publish made-up toy specifications. Six other wizard buttons ("Generate Description", "Highlights", "FAQ", "Specs", "Suggest Attributes", "Improve Title") silently run this same full job (`EnterpriseProductWizard.tsx:1319`).
  3. **Nothing protects manual edits.** There is no per-field provenance or lock, and version restore covers only 7 columns.
  4. **No spend controls.** There is no budget cap and no schema validation of AI output, and cost reporting is inaccurate.

---

## 2. Critical issues to fix first (P0)

| # | Issue | Why it matters | Effort |
|---|---|---|---|
| 1 | **OAuth callback account takeover.** For any login provider that is not configured, an attacker can sign in as any customer by sending that customer's email (`security/engines/oauth-engine.service.ts:74-110`). | Customer accounts and order data | Small |
| 2 | **No working database backup.** The daily "Ops Backup" workflow shows green, but its dump step is skipped on every run (verified on the 22 Nov run). The backup script would also fail on a real database. Railway's own backups are unconfirmed. | Business continuity | Small to medium; **owner must check Railway today** |
| 3 | **A migration that drops all 292 tables** (`database/drizzle/0081_absurd_speed.sql`) sits in the migration journal. Production skipped it only because of a journal-ordering bug. Any fresh environment or disaster-recovery rebuild would run it. | Total data loss on rebuild | Small |

## 3. High-priority issues (P1, selected)

- **Draft and unpublished products are publicly viewable** at `/v1/products/:slug` or `/:id`, and so is unreviewed AI content.
- **Storefront:**
  - A one-character regex bug deletes every "s" from policy and CMS meta descriptions. It is live.
  - The **Google Merchant feed is missing 243 of 749 products** and is stale.
  - **Product edits never refresh the storefront cache.** Price and stock changes take 5–12 minutes to appear.
  - There is an open redirect on `/login`.
- **Data safety:** saving images or specs deletes the old rows and then inserts the new ones, outside a transaction. One failure leaves a product with no images.
- **Rate limits:**
  - They are effectively shared by all guest shoppers behind each Vercel IP, which affects OTP, order tracking and search.
  - Public AI chat endpoints have no limit and no spend cap.
- **Secret reuse:** the customer-token signing secret doubles as the revalidation, API-signing and encryption secret.

All findings, with file and line references, are in TECHNICAL_SEO_AUDIT, SECURITY_AUDIT, DATABASE_AUDIT, PERFORMANCE_AUDIT and GAP_ANALYSIS.

---

## 4. The AI plan in one paragraph

Extend the existing gateway; don't rebuild it:

- **Add** a Claude adapter, schema-validated JSON output, accurate cost tracking with hard budget caps, and Batch API support.
- **Model routing:**
  - **Claude Opus 5.5** writes the product content pack: SEO title, meta description, short and long descriptions, selling points and FAQs.
  - **Claude Sonnet 5.5** handles image analysis and alt text, and also checks the writer's facts. A different model is used on purpose.
  - Cheap deterministic code handles missing-information reports, duplicate detection and SEO monitoring.
  - Customer chat stays on Gemini.
- **Write rules:**
  - **AI writes drafts; people approve.** Price, stock, URLs, categories, ages, compliance and specifications are never AI-writable.
  - Any age, material, dimension, certification or warranty claim that is not in the product's own data is rejected automatically.
- **OpenAI** is kept as a fallback and as a contender in a 20-product, blind, human-rated comparison against Claude. The comparison decides the final model.

## 5. Budget

The $100 credit expires 3 Dec 2026. Figures are estimates for the 750-product catalogue (AI_COST_ESTIMATE.md).

| Use | Cost |
|---|---|
| 20-product comparison eval | ≈ $5 |
| Full catalogue via Batch API: Opus text + Sonnet images + Sonnet fact-check | ≈ $69 |
| Full catalogue, all-Sonnet alternative | ≈ $37 |
| Monthly after the credit expires | ≈ $8–32 (depends on new-product volume, which the code cannot tell us) |

- Current OpenAI/Gemini cost is under $0.002 per product. Claude Opus costs about 50–70× more. The comparison eval must show that the extra spend buys real quality.
- **The Claude Max subscription does not cover API calls.**

## 6. Recommended sequence

1. **Phase 0 (2–3 days):** the three P0 fixes, plus draft visibility, the regex bug, the open redirect and the health-path rate-limit bypass. Then repository cleanup.
2. **Track B (days 1–9, in parallel, to use the credits):**
   - Build the Claude adapter, schema validation, budget guard and batch runner.
   - Run the eval, then the catalogue backlog **into the review queue as drafts**.
   - Disable the unsafe "Generate complete" buttons meanwhile.
3. **Phase 1 (weeks 2–5):**
   - Field provenance and locks, full snapshots and rollback.
   - The event-driven upload pipeline.
   - Storefront revalidation, the Merchant feed rebuild and rate-limit fixes.
   - One transparent quality score.
4. **Phase 2 (weeks 5–9):** image pipeline, schema markup, PDP internal links, SEO and site monitoring, Core Web Vitals field data, GA4 funnel events, step-up authentication, CSP, schema parity.
5. **Phase 3 (week 10+):**
   - Search Console and GA4 intelligence.
   - Turning on automatic processing — only after a month of reviewed drafts proves quality.
   - Classification and merchandising.

**Decisions needed from the owner:** approve Phase 0 and Track B; confirm Railway backup status; confirm the production `AI_DEFAULT_PROVIDER` and `OPENAI_MODEL`; create a Google Cloud service account for Phase 3.

---

## 7. Document index

| File | Contents |
|---|---|
| `EXECUTIVE_SUMMARY.md` | This page |
| `COMPLETE_CODEBASE_MAP.md` | Every app, package and module, with size and responsibility |
| `EXISTING_SYSTEM_AUDIT.md` | How products, AI, SEO, images and errors flow today (the 10 questions) |
| `GAP_ANALYSIS.md` | Every requested feature classified (DONE / IMPROVE / PARTIAL / MISSING / INVESTIGATE) |
| `CURRENT_ARCHITECTURE.mmd` | Mermaid architecture diagram |
| `PRODUCT_WORKFLOW.mmd` | Mermaid data flow: product upload → AI → storefront, as it works today |
| `CLAUDE_API_ARCHITECTURE.md` | Claude adapter, task registry, routing, batch, caching, budgets, eval framework |
| `TECHNICAL_SEO_AUDIT.md` | SEO defects with evidence, plus the monitoring design |
| `PERFORMANCE_AUDIT.md` | Performance findings and budget |
| `DATABASE_AUDIT.md` | Schema, migrations, integrity, backups |
| `SECURITY_AUDIT.md` | Security findings P0–P3, plus AI security rules |
| `AUTOMATION_ROADMAP.md` | Event-driven pipeline, bulk optimisation, quality score, image pipeline, GSC/GA4, monitoring, auto-fix policy |
| `AI_COST_ESTIMATE.md` | Token and cost budget, per product, per 100 products, backlog and monthly |
| `IMPLEMENTATION_PLAN.md` | Phased plan with files, complexity, impact and tests |
