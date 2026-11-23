# Social Media Strategy

**Date:** 24 Nov 2026

## 1. What exists (verified)

| Item | Evidence |
|---|---|
| Instagram | `https://www.instagram.com/khilonajunctiononline/` (footer link) |
| Facebook | `https://www.facebook.com/khilonajunctionofficial/` (footer link) |
| YouTube | `https://www.youtube.com/@Khilona_Junction/` (footer link) |
| Pinterest | `https://in.pinterest.com/khilonajunction/` (footer link) |
| X | `https://x.com/KhilonaJunction` (footer link) |
| Meta Pixel | Present in the storefront code; loads after consent |
| Publishing integration | **None.** No Instagram Graph, Facebook Pages, YouTube Data, Pinterest or Business Profile API call exists anywhere in the code |
| Product share images | Product pages set Open Graph and Twitter card tags with the product image |

**Not checked:** the profiles themselves (follower counts, post history, bio text, link in bio). Those pages were not opened. Nothing was posted, and nothing can be posted from this system.

**No publishing was done and none is possible without new integrations and your authorisation.** Everything below is a plan plus ready-to-adapt drafts. No engagement automation (likes, follows, comments) is proposed anywhere.

## 2. One quick technical win

Set this build variable on the `khilona-web` Worker so the site's structured data names your profiles (`sameAs`):

```
NEXT_PUBLIC_SOCIAL_PROFILES=https://www.instagram.com/khilonajunctiononline/,https://www.facebook.com/khilonajunctionofficial/,https://www.youtube.com/@Khilona_Junction/,https://in.pinterest.com/khilonajunction/,https://x.com/KhilonaJunction
```

The code already reads it. It must be a **build** variable.

## 3. What each platform is for

| Platform | Role | Format that fits | Link behaviour |
|---|---|---|---|
| Instagram | Discovery through short video; trust through real unboxing | Reels (15 to 30 s), carousels, stories | Link in bio and product tags (needs Instagram Shopping, which needs the Merchant/Meta catalogue) |
| YouTube | Search-driven demos that stay findable for years | Shorts for reach; 1 to 3 minute demos for search | Description links to the product page |
| Pinterest | Gift planning; long shelf life | Vertical product and gift-guide pins | Every pin links to a product or guide |
| Facebook | Offers, festival campaigns, customer service | Photo posts, short video, offers | Links perform normally |
| Google Business Profile | Only if customers can visit | — | See GOOGLE_SEARCH_CONSOLE_REPORT.md |

Do not post the same asset with the same caption everywhere. Shoot once, cut and write per platform.

## 4. Content pillars

1. **Toy in action.** The product working, in real hands, in real light. No stock footage.
2. **Gift help.** "Under ₹500 for a 5-year-old": three real products.
3. **What is in the box.** Honest unboxing, including size against a hand.
4. **Seasonal.** Festivals and school holidays.
5. **Behind the store.** Packing an order, a day's dispatch. Builds trust for a store with no reviews yet.

Never state an age, material or safety claim on social that is not on the product's record.

## 5. Templates by platform

Bracketed fields are filled from the real product record. If a field is empty in the catalogue, leave the line out.

### Instagram Reel (product demo)

- **Hook (first 2 seconds, on screen):** "[What it does], and it's ₹[price]."
- **Script:** 0 to 2 s the toy doing its main thing → 2 to 8 s close-ups of two features that are visible → 8 to 14 s what is in the box, next to a hand for scale → 14 to 18 s price on screen and "link in bio".
- **Caption:** "[Product name]. [One sentence on what it does, from the description.] ₹[price] · [age range if recorded] · Cash on delivery available. Link in bio."
- **Hashtags (5 to 8, specific first):** one product-type tag, one category tag, one audience tag, `#khilonajunction`. Example for an RC car: `#remotecontrolcar #rccar #toysforkids #kidstoysindia #giftsforkids #khilonajunction`.
- **Story follow-up:** poll sticker ("Which colour?") with the two real variants.
- **Carousel alternative:** slide 1 product hero; 2 to 4 one feature each; 5 what is in the box; 6 price and how to order.

### YouTube Short and demo

