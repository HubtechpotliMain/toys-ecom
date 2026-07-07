# Khilona Junction — Product Vision

**Document:** Product Vision (Deliverable 2)  
**Version:** 1.0  
**Last updated:** July 6, 2026

This document specifies the complete customer-facing experience. Each section includes user goals, key UI elements, data requirements, performance budget, and accessibility notes.

---

## Experience Principles

| Principle | Application |
|-----------|-------------|
| Mobile-first | Design for 375px viewport first; enhance for desktop |
| Premium minimalism | Generous whitespace; every element earns its place |
| Progressive disclosure | Show essentials first; details on demand |
| Optimistic UI | Cart, wishlist updates feel instant |
| Trust everywhere | Safety, authenticity, delivery signals at decision points |

**Performance budget (all pages):** LCP < 2s, INP < 200ms, CLS < 0.05

---

## Homepage

### User Goals

- Discover what's new and trending
- Navigate by age, category, or occasion quickly
- Trust the brand within 3 seconds
- Reach a relevant product in ≤ 2 taps (mobile)

### Key UI Elements

| Element | Description |
|---------|-------------|
| Hero | Full-bleed campaign with single CTA; subtle motion |
| Mega navigation | Age, category, brand, occasion entry points |
| Curated collections | Editorial cards — not uniform product grids |
| Age-based rails | "Shop by age" horizontal scroll |
| Trust bar | Genuine guarantee, fast delivery, easy returns |
| AI picks | "Recommended for you" (logged-in) or popular (guest) |
| New arrivals | Recently added premium products |

### Data Needs

- Active collections, featured products, CMS homepage blocks
- Personalization signals (wishlist, browse history) for logged-in users

### Accessibility

- Hero has meaningful alt text; no auto-playing video with sound
- Skip link to main content; focus order matches visual order

---

## Mega Navigation

### Structure

```
Shop by Age → 0-2 | 2-4 | 4-6 | 6-8 | 8-12 | 12+
Categories  → [300+ category tree, 2-level max in nav]
Brands      → [100+ manufacturer brands]
Collections → Themed editorial groupings
Occasions   → Birthday, Diwali, Return to School, etc.
```

### Behavior

- Desktop: hover mega panel with imagery
- Mobile: full-screen drawer with accordion sections
- Sticky header compresses on scroll; search always accessible

---

## Categories

### Category Listing Page (CLP)

| Element | Detail |
|---------|--------|
| Header | Category name, description, breadcrumb |
| Filters | Age, brand, price, rating, availability |
| Sort | Relevance, price, newest, bestselling |
| Grid | Responsive 2-col mobile / 4-col desktop |
| Pagination | Cursor-based or infinite scroll with skeleton |

### Data Needs

- Category metadata, SEO fields, parent/child hierarchy
- Faceted product counts from Meilisearch

---

## Collections

Editorial merchandising layer above categories.

| Type | Example |
|------|---------|
| Seasonal | Summer Outdoor Play |
| Developmental | Montessori Essentials |
| Licensed | Marvel Heroes |
| Price-tiered | Gifts Under ₹999 |

Collection pages support hero imagery, long-form copy, and hand-picked product ordering.

---

## Search

### Standard Search

- Instant autocomplete (< 100ms perceived)
- Suggestions: products, categories, brands, collections
- Recent searches (local storage)
- Typo tolerance via Meilisearch

### AI Search (Phase 4+)

Natural language queries:

- "Educational toy for 5 year old who likes dinosaurs"
- "Birthday gift for girl turning 7 under 2000 rupees"

**Flow:** Query → AI intent parsing → Meilisearch + semantic ranking → results with explanation chips

---

## Product Listing Page (PLP)

Shared patterns for category, brand, collection, and search results.

| Feature | Specification |
|---------|---------------|
| Product card | Image, title, price, rating, age badge, quick-add |
| Quick view | Modal PDP preview without navigation |
| Empty state | Helpful suggestions, not generic "no results" |
| Loading | Skeleton cards matching final layout |

---

## Product Detail Page (PDP)

### User Goals

- Evaluate safety, age fit, and quality
- Compare variants (size, color)
- Purchase with confidence
- Add to wishlist or gift

### Key Sections

| Section | Content |
|---------|---------|
| Gallery | Zoom, swipe, video; WebP + blur placeholder |
| Title & price | MRP, discount, GST note, stock status |
| Age & safety | Age range, certifications, choking hazard |
| Variants | Size/color selector with stock per variant |
| Add to cart | Primary CTA; sticky on mobile scroll |
| Description | Rich text; AI-generated, human-approved |
| Specifications | Dimensions, materials, battery requirements |
| Reviews | Star breakdown, AI summary, verified purchase badge |
| Recommendations | "You may also like" / "Frequently bought together" |
| SEO | FAQ accordion, structured data in page source |

### Performance Budget

- PDP TTFB < 200ms (ISR cached)
- LCP element: hero image < 700ms total page load target

---

## Wishlist

- Heart icon on cards and PDP
- Dedicated `/account/wishlist` page
- Share wishlist link for gift buyers (future)
- Move to cart in one tap
- Persist for logged-in users; prompt login for guests

