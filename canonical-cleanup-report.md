# Product Canonical Cleanup — Report & Migration

Generated from a full live audit of all 77 production products (2026-08-16),
re-verified against the production API. This is a **report only** — no
database changes have been made. See `database/scripts/fix-product-canonicals.mjs`
for the migration script (dry-run by default).

## Summary

| | Count |
|---|---|
| Total products | 77 |
| Already valid | 35 |
| **Flagged for cleanup** | **42** |
| — Missing (null) | 20 |
| — Placeholder domain (example.com / example.in) | 9 |
| — Wrong hostname (typo) | 2 |
| — Wrong path | 11 |
| Malformed | 0 |

All 42 are currently **safe to render** — `apps/web/lib/seo-engine.ts`'s
`resolveCanonical()` (shipped in the guest_id/canonical-safety fix) already
falls back to the correct generated URL at render time. This cleanup is
about fixing the underlying data, not fixing user-facing behavior, which is
already correct.

## Full change list

| Product slug | Old `canonicalUrl` | New `canonicalUrl` | Reason |
|---|---|---|---|
| wild-republic-artist-collection-lion-stuffed-animal-soft-toys-15-inches | `https://www.example.in/products/...` | `https://khilonajunction.com/products/wild-republic-...` | placeholder domain |
| cartoon-face-sports-car-toy-for-kids | `https://www.khilonajunction.com/cartoon-face-sports-car-toy-for-kids` | `.../products/cartoon-face-sports-car-toy-for-kids` | wrong path (missing `/products/`) |
| diy-animal-building-toy-with-light-sound | `https://www.khilonajunction.com/diy-animal-building-toy-with-light-sound` | `.../products/diy-animal-building-toy-with-light-sound` | wrong path |
| cartoon-transform-car-toy-set-2-pieces | `https://wwww.khilonajunction.com/products/...` | `https://khilonajunction.com/products/...` | wrong hostname (typo: `wwww.`) |
| honey-teddy-bear-soft-toy-with-ribbon | `https://www.khilonajunction.com/honey-teddy-bear-soft-toy-with-ribbon` | `.../products/honey-teddy-bear-soft-toy-with-ribbon` | wrong path |
| octopus-plush-soft-toy | `https://www.khilonajunction.com/octopus-plush-soft-toy` | `.../products/octopus-plush-soft-toy` | wrong path |
| soft-baby-girl-doll-with-pink-dress-plush-toy | `https://www.example.com/products/...` | `https://khilonajunction.com/products/...` | placeholder domain |
| range-rover-diecast-model-car-124-scale | `https://www.example.com/products/...` | `https://khilonajunction.com/products/...` | placeholder domain |
| racing-diecast-sports-car-model-132-scale-white-metal-body-for-kids-collectors | `NULL` | `https://khilonajunction.com/products/...` | missing |
| premium-alloy-diecast-sports-car-model-black-scale-132 | `https://www.example.in/products/...` | `https://khilonajunction.com/products/...` | placeholder domain |
| bronco-battery-operated-jeep-for-kids-ride-on-toy-kid-car-with-rgb-windshield-light-music | `https://www.example.com/products/...` | `https://khilonajunction.com/products/...` | placeholder domain |
| luxury-diecast-car-132-scale-model-with-pull-back-action | `https://www.khilonajunction.com/luxury-diecast-car-132-scale-model-with-pull-back-action` | `.../products/luxury-diecast-...` | wrong path |
| cartoon-speed-boat-toy-for-kids | `https://www.khilonajunction.com/cartoon-speed-boat-toy-for-kids` | `.../products/cartoon-speed-boat-toy-for-kids` | wrong path |
| magic-flying-carpet-rabbit-toy | `NULL` | `https://khilonajunction.com/products/...` | missing |
| dinosaur-scooter-toy | `NULL` | `https://khilonajunction.com/products/...` | missing |
| dinosaur-car-toy-for-kids-with-light-and-music | `NULL` | `https://khilonajunction.com/products/...` | missing |
| watermelon-musical-dancing-toy-for-kids | `NULL` | `https://khilonajunction.com/products/...` | missing |
| cat-stunt-car-toy-for-kids-with-led-lights | `NULL` | `https://khilonajunction.com/products/...` | missing |
| xylophone-5-key-musical-toy | `NULL` | `https://khilonajunction.com/products/...` | missing |
| wooden-hindi-educational-puzzle-board-with-picture | `https://www.khilonajunction.com/wooden-hindi-educational-puzzle-board-with-picture` | `.../products/wooden-hindi-...` | wrong path |
| 10-key-piano-style-xylophone-for-kids | `NULL` | `https://khilonajunction.com/products/...` | missing |
| kids-musical-guitar-toy | `NULL` | `https://khilonajunction.com/products/...` | missing |
| talking-cat-voice-record-toy | `https://www.khilonajunction.com/talking-cat-voice-record-toy` | `.../products/talking-cat-voice-record-toy` | wrong path |
| baby-water-filled-teether-toy | `https://www.example.com/products/...` | `https://khilonajunction.com/products/...` | placeholder domain |
| baby-suction-spinner-toy | `https://www.example.in/products/...` | `https://khilonajunction.com/products/...` | placeholder domain |
| electric-kids-ride-on-car | `https://www.khilonajunction.com/electric-kids-ride-on-car` | `.../products/electric-kids-ride-on-car` | wrong path |
| vintage-push-ride-on-car | `https://ww.khilonajunction.com/vintage-push-ride-on-car` | `https://khilonajunction.com/products/vintage-push-ride-on-car` | wrong hostname (typo: `ww.`) **and** wrong path |
| toddie-kids-scooty | `NULL` | `https://khilonajunction.com/products/...` | missing |
| junior-rider-kids-scooter | `https://www.khilonajunction.com/junior-rider-kids-scooter` | `.../products/junior-rider-kids-scooter` | wrong path |
| speedo-kids-scooty | `https://www.khilonajunction.com/speedo-kids-scooty` | `.../products/speedo-kids-scooty` | wrong path |
| babique-dog-plush-soft-toy-cute-kids-animal-home-decor-boysgirlsbaby | `https://www.example.in/products/...` | `https://khilonajunction.com/products/...` | placeholder domain |
| tesla-supercar-remote-control | `https://www.example.in/products/tesla-super-truck-remote-control-car` | `https://khilonajunction.com/products/tesla-supercar-remote-control` | placeholder domain **and points at a different product's slug entirely** |
| star-night-projector-lamp-for-babies | `NULL` | `https://khilonajunction.com/products/...` | missing |
| musical-crawling-crab-toy | `NULL` | `https://khilonajunction.com/products/...` | missing |
| kids-rabbit-shape-musical-phone-toy | `NULL` | `https://khilonajunction.com/products/...` | missing |
| wooden-alphabet-number-puzzle-set-of-3 | `NULL` | `https://khilonajunction.com/products/...` | missing |
| light-sound-space-toy-gun | `NULL` | `https://khilonajunction.com/products/...` | missing |
| water-magic-learning-book-set-of-6 | `NULL` | `https://khilonajunction.com/products/...` | missing |
| toys-for-above-3-year-old-boy-electric-car-toys-for-boys-girls-toddlers-with-cool-light-sound-effect-great-christmas-birthday-gift-for-kids | `NULL` | `https://khilonajunction.com/products/...` | missing |
| dragon-i-mighty-megasaur-roaring-t-rex-electronic-dinosaur-toys-for-kids-3y-multicolour | `NULL` | `https://khilonajunction.com/products/...` | missing |
| zest-4-toyz-musical-toys-for-kids-360-degree-rotating-dancing-boy-doll-toy-with-5d-lights-sound-bump-and-go-action-toy-for-1-year-old-kids-boys-girls | `NULL` | `https://khilonajunction.com/products/...` | missing |
| building-blocks-construction-set-for-kids-interlocking-educational-bricks-diy-house-building-kit-creative-stem-learning-toy-for-boys-girls | `NULL` | `https://khilonajunction.com/products/...` | missing |

