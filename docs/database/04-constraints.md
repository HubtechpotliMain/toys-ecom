# Document 4 — Constraints

**Khilona Junction Enterprise Database Architecture**  
**Version:** 1.0 · **Phase:** 2

---

## Primary Keys

| Rule | Specification |
|------|---------------|
| Every table | `id UUID PRIMARY KEY DEFAULT gen_random_uuid()` |
| No composite PKs | Except bridge tables may use composite UNIQUE instead |
| Natural keys | Never as PK (sku, email, slug are UNIQUE constraints only) |

---

## Foreign Keys

### Standard Patterns

```sql
-- Required relationship
category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT

-- Optional relationship
brand_id UUID REFERENCES brands(id) ON DELETE SET NULL

-- Owned children
product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE

-- Immutable references (orders)
variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT
```

### Cascade Rules by Domain

| Parent → Child | ON DELETE | Rationale |
|----------------|-----------|-----------|
| products → product_images | CASCADE | Images meaningless without product |
| products → product_variants | CASCADE | Variants owned by product |
| products → order_items | RESTRICT | Never orphan order history |
| users → orders | SET NULL | Keep orders; anonymize user |
| users → refresh_tokens | CASCADE | Session cleanup |
| categories → products | RESTRICT | Reassign products first |
| orders → order_items | CASCADE | Items are part of order document |
| orders → order_status_history | CASCADE | History belongs to order |
| admins → audit_logs | RESTRICT | Preserve audit trail |

### ON UPDATE

All FKs: `ON UPDATE NO ACTION` (UUIDs never change).

---

## Unique Constraints

| Table | Constraint | Type |
|-------|------------|------|
| products | slug WHERE deleted_at IS NULL | Partial UNIQUE |
| categories | slug WHERE deleted_at IS NULL | Partial UNIQUE |
| brands | slug WHERE deleted_at IS NULL | Partial UNIQUE |
| product_variants | sku | Full UNIQUE |
| users | email WHERE deleted_at IS NULL | Partial UNIQUE |
| orders | order_number | Full UNIQUE |
| coupons | code | Full UNIQUE |
| cart_items | (cart_id, variant_id) | Composite UNIQUE |
| wishlist_items | (wishlist_id, variant_id) | Composite UNIQUE |
| role_permissions | (role_id, permission_id) | Composite UNIQUE |
| settings | key | Full UNIQUE |

**Partial unique indexes** allow slug reuse after soft delete while preventing duplicate active slugs.

---

## Check Constraints

| Table | Constraint | Rule |
|-------|------------|------|
| products | chk_products_price | base_price >= 0 |
| products | chk_products_age | age_min <= age_max |
| product_variants | chk_variant_price | price >= 0 |
| reviews | chk_review_rating | rating BETWEEN 1 AND 5 |
| inventory | chk_inventory_qty | quantity >= 0 |
| inventory | chk_inventory_reserved | reserved_quantity >= 0 AND reserved_quantity <= quantity |
| order_items | chk_order_item_qty | quantity > 0 |
| coupons | chk_coupon_type | type IN ('percentage', 'fixed', 'free_shipping') |
| coupons | chk_coupon_value | value > 0 |
| orders | chk_order_total | total >= 0 |
| refunds | chk_refund_amount | amount > 0 |
| loyalty_transactions | chk_points | points != 0 |

---

## Composite Keys

Bridge tables use surrogate `id` PK plus composite UNIQUE:

| Table | Unique Composite |
|-------|------------------|
| collection_products | (collection_id, product_id) |
| product_tags | (product_id, tag_id) |
| product_attribute_values | (product_id, attribute_value_id) |
| role_permissions | (role_id, permission_id) |

---

## Default Values

| Column | Default |
|--------|---------|
| created_at, updated_at | NOW() |
| is_active | true (catalog), false (products until published) |
| gst_rate | 18.00 |
| currency | 'INR' (where applicable) |
| country | 'IN' (addresses) |
| status fields | Lowest initial state (pending, draft) |

---

## Validation Rules (Business Constraints)

| Rule | Enforcement |
|------|-------------|
| Product cannot publish without ≥1 image | Application + CHECK via trigger |
| Order total = sum(line_items) + shipping + tax - discount | Application at checkout |
| Coupon usage ≤ usage_limit | Transaction with row lock on coupon |
| Inventory cannot go negative | UPDATE with WHERE quantity >= :qty |
| Refund ≤ payment amount | Application validation |
| GST rate must be valid India slab | CHECK IN (0, 5, 12, 18, 28) |
| Age range on toys required | NOT NULL age_min, age_max |
| AI content publish requires approved status | Application guard |

---

## Referential Integrity Exceptions

### Polymorphic References (Audit Only)

| Table | Columns | Usage |
|-------|---------|-------|
| stock_movements | reference_type, reference_id | order, purchase, adjustment |
| audit_logs | entity_type, entity_id | any entity |
| entity_changes | entity_type, entity_id | any entity |
| event_tracking | properties JSONB | flexible event data |

No FK on polymorphic `entity_id` — integrity enforced in application.

---

## Transaction Boundaries

| Operation | Tables Locked | Isolation |
|-----------|---------------|-----------|
| Checkout | cart_items, inventory, orders, order_items, payments | SERIALIZABLE or explicit row locks |
| Refund | payments, refunds, orders | REPEATABLE READ |
| Stock adjustment | inventory, stock_movements | Row-level lock on inventory |
| Coupon apply | coupons, coupon_usage | Row-level lock on coupon |

---

## Related Documents

- [03 — Complete Schema](03-complete-schema.md)
- [05 — Index Strategy](05-index-strategy.md)
- [07 — Audit System](07-audit-system.md)