---

## Cart

| Feature | Detail |
|---------|--------|
| Line items | Image, title, variant, qty stepper, remove |
| Summary | Subtotal, discounts, shipping estimate, GST, total |
| Coupons | Apply code with inline validation |
| Persistence | Guest cart in session; merge on login |
| Empty state | Curated "start shopping" collections |

**Optimistic updates:** Quantity changes reflect immediately; rollback on API error.

---

## Checkout

### Flow

```
Cart → Address → Shipping method → Payment → Confirmation
```

### Requirements

- Guest checkout supported
- Saved addresses for logged-in users
- PIN code → delivery estimate via Shiprocket
- Cashfree payment (UPI, cards, netbanking, wallets)
- Order summary always visible (desktop sidebar / mobile sticky)
- One-click checkout for returning users with saved address + payment (future)

### Performance

- Checkout completion < 2s after payment confirmation
- No full page reloads between steps

---

## Orders

### Order History

- List with status badge, date, total, item thumbnails
- Filter by status: processing, shipped, delivered, cancelled

### Order Detail

- Timeline: placed → confirmed → packed → shipped → delivered
- AWB tracking link (Shiprocket)
- Invoice download (GST PDF)
- Cancel / return initiation where eligible

---

## Order Tracking

- Dedicated tracking page via order ID + email/phone
- Real-time status from Shiprocket webhooks
- Push/SMS/email notifications at status changes

---

## Returns & Refunds

| Policy Element | UX |
|----------------|-----|
| Eligibility | Clear window (e.g. 7 days) on PDP and order page |
| Initiation | Self-serve form with reason + photo upload |
| Status | Return label, pickup schedule, refund timeline |
| Refund | Original payment method; visible in order timeline |

---

## Customer Account

### Sections

| Section | Features |
|---------|----------|
| Profile | Name, email, phone, password |
| Addresses | CRUD with default flag |
| Orders | History and tracking |
| Wishlist | Saved products |
| Reviews | Products reviewed |
| Loyalty | Points balance, tier (future) |
| Gift cards | Balance, redemption history (future) |
| Notifications | Email/SMS preferences |

---

## Loyalty Program (Future — Phase 2+)

- Points on purchase, reviews, referrals
- Tiered benefits: early access, free shipping, birthday bonus
- Visible points on PDP and checkout

---

## Coupons & Promotions

| Type | Example |
|------|---------|
| Percentage off | SAVE10 |
| Fixed amount | FLAT500 |
| Free shipping | FREESHIP |
| Bundle deals | Buy 2 Get 1 |
| First order | WELCOME |

Admin-managed; validated server-side at checkout.

---

## Gift Cards (Future)

- Purchase digital gift cards
- Redeem at checkout
- Balance tracking in account

---

## Customer Support

| Channel | Detail |
|---------|--------|
| Help center | FAQ, policies, contact |
| Ticket system | In-account support tickets |
| AI assistant | Phase 4+ — product/policy questions with human escalation |
| Contact | Email, phone (business hours) |

---

## Reviews

- Star rating + text + optional images
- Verified purchase badge
- Moderation queue in admin before publish
- AI-generated review summary on PDP (from approved reviews only)
- Helpful votes

---

## Notifications

| Event | Channels |
|-------|----------|
| Order confirmed | Email + SMS |
| Shipped | Email + SMS + push (app future) |
| Delivered | Email |
| Return/refund | Email |
| Back in stock | Email (wishlist subscribers) |
| Promotional | Email (opt-in only) |

---

## Mobile Experience

| Pattern | Implementation |
|---------|----------------|
| Bottom nav | Home, Categories, Search, Cart, Account |
| Thumb zones | Primary CTAs in lower third |
| Touch targets | Minimum 44×44px |
| Gestures | Swipe gallery, pull-to-refresh on orders |
| PWA (future) | Add to home screen, offline order viewing |

---

## Future Features

| Feature | Phase | Description |
|---------|-------|-------------|
| AR product preview | 5+ | View toy in room via camera |
| Subscription boxes | 4+ | Monthly age-based curation |
| Gift registry | 3+ | Birthday/wedding wish lists |
| Native mobile app | 3+ | iOS + Android |
| Live shopping | 5+ | Streamed product demos |
| B2B portal | 5+ | Institutional bulk ordering |
| Regional languages | 4+ | Hindi, Tamil, Telugu UI |
| Voice search | 5+ | AI-powered voice queries |

---

## Route Map (Current Codebase)

| Experience | Route group | Status |
|------------|-------------|--------|
| Shop | `apps/web/app/(shop)/` | Partial |
| Auth | `apps/web/app/(auth)/` | Partial |
| Account | `apps/web/app/(account)/` | Partial |
| Checkout | `apps/web/app/(checkout)/` | Partial |
| Content pages | `apps/web/app/(content)/` | Partial |

See [apps/web/docs/routing.md](../../apps/web/docs/routing.md) for implementation map.

---

## Related Documents

- [Business Vision](../business/vision.md)
- [Design Language](../design/design-language.md)
- [Technical Architecture](../architecture/technical-architecture.md)
- [AI Strategy](../ai/strategy.md)
