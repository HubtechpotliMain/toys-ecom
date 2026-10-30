# Analytics, consent and conversion audit — carried forward, not re-measured

Today: GTM (`GTM-TBS6L6VM`) is referenced in the homepage HTML and PDP HTML (2 hits each). GA4, Google Ads, Meta Pixel and Clarity are loaded **inside the GTM container**, not as separate page scripts, which is why HTML-only scanners (the supplied SEO Site Checkup / SEOptimer reports) report "no Google Analytics / Meta Pixel" while a GTM-aware tool reports them. This explains the disagreement; it is not a missing tag. Do not add another snippet.

Not done today: browser network trace, consent-banner test, dataLayer inspection. Detailed prior findings (2026-10-18): `../seo-audit-2026-10/analytics-audit.md` — consent not enforced before GTM at the time (P0 legal), Meta Pixel as a Custom HTML tag with triggers that can double-fire, no e-commerce dataLayer events, no server-side purchase events. Project notes record a consent bootstrap in branch `feat/shipping-cod-analytics-seo`; whether it is deployed is **unverified**.

Next steps (need approval/tool access): Tag Assistant + Meta Pixel Helper run with consent denied/granted; confirm one `purchase` per confirmed order (use a test order only with approval); delete the Meta Pixel Custom HTML tag from GTM once a consent-aware path exists. No IDs were created and no events were sent.
