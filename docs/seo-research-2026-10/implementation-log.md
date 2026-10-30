# Implementation log

| Item | Change | Files | State |
|---|---|---|---|
| I-01 | Added `resolveBannerAlt(item)` (title → subtitle → badge → offerTag → "Khilona Junction toy offer banner") and used it for all four `<OptimizedImage>` alts in BannerCard, replacing `item.title \|\| 'Banner'` | `apps/web/components/banners/BannerCard.tsx`, `apps/web/components/banners/BannerCard.test.ts` (+1 test) | Uncommitted, not deployed |

Deliberately not changed: collections 404 move (loses navigation skeleton; wants owner decision and a production build check), sitemap lastmod (cause unknown), feed fields (no real data), performance (no measurements), consent/analytics (no trace). Pre-existing owner changes (staged brands rename, `.claude/launch.json`, stray untracked files) were left untouched. Nothing committed or pushed.

Note: the effect of I-01 on live HTML only appears after deploy; admin banners still need real titles for the best alt text.

## Round 2 (owner granted full freedom; still no commit/push/deploy)

| Item | Change | Files | Verification |
|---|---|---|---|
| I-02 | Root cause found: `refreshProductScores()` (nightly, midnight) ran `updated_at = NOW()` on every product, making every sitemap `<lastmod>` identical. Removed that assignment; ranking scores are not content edits | `apps/api/src/modules/plm/intelligence/product-analytics.repository.ts` | `tsc` api project clean. Not exercised against a database. After deploy, existing rows keep the midnight stamp until edited |
| I-03 | `git mv` of `collections/[slug]` out of `app/(shop)/(listing)/` so `notFound()` is not preceded by the shared loading skeleton (same fix as the owner's brands move). Collections index page left in place | `apps/web/app/(shop)/collections/[slug]/{page,template}.tsx` | `next build` succeeded; web `tsc` exit 0; 296 tests pass. 404 status not yet probed (needs deploy). Trade-off: no skeleton during navigation into a collection |

Reviewed and intentionally left: `guest_id` cookie (deliberate fix for an earlier PDP soft-404; excluding sitemap/feed routes from middleware needs a code check first), `og:type=product` (not in Next's typed OpenGraph union), homepage sort links (robots-blocked "view all" UX links), long titles (admin overrides; wants Search Console CTR data).
