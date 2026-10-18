# Keyword & Competitor Research — Khilona Junction (2026-10-18)

Companion file: `keyword-url-map.csv` (38 query rows, 12 columns).

## Method and limits (read first)

- **SERP source.** All SERP observations come from the agent's WebSearch tool on 2026-10-18. That tool is a **US-located search API, not a geolocated Google.co.in results page**. It returns about 10 links with no reliable rank position. So "ranks" below means "appeared in results for that query". It does not mean a confirmed Google India position. To get leaders by marketplace domain I also ran some queries restricted to firstcry.com, amazon.in, flipkart.com, hamleys.in and similar; those rows say so.
- **Volumes, difficulty, traffic, revenue: not measured.** None of these numbers appear anywhere in this file. Priority comes from what the SERPs show (commercial intent, how much marketplaces dominate, whether specialist stores show up), how many products KJ has, and whether a KJ URL already exists.
- **KJ data was read live on 2026-10-18:** the sitemap index children (60 category URLs, 19 explore, 11 blog, 4 collections, 21 pages), `/v1/products` (341 products, all in stock), `/v1/categories/{slug}?subcategory=` for per-subcategory counts, `/v1/discovery/{type}/{slug}/products` for explore counts, and the live HTML `<title>`, H1, canonical and robots tags of 22 KJ pages.
- **Labels:** FACT = I observed it, and the source is given. ESTIMATE = a judgement made from observed data. HYPOTHESIS = untested and needs validation (GSC, a rank tracker, or Keyword Planner).

## Facts

### KJ site and catalog (source: live API and HTML, 2026-10-18)
1. **Catalog:** 341 products. By top-level category: RC 58, plush 45, outdoor 34, diecast 34, pretend play 30, educational 29, musical 26, baby 20, puzzles 16, arts 16, building 11, collectibles 9, STEM 8, Barbie 5.
2. **Brand field:** 299 of 341 products have the brand "Khilona Junction" and 35 have "Generic". There are 0 Hot Wheels products. Brand-name queries (hot wheels, maisto, bburago, LEGO) have no KJ target.
3. **Reviews:** 0 products have `reviewCount > 0`.
4. **Age data:** 131 products have null `ageMin`/`ageMax`, so they cannot appear in age-band explore pages.
5. **Duplicate head-term pages.** All of these are indexable, self-canonical and carry near-identical titles:
   - `/categories/stem-toys` (8 products), titled "STEM Toys for Kids: Science & Maths Learning Toys Online", vs `/explore/interest/stem` (10 products), titled "STEM & Science Toys for Kids – Buy Online in India".
   - `/categories/building-construction` (11) vs `/explore/interest/building-blocks` (10), titled "Building Blocks for Kids – Buy Online in India".
   - `/categories/remote-control-rc` (58), titled "Remote Control (RC) Toys Online in India", vs `/collections/remote-control-rc-toys` (the API returned 5 products), titled "Remote Control (RC) Toys | Toys for Kids".
   - `/categories/educational-learning` vs `/blog/educational-toys-for-kids` (the blog targets the same head term).
   - Two RC blog posts: `best-remote-control-cars-under-1000-for-kids` and `best-rc-cars-for-a-soon-to-be-4-year-old`.
6. **Occasion pages are thin compared with what the catalog could fill them with.** `/explore/occasion/return-gifts` has 9 products and `/explore/occasion/birthday-gifts` has 14. Meanwhile 62 products cost ₹299 or less and 28 cost ₹199 or less. The same lead product is listed first on the birthday, return-gift, trending and 5–8-year pages.
7. **Age-page H1s are bare labels** ("1–3 Years", "5–8 Years", "0–12 Months"). The titles do include "Toys for …".
8. **Festival:** there is no festival category in the sitemap. There are 4 Hindu-deity plush products (Bal Gopal, Radha Krishna, Baby Hanuman, Baby Krishna) and 4 festival blog posts (Diwali, Navratri/Dussehra, Janmashtami, Hindu god soft toys).
9. **Thin subcategories (5 or fewer products):** magnetic-blocks 3, classic-blocks 4, die-cast-trucks 4, RC stunt car 4, brain-teasers 3, cards 3, role-play 3, xylophone 3, kids-ride-on 3, bikes-tricycles 3, and several more. See the CSV.
10. **Product page sample** (`/products/scale-range-rover-die-cast-124-metal-alloy-car-model-toy`): it has Product, Offer, MerchantReturnPolicy, BreadcrumbList and FAQPage JSON-LD. I found no visible BIS/safety statement on it or on `/categories/diecast`. Registered address: Kalkaji, New Delhi.

