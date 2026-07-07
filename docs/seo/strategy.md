# Khilona Junction — SEO Strategy

**Document:** SEO Strategy (Deliverable 7)  
**Version:** 1.0  
**Last updated:** July 6, 2026

Enterprise organic search strategy for Khilona Junction — technical, product, programmatic, and AI-assisted.

**Target:** Lighthouse SEO 100; rich results for products; sustainable organic growth.

---

## SEO Ownership

| Area | Owner |
|------|-------|
| Technical SEO (SSR, sitemaps, schema, CWV) | Engineering |
| Product/category content | Merchandising + AI assist |
| Content strategy (blogs, guides) | Marketing |
| Backlinks and partnerships | Marketing |
| AI-generated meta/FAQ | AI platform + admin approval |

---

## Technical SEO

### Rendering Strategy

| Page Type | Strategy | Revalidate |
|-----------|----------|------------|
| Homepage | ISR | 60s |
| PDP | ISR | On product update webhook |
| PLP (category, brand, collection) | ISR | 300s |
| Search results | SSR (dynamic) | No cache |
| Account, checkout | SSR (noindex) | — |
| Static content (policies) | SSG | Build time |

### URL Structure

```
/                                    Homepage
/categories/{slug}                   Category PLP
/categories/{parent}/{child}         Subcategory PLP
/brands/{slug}                       Brand page
/collections/{slug}                  Collection page
/products/{slug}                     Product PDP
/blog/{slug}                         Blog post
/shop-by-age/{range}                 Programmatic age hub
/occasions/{slug}                    Programmatic occasion hub
```

**Rules:**

- Lowercase, hyphenated slugs
- No query parameters in canonical URLs for filters (use `noindex` on filtered views or canonical to base)
- Trailing slash: consistent (no trailing slash)

### Canonical URLs

Every page includes `<link rel="canonical">` pointing to the definitive URL. Paginated PLPs: page 1 canonical to base; page 2+ self-referencing with `rel="prev"` / `rel="next"`.

### Robots.txt

```
User-agent: *
Allow: /
Disallow: /account/
Disallow: /checkout/
Disallow: /cart/
Disallow: /api/
Disallow: /*?*sort=
Disallow: /*?*filter=

Sitemap: https://khilonajunction.com/sitemap.xml
```

### Sitemap

Dynamic generation from API:

| Sitemap | Contents | Priority |
|---------|----------|----------|
| `sitemap.xml` | Index pointing to sub-sitemaps | — |
| `sitemap-products.xml` | All active products | 0.8 |
| `sitemap-categories.xml` | All categories | 0.7 |
| `sitemap-brands.xml` | All brands | 0.6 |
| `sitemap-collections.xml` | All collections | 0.7 |
| `sitemap-pages.xml` | Static + blog + programmatic | 0.5 |

Update: regenerate on product publish/unpublish via BullMQ job.

---

## Meta Templates

| Page Type | Title Template | Description Template |
|-----------|----------------|----------------------|
| Homepage | Khilona Junction — Premium Toys for Every Age | India's trusted premium toy store. Safe, genuine, educational toys with fast delivery. |
| Product | {name} — Ages {age} \| Khilona Junction | {short_benefit}. ₹{price}. {safety_note}. Free delivery above ₹{threshold}. |
| Category | {category} Toys \| Khilona Junction | Shop {category} toys for Indian kids. {count}+ products. Safe, curated, fast delivery. |
| Brand | {brand} Toys \| Khilona Junction | Official {brand} toys at Khilona Junction. Genuine products, best prices, fast delivery. |
| Collection | {collection} \| Khilona Junction | {collection_description}. Curated by Khilona Junction experts. |
| Blog | {title} \| Khilona Junction Blog | {excerpt} |

**Limits:** Title ≤ 60 chars; description ≤ 155 chars. AI generates drafts; admin approves.

---

## Structured Data (JSON-LD)

### Product Page

```json
{
  "@type": "Product",
  "name": "",
  "image": [],
  "description": "",
  "sku": "",
  "brand": { "@type": "Brand", "name": "" },
  "offers": {
    "@type": "Offer",
    "price": "",
    "priceCurrency": "INR",
    "availability": "https://schema.org/InStock",
    "url": ""
  },
  "aggregateRating": {
    "@type": "AggregateRating",
    "ratingValue": "",
    "reviewCount": ""
  }
}
```

### Other Schemas

| Page | Schema |
|------|--------|
| All pages | `Organization`, `WebSite` with `SearchAction` |
| PLP | `ItemList` |
| Breadcrumbs | `BreadcrumbList` |
| Blog | `Article` |
| FAQ section | `FAQPage` |
| Homepage | `WebSite` + `SearchAction` |

