# Questions for you

Facts I could not confirm from the code, the policy pages or the live site. Until you answer, the site and the markup leave them out.

| # | Question | Why it matters | Where it goes once answered |
|---|---|---|---|
| Q-1 | **Delivery time.** How many days does a typical order take (metro / rest of India)? | Product pages, FAQs and Merchant Center shipping can show it. The shipping policy gives no number today, so nothing promises one | Shipping policy page, `shippingDetails.deliveryTime` in Product markup, category FAQs |
| Q-2 | **Return shipping.** Is a return free, or does the customer pay? | Return-policy markup can state `returnFees` only once this is known | `lib/json-ld.ts` (product and organisation return policy) |
| Q-3 | **Instagram, Facebook and X profiles.** Are these yours and active? `instagram.com/khilonajunctiononline`, `facebook.com/khilonajunctionofficial`, `x.com/KhilonaJunction` | They are now in `Organization.sameAs` (saved in admin site chrome). I confirmed YouTube and Pinterest; the other three block automated checks | Remove any that are wrong from admin → Site chrome → Social and set `NEXT_PUBLIC_SOCIAL_PROFILES` |
| Q-4 | **BIS / ISI.** Which products have a BIS licence or certificate number? | No product has `bisNumber` recorded, so nothing claims BIS. Toy safety is a strong trust signal in India | Admin product → Compliance; then a Toy Safety page (DECISIONS.md D-15) |
| Q-5 | **GTINs.** Do your boxes carry barcodes (EAN-13)? Which suppliers provide them? | 0 of 768 products has a GTIN or MPN. Merchant listings rank better with them | Admin product → variant barcode |
| Q-6 | **Real brands for the 382 "Generic" products.** | Brand in markup and the feed | Admin product → Brand |
| Q-7 | **Wrong ages** (stored in months): Friction Turtle "for Toddlers" 216+, Musical Baby Walker 36–96, Panda Ride On (toddler) 36–60, Go Kart (toddler) 36–60, Super Mini Slide (baby) 60–144, UNO 156–216, Shinchan figure 156–216. And 191 products with no age | Age pages, `age_group` in the feed (now left out when the name contradicts the age) | Admin → SEO → Product quality |
| Q-8 | **Rakhi page.** `/pages/rakhi-sale-premium-toys` is titled "Rakhi Toy Sale 2024" and is in the sitemap. Keep (re-date it for 2027), or retire it? | A stale year in a title looks abandoned | Retiring it needs a 301 to a live page; I will not change the URL without your yes |
| Q-9 | **Budget pages ₹1000–1999 and ₹2000+.** Create them? | They were linked from every page and answered 404, so I removed the links | Admin → Discovery → new budget dimensions, then re-add the two links in `lib/navigation.ts` |
| Q-10 | **Robots trade-off** (DECISIONS.md D-4): keep `/search` and `?sort=` disallowed, or allow crawling so Google sees their noindex? | The brief and Google's faceted-navigation guidance disagree | `app/robots.ts` |
| Q-11 | **AI crawlers** (D-5): keep all allowed, or block AI training bots (GPTBot, Google-Extended, Applebot-Extended, ClaudeBot) while keeping AI search? | Your business choice | `app/robots.ts` |
| Q-12 | **"Discover thousands of toys"** in the footer CTA (admin site chrome) — the catalogue has 768 | A claim that is not true | Admin → Site chrome → CTA subtitle |
| Q-13 | **Google Business Profile.** Can customers visit or collect at C-52A Kalkaji during staffed hours? | Only then is a Business Profile allowed | MANUAL-TODO.md |
| Q-14 | **Homepage title.** Approve the wording proposed on 24 Nov (`docs/seo/2026-11-24-mission/HOMEPAGE_SEO_AUDIT.md` H-2)? | The current title has no head term ("toys online India") | `app/(shop)/page.tsx` |