### SERP observations (WebSearch, 2026-10-18)
- **Marketplace category pages are the default leader for head terms.** Seen for: RC cars (Flipkart remote-control-toys; FirstCry rc-cars), teddy bears (FirstCry, Flipkart, Hamleys `/collection/teddy-bears`, FNP), kitchen sets (Flipkart, FirstCry, Amazon.in), building blocks (FirstCry; the snippet says 1,762 items), diecast (Amazon.in `/s?k=` keyword pages; FirstCry die-cast-models).
  - https://www.firstcry.com/radio-and-remote-control-toys/rc-cars?cid=5&scid=119&type=t1-894
  - https://www.flipkart.com/toys/toy-vehicles/remote-control-toys/pr?sid=tng%2C56a%2Cfq8
  - https://hamleys.in/collection/teddy-bears
  - https://www.amazon.in/diecast-cars/s?k=diecast+cars
- **FirstCry runs modifier landing pages under `/mlpage/`.** Observed: rechargeable RC car, big RC cars, 1–2-year development toys, and return gifts (7,793 items, with price and age filters). It also ranks FirstCry Parenting articles for informational versions of the same queries.
  - https://www.firstcry.com/mlpage/rechargeable-remote-control-car/37063
  - https://www.firstcry.com/mlpage/return-gifts-for-kids/36932
  - https://parenting.firstcry.com/articles/20-unique-budget-friendly-return-gift-ideas-for-kids/
- **Amazon.in appears through auto-generated `/s?k=` keyword pages.** Examples: "toys for 1 year old girl baby", "diecast cars under 500", "birthday return gifts for kids". It also appears indirectly through deal and affiliate mirrors (indiafreestuff.in, bestbuysindia.com, dealsmagnet.com, desidime.com) for "metal toy car" and "RC stunt car".
- **Hindu god soft toys:** results are dominated by Flipkart and Amazon.in product pages for 3-deity combo sets, plus a Meesho combo product page and the Modi Toys brand site.
  - https://www.flipkart.com/fun-zoo-lord-ganesha-krishna-hanuman-hindu-idol-combo-soft-plush-toy-30-cm/p/itmeq3zadyjeg7vn
  - https://moditoys.com/
- **Gift and age queries:** specialist-brand blog guides rank alongside gift portals.
  - Chanak's "5-year-olds 2026" guide and its "return gifts under ₹200" guide: https://chanak.co/blogs/toy-guides/best-birthday-gift-ideas-5-year-olds-india-2026
  - Blix's made-in-India return-gifts post.
  - Lattooland's Diwali guide: https://www.lattooland.com/blogs/parenting/creative-diwali-gifts-for-kids-that-encourage-play-and-learning
