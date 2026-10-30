# Shipping operations guide

## Shipping an order (Orders → order → **Shipping**)

1. **Package.** Weigh and measure the packed box. The form is pre-filled from packing/catalogue data but that is only a suggestion.
   Pick kg/g and cm/in with the toggles (typed values convert, the size does not change). Use a *Box preset* to fill sizes.
   Check the "How each courier will weigh this" box — it shows actual vs volumetric weight and what will be billed.
   If a yellow warning appears (e.g. "30 kg is very heavy — did you type grams?") re-check the scale, tick the box, save.
2. **Compare shipping rates.** Every enabled courier is asked in parallel; one failing does not block the others (Retry on its chip).
   Sort by Cheapest / Fastest / Courier. Open "Price and weight breakdown" to see why a weight is billed.
   Quotes from Amazon expire in 10 minutes (countdown shown).
3. **Select → confirm.** The dialog restates courier, price, parcel, billed weight and COD amount. Choose label size (A4 / 4×6 thermal / default). Tick the confirmation. Book.
4. **Label.** Preview, Print, Download. It is the courier's original — never edited. Reprinting never rebooks.
   Shipping → Shipments: tick several shipments → **Print labels** merges their PDFs/PNGs into one file (ZPL is skipped and reported).
5. **Tracking.** Updates automatically; "Update now" forces a check.

## Fixing a wrong entry

- **Before booking:** Correct package → enter reason → save. Old rates become invalid; fetch again.
- **After an Amazon booking:** Cancel booking (reason required) → correct package → compare → book again. Throw away the old label.
- **After a Shiprocket booking:** cancel in the Shiprocket dashboard; the order releases automatically; then correct and re-book.
- Every edit is in the order timeline with who/when/why/before/after.

## "Booking outcome unknown"

Amazon did not answer (timeout/5xx). **Do not book again.** Look for a shipment for the order in Amazon's portal:
found → *Attach* (enter shipment id + tracking number); not found → *No shipment exists*. Either needs a written note.

## Money

- *Quoted* = price when you chose. *Confirmed* = courier's figure at booking. *Invoiced* = what you record from the courier's invoice
  (Shipping → Reconciliation). Differences beyond max(₹1, 2%) and weight mismatches ≥ one slab are flagged.
- "Estimated savings" on Analytics are quote comparisons, **not** realised savings.

## Providers page

Status, last error, Test connection (use a probe PIN to prove the Shipping API role), On/Off switch (refused until verified),
volumetric divisor / slab, and box presets. Credentials are never shown; only which variables are missing.

## When things go wrong

| Symptom | Cause / action |
|---|---|
| "Missing environment variables" | Add Amazon variables on the API service |
| "Not verified" | Run Test connection with a probe PIN |
| Quote expired / package changed | Fetch rates again |
| Both couriers failed | Order unchanged; retry. Check Providers page for the last error |
| Label won't load | Retry — it re-downloads from the courier; no new booking |
| Order already has an active booking | Cancel it first (Amazon) or use the existing one |
