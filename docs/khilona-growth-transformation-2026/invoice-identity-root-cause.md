# Invoice seller identity — root cause and status (2026-10-30)

**Short answer.** The production API has been running the Matosia Infotech build since **2026-10-30 16:49:56 UTC (22:19:56 IST)**. That build has no code path that prints TECHPOTLI on a newly issued invoice. An invoice showing TECHPOTLI / GSTIN 07AAMCT2923C1Z9 is, on every path found, a document that was **issued and stored before that moment**. Downloads return the stored PDF byte-for-byte, by design. Confirm it for the specific invoice the owner saw with the 2-minute check in §4. I could not query the production database from this session.

## 1. Evidence

| Check | Result | How verified |
|---|---|---|
| Commit running on Railway | `4decf3b3a39f06277ef262d6de963629dd41430c` (feat(identity): migrate the selling entity to Matosia Infotech) | `GET https://api.khilonajunction.com/v1/health` → `version`; same on `toy-junction-production.up.railway.app` |
| Boot time of that build | uptime 1209 s at 17:10:05.6 UTC → booted 16:49:56 UTC | same response |
| Migrations on boot | `railway.json` start command runs `database/scripts/run-migrate.cjs` before `main.js`; a failed migration exits 1 and the API would not be up. It is up and healthy on this commit, so 0093 and 0094 ran without error. | code + live health |
| Public settings API | `gstin=07EPFPK1839K1ZL`, `company_legal_name=Matosia Infotech`, `company_address=C-52A, LGF, Kalkaji, New Delhi 110019` | `GET /v1/settings/public` |
| Settings table rows | still hold the TECHPOTLI name and 07AAMCT2923C1Z9 (written by migration 0091). They are overridden in code by `businessIdentitySettings()` in `apps/api/src/modules/settings/settings.service.ts`. They are deliberately left alone: 0094's backfill reads them. | code |
| Renderer that prints "Sold by" | only `apps/api/src/modules/invoices/invoice-pdf.ts:216`. Its layout (name / address / "Delhi, India" / "GSTIN: …") matches the owner's text exactly. | repo grep for "Sold by", TECHPOTLI, 07AAMCT2923C1Z9 |
| Other renderers | none. The admin app (`apps/admin/.../orders/[id]/page.tsx`) downloads from `GET /admin/orders/:id/invoice`. The storefront downloads from `GET /orders/:id/invoice`. Both call `InvoiceService.getPdfBuffer`. No web, admin or mobile code renders an invoice. | repo grep |

## 2. How an invoice is produced

1. `CheckoutService.schedulePostConfirmSideEffects` (`apps/api/src/modules/checkout/checkout.service.ts:640`) queues `ORDER_POST_CONFIRM` once a prepaid order is paid or a COD order is confirmed. The worker (in the API process: `/health` shows `bullmqConnections.worker=1`) runs `InvoiceService.generate`.
2. `generate()` (`apps/api/src/modules/invoices/invoice.service.ts`) returns the existing row if one exists. Otherwise it snapshots `BUSINESS_IDENTITY` (`packages/types/src/business-identity.ts`), renders the PDF, uploads it to R2 at `invoices/INV-<orderNumber>.pdf`, and inserts the row with `seller_snapshot`.
3. Customer and admin downloads call `getPdfBuffer()`. It **streams the stored R2 object** and never re-renders it. Only a pre-September row still pointing at local disk (`/uploads/invoices/…`) is re-rendered, and that uses the row's own snapshot or the legacy identity.
4. A credit note (`RefundEngineService.issueCreditNote`) takes the supplier from the invoice it corrects (`sellerForInvoice`). It uses the current identity only when the order has no invoice.

## 3. Classification of the owner's invoice

