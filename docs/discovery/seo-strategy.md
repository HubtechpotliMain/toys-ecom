# Discovery SEO

## URL patterns

| Pattern | Canonical |
|---------|-----------|
| `/explore/age/[slug]` | Self |
| `/explore/interest/[slug]` | Self |
| `/explore/occasion/[slug]` | Self |
| `/explore/budget/[slug]` | Self |
| `/categories/[slug]` | Points to explore equivalent when exists |
| `/collections/[slug]` | Self + CollectionPage JSON-LD |
| `/brands/[slug]` | Self + Brand JSON-LD |

## Structured data

- Discovery landing: `CollectionPage` + `ItemList` + optional `FAQPage`
- Brand page: `Brand` + `ItemList`
- Collection page: `CollectionPage`

## Sitemap

`apps/web/app/sitemap.ts` includes all active discovery dimensions, collections, brands.
