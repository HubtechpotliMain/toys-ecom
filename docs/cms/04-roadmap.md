# Document 014 — Remaining Roadmap

## Completed: Phase 14.1 — CMS Foundation

- Content models (pageType, status, locale, blocks)
- Page management APIs + publishing workflow
- Component registry v0
- Version snapshots + restore
- Public `/cms/pages/:slug` (fixes storefront policies)
- Admin CMS Hub + Pages

## Completed: Phase 14.2 — Page Builder

- Drag-and-drop visual editor (`/cms/pages/[id]`)
- Section library UI from component registry
- Nested layout blocks (`layout_grid`, `layout_stack`)
- Device preview pane + visibility controls
- Block save/preview APIs

## Completed: Phase 14.3 — Content Management

- Full blog editor (`/blogs/new`, `/blogs/[id]`) with author/SEO/cover
- FAQ + Policy admin CRUD
- Navigation menu builder UI
- Widget admin UI
- DAM media picker (`MediaPicker` / `MediaPickerField`)

## Completed: Phase 14.4 — Experience Platform

- Landing / campaign / homepage templates (+ create-page-from-template)
- Segment-aware block personalization (`visibility.segmentSlugs`)
- CMS-driven homepage resolve (`GET /cms/homepage`) with catalog composition
- Countdown widget in registry

## Completed: Phase 14.5 — AI & Localization

- AI landing / blog / FAQ generation via AI Gateway
- `cms_page_translations` rows + AI translate workflow
- Localized public resolve + hreflang builder
- `ai_recommendations` component key

## Completed: Phase 14.6 — Performance & Governance

- Preview tokens (`/cms/preview/:token`, storefront `/preview/[token]`)
- Content analytics dashboard + event tracking
- Audit log UI (publish events)
- Rollback UX on page builder (version restore)
- Schedule publish + process-scheduled
- SEO upsert + sitemap enqueue + ISR revalidate on publish (`/api/revalidate`)
