# Legal entity migration: TechPotli → Matosia Infotech (2026-10-30)

Status: **committed and pushed to production on 2026-10-30.** Migration 0094 applies when the Railway API boots the new build (0093 multi-courier applies on the same boot — it had never been applied to production). Open question 1 below was answered by the owner: print "Matosia Infotech" as the supplier legal name. Questions 2-5 remain open; in particular the CMS policy-page wording and the SMS DLT template still name the old entity and need a separate edit.

## 1. Architecture

`packages/types/src/business-identity.ts` is the single source of truth (`BUSINESS_IDENTITY`: legalName, brandName, tradeName, gstin, registeredAddress, stateCode, stateName), plus `LEGACY_BUSINESS_IDENTITY`, `RETIRED_GSTINS`, `isValidGstin`, `snapshotBusinessIdentity`.

It is deliberately **code, not an admin-editable setting**: a legal-identity change goes through review + deploy and is in git history. The admin panel gets a read-only view (`GET /admin/business-identity`, permission `settings:read`) showing the active identity, GSTIN validity and the pending-verification list. Editing in the UI was not built (see open question 3).

Consumers: invoice service, credit-note generation, `/settings/public` (identity keys are overlaid from code so stale DB rows never reach a client), storefront `COMPANY` (contact, support, press, investor, JSON-LD), footer defaults (`site-chrome`).

## 2. Historical protection

- Migration `0094_document_seller_snapshot.sql` (additive only; down file provided): adds nullable `seller_snapshot jsonb` to `invoices` and `credit_notes`; backfills only NULL rows from the settings in force *at migration time* (the old identity) and the invoice's own stored GSTIN. No other column, and no stored PDF, is touched.
- New invoices store `sellerSnapshot` at issuance. Re-rendering an existing invoice (legacy local-disk heal path) uses its snapshot, falling back to the legacy identity with the row's own GSTIN. Invoices already in R2 are served as stored bytes and cannot change.
- Credit notes are issued under the **original invoice's** supplier (snapshot), so a refund of an old order is not re-labelled to Matosia. Credit-note PDF now prints legal name, brand, address and GSTIN (it printed only brand + GSTIN before).
- Stored CMS site-chrome that still holds the old GSTIN or "TECHPOTLI" line is auto-replaced by `normalizeSiteChromeContact`.

## 3. Reference audit

| Location | Disposition |
|---|---|
| `apps/web/lib/company.ts`, `packages/types/src/site-chrome.ts` | **Replaced** (now derive from BusinessIdentity) |
| `apps/web/components/content/PolicyContent.tsx` meta description | **Replaced** |
| `database/src/seeds/index.ts`, `database/src/seed.ts`, `packages/db/src/seed.ts` (old GSTIN) | **Replaced** (dev/fresh-DB seeds) |
| `apps/api` invoice service, credit note, public settings | **Rewired** to BusinessIdentity |
| `database/drizzle/0091_*.sql` | **Preserved** (applied migration history) |
| `0094` migration text, `LEGACY_BUSINESS_IDENTITY`, `RETIRED_GSTINS`, tests | **Intentional** (historical reproduction / detection) |
| `apps/api/src/modules/auth/helpers/sms.service.ts` OTP template | **Preserved – manual verification.** Text is a DLT-registered SMS template; changing it breaks delivery until re-registered. Sender entity on the DLT registration needs updating with the provider first |
| `apps/mobile/app.config.ts` `EAS_OWNER='techpotli'` | **Preserved** – Expo account slug, technical identifier |
| `.github/workflows/*`, `cors.utils.spec.ts`, docs/mobile | **Preserved** – GitHub org / Vercel team slugs, not business identity |
| `docs/seo-*/crawl-prod.json` | **Preserved** – dated crawl snapshot |
| **CMS policy pages (Terms, Privacy, Refund, Shipping, Cancellation)** | **NOT changed – action needed.** Live crawl shows body text names "TECHPOTLI E-COMMERCE PRIVATE LIMITED". This content lives in the database, not the repo. Needs your/legal approval for the wording, then an admin edit. |
| Email templates | No legal-entity/GSTIN text exists in them (brand only); no change needed. No invoice attachments are sent by email in the current code. |

## 4. Contact page

Shows Business (Matosia Infotech), Brand (Khilona Junction), GSTIN 07EPFPK1839K1ZL, Registered office. Same shared component, responsive layout unchanged. **Not yet verified on the live site – requires deploy.**

## 5. Verification run

- `tsc --noEmit`: api, web, admin clean. `@repo/types` builds.
- API vitest: 119 files / 1279 tests pass (incl. new `business-identity.spec.ts`, 11 tests: new identity, GSTIN validity, 14-char bad GSTIN rejected, snapshot vs legacy invoice, CGST/SGST for Delhi, IGST for Karnataka, CMS normalisation). Web: 296 pass. Database: 60 pass (3 skipped need a DB). ESLint on touched API files clean.
- Rendered real PDFs with the production renderer; extracted text confirms: new prepaid/IGST invoice and COD/CGST+SGST invoice show "Matosia Infotech", GSTIN 07EPFPK1839K1ZL, address, "For Matosia Infotech"; a snapshot-based legacy render still shows TECHPOTLI + old GSTIN. Tax figures identical (tax maths untouched).
- **Not done:** live Contact page check, live test invoice, customer-account download, admin-panel generation, mobile/desktop screenshot, DB-backed migration run. These need a deploy / a database.

## 6. Deployment (awaiting your approval)

Targets: Railway API (runs migrations on boot — **will also apply pending 0093 multi-courier** since it was not applied to prod), Vercel storefront (contact, footer, JSON-LD), Vercel admin (no UI change). Suggested order: confirm questions below → apply/deploy API → web → generate a real test order → check invoice + contact page.

## 7. Information still required from you

1. GST certificate: is "Matosia Infotech" the **legal name** or the trade name? GSTIN `07EPFPK1839K1ZL` has PAN-type character `P` (individual), which suggests a proprietorship registered under the proprietor's name, with Matosia Infotech as trade name. Invoices currently print "Matosia Infotech" as instructed; confirm before production. (Constitution/PAN/proprietor are intentionally not stored or printed.)
2. Effective cut-over date/time with your CA, and how already-issued invoices from the old GSTIN should be handled (credit/debit notes) — none were altered.
3. Do you want a DB-editable identity with audit log instead of code-managed? Not built because it weakens the change-control above.
4. Approval and wording for the policy pages (DB content) and the SMS DLT template.
5. Whether HSN/SAC and shipping GST treatment need CA review — unchanged by this work.