Implementation: `apps/web/lib/json-ld.ts` (extend existing).

---

## Product SEO

| Element | Requirement |
|---------|-------------|
| Unique title per SKU | From meta template |
| Unique description | AI-generated, human-approved |
| H1 | Product name (one per page) |
| Image alt text | Descriptive; AI-assisted |
| Internal links | Related products, category, brand |
| User reviews | UGC for freshness signal |
| FAQ section | AI-generated from attributes |
| Out of stock | Keep page live; `OutOfStock` in schema; noindex only if permanently discontinued |

---

## Category SEO

- Unique H1 and description per category (not boilerplate)
- Faceted navigation: canonical to base category URL
- Minimum 100 words editorial content on top categories
- Subcategory hierarchy reflected in breadcrumbs and URL

---

## Brand Pages

- One page per manufacturer brand (100+ brands)
- Brand logo, description, hero image
- Product grid filtered to brand
- `Brand` schema markup
- "Official retailer" trust signal

---

## Collection Pages

- Editorial content priority over thin product lists
- Minimum 5 products to index
- Unique descriptions written or AI-generated per collection

---

## Image SEO

| Practice | Detail |
|----------|--------|
| Format | WebP with JPEG fallback |
| Filename | `brand-product-name-variant.webp` (descriptive) |
| Alt text | AI-generated, human-approved; describes product and key feature |
| Lazy loading | Below-fold images; eager for LCP image |
| srcset | Responsive sizes via `next/image` |
| CDN | Cloudflare CDN from R2 |

---

## Breadcrumbs

Visible on all pages except homepage. Schema.org `BreadcrumbList` markup.

```
Home > Categories > Educational Toys > STEM Kits > Product Name
```

---

## Internal Linking

| Strategy | Implementation |
|----------|----------------|
| Hub and spoke | Age hubs link to categories and top products |
| Related products | 4-8 links on PDP |
| Category cross-links | "Shop similar categories" on PLP |
| Blog to products | Contextual product links in blog content |
| Footer | Top categories, brands, collections |
| Anchor text | Descriptive; no "click here" |

---

## Core Web Vitals

| Metric | Target | SEO Impact |
|--------|--------|------------|
| LCP | < 2s | Ranking factor |
| INP | < 200ms | Ranking factor |
| CLS | < 0.05 | Ranking factor |
| TTFB | < 200ms | Indirect via LCP |

**Engineering ownership:** See [Technical Architecture](../architecture/technical-architecture.md) and [Design Language](../design/design-language.md).

---

## Programmatic SEO

### Age Hub Pages

`/shop-by-age/0-2`, `/shop-by-age/2-4`, etc.

- Unique editorial content per age range
- Curated product selection
- Developmental milestone content
- FAQ section per age group

### Occasion Pages

`/occasions/birthday`, `/occasions/diwali`, `/occasions/back-to-school`

- Seasonal relevance; update collections quarterly
- Gift guide format with price tiers

### Quality Threshold

- Minimum 200 words unique content per programmatic page
- Minimum 8 products to index
- `noindex` pages below threshold until populated

---

## AI-Assisted SEO Workflow

```mermaid
flowchart LR
  A[Product created] --> B[AI generates meta + FAQ + alt]
  B --> C[Admin review queue]
  C --> D{Approved?}
  D -->|Yes| E[Publish to storefront]
  D -->|Edit| F[Admin edits]
  F --> E
  E --> G[Sitemap updated]
  E --> H[Search index updated]
```

Bulk operations: admin can generate SEO for 50 products; batch review interface.

---

## Content Strategy (Manual)

| Content Type | Frequency | Purpose |
|--------------|-----------|---------|
| Blog posts | 2-4/month | Parenting tips, toy guides, SEO long-tail |
| Buying guides | Quarterly | "Best toys for 3 year olds" |
| Safety articles | As needed | Trust building, E-E-A-T |
| Seasonal campaigns | Per festival | Diwali, Christmas, summer |

**E-E-A-T signals:**

- Author bios on blog posts
- Safety certifications prominently displayed
- Customer reviews with verified purchase
- About page with company story and team

---

## Monitoring

| Tool | Purpose |
|------|---------|
| Google Search Console | Index coverage, CWV, queries |
| Lighthouse CI | Automated SEO score on PR |
| Rich Results Test | Schema validation |
| Ahrefs/SEMrush (future) | Rank tracking, backlinks |

---

## Related Documents

- [AI Strategy](../ai/strategy.md)
- [Product Vision](../product/vision.md)
- [Technical Architecture](../architecture/technical-architecture.md)
- [Enterprise Constitution](../001-enterprise-constitution.md)
