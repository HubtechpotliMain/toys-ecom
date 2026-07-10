# Khilona Junction — Admin Blueprint

**Official Internal Operations Platform Architecture**

*Version 1.1*

---

## Document Authority

| Document | Role |
|----------|------|
| **[VISION.md](./VISION.md)** | Platform scope §19, security §36, admin DNA |
| **[02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md)** | Naming §27–28, voice (admin = clarity not railway puns) |
| **[03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md)** | Spacing, breakpoints — shared with storefront |
| **[04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md)** | Admin density, data typography, INR |
| **[05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md)** | Surfaces, states, semantic colours |
| **[08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md)** | Admin motion — minimal, functional |
| **[10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md)** | Media manager upload standards |
| **[11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md)** | DataTable, StatCard, shared primitives |
| **[12_FIGMA_SYSTEM.md](./12_FIGMA_SYSTEM.md)** | Admin Figma library |
| **[13_ICON_SYSTEM.md](./13_ICON_SYSTEM.md)** | Lucide admin icons |
| **[14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md)** | Dashboard layout, sidebar shell |
| **[15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md)** | Admin tablet/desktop matrix |
| **[16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md)** | WCAG 2.2 AA — admin included |
| **[17_STOREFRONT_BLUEPRINT.md](./17_STOREFRONT_BLUEPRINT.md)** | Customer-facing counterpart — data flows to admin |
| **[docs/database/07-audit-system.md](./database/07-audit-system.md)** | Audit logs, entity changes |
| **[docs/ai/strategy.md](./ai/strategy.md)** | AI gateway, human-in-the-loop |
| **[apps/admin/docs/architecture.md](../apps/admin/docs/architecture.md)** | Current app structure |
| **[apps/admin/docs/permissions.md](../apps/admin/docs/permissions.md)** | RBAC seed roles |
| **18_ADMIN_BLUEPRINT.md** (this document) | **Complete admin EPS** |

**Rules:**

