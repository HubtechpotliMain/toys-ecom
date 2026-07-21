# Document 014 — CMS API Contracts

**Base:** `/v1`  
**Response:** `{ success, data, error, meta? }`

## Public

| Method | Path | Description |
|--------|------|-------------|
| GET | `/cms/pages/:slug` | Published page by slug (blocks + content) |
| GET | `/cms/pages` | List published pages (optional `?type=`) |
| GET | `/cms/navigation/:location` | Menu tree (header/footer) |
| GET | `/cms/widgets/active` | Active site widgets |
| GET | `/cms/components` | Public component registry metadata |
| POST | `/cms/newsletter` | Subscribe |

Legacy routes remain: `/homepage`, `/blogs`, `/faqs`, `/contact`.

## Admin

| Method | Path | Permission |
|--------|------|------------|
| GET | `/admin/cms/overview` | cms:read |
| GET/POST | `/admin/cms/pages` | read/write |
| GET/PATCH/DELETE | `/admin/cms/pages/:id` | read/write |
| POST | `/admin/cms/pages/:id/publish` | cms:write |
| POST | `/admin/cms/pages/:id/unpublish` | cms:write |
| POST | `/admin/cms/pages/:id/submit-review` | cms:write |
| GET | `/admin/cms/pages/:id/versions` | cms:read |
| POST | `/admin/cms/pages/:id/versions/:version/restore` | cms:write |
| GET | `/admin/cms/pages/:id/preview` | cms:read |
| PUT | `/admin/cms/pages/:id/blocks` | cms:write |
| POST | `/admin/cms/pages/:id/blocks` | cms:write |
| DELETE | `/admin/cms/pages/:id/blocks/:blockId` | cms:write |
| GET | `/admin/cms/templates` | cms:read |
| GET | `/admin/cms/components` | cms:read |
| GET/POST | `/admin/cms/menus` | read/write |
| GET/PATCH/DELETE | `/admin/cms/menus/:id` | read/write |
| PUT | `/admin/cms/menus/:id/items` | cms:write |
| GET/POST | `/admin/cms/widgets` | read/write |
| PATCH/DELETE | `/admin/cms/widgets/:id` | cms:write |
| GET/POST | `/admin/cms/faqs` | read/write |
| PATCH/DELETE | `/admin/cms/faqs/:id` | cms:write |
| GET/POST | `/admin/cms/policies` | read/write |
| GET/PATCH/DELETE | `/admin/cms/policies/:id` | cms:write |
| GET | `/admin/cms/audit` | cms:read |

## Public (14.4–14.6)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/cms/homepage` | Published homepage CMS page (or null) |
| GET | `/cms/preview/:token` | Draft preview by token |
| POST | `/cms/events` | Track content analytics event |
| GET | `/cms/pages/:slug?locale=&segments=&device=` | Personalized published page |

## Admin (14.4–14.6)

| Method | Path | Permission |
|--------|------|------------|
| POST | `/admin/cms/templates` | cms:write |
| POST | `/admin/cms/templates/:id/create-page` | cms:write |
| GET | `/admin/cms/segments` | cms:read |
| POST | `/admin/cms/pages/:id/schedule` | cms:write |
| POST | `/admin/cms/pages/process-scheduled` | cms:write |
| POST | `/admin/cms/ai/landing` | cms:write |
| POST | `/admin/cms/ai/blog` | cms:write |
| POST | `/admin/cms/ai/faqs` | cms:write |
| GET | `/admin/cms/locales` | cms:read |
| GET/PUT | `/admin/cms/pages/:id/translations/:locale` | read/write |
| POST | `/admin/cms/pages/:id/translations/:locale/ai` | cms:write |
| POST | `/admin/cms/pages/:id/translations/:locale/publish` | cms:write |
| GET | `/admin/cms/pages/:id/hreflang` | cms:read |
| POST/GET | `/admin/cms/pages/:id/preview-token(s)` | write/read |
| GET | `/admin/cms/analytics` | cms:read |
| GET | `/admin/cms/audit` | cms:read |

## Page Block Shape

```json
{
  "id": "blk_1",
  "componentKey": "rich_text",
  "props": { "html": "<p>Hello</p>" },
  "visibility": {
    "desktop": true,
    "tablet": true,
    "mobile": true,
    "segmentSlugs": ["vip"]
  },
  "layout": { "padding": "py-8", "maxWidth": "lg" },
  "children": [],
  "sortOrder": 0
}
```
