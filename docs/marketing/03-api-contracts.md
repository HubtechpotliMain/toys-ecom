# Document 013 — Marketing Platform API Contracts

**Base URL:** `/v1`  
**Response shape:** `{ success: true, data: T, error: null, meta?: PaginationMeta }`

---

## Public Endpoints

### POST `/marketing/coupons/validate`

Validate a coupon against cart context.

**Request:**
```json
{
  "code": "WELCOME10",
  "subtotal": 1500,
  "lineItems": [
    { "productId": "uuid", "categoryId": "uuid", "brandId": "uuid", "price": "500", "quantity": 2 }
  ]
}
```

**Response:**
```json
{
  "code": "WELCOME10",
  "type": "percentage",
  "category": "first_order",
  "discount": "150.00",
  "freeShipping": false,
  "message": "10% off applied"
}
```

### GET `/marketing/promotions/active`

List currently active promotions.

**Query:** `?type=flash_sale&limit=20`

**Response:**
```json
[
  {
    "id": "uuid",
    "name": "Summer Sale",
    "slug": "summer-sale",
    "promotionType": "seasonal",
    "discountType": "percentage",
    "discountValue": "15",
    "startsAt": "2026-06-01T00:00:00Z",
    "endsAt": "2026-08-31T23:59:59Z"
  }
]
```

### GET `/marketing/promotions/:slug`

Get promotion detail with applicable products.

---

## Admin Endpoints

All require `AdminOnly` + `marketing:read` or `marketing:write`.

### Coupons

| Method | Path | Permission | Description |
|--------|------|------------|-------------|
| GET | `/admin/marketing/coupons` | read | List coupons (paginated) |
| GET | `/admin/marketing/coupons/:id` | read | Get coupon detail |
| POST | `/admin/marketing/coupons` | write | Create coupon |
| PATCH | `/admin/marketing/coupons/:id` | write | Update coupon |
| DELETE | `/admin/marketing/coupons/:id` | write | Soft delete coupon |
| GET | `/admin/marketing/coupons/:id/usage` | read | Usage history |

### Promotions

| Method | Path | Permission | Description |
|--------|------|------------|-------------|
| GET | `/admin/marketing/promotions` | read | List promotions |
| GET | `/admin/marketing/promotions/:id` | read | Get promotion detail |
| POST | `/admin/marketing/promotions` | write | Create promotion |
| PATCH | `/admin/marketing/promotions/:id` | write | Update promotion |
| DELETE | `/admin/marketing/promotions/:id` | write | Soft delete promotion |

### Overview (Phase 13.1)

| Method | Path | Permission | Description |
|--------|------|------------|-------------|
| GET | `/admin/marketing/overview` | read | Dashboard stats |

---

## Backward Compatibility

Existing endpoints remain functional:

| Legacy Path | Delegates To |
|-------------|--------------|
| `POST /coupons/validate` | CouponEngine |
| `GET /admin/coupons` | CouponEngine (pricing:read) |
| `POST /admin/coupons` | CouponEngine (pricing:write) |
| `PATCH /admin/coupons/:id` | CouponEngine (pricing:write) |

---

## Future Endpoints (Phases 13.2–13.5)

| Path | Phase |
|------|-------|
| `/marketing/loyalty/*` | 13.2 |
| `/marketing/referrals/*` | 13.2 |
| `/marketing/gift-cards/*` | 13.2 |
| `/marketing/campaigns/*` | 13.3 |
| `/marketing/segments/*` | 13.3 |
| `/marketing/automation/*` | 13.4 |
| `/marketing/analytics/*` | 13.5 |
| `/marketing/ab-tests/*` | 13.5 |

---

## Coupon Types

| Type | Description |
|------|-------------|
| `percentage` | Percentage off eligible subtotal |
| `fixed` | Fixed amount off |
| `free_shipping` | Waives shipping fee |
| `buy_x_get_y` | Buy X items get Y free/discounted |

## Coupon Categories

| Category | Trigger |
|----------|---------|
| `standard` | Manual code entry |
| `first_order` | First purchase only |
| `birthday` | Customer birthday |
| `festival` | Festival/event tied |
| `referral` | Referral reward |
| `employee` | Internal staff |
| `vip` | VIP tier customers |

## Promotion Types

| Type | Description |
|------|-------------|
| `flash_sale` | Short-duration deep discount |
| `festival` | Festival/event sale |
| `clearance` | Clearance pricing |
| `seasonal` | Season-based sale |
| `happy_hour` | Time-of-day window |
| `weekend` | Weekend-only |
| `midnight` | Midnight launch |
| `launch` | Product launch promo |
| `limited_time` | Generic time-bound offer |
