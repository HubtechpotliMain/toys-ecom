# Competitor structural sample — 26 Nov 2026

Fetched one at a time with a normal browser user agent, at most 3 pages per site, no crawl. Only structure was recorded: no competitor text or images were copied. Content that JavaScript loads later was not checked, and some trust elements were confirmed only by keywords in the raw HTML.

| Site | Pages read |
|---|---|
| FirstCry | `firstcry.com/radio-and-remote-control-toys/rc-cars?cid=5&scid=119&type=t1-894`, the same at `/8-10-years?…&age=9`, one Babyhug RC product |
| Hamleys India | `hamleys.in/collection/remote-control-toys`, `hamleys.in/product/ralleyz-wall-climbing-rc-blue-blue-8y-9426330` |
| Amazon.in | `amazon.in/Radio-Remote-Control-Toys/b?ie=UTF8&node=1378480031`, one RC crawler `/dp/` page |
| Flipkart | `flipkart.com/toys/toy-vehicles/remote-control-toys/pr?sid=tng%2C56a%2Cfq8` (plus `&sort=price_asc&page=2`), one RC car `/p/` page |
| Myntra | `myntra.com/soft-toys`, one soft-toy `/buy` page |

## Findings by site

**FirstCry**
- **URLs:** categories are `/{cat}/{subcat}?cid=&scid=`. Facets become path segments (`/rc-cars/8-10-years/blue?…`). Products are `/{brand}/{slug}/{id}/product-detail`.
- **Titles:**
  - Category: "{Category} for Kids Online - Buy at FirstCry". The category description is built from live data: item count, top discount and "prices start from ₹N".
  - Product: "{Product} Online India, Buy {Subcat} for ({age}) …".
- **Facets and pagination:** facet pages are self-canonical and indexable, each with its own title. Pagination is a JavaScript "show more" button with no crawlable page links.
- **Schema:** BreadcrumbList, ItemList and FAQPage (10 questions) on the category. The product page's structured data is not in the static HTML; ratings sit in JavaScript variables.
- **Content and trust:** a long buying guide below the grid, with an age-wise section and FAQs. Product page: pincode check, COD, returns, a BIS certificate image in the gallery, ratings.

**Hamleys India**
- **URLs:** one `/collection/{slug}` pattern serves categories, age bands (`3-to-5-years`), price bands (`under-500`) and gifts (`buy-return-gift-for-kids-online`). Brands are `/products?brand=`.
- **Titles:** category and product pages use generic sitewide titles and descriptions. This is their weak point.
- **Schema:** CollectionPage with an ItemList of Product + Offer, and BreadcrumbList. Product + Offer on the product page. No ratings.
- **Content and trust:** no intro, FAQ or guide on the category page. Product page: pincode check, COD/UPI, returns, seller line.

**Amazon.in**
- **URLs:** browse pages are `/{Slug}/b?node=`. Filters are `/s?rh=` (price, rating, brand, age, COD). Products are `/{Slug}/dp/{ASIN}`.
- **Titles:** "{Category} : Buy … Online at Best price in India - Amazon.in".
- **Schema:** no JSON-LD and no microdata on either page.
- **Content and trust:** links by age band and price band. Product page: delivery pincode, Pay on Delivery, 10-day replacement, seller, ratings, a "Toy Safety" section, country of origin, manufacturer.

**Flipkart**
- **URLs:** facets are path segments (`/{value}~{facet}/pr?sid=`). Keyword landing pages are `/q/{keyword}`.
- **Facets and pagination:** a sorted page-2 URL canonicalises to the base category. rel=next/prev, with crawlable page 1–10 links.
- **Schema:** ItemList on the category. Product, Offer, Brand, MerchantReturnPolicy and OfferShippingDetails on the product page. No ratings in the markup.
- **Content and trust:** a price-list table and an editorial article below the grid. "Related / Popular searches" blocks link to `/q/` pages. Product page: pincode check, COD, replacement, seller, Assured badge, ratings, Q&A.

**Myntra**
- **URLs and titles:** flat keyword landing slugs (`/soft-toys`) with hand-written titles. Pagination is `?p=2` with rel=next.
- **Schema:** the only site that emits AggregateRating and Review in the product markup.
- **Content and trust:** a guide below the grid (what to buy, how to wash). Product page: pincode check, Pay on Delivery, returns, ratings, country of origin.

## Summary

| Pattern | Who | Khilona Junction |
|---|---|---|
| Pincode check + COD + returns on the product page | All five | Live |
| Product + Offer markup | Hamleys, Flipkart, Myntra (not Amazon; FirstCry only via JavaScript) | Live, with return policy and shipping |
| Return policy and shipping in the markup | Flipkart only | Live |
| Ratings in the markup | Myntra only | Will appear automatically once real reviews exist (fix #1) |
| ItemList on the category | FirstCry, Hamleys, Flipkart, Myntra | Live (CollectionPage) |
| Guide below the category grid | FirstCry, Flipkart, Myntra | Short intro plus links. **Gap:** no age-wise buying guide or FAQs on category pages |
| Count and "from ₹" in the category description | FirstCry | **Gap.** Could be generated from live data |
| Indexed facet pages | FirstCry, Flipkart | Deliberately not done: with 768 products they would be thin |
| Dedicated age and price-band landing pages | Hamleys | Live (7 age, 3 budget, 2 occasion) |
| BIS shown on the product page | FirstCry, Amazon | Only once certificate numbers are recorded |
| Generic titles | Hamleys | Ours are unique, so we beat them here |
