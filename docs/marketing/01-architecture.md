# Document 013 — Enterprise Marketing Automation Platform Architecture

**Document:** 013  
**Version:** 1.0  
**Last updated:** July 21, 2026  
**Phase in focus:** 13.1 — Promotions & Coupons

---

## Executive Summary

Khilona Junction has foundational marketing primitives (coupons in PricingModule, loyalty points, referral/gift-card schemas, notification queues, AI copy generation) but no unified orchestration layer. Document 013 elevates this into an **independent Enterprise Marketing Automation Platform** that integrates with Orders, Customers, Catalog, AI, CMS, SEO, and Analytics through reusable services — never duplicating business logic.

**Target scale:** 5,000+ products · 100k customers · 10k concurrent · multi-brand ready.

---

## Architecture Principle

```
Customer / Admin Action
  → Marketing Event Bus
  → Automation Engine (Phase 13.4)
  → Campaign / Coupon / Promotion / Loyalty / Referral Engines
  → Discount Calculator
  → Notification Dispatch (email / SMS / WhatsApp / push)
  → Marketing Analytics
```

Business modules (Orders, Cart, Checkout) call **Marketing Gateway services** — they never query marketing tables directly.

---

## Independence & Integration

| Platform | Relationship |
|----------|--------------|
| **Products / Catalog** | Promotion applicability, coupon product/category/brand rules |
| **Orders / Checkout** | Coupon validation, discount application, attribution |
| **Customers / Users** | Segments, preferences, loyalty tier, referral codes |
| **AI Platform** | Content generation for campaigns (never replaces business rules) |
| **Notifications** | Channel delivery via existing `NotificationDispatchService` |
| **Analytics** | Campaign ROI, coupon usage, funnel metrics |
| **CMS / SEO** | Landing pages, promotional banners (read-only integration) |

---

## Module Map

| Engine | Responsibility | Phase |
|--------|----------------|-------|
| **Coupon Engine** | Rule-based discounts, applicability, stacking, fraud checks | 13.1 |
| **Promotion Engine** | Time-bound sales, flash/festival/seasonal offers | 13.1 |
| **Discount Calculator** | Line-item aware discount computation | 13.1 |
| **Loyalty Engine** | Points earn/redeem, VIP tiers | 13.2 |
| **Referral Engine** | Codes, rewards, fraud detection | 13.2 |
| **Gift Card Engine** | Balance, expiry, transactions | 13.2 |
| **Campaign Engine** | Multi-channel campaign orchestration | 13.3 |
| **Segment Engine** | Audience builder, dynamic segments | 13.3 |
| **Automation Engine** | Event-driven workflows, scheduler | 13.4 |
| **A/B Testing** | Variant splits, winner detection | 13.5 |
| **Marketing Analytics** | ROI, CTR, retention, CLV | 13.5 |
| **AI Marketing** | Copy/content generation via AI Gateway | 13.3+ |

---

## Event-Driven Workflow Design (Phase 13.4)

### Event Types

| Event | Source | Example Automation |
|-------|--------|-------------------|
| `customer.registered` | Auth | Welcome email |
| `order.delivered` | Orders | Review request |
| `cart.abandoned` | Cart scheduler | Reminder → coupon → final reminder |
| `customer.birthday` | Cron | Greeting + birthday coupon |
| `product.low_stock` | Inventory | Notify wishlist customers |
| `product.price_drop` | Pricing | Notify wishlist customers |
| `coupon.applied` | Marketing | Analytics tracking |
| `referral.completed` | Referral | Reward both parties |

### Processing Pipeline

```
1. Event emitted → marketing_events table
2. Automation Engine matches active workflows by trigger
3. Steps executed sequentially (delay, send, condition, coupon issue)
4. BullMQ MARKETING queue for async/retry
5. Run state persisted in marketing_automation_runs
```

---

## NestJS Module Structure