1. This document defines **what** the Admin Application does — not implementation code.
2. If this document conflicts with **VISION.md**, VISION wins.
3. **Khilona Junction is not a marketplace.** There is **no** Seller Panel, Vendor Panel, Merchant Dashboard, or Partner Portal. The **customer website** ([17_STOREFRONT_BLUEPRINT.md](./17_STOREFRONT_BLUEPRINT.md)) is Khilona Junction's own premium storefront — not a multi-vendor marketplace. All catalog, orders, and operations are managed internally through this Admin Application only.
4. Never duplicate token values — [Design Token References](#design-token-references).
5. Storefront customer flows — [17_STOREFRONT_BLUEPRINT.md](./17_STOREFRONT_BLUEPRINT.md).

**Audience:** Product, operations, design, engineering, QA, finance, warehouse, AI agents.

**Application:** `apps/admin` — Next.js App Router.

**Document class:** Enterprise Product Specification (EPS) v1.1 — production-grade admin architecture.

---

# Platform Stack

| Layer | Technology | Role |
|-------|------------|------|
| **Admin UI** | Next.js App Router (`apps/admin`) | Merchandising, ops, support |
| **Authentication** | **Clerk** | Admin identity, MFA, session, org membership |
| **Authorization** | NestJS RBAC | `{resource}:{action}` on every `/v1/admin/*` mutation |
| **API** | NestJS modular monolith | `/v1/admin/*` REST + Swagger |
| **Database** | PostgreSQL 16 + Drizzle | Source of truth |
| **Storage** | Cloudflare R2 + CDN | Media — [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md) |
| **Search** | Meilisearch | Catalog index; admin reindex controls |
| **Realtime** | Socket.io | Orders, inventory, notifications, dashboard |
| **Queue** | BullMQ | Bulk import, AI jobs, webhooks |
| **Design system** | `@repo/ui` + `@repo/config` tokens | Shared DNA with storefront — [VISION.md §19](./VISION.md) |

**Auth flow:** Clerk session in admin → API validates Clerk JWT → maps to `admins` record → permission check → audit log.

---

# Design Token References

Admin uses the **same token system** as storefront with **higher density**. Lookup values in canonical docs — never invent here.

| Need | Document |
|------|----------|
| Spacing, grid, breakpoints | [03_DESIGN_TOKENS.md §4, §13–14](./03_DESIGN_TOKENS.md) |
| Admin typography (dense tables) | [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md) · `text-sm` default in tables |
| Surfaces (`surface-cloud`, `surface-snow`, `surface-mist`) | [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md) |
| Trust/navy for admin chrome | [05_COLOR_SYSTEM.md §Trust](./05_COLOR_SYSTEM.md) |
| Motion — functional only | [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md) |
| Icons 20–24px admin | [13_ICON_SYSTEM.md](./13_ICON_SYSTEM.md) |
| Sidebar + dashboard layout | [14_LAYOUT_SYSTEM.md §Dashboard](./14_LAYOUT_SYSTEM.md) |
| Focus, keyboard, contrast | [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |

**Admin density rule:** Table row height 48px min; form field spacing `space-y-4` — tighter than storefront but touch-safe on tablet.

---

# Admin Philosophy

Khilona Junction operates as a **single premium retailer**. Every catalog decision, order intervention, and content publish happens in **one enterprise Admin Platform** operated by Khilona Junction staff only.

| We are | We are not |
|--------|------------|
| One admin platform | Marketplace with seller logins |
| Fast for power users | Spreadsheet replacement |
| Role-based | Everyone sees everything |
| Enterprise-grade | Startup hack panel |
| Data-driven | Gut-feel only |
| Keyboard-first | Mouse-only workflows |
| Desktop-optimized | Mobile-only admin |
| Mobile-responsive | Ignoring warehouse tablet |
| Audit-complete | Untraceable changes |

**Operator promise:** A catalog manager publishes a collection in **fewest clicks** with **never lose work** autosave. A support agent resolves an order without leaving the customer context. Finance exports GST reports without engineering.

**Voice:** Clear, direct, sentence case — **no railway puns** in admin UI — [02_BRAND_GUIDELINES.md §27](./02_BRAND_GUIDELINES.md#27-naming-conventions).

**Mascot:** **Never** in admin — [07_MASCOT_GUIDELINES.md](./07_MASCOT_GUIDELINES.md).

---

# Platform Scope (Read First)

Khilona Junction is a **single-brand premium retailer**. This section establishes non-negotiable boundaries before any module spec.

| Surface | Status | Rationale |
|---------|--------|-----------|
| **Customer website** (`apps/web`) | ✅ In scope | Khilona Junction's own storefront — [17_STOREFRONT_BLUEPRINT.md](./17_STOREFRONT_BLUEPRINT.md) |
| **Admin** (`apps/admin`) | ✅ In scope | Internal staff operations — this document |
| **Seller Panel** | ❌ **Excluded** | Not a marketplace |
| **Vendor Portal** | ❌ **Excluded** | No third-party sellers |
| **Merchant Dashboard** | ❌ **Excluded** | All inventory owned by Khilona Junction |
| **Partner self-service** | ❌ **Excluded** | B2B wholesale = future separate EPS if needed |
| **Customer admin in ops panel** | ❌ **Excluded** | Customers use storefront account only |

Future **internal** expansions within the same admin app (CRM depth, wholesale B2B, retail POS) require EPS minor version bump — never seller-facing portals.

**Governance:** Proposals for seller/vendor features are **out of scope** unless this section is formally amended by product leadership.

---

# Admin Design Philosophy

> Admin UI is designed for **speed, clarity, and information density**. Every interaction should minimize clicks, reduce cognitive load, and prioritize **operational efficiency over decoration**.

| Priority | Over |
|----------|------|
| Speed | Ornamental UI |
| Clarity | Clever interactions |
| Information density | Empty whitespace (storefront-style) |
| Operational efficiency | Brand storytelling |
| Keyboard paths | Mouse-only flows |
| Predictable patterns | Novel layouts per page |

**Designer note:** Admin uses the same tokens as storefront — [Design Token References](#design-token-references) — but **trust/navy chrome** and **compact tables**, not hero photography.

**Engineering note:** New modules must use [Page Templates](#page-templates), [Global Filter Pattern](#global-filter-pattern), and [Saved Views](#saved-views) — no one-off filter UX.

**Contributor rule:** If a feature adds clicks without operational value, reject it.

---

# Admin Principles

| # | Principle | Rationale |
|---|-----------|-----------|
| 1 | **Everything searchable** | Global search + command palette |
| 2 | **Fewest clicks** | Primary actions ≤ 2 clicks from dashboard |
| 3 | **Bulk first** | Catalog scale requires batch operations |
| 4 | **Enterprise UX** | Dense tables, clear hierarchy, predictable patterns |
| 5 | **Realtime** | Orders and inventory update live — [Realtime Architecture](#realtime-architecture) |
| 6 | **Undo wherever possible** | Reversible edits; destructive confirm — [Undo / Redo](#undo--redo) |
| 7 | **Audit everything** | Append-only logs — [database/07-audit-system.md](./database/07-audit-system.md) |
| 8 | **Never lose work** | Autosave drafts — [Autosave Strategy](#autosave-strategy) |
| 9 | **Autosave** | Forms persist every 30s or on blur |
| 10 | **Optimistic UI** | Row updates feel instant; rollback on error |
| 11 | **Permission based** | Hide nav + enforce API — least privilege |
| 12 | **Human approves AI** | No AI publish without review — [ai/strategy.md](./ai/strategy.md) |
| 13 | **Same design system** | Tokens match storefront — [VISION.md §19](./VISION.md) |
| 14 | **Export always** | Every list view exports CSV where role permits |

---

# Admin User Types

Internal Khilona Junction staff only. **No external vendor accounts.**

| Role | Primary responsibility | Typical user |
|------|------------------------|--------------|
| **Owner** | Business oversight, billing, critical settings | Founder / MD |
| **Super Admin** | Full platform control, RBAC assignment | Head of ops / CTO |
| **Manager** | Cross-functional oversight, reports | Operations manager |
| **Catalog Manager** | Products, categories, collections, brands | Merchandising lead |
| **Inventory Manager** | Stock levels, movements, alerts | Inventory lead |
| **Content Manager** | CMS pages, banners, blog, homepage blocks | Content lead |
| **Marketing** | Coupons, campaigns, gift cards, newsletters | Marketing manager |
| **Customer Support** | Orders, customers, returns, tickets | Support team |
| **SEO Manager** | Meta templates, redirects, sitemap, structured data | SEO specialist |
| **Warehouse Manager** | Pick/pack status, AWB, dispatch | Warehouse ops |
| **Finance** | Refunds, invoices, GST exports, payment reconciliation | Finance team |
| **Read Only** | View all operational data; no mutations | Auditors, interns |

**Clerk mapping:** Each admin user has Clerk account linked to `admins` table; roles assigned in Admin → Settings → Roles.

---

# Role Permission Matrix

**Legend:** ✅ Full · 👁 Read · ✏️ Create/Update · 🗑 Delete · 📤 Export · 📥 Import · 🚀 Publish · ⚙️ Settings · — None

Permissions enforced at **API** (`/v1/admin/*`). UI hiding is convenience only.

### Products & Catalog

| Resource | Owner | Super Admin | Manager | Catalog Mgr | Inventory Mgr | Content Mgr | Marketing | Support | SEO Mgr | Warehouse | Finance | Read Only |
|----------|-------|-------------|---------|-------------|---------------|-------------|-----------|---------|---------|-------------|---------|-----------|
| **Products — Read** | ✅ | ✅ | ✅ | ✅ | 👁 | 👁 | 👁 | 👁 | 👁 | 👁 | 👁 | 👁 |
| **Products — Create/Edit** | ✅ | ✅ | ✅ | ✏️ | — | — | — | — | — | — | — | — |
| **Products — Delete** | ✅ | ✅ | ✏️ | 🗑 | — | — | — | — | — | — | — | — |
| **Products — Publish** | ✅ | ✅ | ✅ | 🚀 | — | — | — | — | — | — | — | — |
| **Products — Export** | ✅ | ✅ | ✅ | 📤 | 📤 | — | — | — | 📤 | — | — | 👁 |
| **Products — Import** | ✅ | ✅ | ✅ | 📥 | — | — | — | — | — | — | — | — |
| **Categories** | ✅ | ✅ | ✅ | ✏️ | 👁 | — | — | — | ✏️ | — | — | 👁 |
| **Collections** | ✅ | ✅ | ✅ | ✏️ | 👁 | ✏️ | ✏️ | 👁 | 👁 | — | — | 👁 |
| **Brands** | ✅ | ✅ | ✅ | ✏️ | 👁 | — | — | — | ✏️ | — | — | 👁 |
| **Discovery dimensions** | ✅ | ✅ | ✅ | ✏️ | — | ✏️ | ✏️ | — | ✏️ | — | — | 👁 |
| **Reviews — Moderate** | ✅ | ✅ | ✅ | ✏️ | — | — | — | ✏️ | — | — | — | 👁 |
| **Reviews — Delete** | ✅ | ✅ | 🗑 | — | — | — | — | 🗑 | — | — | — | — |

### Media & Inventory

| Resource | Owner | Super Admin | Manager | Catalog Mgr | Inventory Mgr | Content Mgr | Marketing | Support | SEO Mgr | Warehouse | Finance | Read Only |
|----------|-------|-------------|---------|-------------|---------------|-------------|-----------|---------|---------|-------------|---------|-----------|
| **Media — Upload** | ✅ | ✅ | ✅ | ✏️ | — | ✏️ | ✏️ | — | — | — | — | — |
| **Media — Delete** | ✅ | ✅ | 🗑 | 🗑 | — | 🗑 | — | — | — | — | — | — |
| **Media — Bulk tag** | ✅ | ✅ | ✅ | ✏️ | — | ✏️ | — | — | — | — | — | — |
| **Inventory — Read** | ✅ | ✅ | ✅ | 👁 | 👁 | — | — | 👁 | — | 👁 | 👁 | 👁 |
| **Inventory — Adjust** | ✅ | ✅ | ✅ | — | ✏️ | — | — | — | — | ✏️ | — | — |
| **Inventory — Bulk** | ✅ | ✅ | ✅ | — | ✏️ | — | — | — | — | ✏️ | — | — |
| **Low stock alerts** | ✅ | ✅ | ✅ | 👁 | ✏️ | — | — | 👁 | — | ✏️ | — | 👁 |

### Orders & Customers

| Resource | Owner | Super Admin | Manager | Catalog Mgr | Inventory Mgr | Content Mgr | Marketing | Support | SEO Mgr | Warehouse | Finance | Read Only |
|----------|-------|-------------|---------|-------------|---------------|-------------|-----------|---------|---------|-------------|---------|-----------|
| **Orders — Read** | ✅ | ✅ | ✅ | 👁 | 👁 | — | — | ✅ | — | ✅ | ✅ | 👁 |
| **Orders — Update status** | ✅ | ✅ | ✅ | — | — | — | — | ✏️ | — | ✏️ | — | — |
| **Orders — Cancel** | ✅ | ✅ | ✅ | — | — | — | — | ✏️ | — | — | ✏️ | — |
| **Orders — Refund** | ✅ | ✅ | ✏️ | — | — | — | — | ✏️ | — | — | ✏️ | — |
| **Orders — Export** | ✅ | ✅ | ✅ | — | — | — | — | 📤 | — | 📤 | 📤 | 👁 |
| **Customers — Read** | ✅ | ✅ | ✅ | — | — | — | — | ✅ | — | — | 👁 | 👁 |
| **Customers — Edit** | ✅ | ✅ | ✏️ | — | — | — | — | ✏️ | — | — | — | — |
| **Returns — Process** | ✅ | ✅ | ✅ | — | — | — | — | ✏️ | — | ✏️ | ✏️ | 👁 |

### Marketing & Content

| Resource | Owner | Super Admin | Manager | Catalog Mgr | Inventory Mgr | Content Mgr | Marketing | Support | SEO Mgr | Warehouse | Finance | Read Only |
|----------|-------|-------------|---------|-------------|---------------|-------------|-----------|---------|---------|-------------|---------|-----------|
| **Coupons** | ✅ | ✅ | ✅ | 👁 | — | — | ✏️ | 👁 | — | — | 👁 | 👁 |
| **Gift cards** | ✅ | ✅ | ✅ | — | — | — | ✏️ | 👁 | — | — | ✏️ | 👁 |
| **CMS / Homepage** | ✅ | ✅ | ✅ | 👁 | — | ✏️ | ✏️ | — | — | — | — | 👁 |
| **Banners / Announcements** | ✅ | ✅ | ✅ | — | — | ✏️ | ✏️ | — | — | — | — | 👁 |
| **Blog** | ✅ | ✅ | ✅ | — | — | ✏️ | ✏️ | — | ✏️ | — | — | 👁 |
| **Navigation / Menus** | ✅ | ✅ | ✅ | ✏️ | — | ✏️ | — | — | ✏️ | — | — | 👁 |

### SEO, Analytics, AI, System

| Resource | Owner | Super Admin | Manager | Catalog Mgr | Inventory Mgr | Content Mgr | Marketing | Support | SEO Mgr | Warehouse | Finance | Read Only |
|----------|-------|-------------|---------|-------------|---------------|-------------|-----------|---------|---------|-------------|---------|-----------|
| **SEO — Meta / redirects** | ✅ | ✅ | ✅ | 👁 | — | 👁 | 👁 | — | ✏️ | — | — | 👁 |
| **SEO — Sitemap trigger** | ✅ | ✅ | ✅ | — | — | — | — | — | ✏️ | — | — | — |
| **Analytics — Dashboard** | ✅ | ✅ | ✅ | 👁 | 👁 | 👁 | 👁 | 👁 | 👁 | 👁 | 👁 | 👁 |
| **Analytics — Export** | ✅ | ✅ | 📤 | — | — | — | 📤 | — | 📤 | — | 📤 | — |
| **AI — Generate** | ✅ | ✅ | ✅ | ✏️ | — | ✏️ | ✏️ | — | ✏️ | — | — | — |
| **AI — Approve publish** | ✅ | ✅ | ✅ | ✏️ | — | ✏️ | ✏️ | — | ✏️ | — | — | — |
| **Settings — Platform** | ✅ | ✅ | ⚙️ | — | — | — | — | — | — | — | — | — |
| **Settings — Payments** | ✅ | ✅ | ⚙️ | — | — | — | — | — | — | — | ⚙️ | — |
| **RBAC — Roles** | ✅ | ✅ | ⚙️ | — | — | — | — | — | — | — | — | — |
| **Audit logs** | ✅ | ✅ | 👁 | — | — | — | — | — | — | — | 👁 | 👁 |
| **System health** | ✅ | ✅ | 👁 | — | — | — | — | — | — | — | — | 👁 |
| **Notifications config** | ✅ | ✅ | ⚙️ | — | — | — | — | — | — | — | — | — |
| **Bulk jobs — View** | ✅ | ✅ | ✅ | 👁 | 👁 | 👁 | 👁 | 👁 | 👁 | 👁 | 👁 | 👁 |
| **Bulk jobs — Run** | ✅ | ✅ | ✅ | Per matrix above | Per matrix | Per matrix | Per matrix | — | Per matrix | Per matrix | — | — |

**Permission format:** `{resource}:{action}` — [apps/admin/docs/permissions.md](../apps/admin/docs/permissions.md).

### Permission Resource Catalog

| Resource | Actions |
|----------|---------|
| `catalog` | read, write, delete, publish, import, export |
| `media` | read, write, delete, bulk |
| `inventory` | read, adjust, bulk, export |
| `orders` | read, update, cancel, refund, export |
| `customers` | read, write, export |
| `reviews` | read, moderate, delete |
| `coupons` | read, write, delete |
| `gift_cards` | read, write, issue |
| `cms` | read, write, publish |
| `seo` | read, write, sitemap |
| `analytics` | read, export |
| `ai` | read, generate, approve |
| `settings` | read, write |
| `rbac` | read, write |
| `audit` | read, export |
| `support` | read, write, resolve |
| `system` | read, health, jobs |
| `reports` | read, generate, export |

Custom roles combine subsets — never duplicate Super Admin permissions without approval.

---

# Feature Permission Groups

RBAC is organized into **permission groups** so roles, UI nav, and API checks stay maintainable. Assign groups to roles — not individual permissions one-by-one.

| Group | Includes | Typical roles |
|-------|----------|---------------|
| **Catalog** | `catalog:*`, `brands`, `categories`, `collections`, discovery | Catalog Manager |
| **Orders** | `orders:*`, `returns`, `shipping` status | Support, Warehouse |
| **Inventory** | `inventory:*`, stock alerts, movements | Inventory Manager, Warehouse |
| **Finance** | `orders:refund`, `reports:*`, payment settings, GST export | Finance, Owner |
| **Marketing** | `coupons`, `gift_cards`, campaigns | Marketing |
| **SEO** | `seo:*`, sitemap, redirects, meta templates | SEO Manager |
| **CMS** | `cms:*`, homepage, banners, blog, navigation | Content Manager |
| **Analytics** | `analytics:read`, `reports:read`, export | Manager, Marketing |
| **AI** | `ai:generate`, `ai:approve`, cost dashboard view | Catalog, Content, SEO |
| **System** | `settings`, `rbac`, `audit`, `system:health`, jobs | Super Admin, Owner |

### Group → Nav Visibility

| Nav section | Required group (any permission in group) |
|-------------|------------------------------------------|
| Products, Categories, Collections, Brands, Discovery | **Catalog** |
| Orders, Customers, Support | **Orders** (+ Customers read) |
| Inventory | **Inventory** |
| Coupons, Gift Cards | **Marketing** |
| Content | **CMS** |
| SEO | **SEO** |
| Analytics, Reports | **Analytics** |
| AI | **AI** |
| Settings, System | **System** |

**API enforcement:** NestJS checks `{resource}:{action}` — groups are **UI and role-assignment convenience** only.

**Clerk + RBAC:** Clerk handles identity; groups assigned in Admin → Settings → Roles.

---

# Admin Navigation

Persistent sidebar + top bar. Items hidden by role; order fixed.

| # | Nav item | Route | Icon category |
|---|----------|-------|---------------|
| 1 | **Dashboard** | `/dashboard` | Home |
| 2 | **Products** | `/products` | Catalog |
| 3 | **Categories** | `/categories` | Tree |
| 4 | **Collections** | `/collections` | Layers |
| 5 | **Brands** | `/brands` | Tag |
| 6 | **Discovery** | `/discovery` | Compass |
| 7 | **Media** | `/media` | Image |
| 8 | **Inventory** | `/inventory` | Package |
| 9 | **Orders** | `/orders` | Shopping cart |
| 10 | **Customers** | `/customers` | Users |
| 11 | **Reviews** | `/reviews` | Star |
| 12 | **Coupons** | `/coupons` | Ticket |
| 13 | **Gift Cards** | `/gift-cards` | Gift |
| 14 | **Content** | `/content` | File |
| 15 | **Support** | `/support` | Life buoy |
| 16 | **SEO** | `/seo` | Search |
| 17 | **Analytics** | `/analytics` | Chart |
| 18 | **Reports** | `/reports` | FileSpreadsheet |
| 19 | **AI** | `/ai` | Sparkles |
| 20 | **Settings** | `/settings` | Gear |
| 21 | **System** | `/system` | Server |

**Content sub-nav:** Pages · Navigation · Menus · Banners · Blog · Homepage blocks.

**System sub-nav:** Audit Logs · Notifications · Health · Jobs · Roles.

**Top bar:** Global search · Command palette trigger · Notification bell · Admin profile (Clerk) · Environment badge (staging/production).

**Layout:** Sidebar 240px fixed + scrollable main — [14_LAYOUT_SYSTEM.md §Sidebar Layout](./14_LAYOUT_SYSTEM.md#section-templates).

---

# Blueprint Field Dictionary

Canonical fields for every module blueprint below.

| Field | Definition |
|-------|------------|
| **Purpose** | Why this module exists |
| **Business Goal** | Operational KPI |
| **Layout** | Page structure |
| **Components** | UI building blocks — [11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md) |
| **Data** | Entities and relationships |
| **API** | `/v1/admin/*` endpoints |
| **Loading** | Skeleton / spinner behaviour |
| **Error** | Recovery UX — [Error Recovery](#error-recovery) |
| **Empty** | Zero-state with CTA |
| **Responsive** | [Admin Responsive Behaviour](#responsive-behaviour) |
| **Accessibility** | [Admin Accessibility](#accessibility) |
| **Performance** | List virtualisation, pagination |
| **Analytics** | Admin event tracking |
| **Future** | Roadmap |
| **Engineering Notes** | Clerk, React Query, Socket.io |
| **Anti Patterns** | What not to build |

---

# Dashboard Blueprint

**Route:** `/dashboard`  
**Default landing** after Clerk auth.

## Summary

| Field | Value |
|-------|-------|
| **Purpose** | Operational command centre — health, revenue, action items at a glance |
| **Business Goal** | Reduce time-to-insight; surface exceptions before customers notice |
| **Layout** | Stat cards row → 2-col charts → activity feed + quick actions → recent orders table |

## Widgets

| Widget | Data source | Roles |
|--------|-------------|-------|
| **Revenue today / MTD** | `admin/analytics/revenue` | Manager+ |
| **Orders today** | `admin/orders?date=today` | All with orders read |
| **Pending dispatch** | Orders status = confirmed/packed | Warehouse, Support |
| **Low stock count** | Inventory alerts | Inventory, Catalog |
| **Failed jobs** | BullMQ failed count | Super Admin |
| **Conversion funnel** | Storefront analytics sync | Manager, Marketing |
| **Top products 7d** | Analytics | Catalog, Marketing |
| **Support queue** | Open tickets | Support |
| **AI pending review** | AI drafts awaiting approval | Content, SEO, Catalog |

## Charts

| Chart | Type | Interaction |
|-------|------|-------------|
| Revenue trend | Line 30d | Drill to Analytics |
| Orders by status | Donut | Click filters Orders list |
| Category performance | Bar | Click → Products filtered |

## Realtime

Socket events update: order count badge, pending dispatch, low stock alert, failed job banner — [Realtime Architecture](#realtime-architecture).

## Quick Actions

| Action | Target | Permission |
|--------|--------|------------|
| Create product | `/products/new` | catalog:write |
| Process orders | `/orders?status=pending` | orders:read |
| Upload media | `/media?upload=1` | media:write |
| Review AI drafts | `/ai?status=pending` | ai:approve |

## Recent Activity

Feed from [Activity Timeline](#activity-timeline) — last 20 audit events user can see.

## States

| State | Behaviour |
|-------|-----------|
| **Loading** | Skeleton stat cards + chart placeholders |
| **Empty** | First-run welcome + setup checklist (connect payment, add first product) |
| **Error** | Partial render with failed widget retry |
| **Responsive** | 4→2→1 stat cards; charts stack mobile |

## Accessibility

Landmark `main`; charts have data table fallback; live region for realtime count changes.

## Performance

Dashboard API parallel fetch; cache 60s; stale-while-revalidate; chart data paginated.

## Analytics

`admin_dashboard_view`, `admin_quick_action_click`.

## Anti Patterns

47 widgets on one page; auto-refresh full page; showing PII in shared screenshots.

## Engineering Notes

RSC shell + client charts; React Query `staleTime: 60000`; Socket.io room `admin:dashboard`.

---

# Admin ↔ Storefront Data Flow

Every admin mutation that affects customers must trace to a storefront surface.

```text
Admin Publish Product
    ↓
PostgreSQL (source of truth)
    ↓
Meilisearch reindex
    ↓
ISR revalidate webhook → apps/web PDP/PLP
    ↓
CDN media purge (if images changed)
    ↓
Customer sees update
```

| Admin action | Storefront effect | Latency target |
|--------------|-------------------|----------------|
| Product publish | PDP live, PLP included | < 60s |
| Price change | PDP price, cart recalc on next fetch | Immediate API |
| Collection update | Collection PLP, homepage if featured | < 60s |
| Homepage CMS save | Homepage ISR purge | < 60s |
| Coupon create | Checkout validation | Immediate |
| Inventory adjust | Stock badge, ATC disable | < 5s realtime |
| Order status → Shipped | Journey tracker update | < 30s |
| SEO redirect | Next middleware / edge | < 5 min |
| Review approve | PDP reviews section | < 60s |

**Rule:** Admin never writes directly to storefront cache — always through API + invalidation pipeline — [17 §Performance Architecture](./17_STOREFRONT_BLUEPRINT.md#performance-architecture).

---

# State Machine Diagrams

Formal states for QA test scripts and frontend state management.

## Product Publish Lifecycle (Admin)

```text
┌────────┐
│ DRAFT  │◄──────────────────┐
└───┬────┘                   │
    │ save / autosave          │ unpublish
    ▼                          │
┌────────────┐    reject   ┌───┴────┐
│ IN_REVIEW  │────────────►│ DRAFT  │
│ (AI/human) │             └────────┘
└─────┬──────┘
      │ approve + publish
      ▼
┌────────────┐     soft delete    ┌─────────┐
│ PUBLISHED  │───────────────────►│ ARCHIVED│
└─────┬──────┘                    └─────────┘
      │ OOS permanent
      ▼
┌─────────────┐
│ DISCONTINUED│
└─────────────┘
```

| Transition | Permission | Audit action |
|------------|------------|--------------|
| DRAFT → IN_REVIEW | catalog:write | product.submit_review |
| IN_REVIEW → PUBLISHED | catalog:publish | product.publish |
| PUBLISHED → DRAFT | catalog:publish | product.unpublish |
| * → ARCHIVED | catalog:delete | product.archive |

## Order Operations State Machine (Admin)

```text
                    ┌──────────┐
                    │  PLACED  │
                    └────┬─────┘
                         │ confirm payment
                         ▼
                    ┌───────────┐
         cancel ◄──│ CONFIRMED │
                    └─────┬─────┘
                          │ pick
                          ▼
                    ┌─────────┐
                    │ PACKED  │
                    └────┬────┘
                         │ AWB + dispatch
                         ▼
                    ┌──────────┐
                    │ SHIPPED  │
                    └────┬─────┘
                         ▼
                    ┌───────────┐
                    │ DELIVERED │
                    └───────────┘

    CANCELLED ◄── (PLACED | CONFIRMED) within policy window
    REFUND_PENDING ◄── refund initiated
    REFUNDED ◄── finance confirms
```

| Admin action | Preconditions | Side effects |
|--------------|---------------|--------------|
| Confirm | Payment captured | Customer email |
| Mark packed | Inventory allocated | Warehouse notification |
| Add AWB | Shiprocket label | Journey tracking URL |
| Cancel | Policy window | Inventory release |
| Refund | Finance permission | Cashfree refund API |

## Bulk Job State Machine

```text
QUEUED → PROCESSING → COMPLETED
              ↓
         PARTIAL_FAIL → (retry | accept)
              ↓
           FAILED
```

## Clerk Session State (Admin UI)

```text
SIGNED_OUT → CLERK_SIGN_IN → ACTIVE → IDLE_WARNING → SESSION_EXPIRED → SIGNED_OUT
                                              ↓
                                         MFA_CHALLENGE (Super Admin+)
```

---

# Clerk Integration Architecture

Clerk is the **identity provider** for all admin users. RBAC remains in PostgreSQL — Clerk does not replace permission checks.

| Concern | Clerk | NestJS API |
|---------|-------|------------|
| Sign in / MFA | ✅ | Validates JWT |
| Password reset | ✅ | — |
| Session management | ✅ | Maps to admin_id |
| Role assignment | UI in Settings | Source of truth in DB |
| Permission check | — | ✅ Every mutation |
| Audit attribution | User ID from JWT | admin_id in audit_logs |

### Admin Onboarding Flow

```text
Super Admin invites email in Clerk
    ↓
Clerk sends invite
    ↓
User completes sign-up + MFA
    ↓
Webhook user.created → API creates admins row
    ↓
Super Admin assigns role in Settings → Roles
    ↓
Admin accesses dashboard (RBAC enforced)
```

### Deprovisioning

Clerk user deleted or suspended → webhook → API disables admin_id → sessions invalidated.

**Security:** Production admin Clerk application separate from customer identity if Clerk adopted on storefront later.

---

# Operational Workflows

Day-one workflows operators run repeatedly — design admin UX around these paths.

## Daily Opening (Manager)

```text
Login (Clerk) → Dashboard → Review failed jobs + low stock alerts
    → Check overnight orders (pending dispatch)
    → Review AI pending queue
    → Assign support tickets
```

## New Product Launch (Catalog Manager)

```text
Products → New → General + Media + Variants
    → AI generate description (optional) → Human edit
    → SEO tab → AI meta → Approve
    → Save draft → Preview PDP
    → Publish → Verify storefront PDP (ISR)
    → Add to Collection → Homepage block if hero SKU
```

## Order Exception (Support)

```text
Global search order # → Order detail
    → Read timeline + payment state
    → Action: cancel | refund | add note | create support ticket
    → Customer notified automatically
    → Audit log entry
```

## Festival Campaign (Marketing + Content)

```text
Discovery occasion dimension → Edit hero + products
    → Collection curated sort
    → Coupon create (time-boxed)
    → Homepage block schedule
    → Banner announcement
    → SEO landing check
    → Analytics tag campaign_id
```

## Month-End (Finance)

```text
Reports → GST sales → Export CSV
    → Refund summary → Reconcile Cashfree
    → Audit sample order refunds
```

---

---

# Admin UX Patterns

Reusable patterns every module must follow — ensures enterprise consistency.

## List Page Pattern

| Zone | Content |
|------|---------|
| **Page header** | Title + primary action (New) + export |
| **Filter bar** | Search, facets, date range, saved views |
| **Bulk toolbar** | Appears on row select |
| **DataTable** | Sortable, selectable, paginated |
| **Footer** | Pagination + row count |

**Empty state:** Illustration optional (admin-minimal); primary CTA; never blank table.

**Loading:** Skeleton rows match column count — [14_LAYOUT_SYSTEM.md §Skeleton](./14_LAYOUT_SYSTEM.md#section-templates).

## Edit Page Pattern

| Zone | Content |
|------|---------|
| **Header** | Title + status badge + Save + Publish |
| **Body** | Tabs or sections |
| **Sidebar** | Preview link, shortcuts, activity |
| **Footer** | Sticky save bar on mobile tablet |

**Unsaved indicator:** Dot on tab title when section dirty.

## DataTable Standards

| Property | Value |
|----------|-------|
| Row height | 48px min |
| Font | `text-sm` — [04_TYPOGRAPHY.md](./04_TYPOGRAPHY.md) |
| Checkbox column | 48px fixed |
| Actions | Icon buttons + overflow menu |
| Sort | Server-side default |
| Select all | Current page only; "Select all N matching filter" link |

## Form Standards

| Rule | Detail |
|------|--------|
| Labels | Always visible — [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) |
| Required | Asterisk + `aria-required` |
| Help text | Below label, not placeholder-only |
| Validation | On blur + submit |
| Destructive | Confirm modal with type-to-confirm for delete |

## Status Badge Colours

Use semantic tokens — [05_COLOR_SYSTEM.md](./05_COLOR_SYSTEM.md) — not raw hex.

| Status | Semantic |
|--------|----------|
| Draft | neutral |
| Published / Active | success |
| Pending | warning |
| Failed / Cancelled | error |
| Low stock | warning |

---

# Page Templates

Every new admin feature **must** use one of these templates — no ad-hoc page structures.

| Template | Use | Key regions |
|----------|-----|-------------|
| **List Page** | Products, orders, customers, media | Header · [Global Filter](#global-filter-pattern) · [Saved Views](#saved-views) · DataTable · pagination |
| **Create Page** | `/new` routes | Header · form sections · sticky save |
| **Edit Page** | `/[id]/edit` | Header · tabs · sidebar preview · [Autosave](#autosave-strategy) |
| **Details Page** | Order detail, customer 360 | Header · split panels · timeline · actions |
| **Analytics Page** | Dashboard, analytics modules | Date range · stat cards · charts · export |
| **Settings Page** | Platform settings, roles | Section nav · form groups · save per section |

**Rule:** List + Edit is the default pair for entity modules. Details Page for read-heavy ops (orders).

Cross-reference: [Admin UX Patterns](#admin-ux-patterns) for zone-level detail.

---

# Global Filter Pattern

Universal filter standard — **every list module reuses this component set**, not custom filters per page.

### Standard Filter Controls

| Control | Type | API param | Modules |
|---------|------|-----------|---------|
| **Search** | Text debounced 300ms | `q` | All list pages |
| **Date range** | Preset + custom | `from`, `to` | Orders, audit, analytics |
| **Status** | Multi-select | `status[]` | Products, orders, reviews, jobs |
| **Brand** | Async multi-select | `brandId[]` | Products, inventory |
| **Collection** | Async multi-select | `collectionId[]` | Products |
| **Category** | Tree multi-select | `categoryId[]` | Products |
| **Price range** | Min/max INR | `priceMin`, `priceMax` | Products |
| **Tags** | Tag input | `tags[]` | Products, media |
| **Created by** | Admin select | `createdBy` | Products, CMS, coupons |
| **Updated by** | Admin select | `updatedBy` | Products, CMS |

### Filter UX Rules

| Rule | Detail |
|------|--------|
| URL sync | Active filters reflected in query string — shareable links |
| Clear all | One control resets to default view |
| Count badge | Filter button shows active filter count |
| Mobile | Filters collapse to sheet — [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md) |
| Permission | Filters never expose data outside RBAC |

### Saved Filters (within Global Pattern)

| Feature | Behaviour |
|---------|-----------|
| **Saved filters** | Named filter set per user per module — stored API |
| **Pinned filters** | Max 3 pinned to filter bar |
| **Recent filters** | Last 5 applied — local + server |

**Component:** `AdminFilterBar` — shared across modules.

---

# Saved Views

Like Shopify **saved views** — preset and custom filtered table states.

### View Types

| Type | Owner | Example |
|------|-------|---------|
| **System** | Platform | Shipped with product |
| **Personal** | Admin user | "My drafts" |
| **Shared** | Team (optional) | "Black Friday SKUs" |

### Products — Default Saved Views

| View | Filter definition |
|------|-------------------|
| **All products** | No filter (default) |
| **My drafts** | status=draft AND updatedBy=me |
| **Low inventory** | stock ≤ threshold |
| **SEO missing** | missing meta title OR description |
| **Recently updated** | updated last 7 days |
| **Pending AI** | ai_status=pending_review |
| **Archived** | status=archived |
| **Published** | status=published |

### Orders — Default Saved Views

| View | Filter |
|------|--------|
| **Pending dispatch** | status=confirmed |
| **Shipped today** | status=shipped AND date=today |
| **Needs refund** | refund_status=pending |

### Saved View UX

| Action | Behaviour |
|--------|-----------|
| Save current filters | Name dialog → appears in view dropdown |
| Pin view | Star icon → top of list |
| Set default | User preference per module |
| Share view | Manager+ can publish to team |

**API:** `GET/POST/PATCH/DELETE /v1/admin/saved-views?module=products`

**Analytics:** `admin_saved_view_apply`, `admin_saved_view_create`

---

# Meilisearch Admin Controls

**Route:** `/system/search` or Settings → Search

| Action | Effect |
|--------|--------|
| Reindex all | Full catalog rebuild — off-peak only |
| Reindex product | Single SKU after major edit |
| Index health | Document count vs DB count |
| Synonyms | Manage typo/synonym dictionary |
| Stop words | Admin-editable list |

**Rule:** Reindex triggers storefront search availability — notify if > 5 min.

---

# Webhook Monitor

**Route:** `/system/webhooks`

| Webhook | Source | Admin view |
|---------|--------|------------|
| Payment | Cashfree | Success/fail log, retry |
| Shipping | Shiprocket | Status sync audit |
| Clerk | Clerk | Admin user sync |

Failed webhook = P1 alert — [17 §Error Recovery](./17_STOREFRONT_BLUEPRINT.md#error-recovery-architecture).

---

# QA Test Matrix (Admin)

| Flow | Roles to test | Pass criteria |
|------|---------------|---------------|
| Product publish | Catalog Manager | Storefront PDP live < 60s |
| Bulk import 100 SKU | Catalog Manager | Job completes; error CSV accurate |
| Order refund | Finance + Support | Cashfree + audit + customer email |
| RBAC deny | Read Only | 403 on mutate; nav hidden |
| Clerk MFA | Super Admin | MFA prompt on login |
| Autosave recovery | Catalog Manager | Draft restores after refresh |
| Socket order | Support | Dashboard count updates without refresh |
| Command palette | All | Ctrl+K navigates to orders |
| Mobile order lookup | Warehouse | Order detail readable on iPad |
| AI approve | Content | No publish without approve click |

---

# Module Blueprints

---

## Products

**Routes:** `/products` · `/products/new` · `/products/[id]/edit`

| Field | Specification |
|-------|---------------|
| **Purpose** | Full product lifecycle — create, edit, publish, bulk manage SKU catalog |
| **Business Goal** | Editorial-quality PDP data at scale |
| **Layout** | List: DataTable + filters. Edit: tabbed form (General · Media · Variants · SEO · AI · History) |
| **Components** | `DataTable`, `ProductForm`, `VariantEditor`, `MediaPicker`, `SEOFields`, `AIAssistPanel`, `PublishToggle`, `ActivityTimeline` |
| **Data** | `products`, `variants`, `product_images`, `categories`, `brands`, `collections`, Meilisearch index |
| **API** | `GET/POST/PATCH/DELETE /v1/admin/products`, `POST /v1/admin/products/bulk`, `POST /v1/admin/products/{id}/publish` |
| **Loading** | Table skeleton rows; form section skeletons |
| **Error** | Field validation; optimistic rollback; conflict on concurrent edit |
| **Empty** | "Add your first product" + import CTA |
| **Responsive** | Edit tabs → accordion on tablet |
| **Accessibility** | Tab order; publish confirm dialog |
| **Performance** | Server pagination 50/page; virtual scroll 500+; image picker lazy |
| **Analytics** | `admin_product_create`, `admin_product_publish`, `admin_bulk_product` |
| **Future** | PLM integration; 360° asset slot |
| **Anti Patterns** | Publish without required images; bypass AI approval |

**Storefront impact:** Publish triggers ISR revalidate — [17_STOREFRONT_BLUEPRINT.md §Performance Architecture](./17_STOREFRONT_BLUEPRINT.md#performance-architecture).

### Product Edit Tabs

| Tab | Fields | Validation |
|-----|--------|------------|
| **General** | name, slug, brand, categories, age min/max, status | slug unique; age range valid |
| **Media** | gallery order, primary image, video | min 1 image to publish — [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md) |
| **Variants** | SKU, price, MRP, attributes, stock | unique SKU; price ≤ MRP |
| **Content** | descriptions, highlights, specs | AI draft optional |
| **SEO** | meta title, description, FAQ | [seo/strategy.md](./seo/strategy.md) limits |
| **AI** | generate, pending drafts, approve | human approve required |
| **History** | ActivityTimeline, versions | read-only |

### Product List Filters & Columns

| Filter | Column display |
|--------|----------------|
| Status, brand, category, stock, AI pending | Thumbnail, name, SKU, price, stock, status badge, updated |

### Import / Export

| Format | Use |
|--------|-----|
| CSV export | Full catalog backup, finance |
| CSV import | Create/update SKUs — validation report |
| Excel | Marketing exports |

---

## Categories

**Routes:** `/categories` · `/categories/[id]/edit`

| Field | Specification |
|-------|---------------|
| **Purpose** | Taxonomy tree for PLP and navigation |
| **Business Goal** | SEO-ready category hierarchy |
| **Layout** | Tree view + detail panel OR list + edit drawer |
| **Components** | `CategoryTree`, `DataTable`, `CategoryForm`, `BreadcrumbPreview` |
| **Data** | `categories` parent/child, SEO fields, product counts |
| **API** | `GET/POST/PATCH/DELETE /v1/admin/categories`, reorder endpoint |
| **Empty** | Import taxonomy template |
| **Future** | Drag-drop tree reorder |

---

## Collections

**Routes:** `/collections` · `/collections/[id]/edit`

| Field | Specification |
|-------|---------------|
| **Purpose** | Editorial merchandising — hand-picked product order |
| **Business Goal** | Campaign and platform storytelling |
| **Layout** | List + editor with product picker rail (sortable) |
| **Components** | `CollectionForm`, `ProductPicker`, `SortableList`, `HeroImagePicker` |
| **Data** | `collections`, `collection_products` join with `sortOrder` |
| **API** | `GET/POST/PATCH/DELETE /v1/admin/collections`, `POST .../products` |
| **Future** | Scheduled publish window |

**Storefront link:** [17 §Collection Page](./17_STOREFRONT_BLUEPRINT.md).

---

## Brands

**Routes:** `/brands` · `/brands/[id]/edit`

| Field | Specification |
|-------|---------------|
| **Purpose** | Manufacturer pages and brand PLP |
| **Layout** | Grid list + form (logo, hero, description) |
| **API** | `GET/POST/PATCH/DELETE /v1/admin/brands` |
| **Data** | `brands`, logo media FK |

---

## Media

**Route:** `/media`

| Field | Specification |
|-------|---------------|
| **Purpose** | Central asset library — R2 + CDN |
| **Business Goal** | Consistent photography pipeline |
| **Layout** | Masonry/grid + detail sidebar + bulk toolbar |
| **Components** | `MediaGrid`, `MediaUploader`, `MediaDetail`, `TagEditor`, `BulkToolbar` |
| **Data** | `media_assets`, tags, alt text, SKU linkage |
| **API** | Presign upload, `GET/POST/PATCH/DELETE /v1/admin/media`, bulk tag |
| **Standards** | [10_PHOTOGRAPHY_GUIDELINES.md](./10_PHOTOGRAPHY_GUIDELINES.md) naming `_FRONT`, `_BACK` |
| **Performance** | Infinite scroll; thumbnail CDN; bulk upload queue |
| **Future** | AI auto-tag — [Future AI](#future-ai) |
| **Anti Patterns** | Upload without alt; duplicate filenames |

### Media Upload Flow

```text
Drag files or click upload
    ↓
Client requests presign URL (POST /v1/admin/media/presign)
    ↓
Direct PUT to Cloudflare R2
    ↓
Confirm upload → API creates media_assets row
    ↓
Optional: AI tag job queued
    ↓
Asset available in MediaPicker across admin
```

### Media Naming Convention

Follow SKU pattern — [10_PHOTOGRAPHY_GUIDELINES.md §Naming](./10_PHOTOGRAPHY_GUIDELINES.md): `{SKU}_FRONT`, `_BACK`, `_DETAIL`, `_LIFESTYLE`.

### Bulk Media Operations

| Operation | Behaviour |
|-----------|-----------|
| Bulk tag | Apply tags to selection |
| Bulk alt edit | Spreadsheet-style modal |
| Bulk delete | Soft delete; 24h restore |
| Bulk link to product | Associate SKU |

---

## Inventory

**Route:** `/inventory`

| Field | Specification |
|-------|---------------|
| **Purpose** | Stock levels, movements, alerts |
| **Business Goal** | Prevent oversell; accurate "Only N left" on storefront |
| **Layout** | DataTable + movement ledger drawer + bulk adjust modal |
| **Components** | `DataTable`, `StockAdjustForm`, `MovementTimeline`, `AlertBadge` |
| **Data** | `inventory`, `stock_movements` immutable ledger |
| **API** | `GET/PATCH /v1/admin/inventory`, `POST .../adjust`, bulk |
| **Realtime** | Socket `inventory:updated` |
| **Anti Patterns** | Direct DB edit bypassing ledger |

### Inventory Alerts Configuration

| Alert type | Default threshold | Notify |
|------------|-------------------|--------|
| Low stock | ≤ 5 units | Inventory + Catalog |
| Out of stock | 0 | Inventory + Support |
| Oversell risk | negative projection | Super Admin |

### Stock Movement Reasons (Required on Adjust)

| Reason | Use |
|--------|-----|
| `purchase_receipt` | New stock arrival |
| `sale` | Order deduction (automatic) |
| `return` | Customer return restock |
| `damage` | Write-off |
| `correction` | Audit adjustment |
| `sample` | Marketing sample |

---

## Orders

**Routes:** `/orders` · `/orders/[id]`

| Field | Specification |
|-------|---------------|
| **Purpose** | Order operations — status, AWB, cancel, refund |
| **Business Goal** | Fulfill with minimal support tickets |
| **Layout** | Filterable table → detail split (lines + timeline + actions) |
| **Components** | `DataTable`, `OrderDetail`, `JourneyTimeline`, `StatusSelect`, `RefundForm`, `AWBInput` |
| **Data** | `orders`, `order_items`, `order_status_history`, Shiprocket AWB |
| **API** | `GET /v1/admin/orders`, `PATCH .../status`, `POST .../refund`, `POST .../awb` |
| **Realtime** | Socket `order:created`, `order:status_changed` |
| **Copy** | Internal "shipment"; customer-facing managed on storefront as "Journey" |
| **Analytics** | `admin_order_status_change`, `admin_refund_initiated` |

### Order Detail Layout

| Panel | Content |
|-------|---------|
| **Header** | Order #, date, status badge, customer link |
| **Lines** | Image, SKU, qty, price, variant |
| **Timeline** | JourneyTracker admin variant — all status history |
| **Payment** | Cashfree id, amount, method, refund status |
| **Shipping** | Address, AWB, Shiprocket link, estimated delivery |
| **Actions** | Status dropdown, cancel, refund, print invoice, add internal note |
| **Activity** | Audit entries for this order |

### Order List Filters

| Filter | Values |
|--------|--------|
| Status | placed, confirmed, packed, shipped, delivered, cancelled |
| Date | range picker |
| Payment | paid, pending, refunded |
| Search | order #, email, phone |

### Warehouse Workflow

| Step | Role | UI |
|------|------|-----|
| Pick list | Warehouse | Filter confirmed → export pick sheet |
| Pack confirm | Warehouse | Mark packed + weight |
| Dispatch | Warehouse | Enter AWB → status shipped |

---

## Customers

**Routes:** `/customers` · `/customers/[id]`

| Field | Specification |
|-------|---------------|
| **Purpose** | Customer 360 — orders, addresses, support history |
| **Layout** | Searchable table → profile tabs |
| **Components** | `DataTable`, `CustomerProfile`, `OrderHistory`, `AddressList` |
| **API** | `GET /v1/admin/customers`, `GET .../{id}`, `PATCH .../notes` |
| **Privacy** | PII masked for non-support roles; audit on view |
| **Anti Patterns** | Export PII without permission |

### Customer 360 Tabs

| Tab | Data |
|-----|------|
| **Overview** | Contact, registration date, LTV, order count |
| **Orders** | Full order history with status |
| **Addresses** | Saved addresses (read-only edit via support action) |
| **Wishlist** | Current wishlist items |
| **Support** | Linked tickets |
| **Notes** | Internal admin notes (not visible to customer) |

### PII Masking Rules

| Role | Email display | Phone display |
|------|---------------|---------------|
| Support | Full | Full |
| Catalog Manager | — | — |
| Finance | Full for order context | Partial |
| Read Only | Masked `a***@domain.com` | `******3210` |

---

## Reviews

**Route:** `/reviews`

| Field | Specification |
|-------|---------------|
| **Purpose** | Moderate UGC before/al after publish |
| **Layout** | Queue table (pending · flagged · published) |
| **API** | `GET/PATCH /v1/admin/reviews`, approve/reject |
| **Future** | AI summary regen — [ai/strategy.md](./ai/strategy.md) |

---

## Coupons

**Route:** `/coupons`

| Field | Specification |
|-------|---------------|
| **Purpose** | Promotional codes and rules |
| **Layout** | List + form (type, value, window, usage limits) |
| **API** | `GET/POST/PATCH/DELETE /v1/admin/coupons` |
| **Validation** | Server-side at checkout — [17 §Checkout](./17_STOREFRONT_BLUEPRINT.md#checkout) |

---

## Gift Cards

**Route:** `/gift-cards`

| Field | Specification |
|-------|---------------|
| **Purpose** | Issue and track gift card balances |
| **Layout** | List + issue form + balance lookup |
| **API** | `GET/POST /v1/admin/gift-cards` |
| **Feature flag** | `gift_cards` — [17 §Feature Flags](./17_STOREFRONT_BLUEPRINT.md) |

---

## Discovery (Shop by Passion / Age / Occasion)

**Route:** `/discovery` or under Collections nav

| Field | Specification |
|-------|---------------|
| **Purpose** | Manage passion, age, occasion, budget discovery dimensions — [discovery/navigation-map.md](./discovery/navigation-map.md) |
| **Business Goal** | Storefront explore paths without category sprawl |
| **Layout** | Dimension type tabs + grid of dimension cards + edit drawer |
| **Components** | `DataTable`, `DiscoveryForm`, `ImagePicker`, `ProductCountBadge` |
| **Data** | `discovery_dimensions`, linked products |
| **API** | `GET/POST/PATCH /v1/admin/discovery-dimensions` |
| **Storefront** | Powers Platform Grid, age rails, gift guides — [17 §Homepage](./17_STOREFRONT_BLUEPRINT.md#homepage) |
| **SEO** | Each dimension has heroTitle, seoTitle, buyingGuide, faq |
| **Anti Patterns** | Duplicating category tree; emoji-only age labels |

---

## Support / Tickets

**Route:** `/support`

| Field | Specification |
|-------|---------------|
| **Purpose** | Customer support ticket queue linked to orders |
| **Business Goal** | Resolve issues without leaving admin context |
| **Layout** | Queue table → ticket detail (customer, order, thread) |
| **Components** | `DataTable`, `TicketThread`, `OrderLink`, `CustomerLink` |
| **API** | `GET/PATCH /v1/admin/support`, `POST /v1/support/tickets` (customer-created) |
| **Roles** | Customer Support primary; Manager read |
| **Realtime** | New ticket socket alert |
| **Analytics** | `admin_ticket_resolve`, time-to-resolution metric |

---

## Reports

**Route:** `/reports`

| Field | Specification |
|-------|---------------|
| **Purpose** | Scheduled and ad-hoc business reports |
| **Business Goal** | Finance and manager visibility without SQL |
| **Layout** | Report catalog + parameter form + preview + export |
| **Reports** | GST sales, refund summary, inventory valuation, coupon redemption, AOV by category |
| **API** | `GET /v1/admin/reports/*` async generation |
| **Roles** | Finance, Manager, Owner |
| **Export** | CSV, PDF (GST invoice format) |
| **Performance** | BullMQ job; email when ready for large reports |

---

## Roles & Admin Users

**Route:** `/settings/roles`

| Field | Specification |
|-------|---------------|
| **Purpose** | RBAC management — roles, permissions, admin assignment |
| **Business Goal** | Least privilege at scale |
| **Layout** | Role list → permission matrix editor → assigned admins |
| **Components** | `PermissionMatrix`, `AdminUserTable`, Clerk invite button |
| **API** | `GET/POST/PATCH /v1/admin/rbac/*` |
| **Clerk** | Invite, deactivate sync |
| **Audit** | Every role.assign logged — [database/07-audit-system.md](./database/07-audit-system.md) |
| **Anti Patterns** | Giving Super Admin to all; shared login |

---

## Content

**Routes:** `/content/*` — Pages, Navigation, Menus, Banners, Blog, Homepage

| Submodule | Purpose |
|-----------|---------|
| **Pages** | Static CMS pages (About, FAQ, policies) |
| **Navigation** | Header/mega menu structure |
| **Menus** | Footer and secondary links |
| **Banners** | Announcement bar — [17 §Announcement](./17_STOREFRONT_BLUEPRINT.md) |
| **Blog** | Editorial posts — ISR |
| **Homepage** | Hero slides, section blocks — [VISION.md §27](./VISION.md#27-homepage-philosophy) |

| Field | Specification |
|-------|---------------|
| **Components** | `RichTextEditor`, `HomepageBlockEditor`, `BannerScheduler`, `MenuTree` |
| **API** | `GET/POST/PATCH /v1/admin/cms/*` |
| **Publish** | Preview URL before publish; ISR purge on save |

### Homepage Block Editor (Detail)

| Block type | Storefront section | Fields |
|------------|-------------------|--------|
| `hero_slide` | Hero carousel | image, headline, CTA, schedule |
| `platform_row` | Shop by Passion | dimension ref or manual |
| `product_rail` | Arrivals, Trending | collection or query |
| `trust_row` | Why Khilona | icon, title, body |
| `newsletter` | Newsletter | copy override |

**Max rules:** One announcement; hero max 4 objects — [02_BRAND_GUIDELINES.md §29](./02_BRAND_GUIDELINES.md#29-homepage-philosophy).

### Navigation Editor

| Element | Editable |
|---------|----------|
| Primary nav items | label, href, order, visibility |
| Mega menu columns | dimension/category refs |
| Footer columns | links, legal |

---

## SEO

**Route:** `/seo`

| Field | Specification |
|-------|---------------|
| **Purpose** | Meta templates, redirects, sitemap, structured data audit |
| **Layout** | Tabbed: Templates · Redirects · Sitemap · Audit |
| **API** | `GET/POST/PATCH /v1/admin/seo/*`, sitemap regenerate job |
| **Reference** | [seo/strategy.md](./seo/strategy.md) |
| **Future** | AI meta bulk generate |

### SEO Submodule Detail

| Tab | Purpose |
|-----|---------|
| **Meta templates** | Product, category, brand title/description patterns — [seo/strategy.md](./seo/strategy.md) |
| **Redirects** | 301 map old → new URL; bulk import |
| **Sitemap** | Manual regen; last generated timestamp |
| **Structured data audit** | Products missing schema fields |
| **Canonical report** | Duplicate content flags |

### Redirect Rules

| Rule | Detail |
|------|--------|
| Chain limit | Max 1 hop |
| Loop detection | Block save if loop |
| Audit | Every redirect change logged |

---

## Analytics

**Route:** `/analytics`

| Field | Specification |
|-------|---------------|
| **Purpose** | Storefront funnel, product performance, campaign ROI |
| **Layout** | Date range picker + charts + exportable tables |
| **API** | `GET /v1/admin/analytics/*`, `GET /v1/admin/reports/*` |
| **Data** | Aggregates from storefront events — [17 §Event Taxonomy](./17_STOREFRONT_BLUEPRINT.md#event-taxonomy) |
| **Privacy** | Aggregated only; no raw session replay without consent |

### Analytics Dashboards

| Dashboard | Metrics | Audience |
|-----------|---------|----------|
| **Overview** | Revenue, orders, AOV, conversion | Manager |
| **Products** | Views, ATC rate, revenue by SKU | Catalog |
| **Marketing** | Coupon redemption, campaign ROI | Marketing |
| **Search** | Top queries, zero results | SEO, Catalog |
| **Funnel** | Browse → PDP → cart → checkout | Manager |

### Date Range Behaviour

| Preset | Comparison |
|--------|------------|
| Today | vs yesterday |
| 7d / 30d | vs previous period |
| Custom | User-selected |

**Export:** Same filters as view; async for > 10k rows.

---

## AI

**Route:** `/ai`

| Field | Specification |
|-------|---------------|
| **Purpose** | AI job queue, approve/reject drafts, cost dashboard |
| **Layout** | Pending queue + history + settings |
| **API** | `GET/POST /v1/admin/ai/*`, approve endpoints |
| **Rule** | **Human approve before publish** — [ai/strategy.md](./ai/strategy.md) |
| **Components** | `AIReviewCard`, `DiffView`, `TokenUsageChart` |

---

## Settings

**Route:** `/settings`

| Subsections | Owner role |
|-------------|------------|
| General (store name, contact) | Super Admin |
| Payments (Cashfree keys) | Owner / Finance |
| Shipping (Shiprocket) | Super Admin |
| Tax / GST | Finance |
| Email / SMS templates | Marketing |
| Feature flags | Super Admin |
| Roles & admins (Clerk sync) | Super Admin |

| API | `GET/PATCH /v1/admin/settings/*` |
| Audit | Every settings change logged |

### Settings Keys (Catalog)

| Key | Type | Roles |
|-----|------|-------|
| `store.name` | string | Super Admin |
| `store.support_email` | string | Super Admin |
| `shipping.free_threshold_inr` | number | Super Admin |
| `tax.gst_display_mode` | enum | Finance |
| `payments.cashfree_*` | secret | Owner |
| `features.*` | boolean flags | Super Admin |
| `ai.monthly_budget_inr` | number | Super Admin |
| `notifications.slack_webhook` | secret | Super Admin |

**UI:** Secrets show masked; reveal requires re-auth for Owner.

---

## Audit Logs

**Route:** `/system/audit`

| Field | Specification |
|-------|---------------|
| **Purpose** | Compliance and forensic trace |
| **Layout** | Filterable DataTable + detail drawer with entity_changes |
| **Data** | `audit_logs`, `entity_changes` — [database/07-audit-system.md](./database/07-audit-system.md) |
| **API** | `GET /v1/admin/audit-logs` |
| **Filters** | admin, entity_type, action, date range |
| **Export** | CSV for compliance — Owner, Finance, Super Admin |

---

## Notifications (Admin)

**Route:** `/system/notifications`

| Field | Specification |
|-------|---------------|
| **Purpose** | Configure admin alert rules and channels |
| **Types** | Low inventory, failed job, payment anomaly, new order threshold |
| **Channels** | In-app, email, Slack (future) |

---

## System Health

**Route:** `/system/health`

| Field | Specification |
|-------|---------------|
| **Purpose** | API, DB, Redis, Meilisearch, R2, queue depth |
| **Layout** | Status cards + incident log |
| **API** | `GET /v1/health`, extended admin health |
| **Realtime** | Degraded service banner on all admin pages |

### Health Check Cards

| Service | Check | Degraded threshold |
|---------|-------|-------------------|
| API | `/v1/health` | p95 > 500ms |
| PostgreSQL | Connection pool | > 80% connections |
| Redis | PING | timeout |
| Meilisearch | Index stats | unreachable |
| R2 | Head bucket | 5xx |
| BullMQ | Queue depth | > 1000 waiting |
| Socket.io | Connected admins | server restart |

---

# Jobs & Background Tasks

**Route:** `/system/jobs`

| Job type | Trigger | UI |
|----------|---------|-----|
| Bulk import | Admin upload | Progress bar + log |
| Bulk export | Admin export | Download link on complete |
| Meilisearch reindex | Manual / schedule | Percent complete |
| AI batch | Admin AI tab | Token usage + status |
| Sitemap regen | SEO tab | Timestamp |
| ISR purge | Publish hooks | Log only |
| Report generation | Reports | Email notification |

| Failed job action | Role |
|-------------------|------|
| View stack trace | Super Admin |
| Retry | Super Admin |
| Dismiss | Super Admin |

---

# Environment Separation

| Environment | Admin URL | Visual indicator |
|-------------|-----------|------------------|
| **Production** | `admin.khilonajunction.com` | None (default) |
| **Staging** | `admin-staging.*` | Orange banner "STAGING" |
| **Local** | `localhost:3001` | Grey banner "LOCAL" |

**Rules:**

- Staging uses separate Clerk app + API + DB
- Never copy production PII to staging without anonymization
- Feature flags may differ per environment
- Bulk import on production requires Manager confirm

---

# Bulk Operations

Bulk is **first-class** — toolbar appears when rows selected.

| Operation | Modules | Flow | Audit |
|-----------|---------|------|-------|
| **Bulk delete** | Products, media, reviews | Confirm modal + count + type "DELETE" | `bulk.delete` log |
| **Bulk publish** | Products, collections, blog | Status → active; ISR purge | per entity |
| **Bulk unpublish** | Products, collections | Status → draft | per entity |
| **Bulk edit** | Products | Modal: field picker + value | entity_changes |
| **Bulk category assign** | Products | Category multi-select | per product |
| **Bulk brand assign** | Products | Brand select | per product |
| **Bulk tags** | Products, media | Tag input | per entity |
| **Bulk price** | Products, variants | % or fixed adjust; preview | **Finance approve** if > threshold |
| **Bulk inventory** | SKUs | Adjust by delta; reason required | stock_movements |
| **Bulk export** | All list views | CSV/Excel async job | export log |
| **Bulk import** | Products, inventory | CSV upload → validate → job queue | import job id |

### Bulk Job UX

```text
Select rows → Choose action → Preview diff → Confirm → Job queued → Toast + progress drawer → Complete notification
```

| Rule | Detail |
|------|--------|
| Max sync rows | 100 — above → async job |
| Progress | Socket.io job progress events |
| Failure | Partial success report downloadable |
| Undo | Soft delete bulk → restore within 24h where supported |
| Price bulk | > 10% change requires Manager approval |
| Import validate | Dry-run pass before commit |

### Bulk Import Pipeline

```text
Upload CSV → Validate schema → Dry-run report → Confirm → BullMQ job → Progress UI → Summary CSV
```

### Bulk Export Pipeline

```text
Select filters → Choose columns → Export → Async if > 1000 rows → Signed download link (24h)
```

---

# Global Search

**Trigger:** Top bar input or `Ctrl+K` focus.

> **Ranking:** Results ordered by **relevance tier** then score — not flat alphabetical.

### Search Ranking Order

When query is ambiguous, surface types in this **priority order**:

| Rank | Type | Why first |
|------|------|-----------|
| 1 | **Orders** | Ops urgency — support/warehouse |
| 2 | **Products** | Catalog daily work |
| 3 | **Customers** | Order context |
| 4 | **Commands** | Navigation speed |
| 5 | **Pages** | CMS routes |
| 6 | **Brands** | Catalog structure |
| 7 | **Collections** | Merchandising |
| 8 | **Settings** | Config keys |
| 9 | **AI** | Pending drafts, jobs |
| 10 | **Media** | Asset lookup |

Within each tier: fuzzy match score → recency → user role affinity (e.g. Support sees orders boosted).

### Indexed Fields

| Type | Fields |
|------|--------|
| Orders | order #, email, phone, AWB |
| Products | name, SKU, slug, barcode |
| Customers | name, email, phone |
| Commands | action labels from command registry |
| Pages | CMS title, slug |
| Brands / Collections | name, slug |
| Settings | key, description |
| AI | job id, product name, status |
| Media | filename, alt, tags, linked SKU |

**API:** `GET /v1/admin/search?q=&types=` — Meilisearch multi-index.

| Result action | Enter behaviour |
|---------------|-----------------|
| Entity | Navigate detail/edit |
| Command | Execute action |

**Performance:** Debounce 200ms; < 150ms p95; highlight matched substring.

---

# Notifications

Notifications use **priority tiers** (P1–P3 + Info) — not just toast colour. Aligns with [17 §Accessibility Severity](./17_STOREFRONT_BLUEPRINT.md#accessibility-severity-levels) mental model for ops.

### Priority Definitions

| Priority | Meaning | Delivery | Example |
|----------|---------|----------|---------|
| **P1 — Critical** | Immediate action; system or revenue risk | Bell + banner + optional email/Slack | Database down, payment gateway fail, security alert |
| **P2 — High** | Action today | Bell + persistent toast | Low inventory threshold, failed bulk job, refund failed |
| **P3 — Medium** | Awareness | Bell badge | New order (high volume), AI job complete |
| **Info** | Informational | Toast only | Save success, export ready |

### P1 Alert Catalog

| Alert | Trigger | Roles |
|-------|---------|-------|
| Database unreachable | Health check fail | Super Admin, Owner |
| Payment gateway down | Cashfree webhook/API fail | Finance, Super Admin |
| Redis / queue down | Health degraded | Super Admin |
| Meilisearch down | Search index unreachable | Super Admin, Catalog |

### P2 Alert Catalog

| Alert | Trigger | Roles |
|-------|---------|-------|
| Low inventory | Stock < threshold | Inventory, Catalog |
| Failed job | BullMQ fail after retries | Super Admin, job owner |
| Payment anomaly | Webhook amount mismatch | Finance |
| Bulk import partial fail | > 10% rows failed | Job initiator |

### P3 Alert Catalog

| Alert | Trigger | Roles |
|-------|---------|-------|
| New order | `order:created` (batched if > N/min) | Support, Warehouse |
| AI review pending | Draft ready | Content, Catalog |
| Return requested | Customer initiation | Support |

### In-App Toast (mapped to priority)

| Toast style | Priority | Duration |
|-------------|----------|----------|
| Success | Info | 4s auto-dismiss |
| Warning | P2 | Persistent until dismiss |
| Error | P1–P2 | Persistent + retry |
| Info | Info | 4s |

**Socket room:** `admin:notifications:{adminId}` + role broadcasts.

**User prefs:** Mute P3 per module in Settings → Notifications (P1 never mutable).

---

# Command Palette

**Shortcut:** `Ctrl+K` (Windows/Linux) · `Cmd+K` (macOS)

| Category | Examples |
|----------|----------|
| **Navigate** | "Go to Products", "Go to Orders" |
| **Actions** | "Create product", "Export orders" |
| **Search** | Same as global search |
| **Recent** | Last 5 visited entities |

**Components:** `CommandPalette` — [11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md).

**Accessibility:** Focus trap; arrow navigate; Enter execute; Escape close.

---

# Keyboard Shortcuts

| Shortcut | Action | Context |
|----------|--------|---------|
| `Ctrl+K` / `Cmd+K` | Open command palette | Global |
| `/` | Focus global search | Global (when not in input) |
| `Ctrl+S` / `Cmd+S` | Save form | Edit pages |
| `Ctrl+Enter` | Publish / submit | Forms with publish |
| `Ctrl+Z` | Undo | Supported fields |
| `Ctrl+Shift+Z` | Redo | Supported fields |
| `Esc` | Close drawer/modal | Overlay open |
| `G then D` | Go dashboard | Global |
| `G then P` | Go products | Global |
| `G then O` | Go orders | Global |
| `N` | New record | List views |
| `?` | Show shortcuts help | Global |
| `Space` | Toggle row select | Table focused |
| `Shift+?` | Bulk actions menu | Rows selected |

**Rule:** Shortcuts never override browser accessibility combos.

---

# Keyboard Navigation Standards

Beyond shortcuts — **consistent keyboard behaviour** for accessibility and power users — [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md).

### Arrow Key Navigation

| Context | Keys | Behaviour |
|---------|------|-----------|
| **DataTable** | ↑ ↓ | Move row focus |
| **DataTable** | Enter | Open row / edit |
| **DataTable** | Space | Toggle row select |
| **Tabs** | ← → | Switch tab (ARIA tabs pattern) |
| **Dropdown / Command palette** | ↑ ↓ | Move highlight |
| **Menu** | ↑ ↓, Enter | Activate item |

### Table Navigation

| Rule | Detail |
|------|--------|
| Roving tabindex | One row focusable at a time |
| Header sort | Enter/Space toggles sort |
| Shift+click | Range select (mouse + keyboard extend) |
| Escape | Clear row focus / close inline edit |

### Tab Order

```text
Skip link (if added) → Sidebar nav → Top bar search → Main content → Page actions → Table → Pagination
```

| Rule | Detail |
|------|--------|
| Logical DOM order | Tab follows visual order LTR |
| Modal open | Focus trap inside modal |
| Modal close | Focus returns to **trigger element** |
| Drawer close | Focus returns to opener |
| Route change | Focus moves to `h1` or main landmark |

### Focus Return After Modal Close

| Modal type | Return focus to |
|------------|-----------------|
| Delete confirm | Delete button that opened |
| Bulk action | Bulk toolbar trigger |
| Media picker | "Choose image" button |
| Command palette | Search input or prior focus |

**Rule:** Never leave focus on `body` after close — [16 §Focus Management](./16_ACCESSIBILITY_SYSTEM.md#focus-management).

---

# Realtime Architecture

**Transport:** Socket.io — authenticated via Clerk session token on connect.

### Connection Flow

```text
Admin login (Clerk)
    ↓
Client connects Socket.io with Clerk JWT
    ↓
API validates + joins role rooms
    ↓
Subscribe to events
```

### Event Catalog

| Event | Payload | Subscribers |
|-------|---------|-------------|
| `order:created` | orderId, total, itemCount | Dashboard, Orders, Notifications |
| `order:status_changed` | orderId, from, to | Order detail, Dashboard |
| `inventory:updated` | sku, qty, warehouse | Inventory, Products |
| `inventory:low_stock` | sku, threshold | Dashboard, Notifications |
| `job:progress` | jobId, percent, type | Bulk drawer |
| `job:completed` | jobId, result | Toast, Notifications |
| `job:failed` | jobId, error | Alert, System |
| `notification:new` | notification object | Bell badge |
| `dashboard:metrics` | partial metrics | Dashboard widgets |
| `system:health_degraded` | service, status | Global banner |

**Fallback:** Poll every 60s if socket disconnect; reconnect with exponential backoff.

---

# Autosave Strategy

| Form type | Strategy | Storage |
|-----------|----------|---------|
| Product edit | Autosave draft every 30s + on blur | `product_drafts` API |
| Collection edit | Same | `collection_drafts` |
| CMS blocks | Debounced 2s | Draft endpoint |
| Settings | Manual save only | — |
| Bulk edit preview | No autosave | — |

### Recovery

| Scenario | UX |
|----------|-----|
| Tab crash | Restore draft prompt on return |
| Concurrent edit | "Newer version exists" merge UI |
| Unload warning | `beforeunload` if dirty |

**Rule:** Autosave never publishes — draft status only.

---

# Undo / Redo

| Scope | Support | Mechanism |
|-------|---------|-----------|
| Rich text fields | ✅ | Editor history |
| Price edit inline | ✅ | Session undo stack |
| Bulk operation | ⚠️ | Restore soft-deleted only |
| Order status | ❌ forward-only | Compensating refund instead |
| Settings | ❌ | Audit + manual revert |

**Soft delete undo:** 24-hour restore window for products, media, collections.

**UI:** Toast with "Undo" action for reversible ops; `Ctrl+Z` in focused form fields.

---

# Activity Timeline

Per-entity timeline on edit pages (Products, Orders, Customers, Settings).

| Entry type | Source |
|------------|--------|
| Field change | entity_changes |
| Status change | order_status_history |
| Publish event | audit_logs |
| AI approve/reject | audit_logs |
| Comment | admin manual note |

**Component:** `ActivityTimeline` — shared with storefront Journey visual language but admin-dense.

---

# Audit Log

> **Schema:** [database/07-audit-system.md](./database/07-audit-system.md)

| Requirement | Implementation |
|-------------|----------------|
| Append-only | No UPDATE/DELETE on audit_logs |
| Admin attribution | Clerk → admin_id on every mutation |
| IP + user agent | Captured server-side |
| Bulk ops | Single audit entry + metadata `{ bulkJobId, count }` |
| Export | Compliance CSV |
| Retention | 7 years financial; 2 years general (policy) |

**Admin UI:** `/system/audit` — filter, search, detail drawer with field diff.

---

# Performance Architecture

| Concern | Strategy |
|---------|----------|
| **List pages** | Server pagination 50; cursor for 10k+ |
| **Virtual scroll** | TanStack Virtual > 100 rows |
| **Data fetching** | React Query; staleTime per resource |
| **Mutations** | Optimistic update + rollback |
| **Media grid** | Thumbnail CDN; lazy load |
| **Bulk jobs** | BullMQ async; never block UI thread |
| **Search** | Meilisearch admin index |
| **Bundle** | Route code split per module; < 200KB initial admin shell |
| **Charts** | Load on tab visible |

**Targets:** INP < 200ms on table actions; LCP < 2.5s dashboard.

**Reference:** [17 §Performance Architecture](./17_STOREFRONT_BLUEPRINT.md#performance-architecture) patterns adapted for client-heavy admin.

---

# Security

| Control | Admin implementation |
|---------|---------------------|
| **Identity** | Clerk — MFA enforced for Super Admin+ |
| **Session** | Clerk session; short-lived; device management |
| **Authorization** | NestJS RBAC every mutation |
| **CSRF** | SameSite + token on cookie mutations |
| **Rate limiting** | Stricter on admin auth — [17 §Security References](./17_STOREFRONT_BLUEPRINT.md#security-references) |
| **IP allowlist** | Optional for production admin (Settings) |
| **Audit** | All mutations logged |
| **PII** | Role-based masking in customer views |
| **Secrets** | Never in client; settings via server env |
| **noindex** | All admin routes — robots blocked |
| **CSP** | Strict; no inline scripts |

**Payment keys:** View masked; edit Owner/Finance only; audit logged.

**Clerk webhooks:** Sync admin deactivate on Clerk user delete.

---

# Analytics (Admin)

Admin tracks **operator behaviour** separately from storefront GA4.

| Event | Trigger |
|-------|---------|
| `admin_login` | Clerk session start |
| `admin_module_view` | Route change |
| `admin_product_publish` | Publish click |
| `admin_bulk_action` | Bulk job start |
| `admin_export` | Export click |
| `admin_ai_approve` | AI content approved |
| `admin_search` | Global search submit |
| `admin_command_palette` | Command executed |

**Format:** Same taxonomy envelope as [17 §Event Taxonomy](./17_STOREFRONT_BLUEPRINT.md#event-taxonomy) with `context.surface = admin`.

---

# Accessibility

Admin targets **WCAG 2.2 AA** — [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md).

| Requirement | Admin application |
|-------------|-------------------|
| Keyboard | Full command palette + shortcuts |
| Focus | Visible ring on all controls |
| Tables | Sortable headers accessible; row actions labelled |
| Forms | Labels, errors associated |
| Colour | Status not colour-only |
| Motion | Reduced motion respected |
| Screen reader | Landmarks; live regions for toasts |

**Density vs touch:** 48px min row height; 44px touch targets on tablet warehouse flows.

---

# Responsive Behaviour

Admin is **desktop-optimized**, **tablet-capable**, **phone-emergency-only**.

| Viewport | Layout |
|----------|--------|
| **≥ 1280px** | Full sidebar + multi-column forms |
| **1024–1279px** | Sidebar collapsible icon rail |
| **768–1023px** | Drawer sidebar; stacked forms |
| **< 768px** | Single column; critical paths only (order lookup, stock check) |

**Device matrix:** [15_RESPONSIVE_SYSTEM.md §Device Matrix](./15_RESPONSIVE_SYSTEM.md#device-matrix) — iPad landscape required for warehouse.

**Anti-pattern:** Full product edit on phone — show "Use desktop for this action".

---

# Feature Flags

Admin manages storefront flags — [17 §Feature Flags](./17_STOREFRONT_BLUEPRINT.md#feature-flags).

| Flag | Admin UI | Roles |
|------|----------|-------|
| `ai_search` | Settings → Features | Super Admin |
| `recommendations` | Settings → Features | Super Admin |
| `gift_cards` | Settings → Features | Super Admin |
| `personalization` | Settings → Features | Super Admin |
| Admin-only flags | Settings → Labs | Super Admin |

**Labs section:** Experimental admin features (AI bulk, advanced analytics) — OFF by default.

---

# Compliance & Data Handling

Admin operators handle customer PII — strict rules apply.

| Rule | Implementation |
|------|----------------|
| **Purpose limitation** | Customer data viewed only for support/fulfillment |
| **Access log** | Sensitive customer view logged in audit |
| **Export control** | PII export requires permission + audit |
| **Retention** | Follow privacy policy; no local CSV on laptops |
| **Screen sharing** | Mask PII in demo/training environments |
| **Right to erasure** | Customer delete request workflow — Support + Super Admin |
| **GST records** | 7-year retention; Finance export only |

**Training:** New admins complete data handling acknowledgement before Support role assigned.

---

# Figma & Design Handoff

Admin screens follow [12_FIGMA_SYSTEM.md](./12_FIGMA_SYSTEM.md) with **admin density variant**.

| Property | Storefront | Admin |
|----------|------------|-------|
| Density | Comfortable | Compact |
| Primary colour use | joy-500 CTAs | trust-500 chrome |
| Photography | Hero scale | Thumbnails 48px |
| Motion | Expressive allowed | Functional only |

**Component library:** Shared `@repo/ui` — admin compositions in Figma "Admin" page tree.

---

# Future AI

> **Architecture:** [ai/strategy.md](./ai/strategy.md) · **Approve flow:** mandatory before publish.

| Capability | Admin surface | Automation |
|------------|---------------|------------|
| **AI Product Writer** | Product edit tab | Generate → human approve |
| **AI SEO** | SEO tab + product SEO | Meta, FAQ, description drafts |
| **AI Image Tagging** | Media library | Suggest tags + alt → confirm |
| **AI Inventory Prediction** | Inventory dashboard | Reorder suggestions |
| **AI Dashboard Insights** | Dashboard widget | "Why did sales drop?" narrative |
| **AI Customer Summary** | Customer detail | Support briefing from order history |
| **AI Collection Curator** | Collections | Suggest products for theme |
| **AI Review Summary** | Reviews / PDP sync | Auto after moderation |

### AI Guardrails

| Rule | Detail |
|------|--------|
| No auto-publish | Approve button required |
| PII stripped | Before OpenAI call |
| Cost cap | Monthly budget alert in AI dashboard |
| Audit | `ai_content.approve` logged |

### AI Product Writer Workflow

```text
Catalog Manager opens Product → Content tab → "Generate with AI"
    ↓
API: strip PII → OpenAI via gateway → draft returned
    ↓
Diff view: side-by-side current vs draft
    ↓
Edit inline → Approve → saves to product (still draft until Publish)
    ↓
Reject → discard draft, audit logged
```

### AI SEO Workflow

Generate meta title, description, FAQ from product attributes. SEO Manager approves. Sitemap unchanged until publish.

### AI Image Tagging Workflow

Bulk select media → "AI tag" → job queue → suggestions per file → accept/reject per tag → alt text updated.

### AI Inventory Prediction

Nightly job analyzes velocity → flags reorder SKUs on Inventory dashboard → Inventory Manager confirms PO outside system.

### AI Dashboard Insights

Natural language question on Analytics → narrative + linked charts → Manager read-only; not auto-actioned.

### AI Customer Summary

Support opens customer → "Generate summary" → briefing from orders/returns (no LLM storage of PII beyond session).

---

# AI Cost Dashboard

**Route:** `/ai` tab **Usage** · Dashboard widget (Super Admin, Manager)

Operational visibility for AI spend — [ai/strategy.md](./ai/strategy.md) gateway tracking.

| Metric | Description | Refresh |
|--------|-------------|---------|
| **OpenAI usage** | Requests today / MTD | Realtime |
| **Today's cost** | INR estimated | 5 min |
| **Monthly cost** | INR MTD vs budget | 5 min |
| **Tokens** | Input + output tokens MTD | Per job |
| **Jobs** | Queued · running · completed · failed | Realtime |
| **Avg response time** | p50 / p95 latency | Hourly |
| **Failed requests** | Count + error breakdown | Realtime |
| **Budget remaining** | `ai.monthly_budget_inr` − spent | Daily |

### Dashboard Layout

| Zone | Content |
|------|---------|
| Top row | Today cost · MTD cost · Budget bar · Failed count |
| Chart | Daily cost 30d line |
| Table | Recent jobs: type, user, tokens, cost, status |
| Breakdown | Cost by job type (description, SEO, tag, summary) |

### Alerts

| Condition | Priority |
|-----------|----------|
| Budget > 80% | P2 warning |
| Budget exceeded | P1 — new jobs blocked |
| Failure rate > 5% | P2 |

**Roles:** View — Manager, AI group; Configure budget — Super Admin, Owner.

**API:** `GET /v1/admin/ai/usage`, `GET /v1/admin/ai/jobs`

---

# Error Recovery

| Failure | Admin UX |
|---------|----------|
| API 5xx | Toast + retry; preserve form state |
| 403 | "Access denied" page + request access link |
| 401 | Clerk re-auth modal |
| Socket disconnect | Banner + auto-reconnect |
| Bulk partial fail | Download error report |
| Optimistic rollback | Toast "Changes reverted" |

**Never lose work:** Autosave + draft recovery supersede error dismissal.

---

# API Versioning Policy

Admin consumes **`/v1/admin/*`** — same policy as [17 §API Versioning Policy](./17_STOREFRONT_BLUEPRINT.md#api-versioning-policy).

| Rule | Detail |
|------|--------|
| Breaking changes | 90-day deprecation |
| Admin client | Pin API version in env |
| Swagger | `/v1/docs` for contract |

---

# Platform Limits

Engineering scaling targets for v1–v2. Exceeding limits triggers architecture review — not hard failures unless noted.

| Entity | Target capacity | Notes |
|--------|-----------------|-------|
| **Products** | **5,000+** | Meilisearch + pagination; bulk import batched |
| **Variants** | **25,000+** | 5 avg per product |
| **Images / media assets** | **100,000+** | R2; thumbnail CDN |
| **Media storage** | **5 TB+** | R2 lifecycle policies |
| **Orders** | **1,000,000+** | Partition-ready schema; archive strategy |
| **Customers** | **5,000,000+** | Indexed email/phone lookup |
| **Concurrent admin users** | **100+** | Socket.io horizontal scale |
| **Bulk import row job** | **50,000** per job | Async only |
| **Saved views per user** | **50** per module | |
| **Audit logs** | **10M+** rows | Retention policy; archive cold storage |

### Performance at Scale

| Scenario | Target |
|----------|--------|
| Product list filter | < 300ms p95 at 5k SKUs |
| Order search by # | < 100ms at 1M orders |
| Media grid page | < 500ms at 100k assets |
| Global search | < 200ms p95 |

**Reference:** [architecture/technical-architecture.md](./architecture/technical-architecture.md) scaling stages.

---

# Non-Functional Requirements (Admin)

| Category | Target |
|----------|--------|
| **Availability** | 99.9% admin UI (Vercel) |
| **API** | 99.9% `/v1/admin` |
| **Auth** | Clerk SLA + MFA |
| **RTO** | < 1 hour |
| **Concurrent admins** | **100+** simultaneous — [Platform Limits](#platform-limits) |
| **Bulk import** | 50k SKUs via async job |
| **Audit retention** | 7y financial |
| **Accessibility** | WCAG 2.2 AA |
| **Browser** | Chrome, Safari, Edge — latest 2 majors |
| **Security** | Zero P0 permission bypass |

---

# Governance

| Change | Owner | Review |
|--------|-------|--------|
| New admin module | Product + ops | This blueprint update |
| RBAC matrix change | Super Admin + eng | Security review |
| Bulk operation type | Module owner | Audit impact |
| AI auto-approve (never default) | AI lead + legal | Blocked unless explicit |
| Clerk org change | Owner | Access audit |
| Settings key addition | Super Admin | EPS + API docs |
| Saved view / filter schema | Product + eng | [Saved Views](#saved-views) |
| Notification priority tier | Ops + eng | [Notifications](#notifications) |
| Platform limit revision | Eng + product | [Platform Limits](#platform-limits) |

**Rule:** No seller/vendor features — proposals redirect to internal workflow design.

---

# Versioning

| Version | Scope |
|---------|-------|
| 1.0 | Complete admin EPS — single internal platform |
| 1.1 | Platform scope upfront; design philosophy; global filters; saved views; page templates; search ranking; notification priority; permission groups; AI cost dashboard; keyboard nav standards; platform limits |
| Minor | New module — update appendices + saved views defaults |
| Minor | New module or permission row |
| Major | RBAC model or nav architecture change |

---

# Appendices

## Appendix A: Admin Route Inventory

| Route | Module | Auth |
|-------|--------|------|
| `/login` | Clerk auth | Public |
| `/dashboard` | Dashboard | Clerk |
| `/products` | Products list | Clerk + RBAC |
| `/products/new` | Product create | catalog:write |
| `/products/[id]/edit` | Product edit | catalog:write |
| `/categories` | Categories | catalog:read |
| `/collections` | Collections | catalog:read |
| `/brands` | Brands | catalog:read |
| `/discovery` | Discovery dimensions | catalog:read |
| `/media` | Media | media:read |
| `/inventory` | Inventory | inventory:read |
| `/orders` | Orders | orders:read |
| `/orders/[id]` | Order detail | orders:read |
| `/customers` | Customers | customers:read |
| `/customers/[id]` | Customer detail | customers:read |
| `/reviews` | Reviews | reviews:read |
| `/coupons` | Coupons | coupons:read |
| `/gift-cards` | Gift cards | gift_cards:read |
| `/support` | Support tickets | support:read |
| `/reports` | Reports | analytics:read |
| `/content/pages` | CMS pages | cms:read |
| `/content/navigation` | Nav | cms:read |
| `/content/banners` | Banners | cms:read |
| `/content/blog` | Blog | cms:read |
| `/content/homepage` | Homepage CMS | cms:write |
| `/seo` | SEO | seo:read |
| `/analytics` | Analytics | analytics:read |
| `/ai` | AI queue | ai:read |
| `/settings` | Settings | settings:read |
| `/settings/roles` | RBAC | rbac:write |
| `/system/audit` | Audit logs | audit:read |
| `/system/notifications` | Notification config | settings:write |
| `/system/health` | Health | system:read |
| `/system/jobs` | Bulk jobs | jobs:read |

*Routing:* [apps/admin/docs/routing.md](../apps/admin/docs/routing.md)

---

## Appendix B: Admin API Inventory

Base: `/v1/admin/*` · Auth: Clerk JWT + RBAC

| Domain | Key endpoints |
|--------|---------------|
| **Auth** | Clerk webhook sync; optional legacy bridge |
| **Products** | CRUD, bulk, publish, import/export |
| **Categories** | CRUD, reorder |
| **Collections** | CRUD, products sort |
| **Brands** | CRUD |
| **Media** | presign, CRUD, bulk tag |
| **Inventory** | list, adjust, bulk, movements |
| **Orders** | list, detail, status, refund, AWB |
| **Customers** | list, detail, notes |
| **Reviews** | list, moderate |
| **Coupons** | CRUD |
| **Gift cards** | CRUD, issue |
| **CMS** | pages, banners, homepage, blog |
| **SEO** | meta, redirects, sitemap regen |
| **Analytics** | reports, dashboards |
| **AI** | generate, approve, reject, usage |
| **Settings** | platform, payments, shipping, flags |
| **RBAC** | roles, permissions, admin assign |
| **Audit** | logs, export |
| **Search** | unified admin search |
| **Jobs** | bulk job status |

---

## Appendix C: Admin Component Inventory

| Area | Components |
|------|------------|
| **Shell** | `AdminSidebar`, `AdminTopBar`, `AdminLayout` |
| **Data** | `DataTable`, `StatCard`, `Charts`, `Pagination`, `Filters` |
| **Forms** | `FormField`, `RichTextEditor`, `DateRangePicker`, `MediaPicker` |
| **Commerce** | `ProductForm`, `VariantEditor`, `CollectionPicker`, `OrderDetail` |
| **Ops** | `JourneyTimeline`, `StockAdjustForm`, `RefundForm`, `BulkToolbar` |
| **AI** | `AIAssistPanel`, `AIReviewCard`, `DiffView` |
| **Global** | `CommandPalette`, `GlobalSearch`, `NotificationBell`, `Toast` |
| **Shared** | `@repo/ui` primitives — [11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md) |

---

## Appendix D: Admin Analytics Event Inventory

| Event | Category | Action |
|-------|----------|--------|
| `admin_login` | auth | submit |
| `admin_module_view` | navigation | view |
| `admin_product_create` | catalog | create |
| `admin_product_publish` | catalog | publish |
| `admin_bulk_action` | catalog | submit |
| `admin_export` | data | export |
| `admin_import` | data | import |
| `admin_order_status_change` | orders | update |
| `admin_refund_initiated` | orders | submit |
| `admin_ai_generate` | ai | submit |
| `admin_ai_approve` | ai | approve |
| `admin_search` | search | submit |
| `admin_command_execute` | navigation | click |
| `admin_settings_change` | settings | update |
| `admin_audit_export` | audit | export |

---

## Admin Review Checklist

| ☐ | Item |
|---|------|
| ☐ | Module blueprint complete |
| ☐ | RBAC matrix row verified |
| ☐ | API permissions on all mutations |
| ☐ | Audit log on mutations |
| ☐ | Autosave on long forms |
| ☐ | Bulk op has confirm + job progress |
| ☐ | Keyboard shortcut documented |
| ☐ | Realtime events defined |
| ☐ | AI requires human approve |
| ☐ | Uses [Global Filter Pattern](#global-filter-pattern) |
| ☐ | [Saved Views](#saved-views) defaults if list module |
| ☐ | Follows [Page Templates](#page-templates) |
| ☐ | Notification priority assigned (P1–P3) |
| ☐ | Permission group documented |
| ☐ | Tokens from design system — [Design Token References](#design-token-references) |
| ☐ | WCAG 2.2 AA + [Keyboard Navigation Standards](#keyboard-navigation-standards) |
| ☐ | Appendices updated |
| ☐ | No seller/vendor scope — [Platform Scope](#platform-scope-read-first) |

---

*Khilona Junction Admin Blueprint v1.1 · Enterprise Product Specification · Internal Operations Only*