- **Short title:** "[Product name] in 20 seconds #shorts"
- **Demo title (search-led):** "[Product name]: Unboxing and Demo | [Category]"
- **Description:** two sentences on what it is and does → what is in the box → "Buy: [product URL]" → chapters for videos over a minute.
- **Tags:** product name, product type, category, "toy unboxing", "toy review india".
- **Thumbnail:** the toy large on a plain background, three words at most, no fake price slashes.
- **Demo outline:** box front and back → contents laid out → switching on, batteries shown if needed → the main play feature → size next to a common object → price and link.

### Pinterest

- **Pin title:** "[Product type] for kids: [Product name]"
- **Description:** "[What it is] for children [age range if recorded]. [One visible feature.] ₹[price], delivery across India."
- **Boards:** Gifts for 1 to 3 years · Gifts for 3 to 5 years · Gifts for 5 to 8 years · Remote control toys · Diecast cars · Soft toys · Musical toys · Return gift ideas · Diwali gifts for kids · Christmas gifts for kids.
- **Image:** vertical 2:3, product on a clean background or in use. One gift-guide pin per blog guide, linking to the guide.

### Facebook

- **Product launch:** "New in: [Product name]. [One sentence.] ₹[price]. [Product URL]"
- **Demo post:** native video (same footage as the Reel), first line states what the toy does.
- **Festival campaign:** one post announcing the guide, one per budget band during the week, one "last day to order for delivery by [date]" only if the date is true.
- **Educational:** "How to read the age label on a toy box", linking to the guide when it exists.

## 6. Twelve-week calendar

Three Instagram posts, two Shorts, five pins and two Facebook posts a week is a realistic load for a small team. Scale down before quality drops.

| Week of | Theme | Instagram | YouTube | Pinterest | Facebook |
|---|---|---|---|---|---|
| 24 Nov | Christmas gifting | Reel: 3 gifts under ₹500; carousel: by age | Short: one RC car demo | Christmas gifts board, 5 pins | Guide announcement |
| 1 Dec | Return gifts | Reel: return gift packs; story poll | Short: what ₹300 buys | Return gift board | Bulk order post (only if you take bulk orders) |
| 8 Dec | Winter holidays indoors | Reel: craft kit in use | Demo: jewellery kit | Arts and crafts board | Indoor play post |
| 15 Dec | Diecast | Carousel: scale comparison in hand | Demo: 1:24 model walk-round | Diecast board | Guide link |
| 22 Dec | Remote control | Reel: stunt car | Short: charging and range, as on the box | RC board | Christmas last-order post, if true |
| 29 Dec | New Year | Reel: 5 most-ordered toys of the month (from real order data) | Short compilation | Year-end gift pins | Thank-you post |
| 5 Jan | Age 3 | Carousel: gifts for a 3-year-old | Short: pretend play set | Age 3 to 5 board | Guide link |
| 12 Jan | Outdoor, Sankranti | Reel: outdoor toy in a park | Short | Outdoor board | Festival post |
| 19 Jan | Age 5 | Carousel | Demo: educational kit | Age 5 to 8 board | Guide link |
| 26 Jan | Musical | Reel: keyboard demo with sound | Demo: keyboard features | Musical board | Republic Day post |
| 2 Feb | Action figures | Reel: unboxing | Short | Collectibles board | Guide link |
| 9 Feb | Holi | Reel: outdoor play | Short | Holi gifts pins | Festival campaign |

## 7. Measurement

- Tag every link: `?utm_source=instagram&utm_medium=social&utm_campaign=<theme>` (and the equivalents). These parameters are already ignored by the category cache, so tagged links stay fast.
- Weekly: sessions and orders by `utm_source` in GA4, remembering GA4 undercounts visitors who decline cookies.
- Per post: saves and shares matter more than likes for reach on Instagram and Pinterest.

## 8. If you want publishing from the admin panel later

| Platform | What is required from you |
|---|---|
| Instagram and Facebook | A Meta Business account, the Instagram account converted to Business and linked to the Facebook Page, a Meta app with `instagram_content_publish` and `pages_manage_posts` approved through App Review |
| YouTube | A Google Cloud project with YouTube Data API v3 and OAuth consent for the channel owner |
| Pinterest | A Pinterest Business account and an app with `pins:write` and `boards:read` |

Each is an OAuth connection made by the account owner. Until then the workflow is: drafts generated in admin, a person posts them. That is also the safer workflow for a brand account.