- **Diecast collector queries** ("diecast model cars india", "1:24 scale") return forums and press: Team-BHP threads, Outlook Business, ETV Bharat, and IndiaMART sellers. A Team-BHP thread names KarznDollz, Toys-India, ScaleArts and Sarvamshop as Indian diecast stockists and reports heavy markups. https://www.team-bhp.com/forum/shifting-gears/1639-scale-model-thread-post2148376.html
- **Janmashtami queries** return craft and editorial content (mylittlemoppet, magicpin blog, azafashions), not retailers.
- **Programmatic micro-pages:** magicdrop.in ranks four near-duplicate "doctor set" pages (https://magicdrop.in/drops/doctor-set-for-kids).
- **Hamleys** has a Shop-by-Age taxonomy (0–18 months up to 12+) and local store pages at stores.hamleys.in.

### Specialist Indian stores observed (pages fetched 2026-10-18; structure only, no content copied)

| Store | Where it surfaced | What it does well (observed) |
|---|---|---|
| Chanak (chanak.co, Aditi Toys, Rajkot) | metal toy car, doctor set, magnetic tiles, 5-year gifts, return gifts under ₹200 | Dated gift guides that link to product pages with prices, split by boys, girls, gender-neutral and budget, ending in an FAQ. "BIS Approved" is stated repeatedly. Shop-by-age, category and budget navigation. |
| Blix (blix.in) | STEM toys, return gifts | STEM guide segmented by age (4–6, 6–8, 8–10+) linking to collections and product pages. Made-in-India and school-use positioning. Dated, but no author byline. |
| Nesta Toys (nestatoys.in) | STEM / educational | Navigation by age (7 bands) and by skill. Awards shown (Forbes, ET), IIM-B NSRCEL incubation, ASTM + BIS claims, COD, delivery promise, and a parenting resource hub. |
| Modi Toys (moditoys.com) | Hindu god soft toys | Narrow niche (mantra-singing deity plush toys plus books). Press logos, a review count displayed, and gift-by-occasion (Diwali) navigation. |
| Lattooland (lattooland.com) | Diwali gifts | Founder-led trust badges (mother founder, IIMB alumna), non-toxic/child-safe claims, COD and a free-shipping threshold, and visible verified-review counts on blog pages. |
| Lifelong India Online (lifelongindiaonline.com) | RC car, RC stunt car | Brand store product pages ranking for RC queries. Social-proof counter, a spec focus on range, battery and charging type, and BIS mention in snippets. |
| Smartivity (smartivity.com) | STEM toys | Brand homepage plus blog posts on STEM topics ranking for the generic head term. |
| KarznDollz / ScaleArts / Toys-India (diecast) | Team-BHP mentions only | Collector-oriented stockists. I could not verify their sites (karzndollz.com did not resolve on 2026-10-18), so I make no claims about their pages. |

## Estimates
- **E1. KJ's realistic SEO battleground is long-tail and modifier queries plus gift and age intent, not head terms.** Head terms (RC cars, teddy bears, kitchen sets) are led by FirstCry, Flipkart, Amazon.in and Hamleys category pages with thousands of SKUs. KJ has 341 SKUs, almost all under its own brand, and no reviews.
- **E2. The biggest gap between catalog and pages is return gifts and budget gifting.** The SERP is commercial and includes specialist blogs (Chanak, Blix), and KJ has 62 SKUs at ₹299 or less. Yet its return-gifts page holds only 9.
- **E3. Diecast is KJ's most differentiated cluster.** It has 34 products with scale data (1:24 has 10, 1:32 has 12), and the collector SERP is weak on retailer category pages (forums and IndiaMART rank instead). Scale-specific subcategories with real spec data could compete.
- **E4. The duplicate STEM, building-blocks and RC pages split internal links and relevance across two URLs each.** Neither copy of each pair has enough products to win alone.
- **E5. Diwali 2026 falls in early November**, so the Diwali blog refresh is the only time-critical item.

## Hypotheses (need GSC, a rank tracker or Keyword Planner to validate)
- **H1.** Consolidating the duplicate pairs onto one URL will lift the surviving page's impressions. Measure GSC impressions per URL for 28 days before and after.
- **H2.** Showing BIS licence status (only where it is true) and real reviews would close the trust gap with Chanak, Nesta and Lattooland. These signals appear on nearly every competitor page I saw. Whether KJ products hold BIS licences is unknown and must be confirmed by the owner.
- **H3.** Combo deity sets (Krishna + Hanuman + Ganesha) are the dominant product form for "hindu god soft toys". A combo SKU or bundle may convert better than single plush toys.
- **H4.** Filling in the 131 missing age values would materially grow the age explore pages and help age queries.
- **H5.** Google.co.in results may differ from these US-API results. Re-check the P1 rows with an India-located rank check before committing content budget.

## Digital PR / partnership / link opportunities (legitimate only)
1. **Parenting platforms:** mycity4kids (large Indian mothers' content platform with city listings for shops and party services; https://bwdisrupt.com/article/parenting-platform-mycity4kids-is-targeting-a-revenue-of-rs-23-cr-in-this-financial-year-125394), ParentCircle, Momspresso, FirstCry Parenting (a competitor-owned outlet, so lower odds). Pitch expert tips (age-appropriate toy safety, choosing RC cars by age) rather than paid links. Mark any sponsored placement `rel="sponsored"`. Submission process: not verified.
2. **Gift-guide inclusion:** Indian editorial gift roundups (Diwali, Children's Day on 14 Nov, Christmas) that already list toys. Examples seen: nenow.in teddy brand roundup, mishry.com board games, thebetterindia.com traditional games. Offer review samples with clear disclosure.
3. **Trade and industry:** Toy Association of India, which runs Toy Biz International (17th edition held 4–7 July 2026, Bharat Mandapam, New Delhi; https://www.eoivilnius.gov.in/wn-31-03-2026.php). Membership or exhibitor listings are legitimate citations. Plan for the 2027 edition.
4. **Local Delhi press and community:** KJ's registered office is in Kalkaji, New Delhi. Angles: local delivery, school-fair stalls, RWA Diwali melas. Delhi-NCR parenting groups and local news (for example Hindustan Times city pages) cover family events.
5. **Schools and education:** sponsor school science fairs or STEM clubs. Offer return-gift bulk packs to preschools only if bulk is operationally real. School event pages often credit sponsors.
6. **Diecast collector community:** Team-BHP's scale-model thread is active and names Indian stockists. Take part as a disclosed vendor in line with forum rules (no link drops), and sponsor collector meetups.
7. **Original data:** publish an annual "what Indian parents bought for Diwali" summary from KJ's own anonymised, aggregated order data. Only do this with real data and privacy review.

## Top 10 recommended actions (ranked by strength of evidence)
1. **Consolidate duplicate STEM pages.** Pick `/categories/stem-toys` as the owner and canonical or noindex `/explore/interest/stem`. Evidence: FACT (live titles and canonicals, API counts).
2. **Consolidate RC pages.** Canonical `/collections/remote-control-rc-toys` to `/categories/remote-control-rc`. Make both RC blog posts link to the category and differentiate them (budget vs age). Evidence: FACT.
3. **Consolidate building blocks.** Pick `/categories/building-construction` as the owner and handle `/explore/interest/building-blocks` the same way. Evidence: FACT.
4. **Refill `/explore/occasion/return-gifts`** (currently 9) with the 62 SKUs at ₹299 or less, and link it to `/explore/budget/under-299`. Evidence: FACT (API) plus FACT (commercial SERP with FirstCry, IGP, Amazon and specialist blogs).
5. **Refresh `/blog/diwali-gifts-toys-for-kids` now.** Add in-stock product links and links to the occasion and age hubs. Evidence: FACT (blog exists; SERP shows specialist blog guides) plus ESTIMATE (timing).
6. **Backfill age data for the 131 products with null age**, then give age pages descriptive H1s ("Toys for 1 to 3 Year Olds"). Evidence: FACT (API, live H1s).
7. **Enrich diecast data and copy.** Add scale, material, opening parts and size to the 1:24 and 1:32 subcategories and their products. Evidence: FACT (collector SERP lacks retailer category pages) plus ESTIMATE.
8. **Add product-level trust signals:** start review collection (0 reviews today), and show BIS licence status only where it is real. Evidence: FACT (competitor patterns; KJ has 0 reviews) plus HYPOTHESIS (impact).
9. **Write one gift guide per age band** on the Chanak pattern (boys, girls and neutral as sections, budget tiers, FAQ, product links) that points to `/explore/age/5-8-years` and the other age pages. Do not create separate boy and girl URLs. Evidence: FACT (SERP) plus ESTIMATE.
10. **Do not target what the catalog can't support:** Hot Wheels and other brand queries (0 SKUs), a dedicated festival or deity category (4 SKUs), and magnetic tiles (3 SKUs). Revisit when the catalog grows. Evidence: FACT (catalog counts).
