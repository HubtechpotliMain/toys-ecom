# E-E-A-T audit (site level, 2026-10-30)

Skill applied: `superseo:eeat-audit`. Its rule that E-E-A-T must be "demonstrated, not declared" shaped every recommendation here. Pages read live: `/about` (603 words), `/contact` (129), `/faq` (74), five policy pages (481–1,781 words), `/blog` and `/blog/educational-toys-for-kids` (2,381 words), plus product pages and the API data behind them.

## Scorecard

| Signal | Score | Key gap |
|---|---|---|
| Experience | 3/10 | No first-hand product testing, unboxing or sourcing stories anywhere. Product descriptions are friendly but generic ("the box says…"). The blog has no named author or original photos. |
| Expertise | 4/10 | Facts on product pages are mostly accurate and modest (no developmental claims spotted in the sample read). But 158 products lack age guidance, and no safety or compliance data (BIS, manufacturer, importer) is recorded for any product. |
| Authoritativeness | 2/10 | Brand query returns nothing about the store. No `sameAs` profiles, no press, no reviews, no external citations found. |
| Trustworthiness | 5/10 | Real legal entity, GSTIN, address and phone on the contact page and in JSON-LD. Honest pricing and no fake ratings. But policy pages still name TECHPOTLI, the shipping charges are not stated in the policy, "Genuine Product" is an unconditional badge, the support email domain differs from the site's, and there are 0 reviews. |
| **Total** | **14/40** | |

## What is working

- The contact page shows Business (Matosia Infotech), Brand, GSTIN 07EPFPK1839K1ZL and Registered office. That is the strongest trust block on the site.
- The organisation JSON-LD carries `legalName`, address, phone and a customer-service contact. `taxID` is added this session.
- No invented ratings, certifications or awards were found. BIS appears only when a number exists, and none do.

## What is missing, with specific fixes

1. **Policy pages name the old entity** (Privacy, Cancellation). Fix: approved wording naming "Matosia Infotech (brand: Khilona Junction), GSTIN 07EPFPK1839K1ZL, C-52A, LGF, Kalkaji, New Delhi 110019". *Legal text, so owner approval is required.*
2. **No grievance officer details found on the contact page.** The Consumer Protection (E-Commerce) Rules, 2020 expect a grievance officer's name, contact and acknowledgement timelines. The privacy policy mentions "grievance" twice. Check it names a person and that the contact page shows the same.
3. **Product compliance data is empty for every product:** manufacturer, importer, packer and BIS number. 470 products say country of origin "IN", and 467 have no manufacturer or importer. Legal Metrology packaged-commodity declarations and the Toys (Quality Control) Order make this both a trust and a compliance item. Fix: capture these from packaging and supplier invoices. Show the BIS licence number only where it really exists. Verify "IN" is true and not a default.
4. **Blog authorship.** Posts are attributed to the organisation. Fix: a named person who actually selects or tests the toys, a one-paragraph bio stating what they do at Khilona Junction (no invented credentials), and original photos of the products being used.
5. **First-party experience.** Use `superseo:expert-interview` with the owner or buyer: how products are chosen, what gets rejected and why, common customer questions, return reasons. That material is what AI-generated competitor guides cannot copy.
6. **Reviews.** Start post-delivery review requests for verified orders only. Never seed, buy or import reviews.
7. **Support email domain** (`care@khilonaJunction.in` vs `khilonajunction.com`). Confirm it is a monitored mailbox, or unify it.

## Fastest wins (under 30 minutes each, owner-side)

1. Approve the policy wording change (removes the identity contradiction).
2. Set real social profile URLs in `NEXT_PUBLIC_SOCIAL_PROFILES` (`sameAs`).
3. Add the grievance officer block to the contact page (content).

## Structural recommendations

- A sourcing and safety page explaining how products are checked, factually and only for checks you really do.
- A named editorial owner for guides, with an author page.
- A review programme tied to delivered orders.
