# Document 014 — Enterprise Headless CMS & Experience Platform

**Document:** 014  
**Version:** 1.0  
**Last updated:** July 21, 2026  
**Phase in focus:** 14.1 — CMS Foundation

---

## Executive Summary

Khilona Junction today has a thin CMS CRUD layer (homepage sections, banners, blogs, FAQs). Document 014 elevates this into a **component-driven Enterprise Headless CMS & Experience Platform** where developers ship reusable React components once, and content/marketing teams assemble experiences without deployments.

**Target scale:** 5,000+ products · 100k customers · 10k concurrent · multi-brand · multi-language ready.

---

## Architecture Principle (CTO)

```
Content Editor
      │
      ▼
  Page Builder (14.2)
      │
      ▼
Component Registry
      │
      ▼
Reusable UI Components (@repo/ui + web)
      │
      ▼
Next.js Frontend Renderer (ISR / edge cache)
```

Business modules never talk to CMS tables directly. Everything goes through the Content Management API.

---

## Independence & Integration

| Platform | Relationship |
|----------|--------------|
| **DAM / Media** | Media picker → asset IDs + usage tracking |
| **SEO Engine** | Meta/schema/slug/sitemap on publish |
| **AI Platform** | Draft generation (never replaces approval) |
| **Search** | Blog/page index sync on publish |
| **Marketing** | Campaign landing pages as CMS page type |
| **Catalog** | Product rails resolve via CatalogService (composition only) |

---

## Content Model

| Entity | Purpose |
|--------|---------|
| **Page** | Primary experience document (homepage, landing, policy, FAQ, custom) |
| **Blocks** | Ordered JSON array `{ componentKey, props, visibility }` |
| **Template** | Reusable page skeleton (block presets) |
| **Widget** | Site-wide overlays (announcement, promo strip) |
| **Menu** | Header/footer/mega navigation trees |
| **Blog** | Editorial content (existing table, enhanced workflow) |
| **Version** | Immutable snapshots for rollback |

---

## Publishing Workflow

```
Draft → Review → Approved → Scheduled → Published → Archived
```

Role-based transitions. Version snapshot created on every publish. Preview tokens for draft review (14.6).

---

## Component Registry (v0)

| Key | Maps to | Phase |
|-----|---------|-------|
| `hero_banner` | Hero / HeroBanner | 14.1 |
| `announcement_bar` | AnnouncementBar | 14.1 |
| `shop_by_category` | ShopByCategorySection | 14.1 (exists) |
| `product_rail` | ProductRails | 14.1 |
| `rich_text` | Prose HTML | 14.1 |
| `faq` | FAQ accordion | 14.1 |
| `newsletter` | NewsletterSection | 14.2 |
| `testimonials` | TestimonialsCarousel | 14.2 |
| `brand_strip` | BrandStrip | 14.2 |
| `featured_collections` | FeaturedCollections | 14.2 |
| `countdown` | Countdown widget | 14.4 |
| `ai_recommendations` | AI Recommendation Block | 14.5 |

---

## Module Structure

```
apps/api/src/modules/cms/
  cms.module.ts
  cms.controller.ts
  cms.service.ts
  cms.repository.ts
  cms.constants.ts
  engines/
    page-engine.service.ts
    publishing-engine.service.ts
    version-manager.service.ts
    component-registry.service.ts
```

---

## Phase Roadmap

| Phase | Scope |
|-------|-------|
| **14.1** | Content models, page APIs, publishing workflow, component registry v0 |
| **14.2** | Visual page builder, section library, responsive controls |
| **14.3** | Blogs/FAQ/policies/menus full management |
| **14.4** | Landing/campaign pages, widgets, personalization hooks |
| **14.5** | AI content + localization |
| **14.6** | Preview, scheduling UI, analytics, audit, rollback UX |
