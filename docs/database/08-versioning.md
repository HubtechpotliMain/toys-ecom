# Document 8 — Versioning

**Khilona Junction Enterprise Database Architecture**  
**Version:** 1.0 · **Phase:** 2

---

## Overview

Version control for mutable content where history matters. Financial and order data uses immutable snapshots instead.

---

## Generic Version Pattern

### entity_versions Table

| Column | Type | Description |
|--------|------|-------------|
| id | UUID PK | |
| entity_type | VARCHAR(50) | product, page, blog, policy |
| entity_id | UUID | Live record ID |
| version_number | INTEGER | Monotonic per entity |
| snapshot | JSONB | Full row snapshot at version time |
| change_summary | TEXT | Human-readable |
| created_by | UUID FK → admins | |
| created_at | TIMESTAMPTZ | |
| is_published | BOOLEAN | Was this version live? |

**Unique:** `(entity_type, entity_id, version_number)`

---

## Products

| Mechanism | Detail |
|-----------|--------|
| Live table | `products` — current published state |
| Versions | `entity_versions` WHERE entity_type = 'product' |
| Trigger | New version on admin save (not on view_count update) |
| Optimistic lock | `products.version` INTEGER — reject stale updates |

### Rollback

1. Admin selects version N from history
2. API copies `snapshot` fields to `products` row
3. Creates version N+1 with note "Rollback to version N"
4. Re-index search; queue sitemap

**Orders unaffected** — order_items snapshot price at purchase.

---

## SEO Metadata

| Table | Versioning |
|-------|------------|
| seo_metadata | entity_versions + ai_seo_history |
| meta_templates | entity_versions (admin edits) |

AI-generated SEO drafts stored in `ai_seo_history` until approved. On approve, copy to `seo_metadata` and create version.

---

## Descriptions & AI Content

| Table | Purpose |
|-------|---------|
| ai_product_descriptions | Every generation attempt |
| ai_generated_content | Approved content with status workflow |
| products.description | Live approved text only |

### Workflow

```
AI generate → ai_product_descriptions (v1 draft)
Admin edit  → ai_product_descriptions (v2 draft)
Admin approve → products.description updated + entity_version created
```

---

## CMS Pages

### page_versions · blog_versions

| Column | Type | Description |
|--------|------|-------------|
| page_id / blog_id | UUID FK | |
| version_number | INTEGER | |
| title, content, meta_* | | Snapshot fields |
| status | VARCHAR(20) | draft, published |
| published_at | TIMESTAMPTZ | |
| created_by | UUID | |

Live `pages` / `blogs` tables hold current published content. Drafts saved as versions with status=draft.

---

## Policies

Terms, privacy, shipping policy — versioned with `effective_from` date:

| Column | Description |
|--------|-------------|
| policy_type | terms, privacy, shipping, returns |
| version_number | |
| content | HTML/Markdown |
| effective_from | TIMESTAMPTZ | Legal effective date |
| is_current | BOOLEAN | One current per type |

Customer accepted policy version stored on order: `orders.terms_version`.

---

## Documents (Product PDFs)

`product_documents` uses soft delete + new row for replacement. Version number in filename convention, not DB versioning.

---

## Rollback Support Matrix

| Entity | Rollback | Auto | Notes |
|--------|----------|------|-------|
| Product content | Yes | Manual admin | Does not affect orders |
| Product price | Yes | Manual admin | New orders use new price |
| SEO meta | Yes | Manual admin | |
| AI drafts | Yes | Select previous generation | |
| CMS pages | Yes | Manual admin | |
| Policies | Yes | Admin + effective_from | Legal review required |
| Orders | No | — | Forward-only |
| Payments | No | — | Refund instead |

---

## Storage Considerations

| Concern | Mitigation |
|---------|------------|
| JSONB snapshot size | Exclude large denormalized fields (view_count) |
| Version bloat | Archive versions > 50 per entity to cold storage |
| Diff storage | entity_changes for field-level; entity_versions for full snapshot |

---

## Related Documents

- [07 — Audit System](07-audit-system.md)
- [03 — Complete Schema](03-complete-schema.md)
- [AI Strategy](../ai/strategy.md)
