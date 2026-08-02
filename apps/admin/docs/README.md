# apps/admin — Admin Panel

**App:** Internal operations panel for Khilona Junction  
**Tech:** Next.js 15 App Router, React 19, TanStack Table  
**Port:** 3002 (development)  
**Deploy:** Vercel

### Production connectivity (required)

If login says **localhost:3001** or the dashboard fails after ~1s, the admin app cannot reach Railway.

1. **Vercel → admin project env** (Production + Preview):
   - `API_URL=https://toy-junction-production.up.railway.app/v1` *(preferred — server-only for `/api/backend` proxy)*
   - `NEXT_PUBLIC_API_URL=https://toy-junction-production.up.railway.app/v1` *(or `https://api.khilonajunction.com/v1`; used for direct media uploads)*
   - Never set `NEXT_PUBLIC_API_URL` to a placeholder (`[SENSITIVE]`), the admin host, or `/api/backend` — that yields **Upload failed (404)** for product/media images.
2. **Redeploy** the admin app after setting env.
3. **Railway API:** `CORS_ORIGINS` must include the admin origin(s), e.g. `https://admin.khilonajunction.com,https://*.vercel.app`.
4. Confirm in DevTools Network: browser calls `/api/backend/admin/...` (same origin), upstream is Railway (not localhost), status 200.

---

## Purpose

Internal tool for Khilona Junction team to manage catalog, orders, customers, content, and platform settings. Single-seller — no vendor/seller management.

---

## Responsibilities

- Product and catalog CRUD (products, categories, brands, collections)
- Inventory and pricing management
- Order fulfillment and shipping (Shiprocket AWB)
- Customer support (tickets, reviews moderation)
- CMS (homepage blocks, banners, blogs)
- SEO content review and AI-generated content approval
- Analytics and reports
- Admin user and role management (RBAC)
- Platform settings and feature flags

---

## Public APIs

Consumes REST API at `/v1/admin/*`. No public API exposed.

---

## Internal Flow

```
Admin Browser → Next.js (Vercel) → API /v1/admin/* → PostgreSQL
                      ↓
              R2 presigned upload (direct from browser)
```

---

## Dependencies

| Package | Usage |
|---------|-------|
| `packages/ui` | Shared components, data tables |
| `packages/types` | Form schemas, API types |
| `packages/utils` | Formatting utilities |
| `packages/config` | Tooling configs |

---

## Dashboard Sections (21)

Products, Categories, Brands, Collections, Orders, Customers, Inventory, Reviews, CMS (Homepage, Banners, Blogs), SEO, Support, Notifications, Reports, Settings, Roles, Admins, Analytics, Media, Coupons, Shipping, Audit.

**Current status:** UI shells exist; most sections need API alignment (see [Enterprise Readiness Report](../../../docs/enterprise-readiness-report.md)).

---

## Performance Considerations

- Server-side pagination for all data tables
- Debounced search inputs
- Presigned uploads bypass API for file bytes (direct to R2)
- React Query with appropriate `staleTime` per data type

---

## Security Considerations

- Separate admin JWT (`JWT_ADMIN_SECRET`)
- Middleware redirects unauthenticated users to `/login` (uses `admin_refresh_token` or UX-only `admin_presence` hint — see [authentication.md](./authentication.md))
- RBAC permissions checked server-side on every mutation
- Session tracking in `admin_sessions` table
- Audit log for all admin mutations
- Hard session expiry clears React Query cache + tokens via `sessionManager` (no infinite skeletons)

---

## Best Practices

- Use shared form patterns (react-hook-form + Zod)
- Confirm destructive actions with dialog
- Show toast feedback for all mutations
- Never expose admin routes to search engines (`noindex`)
- Opt forms into `useRegisterUnsavedWork` so Stage 1 Sign Out can confirm dirty state

---

## Future Improvements

- AI content review queue (Phase 4)
- Bulk product operations / Bulk Upload
- Dashboard real-time order notifications
- Analytics, Search quality, Decision Experience, Merchandising (not further Product Wizard redesign — see `product-os.md` freeze note)

---

## Known Limitations

- Most admin pages show errors due to API route/shape mismatches
- Image upload UI not wired to R2 presign in all flows

---

## Testing Strategy

- Playwright E2E for login → product create (planned Phase 7)
- Manual QA: `/products/new` shell (left nav, sticky bar, Review → Publish), Guided/Quick, Ctrl+K / Ctrl+S
- Smoke after wizard changes: create draft → Photos → Content Generate → SEO Generate → Customer View → Review → Publish celebration

---

## Related Docs

- [architecture.md](architecture.md)
- [routing.md](routing.md)
- [permissions.md](permissions.md)
- [performance.md](performance.md)
