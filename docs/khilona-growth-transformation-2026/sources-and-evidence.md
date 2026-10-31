# Sources and evidence (2026-10-30)

## First-party, live (fetched this session)

| Evidence | Endpoint | Key value |
|---|---|---|
| API build and boot time | `https://api.khilonajunction.com/v1/health`, `https://toy-junction-production.up.railway.app/v1/health` | version `4decf3b3…`, uptime 1209 s at 2026-10-30T17:10:05.6Z |
| Seller identity served | `/v1/settings/public` | gstin 07EPFPK1839K1ZL, Matosia Infotech, Kalkaji address, free_shipping_threshold 300 |
| Catalogue | `/v1/products?limit=100&page=1..5`, `/v1/products/{slug}` ×483 | total 483 |
| Rate limit | response headers on `/v1/products` | `x-ratelimit-limit: 300`, per IP |
| Unknown landing | `/v1/discovery/occasion/not-real-zz9` | 404 |
| Brand slugs | `/v1/brands?limit=50` | `"khilona-junction "` (trailing space) |
| robots, sitemaps, feed | `/robots.txt`, `/sitemap.xml`, `/sitemaps/*.xml`, `/feed/google-merchant.xml` | 601 sitemap URLs; 483 product URLs; 483 feed items |
| Crawl | all 601 sitemap URLs | `crawl-indexability-audit.csv` |
| Soft-404 probes | 9 invalid paths, Googlebot and Chrome UAs | explore → 200 (live), 404 elsewhere |
| Trust pages | `/about`, `/contact`, `/faq`, `/policies/*`, `/blog/educational-toys-for-kids` | TECHPOTLI in Privacy and Cancellation |
| Consent before choice | built-in browser on `/` | 0 tracker requests; Consent Mode defaults denied |
| Lab performance | Playwright with Chrome, throttled | `core-web-vitals-report.md` |
| Local production build | `next build` + `next start` (port 3000) against the live API | explore unknown → 404; skip link verified |

## Repository

Commit `7e8995fe` (`origin/main`) plus the uncommitted changes listed in `implementation-log.md`. Prior research reused rather than repeated: `docs/seo-audit-2026-10/`, `docs/seo-research-2026-10/`, `docs/legal-entity-migration-2026-10.md`, `docs/deployment/worker-service.md`.

## Third-party pages seen in search results (US-located web search, 2026-10-30)

Search results only. Facts were not independently verified beyond what each result page showed.

- Musical toys: [giftstoindia24x7 xylophone](https://www.giftstoindia24x7.com/i/mut-2-1-musical-xylophone-mini-piano), [Pandasbox buyer guide](https://pandasbox.in/blogs/news/musical-toys-for-babies-in-india-buyer-guide), [Chanak squirrel toy](https://chanak.co/products/chanak-squirrel-musical-toy-for-kids-3-years-realistic-singing-squirrel-with-sound-light-bis-approved), [Meesho xylophone](https://www.meesho.com/kids-musical-xylophone-and-mini-piano/p/71i72w), [reviehub list](https://reviehub.in/5-best-musical-toys-on-amazon-india-2026-tested-ranked/)
- Buy toys online India: [Vedantu](https://vedantu.com/kids-learning/buy-kids-toys-online-india), [YourStory](https://yourstory.com/read/d92c41c3fb-kids-toys-online-shopping-store-india), [Bajaj Finserv](https://bajajfinserv.in/kids-toys), [DesiDime](https://www.desidime.com/news/10-best-toy-brands-your-kids-will-love-best-toys-for-kids)
- Return gifts: [Chanak under ₹200](https://chanak.co/blogs/toy-guides/best-birthday-return-gifts-kids-under-200-india-2026) (fetch returned HTTP 429, so not read in full), [Blix](https://blix.in/blogs/blix-blog/made-in-india-return-gifts-for-birthday-parties), [Oswal under ₹500](https://read.oswalpublishers.com/gifts/birthday-return-gifts-under-500), [VenueLook](https://www.venuelook.com/blog/best-return-gift-ideas-for-kids-birthday-parties-in-india)
- RC cars: [Lifelong Cuppy off-roader](https://www.lifelongindiaonline.com/products/lifelong-cuppy-off-roader-rc-car-llcorc01), [Lifelong RC collection](https://www.lifelongindiaonline.com/collections/remote-control-carsrc-cars.oembed), [DigiRake guide](https://knowledge.digirake.com/buying-guide/best-remote-control-car-india), [Storeking listing](https://stores.storeking.in/product/F226956/kidztoys-3d-famous-remote-control-car-toy-green-1pc-6a4cd534489ea9caf957322b)
- Educational, age 3: [Nesta Toys](https://nestatoys.in/blogs/parenting-tips/best-gifts-for-3-year-old-in-india-thoughtful-toys-for-smart-learning), [Chanak age 3](https://chanak.co/blogs/toy-guides/best-toys-for-3-year-olds-india-2026), [Chanak under ₹500](https://chanak.co/blogs/toy-guides/best-educational-toys-under-500-india-2026)
- Budget: [Nesta toys below 500](https://nestatoys.in/collections/toys-below-500), [LEGO India price band](https://www.lego.com/en-in/categories/price-rm-250-500), [Chanak under ₹1000](https://chanak.co/blogs/toy-guides/big-value-bigger-fun-15-best-toys-under-1000-for-kids-in-2026)
- Diecast: [IndiaMART Deuson](https://m.indiamart.com/deuson-com), [Nirvikalp deal page](https://www.dealsmagnet.com/deal/nirvikalp-124-big-amp-132-small-diecast-model-meta-1a2rl4aS)
- Soft toys: [giftstoindia24x7 teddy](https://www.giftstoindia24x7.com/i/sto-cute-brown-teddy-bear-60-inches), [NenoW roundup](https://nenow.in/lifestyle/teddy-day-2025-top-online-teddy-bear-brands-in-india.html)
- Brand and domain queries (`khilona junction toys`, `"khilonajunction.com"`): no result about the store.

## Not available (and therefore not claimed)

Search volume, keyword difficulty scores, rankings, Search Console, GA4, Merchant Center diagnostics, backlink exports, CrUX field data, Vercel function logs, Railway dashboard, production database.