## How to apply

```bash
# Dry run (default) — prints what would change, touches nothing
node database/scripts/fix-product-canonicals.mjs

# Apply for real
CONFIRM=yes node database/scripts/fix-product-canonicals.mjs
```

The script re-derives which rows are bad at run time using the exact same
rules as `resolveCanonical()` — it does not hardcode this table — so it's
safe to run even if the catalog has changed since this report was generated.
Each update is guarded by the row's *current* value matching what was
audited, so a manual fix made in the meantime won't be silently overwritten.

---

## Two additional issues investigated (not fixed — flagged per instruction)

### 1. Leading-space product slug — HIGH priority, multi-symptom bug

Product **"Range Rover Diecast SUV Model - 1:32 Scale"** has slug
`" range-rover-die-cast-suv-model-132-scale"` — a literal leading space
character in the `slug` column. Confirmed live consequences:

- **The clean URL soft-404s**: `https://khilonajunction.com/products/range-rover-die-cast-suv-model-132-scale`
  returns HTTP 200 with `<title>Product Not Found | Khilona Junction</title>`
  — the backend does an exact-match slug lookup, so the space is significant
  and "not found" is literally correct given the stored value. This is the
  same *symptom* class as the guest_id bug (a real product rendering as not
  found at 200), just a different root cause here (bad slug data, not a
  cookie issue).
- **The product is only reachable at** `.../products/%20range-rover-die-cast-suv-model-132-scale`
  — real content renders there, and the canonical tag correctly
  self-references that same `%20`-prefixed URL.
- **The sitemap entry is malformed**: `<loc>https://khilonajunction.com/products/ range-rover-die-cast-suv-model-132-scale</loc>`
  contains a raw, unencoded space character — not valid per the sitemap
  protocol's URL-encoding requirement.

**Recommendation** (not performed): trim the slug to
`range-rover-die-cast-suv-model-132-scale` via the product's existing
slug-change flow (`apps/api/.../slug-manager.service.ts` already handles
slug history + auto-redirect creation on change per the original SEO audit)
so the `%20`-prefixed URL redirects to the clean one rather than 404ing once
the slug changes. Doing this without going through that flow would orphan
the currently-indexed `%20` URL.

### 2. `remote-control-rc-toys` slug shared between a category and a collection

Confirmed via direct API calls:

| Entity | Name | Slug | Route |
|---|---|---|---|
| Category | **"Pretend Play / Role Play"** | `remote-control-rc-toys` | `/categories/remote-control-rc-toys` |
| Collection | "Remote Control (RC) Toys" | `remote-control-rc-toys` | `/collections/remote-control-rc-toys` |
| Category (separate, correct) | "Remote Control (RC) Toys" | `remote-control` | `/categories/remote-control` |

These don't technically collide (different route prefixes), but the data is
clearly wrong: a category named "Pretend Play / Role Play" has a slug with
zero semantic relationship to its own name — it reads like the collection's
slug was copy-pasted onto the wrong category when it was created. The
*correctly*-named "Remote Control (RC) Toys" category already exists
separately at `remote-control`.

**Recommendation** (not performed): the "Pretend Play / Role Play" category's
slug should likely be regenerated to something like `pretend-play-role-play`,
with a redirect from `remote-control-rc-toys` if that URL is already indexed
under this category's content. This needs a human decision, not an automated
fix — it's not clear from the data alone whether this category should be
merged into something else, renamed, or is simply mis-slugged.
