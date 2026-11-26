# Manual to-do (things code cannot do)

## 0. Review and deploy this branch

1. Read `seo/CHANGES.md`, then the 20 drafts in `seo/samples/product-description-drafts.csv`.
2. Tell me to push `seo/full-overhaul` and merge it to `main` (both remotes), or merge it yourself. Cloudflare Workers Builds deploys the storefront. No API or database change, so Railway does not need a redeploy.
3. After deploy, run the checks in CHANGES.md "How to verify".

## 1. Admin edits (5 minutes each)

- **Footer brands:** admin → Site chrome → Brands. Replace LEGO, Hot Wheels, Funskool, Mattel, Hasbro, Barbie, Fisher-Price, Skillmatics with brands you sell, each linking to its brand page (`/brands/khilona-junction`, `/brands/ekta`, `/brands/manku`, `/brands/centy`, `/brands/tns`, `/brands/alia`). The live footer uses the saved value, not the code default.
- **Footer CTA:** "Discover thousands of toys" → for example "Discover 750+ toys loved by kids across India".
- **Wrong ages:** the 7 products in QUESTIONS.md Q-7, then the 191 without an age (admin → SEO → Product quality).
- **Budget pages:** create ₹1000–1999 and ₹2000+ in admin → Discovery if you want them (QUESTIONS.md Q-9).

## 2. Google Search Console (30 minutes, highest value)

1. search.google.com/search-console → Add property → **Domain** → `khilonajunction.com`.
2. Add the TXT record it shows in Cloudflare DNS (DNS only). Verify.
3. Sitemaps → submit `https://www.khilonajunction.com/sitemap.xml`.
4. URL inspection → "Request indexing" for: the homepage, `/categories/remote-control-rc`, `/categories/diecast`, `/categories/plush-soft-toys`, `/explore/age/3-5-years`, `/explore/occasion/birthday-gifts`.
5. Settings → Users → add a service account later if you want the weekly admin report (`docs/seo/GOOGLE_INTEGRATION_SETUP.md`).

## 3. Bing Webmaster Tools + IndexNow (15 minutes)

1. bing.com/webmasters → Import from Google Search Console (fastest), or verify with a DNS record.
2. Submit the sitemap.
3. IndexNow: Bing → IndexNow → copy the key. IndexNow pings are not wired in code yet; ask me to add them (key file at `/{key}.txt` plus a ping on product publish).

## 4. Google Merchant Center (45 minutes)

1. merchants.google.com → add the business, verify and claim `www.khilonajunction.com`.
2. Products → Feeds → add a scheduled fetch of `https://www.khilonajunction.com/feed/google-merchant.xml`, daily, country India, language English, currency INR.
3. Shipping: India, free from ₹300, ₹49 below (the feed now also sends this per item). Add a delivery time only once you know it (Q-1).
4. Returns: 7 days from delivery, unused, original packaging. Return cost: your answer to Q-2.
5. Enable "free listings". Check Diagnostics after 2–3 days; the main warning will be missing GTINs.

## 5. Google Business Profile — only if eligible

Only if customers can visit or collect at C-52A Kalkaji during staffed hours (Q-13). An online-only business at a home or office address is not eligible. If eligible: business.google.com → category "Toy store" → same name, address and phone (+91 99114 75599) as the website footer.

## 6. GA4

If not already done through GTM (GTM-TBS6L6VM): create a GA4 property, add the GA4 tag in GTM (fires after consent), mark `purchase` as a key event, link GA4 to Search Console and Merchant Center.

## 7. Reviews from verified buyers

The review-request email job is built on branch `claude/seo-nov26` (off by default). After you approve that branch: set `REVIEW_REQUESTS_ENABLED=true` on the Railway worker and API. No incentives for reviews; reply to every review, good or bad. Rating markup appears on product pages automatically once a product has approved reviews.

## 8. Backlinks (ongoing, 2 hours a week)

- Indian parenting blogs and mom-blogger communities: send a product for an honest review; any paid placement must carry `rel="sponsored"`.
- YouTube toy unboxing channels (India): same.
- Local Delhi press: a story with substance (for example the deity soft-toy range before a festival).
- Brands you stock (Centy, Ekta): ask to be listed as a retailer.
- Directories that list real shops (JustDial; IndiaMART only if accurate).
- Never: paid links, link exchanges, PBNs.

## 9. Social profiles

Use the same name, logo, description and website link on Instagram, Facebook, YouTube, Pinterest and X. Confirm the three I could not check (Q-3).

## 10. Performance check after deploy (optional)

Mobile Lighthouse, without sending product views to production:

```powershell
$env:CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"; npx lighthouse https://www.khilonajunction.com/categories/remote-control-rc --form-factor=mobile --output=json --output-path=lh-category.json --chrome-flags="--headless=new" --blocked-url-patterns="*/view" --blocked-url-patterns="*/consent*"
```

Never run `pnpm test:lighthouse` (it uploads reports to public storage).