| Hypothesis | Verdict | Reason |
|---|---|---|
| Old historical invoice (order confirmed before 22:19:56 IST on 30 Oct) | **Most likely** | Invoices are generated at confirmation and stored. The bytes in R2 were rendered by the old build from the DB settings, which hold the TECHPOTLI values. |
| PDF stored previously / cached PDF | Same as above | No HTTP or CDN cache: routes send `Cache-Control: private, no-store`. The stored R2 object is the only "cache", and it is intentional. |
| New invoice created by an older backend | Only for orders confirmed **before** the new build was healthy (including the seconds of overlap while Railway swapped containers). Such rows have `seller_snapshot` NULL or `legacy-pre-matosia`. | Railway zero-downtime swap |
| New invoice with an old seller snapshot from the new build | **Not possible** | `generate()` always snapshots `BUSINESS_IDENTITY`. Now also guarded, see §5. |
| Admin route using a legacy renderer | **No** | Single renderer, single service |
| Migration not applied | **No** | API is up on the commit whose boot runs it, and a migration failure exits the process |
| Separate worker service on an old build | **Unverified** | `railway.worker.json` exists. `/health` shows the API itself consumes jobs. If a second Railway service also consumes `order-post-confirm`, it must be on the same commit. Check it in the Railway dashboard (CLI here is not logged in). |

## 4. Two-minute confirmation (owner)

- **From the PDF:** open document properties. *Author* is the supplier name, and *Created* is the render time. A creation time before 30 Oct 2026, 22:19 IST confirms a historical invoice.
- **From the database** (read-only):

```sql
SELECT i.invoice_number, o.order_number, o.payment_method,
       o.created_at AS order_created, i.created_at AS invoice_created,
       i.gstin, i.seller_snapshot->>'version' AS seller_version,
       i.seller_snapshot->>'legalName' AS seller
FROM invoices i JOIN orders o ON o.id = i.order_id
WHERE i.created_at >= '2026-10-30 00:00:00+05:30'
ORDER BY i.created_at DESC;
```

  Expected: rows created after 22:19:56 IST show `seller_version = '2026-10-matosia-infotech'` and GSTIN `07EPFPK1839K1ZL`. Report any row created after that time with a TECHPOTLI snapshot or a NULL snapshot: that would mean an old-build consumer (§3, last row).

## 5. Changes made in this session (local, not deployed)

| File | Change | Why |
|---|---|---|
| `apps/api/src/modules/invoices/invoice.service.ts` | `assertIssuableSeller()` runs before a **new** invoice is rendered. It throws if the GSTIN is in `RETIRED_GSTINS` or the legal name mentions TECHPOTLI. Re-rendering an existing invoice is unaffected. | A reverted or mis-edited identity now fails loudly instead of issuing tax invoices under a GSTIN the business no longer holds. |
| `database/scripts/run-migrate.cjs` | `ensureCriticalSchema` guarantees `invoices.seller_snapshot` and `credit_notes.seller_snapshot` (DDL only, never the backfill) | The Drizzle journal has silently skipped migrations twice before. A skipped 0094 would make every invoice read fail. |
| `apps/api/test/invoice-identity.spec.ts` (new, 12 tests) | Renders real PDFs and extracts their text. Covers a new prepaid and a new COD invoice with the **stale TECHPOTLI settings rows served**. Also covers stored bytes downloaded unchanged, a legacy re-render keeping TECHPOTLI, credit notes against new and old invoices, the fail-closed guard, and the boot-time DDL. | The owner asked for tests that fail if a new invoice uses the old identity. A mutation run that reverted the renderer to read the settings rows **failed 3 tests**, as intended. |

Tax calculation and GST treatment are untouched.

## 6. Historical invoices and corrections

No issued invoice was or should be rewritten. If an invoice issued under GSTIN 07AAMCT2923C1Z9 must be corrected (for example, a sale your CA rules belongs to Matosia Infotech), the usual route is a credit note by the original supplier against that invoice, then a fresh invoice by the correct supplier. The cut-over date, and whether orders placed before it but invoiced after it belong to TECHPOTLI or Matosia, are accounting decisions for your CA. The code does not decide them: a lazily generated invoice uses the identity in force at generation time.

## 7. Still open

- Live end-to-end check of a real new order's invoice. Requires a real order, which I did not place.
- Railway worker-service check (§3).
- CMS policy pages still name the old entity: Privacy Policy says it is operated by "Techpotli Ecom Private Limited", and the Cancellation Policy contact block names "TECHPOTLI E-COMMERCE PVT. LTD." This needs approved wording, then an admin edit.
- DLT SMS template text (registered with the old entity), as recorded in `docs/legal-entity-migration-2026-10.md`.
