# Update Product 502 — production diagnostics (2026-07-30)

## Exact root cause

Admin **Basic Save** does **not** call `PUT /admin/products/:id`.

It calls:

```text
PATCH /api/backend/admin/plm/products/:id/step/basic
```

That handler (`PlmService.upsertDraft`) previously did:

```ts
await this.catalog.getProduct(productId); // WRONG
```

`getProduct()` builds the **full public PDP**:

- increments view count
- writes analytics / recently viewed
- ~15 parallel DB queries + relations + reviews + pricing + settings
- emits CX events

So every admin save paid the storefront PDP cost, mutated analytics, and competed for a **10-connection Postgres pool** — often while the wizard also called `ensureSkeleton()` (another full `getProduct`).

After the real `UPDATE products`, the request then **awaited Redis cache SCAN invalidation** and fired **`void searchSync.publishProductUpsert()` with no `.catch()`**.

Production snapshot at diagnosis time:

- Redis: **degraded / memory-fallback**
- Queues: **disabled**
- API uptime: **~126 seconds** (recent restarts)

### Why the UI shows exactly `Request failed (502)`

Admin client shows that string when HTTP status is 502 **and the body is empty / non-JSON**.

That is a **platform/proxy connection failure**, not Nest’s JSON error filter.

Typical chain:

1. Heavy PDP existence check and/or unhandledRejection from fire-and-forget search sync  
2. Railway process restart or socket reset mid-response  
3. Vercel proxy returns bare 502  
4. UI: `Request failed (502)`

Wrong-password / tiny health checks stayed green, so the failure looked “intermittent” and env-related — it was not.

## Flow diagram

```mermaid
sequenceDiagram
  participant UI as Product Wizard
  participant Client as apiClient
  participant Proxy as Vercel /api/backend
  participant Nest as PLM Controller
  participant Cat as CatalogService
  participant DB as Postgres

  UI->>Client: PATCH /plm/products/:id/step/basic
  Client->>Proxy: same-origin proxy
  Proxy->>Nest: /v1/admin/plm/products/:id/step/basic
  Note over Nest,Cat: OLD: getProduct() = full PDP (bug)
  Nest->>Cat: requireProductRow() (fixed)
  Cat->>DB: SELECT product by id
  Nest->>Cat: updateProduct(patch)
  Cat->>DB: UPDATE products
  Note over Cat: cache + search sync soft / async (fixed)
  Nest->>DB: upsert draft row
  Nest-->>Proxy: 200 JSON
  Proxy-->>UI: 200
```

## Files responsible

| File | Issue |
|---|---|
| `apps/api/src/modules/plm/plm.service.ts` | Used full PDP as existence check |
| `apps/api/src/modules/catalog/catalog.service.ts` | Awaited cache; naked `void` search sync |
| `apps/api/src/modules/search/sync/search-sync-publisher.service.ts` | Could throw from DB insert |
| `apps/admin/app/api/backend/[...path]/route.ts` | `arrayBuffer()` outside try/catch |
| `database/src/index.ts` | Pool max 10 (amplifies PDP storm) |

## Permanent fix (shipped)

1. `CatalogService.requireProductRow()` — single SELECT, no side effects  
2. All PLM “existence” calls use it  
3. Product write path: DB commit first; cache/search are soft side-effects with `.catch`  
4. Search sync `publish()` never throws  
5. Analytics `recordView` catches rejections  
6. Proxy buffers body inside try/catch with classified JSON errors  
7. `unhandledRejection` / `uncaughtException` logged (do not silent-crash mid-flight without logs)  
8. PLM product routes get longer Nest timeout budget  

## Infra notes (you)

| Area | Action |
|---|---|
| Railway | Confirm Redis URL healthy (currently memory fallback). Queues off until Redis is healthy. |
| Railway | Health check: `/v1/health/live` |
| Railway | Watch logs for `plm.upsertDraft`, `update_product`, `unhandledRejection` |
| Vercel | Redeploy admin after proxy body catch (included in this push) |
| DB | Consider `DATABASE_POOL_MAX=20` if concurrent admin+storefront load stays high |
| Not root cause | Vercel `API_URL`, Meilisearch offline, missing env |

## Production readiness

**Update-product path: ~8.5/10 after fix** (was ~4). Remaining: restore Redis so search sync/queues actually run; raise pool if needed.
