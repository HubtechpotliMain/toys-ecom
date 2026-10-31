# Khilona Junction: executive summary (updated 2026-10-31)

Everything below is **live on production** unless marked. Releases: `c0c10b2f` (round 1), `8b7fce20` (round 2), and the API follow-ups `e00d7877`, `a6b8823c` and `5e95381d` (see `deployment-checklist.md`).

## The ten most important verified problems, and where they stand

1. **One in five product pages turned into a cached "Product Not Found" after a crawl burst** (97 of 483). *Fixed.* Only a real 404 means "not found" now, and category pages are also served from cache.
2. **The TECHPOTLI invoice the owner saw** was issued before the Matosia build went live. Invoices are stored at confirmation and downloads return the stored file. *Guard and tests live; the specific invoice still needs the 2-minute check in `invoice-identity-root-cause.md`.*
3. **Privacy and Cancellation policies named TECHPOTLI.** *Fixed* (migration 0095).
4. **The brand used by 292 products had a slug with a trailing space**, so its page 404'd. *Fixed:* `/brands/khilona-junction` returns 200.
5. **Catalogue claims.** "Barbie Dolls" category of unbranded dolls: *renamed Fashion Dolls, old URL 308s.* "Genuine Product" on every product and "Bestseller" on every featured product: *fixed; both now need recorded facts.* Brand fields and 33 trademark-named titles: *still need the owner's supplier data.*
6. **Analytics saw almost nobody** (no consent choice was offered). *Fixed:* a compact, non-blocking notice; trackers still wait for consent.
7. **Unknown explore URLs returned 200.** *Fixed.*
8. **Compliance data is empty** (0 BIS numbers; 467 products without manufacturer or importer). *Open: data entry.*
9. **Charges were not disclosed before checkout**, and the FAQ claimed free shipping above ₹999 (checkout gives it from ₹300). *Fixed:* the Shipping Policy states ₹49 / ₹300 / ₹10 COD, and 13 accurate FAQs are server-rendered.
10. **No brand presence in search and no backlinks.** *Open:* Search Console verification and the PR plan.

Found and fixed along the way: the support email `care@khilonaJunction.in` cannot receive mail (that domain has no mail server) and now reads `care@khilonajunction.com`; the refund policy showed "[Insert Contact Number]"; the redirect resolver returned 500 for every path because a table from a skipped migration was missing; and storefront cache revalidation had been posting to `localhost` in production.

## Performance

A controlled before/after of the two builds, measured side by side:
- **Product pages:** LCP fell 53–60%, to 0.44 s on 4G and 1.45 s on slow 4G.
- **Category pages:** LCP fell 38–42%, to 0.80 s and 2.32 s.
- **Home page:** LCP unchanged; its main-thread blocking time fell by 1.0 s on slow 4G.
- **Fonts:** down from 155–170 KB to 72 KB on every page.

LCP under 1 s is reached on 4G in that measurement, but not on slow 4G, and the live site adds 0.25–0.6 s of CDN round-trip. Details and the next levers are in `core-web-vitals-report.md`. Real-user data still requires Search Console.

## Owner actions

1. **Railway:** confirm the latest API commit is live (`/v1/health`). After it boots, its log shows "Storefront revalidation on boot: N/4 tags accepted". If N is 0, set the same `REVALIDATE_SECRET` on the API and on Vercel, and check that `WEB_APP_URL` is the storefront URL.
2. **Optional:** set `STOREFRONT_RENDER_KEY` (same value on both services) so crawl bursts can never throttle storefront renders.
3. **Confirm** the `care@khilonajunction.com` mailbox exists on Hostinger.
4. **Catalogue:** fix brand fields for private-label versus licensed items, rename the "Magical Flying Barbie Doll" product in the PIM, and add BIS, manufacturer and age data for the top three categories.
5. **Upload** an owned image for the Amazon-hosted homepage tile.
6. **Verify** Search Console and Bing, then submit the sitemap.
7. **Get CA guidance** on the invoice cut-over for orders placed before, but invoiced after, the identity change.

## Reports

All in `docs/khilona-growth-transformation-2026/`. Start with:
- `deployment-checklist.md`: release record and owner actions
- `implementation-log.md`
- `core-web-vitals-report.md`
- `issue-priority-register.csv`
- `invoice-identity-root-cause.md`
