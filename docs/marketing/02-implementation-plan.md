# Document 013 — Marketing Platform Implementation Plan

**Phase:** 13 — Enterprise Marketing Automation Platform

---

## Current State (pre–13.1)

| Area | Status |
|------|--------|
| Coupon CRUD + validation (PricingModule) | Exists — basic percentage/fixed only |
| Cart/checkout coupon apply | Exists |
| Promotions table + seed | Schema only — no API |
| Gift cards, referral codes | Schema only |
| Loyalty points (earn on order) | Exists — basic tier logic |
| Notification queues (email/SMS/push) | Schema + dispatch write |
| Marketing AI copy generation | Exists via AI Gateway |
| Campaign management | Missing |
| Audience segmentation | Missing |
| Automation workflows | Missing |
| Dedicated MarketingModule | Missing |

---

## Phase Roadmap

### Phase 13.1 — Promotions & Coupons ✅ (this release)

- [x] Marketing platform database schema (campaigns, segments, automations — schema only)
- [x] Extend coupons with category, stacking, applicability rules
- [x] Extend promotions with types, junction tables
- [x] `MarketingModule` with CouponEngine, PromotionEngine, DiscountCalculator
- [x] Admin API: `/admin/marketing/coupons`, `/admin/marketing/promotions`
- [x] Public API: `/marketing/coupons/validate`, `/marketing/promotions/active`
- [x] Admin UI: Marketing overview, coupons, promotions
- [x] Wire PricingModule → CouponEngine (backward compatible)
- [x] RBAC permissions: `marketing:read`, `marketing:write`

### Phase 13.2 — Loyalty & Referrals

- [ ] Migrate LoyaltyModule into MarketingModule facade
- [ ] Configurable earn/redeem rules (not hardcoded ₹100 = 1 point)
- [ ] VIP tiers: Silver, Gold, Platinum, Diamond
- [ ] Points expiry cron job
- [ ] Referral API: codes, links, rewards, dashboard
- [ ] Referral fraud detection
- [ ] Gift card purchase, redemption, balance API
- [ ] Admin UI: loyalty, referrals, gift cards

### Phase 13.3 — Campaign Platform

- [ ] Campaign CRUD with multi-channel support
- [ ] Email/SMS/WhatsApp campaign execution
- [ ] Audience segmentation engine + query builder
- [ ] Template management (extend notification_templates)
- [ ] Campaign scheduler + BullMQ worker
- [ ] AI-assisted content generation integration
- [ ] Admin UI: campaigns, segments, channel dashboards

### Phase 13.4 — Automation Engine

- [ ] Event publisher + marketing_events ingestion
- [ ] Workflow builder (trigger → steps → actions)
- [ ] Cart abandonment detection job
- [ ] Birthday/festival cron triggers
- [ ] Retry mechanisms + dead letter handling
- [ ] Admin UI: automation dashboard, workflow editor

### Phase 13.5 — Analytics & A/B Testing

- [ ] Marketing analytics rollup worker (analytics-rollup queue)
- [ ] Campaign performance, ROI, CTR dashboards
- [ ] A/B test creation, variant split, winner detection
- [ ] UTM attribution via order_analytics
- [ ] Customer retention, CLV, repeat purchase metrics
- [ ] Admin UI: analytics dashboard, A/B tests

### Phase 13.6 — Push & Advanced Channels

- [ ] Web push notification campaigns
- [ ] Mobile push (future)
- [ ] WhatsApp catalog sharing
- [ ] Advanced fraud prevention

---

## Integration Checklist

| Integration Point | Phase | Action |
|-------------------|-------|--------|
| CartService.buildTotals | 13.1 | Use DiscountCalculator |
| CheckoutService.validate | 13.1 | Use CouponEngine |
| OrdersService (post-order) | 13.2 | Loyalty award + automation event |
| AuthService.register | 13.4 | Emit customer.registered |
| Wishlist price drop | 13.4 | Emit product.price_drop |
| AI MarketingAiService | 13.3 | Campaign content generation |
| NotificationDispatchService | 13.3 | Campaign send channel |
| Analytics order_analytics | 13.5 | UTM attribution |

---

## Testing Strategy

| Layer | Coverage |
|-------|----------|
| Unit | DiscountCalculator, CouponEngine rule evaluation |
| Integration | Coupon validate → cart → checkout → order |
| Workflow | Automation trigger → step execution (Phase 13.4) |
| Performance | 1000 concurrent coupon validations |
| Security | RBAC, fraud limits, rate limiting |
