# Semantic gap analysis (category level, 2026-10-30)

`superseo:semantic-gap-analysis` is designed for a page that already ranks but sits outside the top 3. There is no Search Console data, and the brand query returns nothing, so no KJ page is known to rank. The full skill was therefore not run. This is a lighter, entity-level comparison of what the SERP leaders say about each product type versus what KJ's pages and product data hold. It uses the skill's entity/attribute/value (EAV) framing.

| Product type (KJ page) | Entities and attributes competitors state | What KJ data holds | Gap to close (only with verified data) |
|---|---|---|---|
| RC cars (`/categories/remote-control-rc`, 68) | frequency (2.4 GHz), battery (rechargeable, Type-C, AA), run time, range, scale, speed or turbo mode, terrain (off-road, anti-skid), age (5+), BIS mark, spare battery | Specifications rows are generic (brand, category, age, power source, price). Power source exists only where written in the description. | Add structured attributes: frequency, battery type, charging port, run time, range, scale. Expose battery type as a filter. One RC buying-guide section on the hub. |
| Diecast (`/categories/diecast`, 34) | scale (1:24, 1:32, 1:64), length in cm, material (alloy, plastic parts), opening doors, pull-back, light and sound, licensed marque | Scale lives in subcategories and titles. No length in cm. Licence status unknown. | A scale-to-size table on the hub; per product: length, opening parts, pull-back, light and sound. Verify licensing before naming marques. |
| Musical toys (`/categories/musical-toy`, 43) | instrument type, volume or decibel advice, battery, keys or notes, age | Instrument type via subcategory; battery sometimes stated | A volume-control yes/no attribute; buying advice that covers loudness without inventing decibel figures |
| Plush (`/categories/plush-soft-toys`, 45) | size (cm/inch), fabric, washable, stitched eyes (infant safety), age | Size sometimes appears in variant names (18 cm / 30 cm) | Structured size and care instructions; an infant-safety note only where the product really has stitched features |
| Educational / STEM (30 + 8) | skills practised (counting, fine-motor), piece count, age, safety | Mostly description prose | Piece count; the activity in plain words. No developmental-benefit claims without a source. |
| Gifts by budget (`/explore/budget/*`) | price band, age, occasion (birthday, return gift, Diwali), bulk-buy suitability | price band only | Short editorial picks linked to SKUs; bulk or return-gift suitability (pack sizes) |

## Predicates competitors use that KJ copy lacks

Charge, pair (remote), drift, flip, steer (RC); pull back, open, display (diecast); squeeze, wash, cuddle (plush); stack, sort, count (learning). Using these verbs naturally in category intros tells readers and parsers what the product does.

## Briefs to execute first (`superseo:content-brief` structure)

1. **Return gifts under ₹200 / ₹300: picks from our catalogue.** Intent: commercial investigation. Format: priced list of in-stock SKUs grouped by age, with pack sizes and the free-delivery-at-₹300 note. Links to `/explore/occasion/return-gifts` and `/explore/budget/under-299`. Information gain: real prices, real pack contents, delivery maths for bulk orders.
2. **How to choose a remote control car for a 5–8 year old.** Intent: commercial investigation. Sections: battery types, 2.4 GHz vs IR, run time vs charge time, indoor vs off-road, spare parts, a scale guide, what to check on the box (age mark, BIS where present). Links to RC subcategories. Information gain: specs pulled from KJ's own RC range, with photos taken in-house.
