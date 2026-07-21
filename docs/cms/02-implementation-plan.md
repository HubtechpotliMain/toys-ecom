# Document 014 — CMS Implementation Plan

## Current State

| Area | Status |
|------|--------|
| Homepage shop_by_category config | Exists |
| Pages + blocks + publishing | Phase 14.1 |
| Visual DnD page builder | Phase 14.2 |
| FAQ / Policy / Menu / Blog admin | Phase 14.3 |
| Templates + personalization + CMS homepage | Phase 14.4 |
| AI content + localization | Phase 14.5 |
| Preview / analytics / audit / ISR | Phase 14.6 |

## Phase checklist

### 14.1–14.3

See prior completed deliverables (foundation, builder, content CRUD).

### 14.4

- [x] Seed landing/campaign/homepage templates (migration 0037)
- [x] Template engine + create page from template
- [x] Segment-aware block filtering
- [x] Public CMS homepage + storefront composition path

### 14.5

- [x] CmsAiEngine (landing/blog/FAQ)
- [x] Translation rows + AI translate + publish translation
- [x] Hreflang API
- [x] `ai_recommendations` registry entry

### 14.6

- [x] Preview tokens
- [x] Content analytics + audit APIs/UI
- [x] Rollback UX in builder
- [x] Publish hooks: SEO meta, sitemap, storefront revalidate
