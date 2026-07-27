# apps/admin — Admin Panel

**App:** Internal operations panel for Khilona Junction  
**Tech:** Next.js 15 App Router, React 19, TanStack Table  
**Port:** 3002 (development)  
**Deploy:** Vercel

### Production connectivity (required)

If most dashboard sections show **Something went wrong** after ~1s, the browser cannot reach the API.

1. **Vercel → `toys-ecom-admin` env:** set `NEXT_PUBLIC_API_URL=https://<your-railway-api-host>/v1` and **redeploy** (value is used by the Next.js `/api/backend` rewrite at build time). The browser calls same-origin `/api/backend` so CORS cannot block the admin UI.
2. **Railway API env:** set `CORS_ORIGINS` to include the admin origin(s), e.g. `https://<admin>.vercel.app,https://<web>.vercel.app` (comma-separated; keep localhost entries for local dev if needed).
3. Confirm in DevTools Network: requests go to the Railway host (not `localhost:3001`), status 200 (not CORS blocked / 401).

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
- Middleware redirects unauthenticated users to `/login`
- RBAC permissions checked server-side on every mutation
- Session tracking in `admin_sessions` table
- Audit log for all admin mutations

---

## Best Practices

- Use shared form patterns (react-hook-form + Zod)
- Confirm destructive actions with dialog
- Show toast feedback for all mutations
- Never expose admin routes to search engines (`noindex`)

---

## Future Improvements

- AI content review queue (Phase 4)
- Bulk product operations
- Dashboard real-time order notifications
- Keyboard shortcuts for power users

---

## Known Limitations

- Most admin pages show errors due to API route/shape mismatches
- Image upload UI not wired to R2 presign
- Product create/edit missing variant and image flows

---

## Testing Strategy

- Playwright E2E for login → product create (planned Phase 7)
- Manual QA checklist per admin section

---

## Related Docs

- [architecture.md](architecture.md)
- [routing.md](routing.md)
- [permissions.md](permissions.md)
- [performance.md](performance.md)