```
apps/api/src/modules/marketing/
  marketing.module.ts
  marketing.controller.ts
  marketing.service.ts
  marketing.repository.ts
  marketing.constants.ts
  engines/
    coupon-engine.service.ts
    promotion-engine.service.ts
    discount-calculator.service.ts
    loyalty-engine.service.ts      (Phase 13.2)
    referral-engine.service.ts     (Phase 13.2)
    gift-card-engine.service.ts    (Phase 13.2)
    campaign-engine.service.ts     (Phase 13.3)
    segment-engine.service.ts      (Phase 13.3)
    automation-engine.service.ts   (Phase 13.4)
    marketing-analytics.service.ts (Phase 13.5)
  events/
    marketing-event.types.ts
    marketing-event.publisher.ts
```

---

## Database Domains

| Domain | Tables | Status |
|--------|--------|--------|
| Coupons | `coupons`, `coupon_usage`, `coupon_applicability` | Extended in 13.1 |
| Promotions | `promotions`, `promotion_products`, `promotion_*` junctions | Extended in 13.1 |
| Campaigns | `marketing_campaigns`, `marketing_campaign_sends` | Schema in 13.1, API in 13.3 |
| Segments | `marketing_segments`, `marketing_segment_rules` | Schema in 13.1, API in 13.3 |
| Automations | `marketing_automation_workflows`, `_steps`, `_runs` | Schema in 13.1, API in 13.4 |
| Events | `marketing_events` | Schema in 13.1 |
| A/B Tests | `marketing_ab_tests`, `marketing_ab_test_variants` | Schema in 13.1, API in 13.5 |
| Analytics | `marketing_analytics_daily` | Schema in 13.1, API in 13.5 |
| Loyalty | `loyalty_points`, `loyalty_transactions` | Exists, enhanced in 13.2 |
| Referrals | `referral_codes` | Exists, enhanced in 13.2 |
| Gift Cards | `gift_cards`, `gift_card_transactions` | Exists, API in 13.2 |

---

## Performance Strategy

- **Redis cache** — active promotions, coupon rules, segment member counts (TTL 60–300s)
- **BullMQ `MARKETING` queue** — bulk sends, automation steps, analytics rollup
- **Background jobs** — cart abandonment detection, birthday cron, points expiry
- **Event-driven processing** — decouple triggers from actions
- **Bulk messaging queue** — reuse `email_queue`, `sms_queue`, `push_notifications`
- **Retry logic** — max 3 attempts with exponential backoff

---

## Security

- **RBAC** — `marketing:read`, `marketing:write`, `marketing:campaign`, `marketing:analytics`
- **Coupon fraud** — usage limits, per-user limits, velocity checks, audit logs
- **Referral fraud** — self-referral block, IP/device fingerprinting (Phase 13.2)
- **Rate limiting** — global ThrottlerGuard + marketing-specific limits on validate endpoints
- **Audit logs** — all coupon/promotion/campaign mutations via `AuditModule`

---

## Admin Dashboard Pages

| Page | Route | Phase |
|------|-------|-------|
| Marketing Overview | `/marketing` | 13.1 |
| Coupons | `/marketing/coupons` | 13.1 |
| Promotions | `/marketing/promotions` | 13.1 |
| Loyalty | `/marketing/loyalty` | 13.2 |
| Referrals | `/marketing/referrals` | 13.2 |
| Gift Cards | `/marketing/gift-cards` | 13.2 |
| Campaigns | `/marketing/campaigns` | 13.3 |
| Segments | `/marketing/segments` | 13.3 |
| Email Dashboard | `/marketing/email` | 13.3 |
| SMS Dashboard | `/marketing/sms` | 13.3 |
| WhatsApp Dashboard | `/marketing/whatsapp` | 13.3 |
| Automation | `/marketing/automation` | 13.4 |
| Analytics | `/marketing/analytics` | 13.5 |
| A/B Tests | `/marketing/ab-tests` | 13.5 |
