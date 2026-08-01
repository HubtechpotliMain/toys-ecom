# Pre-Upload Lifecycle Backlog (A–G)

**Rule:** No bulk catalog upload until [BULK_UPLOAD_LAUNCH_GATE.md](./BULK_UPLOAD_LAUNCH_GATE.md) is green.  
**Re-audit:** [IMPLEMENTATION_AUDIT_POST_LIFECYCLE.md](../audits/IMPLEMENTATION_AUDIT_POST_LIFECYCLE.md)

## Deferrals (justified)

| Item | Status | Justification |
|------|--------|---------------|
| Variant SEO table | Deferred | Product SEO + variant attributes for V1 |
| Deep multi-warehouse WMS UX | Deferred | Safety stock + dims wired; full WMS = Platform |
| AR / Innovation | Deferred | Innovation 10% bucket |
| Tags taxonomy UI | Deferred | Search keywords via search-meta cover upload need |

## Phase status

| Phase | Status |
|-------|--------|
| A Upload wizard | **Done** (code) |
| B AI Writer | **Done** (generate-complete) |
| C Storefront parity | **Done** |
| D SEO emit | **Done** |
| E Search | **Done** (code; env + reindex ops) |
| F Intelligence | **Done** |
| G Launch gate | **Pending human smoke + freeze tag** |
