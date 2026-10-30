# Verification and test results

| Check | Command | Result |
|---|---|---|
| Banner unit test | `npx vitest run components/banners/BannerCard.test.ts` (apps/web) | 1 file, 3 tests passed |
| Full web suite | `npx vitest run` (apps/web) | 41 files, 296 tests passed (stderr `CART_MERGE_FAILED` lines are expected negative-path logging) |
| Typecheck | `npx tsc --noEmit` (apps/web) | exit 0 |
| Lint, `next build`, API tests | not run | — |
| Live crawl | node script, 579 sitemap URLs, 6 concurrent | 579 × 200, 0 canonical mismatches, 0 duplicate titles/descriptions/H1, 0 errors |
| Live probes | curl | robots, sitemap index + 7 children, feed, unknown-URL statuses, apex redirects as recorded in technical-seo-audit.md |

Live HTML was not re-checked for the banner fix because it is undeployed. Rendered output of the new alt logic was verified only through the unit test, not in a browser.
