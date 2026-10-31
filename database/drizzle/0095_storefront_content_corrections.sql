-- Storefront content and data corrections from the October 2026 audit.
--
-- Every correction is guarded by the exact text or row it fixes: re-running
-- the file changes nothing, and a row an admin has already edited (so it no
-- longer contains the old text) is left alone. Nothing here touches invoices,
-- credit notes, orders, prices, tax settings, or the company_* / gstin settings
-- that migration 0094's snapshot backfill reads.
--
-- Each correction runs in its own block that logs a WARNING instead of raising:
-- the API runs migrations on boot, so a content fix must never be able to stop
-- it starting (this database has had schema drift before).

-- 1. Two policies still named the retired seller entity, contradicting the
--    contact page, footer, structured data and new invoices
--    (packages/types/src/business-identity.ts).
DO $$
BEGIN
  UPDATE policies
  SET content = REPLACE(content, 'Techpotli Ecom Private Limited', 'Matosia Infotech'),
      version = version + 1,
      updated_at = NOW()
  WHERE slug = 'privacy-policy'
    AND deleted_at IS NULL
    AND content LIKE '%Techpotli Ecom Private Limited%';

  UPDATE policies
  SET content = REPLACE(content, 'TECHPOTLI E-COMMERCE PVT. LTD.', 'Matosia Infotech'),
      version = version + 1,
      updated_at = NOW()
  WHERE slug = 'cancellation-policy'
    AND deleted_at IS NULL
    AND content LIKE '%TECHPOTLI E-COMMERCE PVT. LTD.%';
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0095 policy entity name skipped: %', SQLERRM;
END $$;
--> statement-breakpoint

-- 2. The Shipping Policy said charges "may vary" and appear at checkout. The
--    checkout applies fixed rules (apps/api/src/modules/cart/shipping-rule.ts):
--    Rs 49 below a Rs 300 subtotal, free from Rs 300, Rs 10 COD handling fee,
--    no COD fee on prepaid orders. State them before checkout.
DO $$
BEGIN
  UPDATE policies
  SET content = REPLACE(
        content,
        '<h3>Shipping Charges</h3><p></p><p>Shipping charges, where applicable, will generally be displayed during the order or checkout process before payment is completed.</p><p></p><p>Shipping charges may vary depending on the product, package size, order value, delivery location, shipping method, promotions or other applicable factors.</p><p></p>',
        '<h3>Shipping Charges</h3><p></p><p>Orders with a merchandise subtotal below ₹300 have a delivery charge of ₹49. Orders of ₹300 or more are delivered free.</p><p>Cash on Delivery orders carry a handling fee of ₹10, which is not charged on prepaid orders.</p><p>All charges are shown in your cart and at checkout before you pay.</p><p></p>'
      ),
      version = version + 1,
      updated_at = NOW()
  WHERE slug = 'shipping-policy'
    AND deleted_at IS NULL
    AND content LIKE '%Shipping charges may vary depending on the product, package size%';
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0095 shipping charges skipped: %', SQLERRM;
END $$;
--> statement-breakpoint

-- 3. The Return & Refund Policy shipped with an unfilled template placeholder:
--    "send a WhatsApp message to [Insert Contact Number]". Use the published
--    support line (settings.support_phone) and hours.
DO $$
BEGIN
  UPDATE policies
  SET content = REPLACE(
        content,
        'or send a WhatsApp message to <strong>[Insert Contact Number]</strong>',
        'or call <strong>+91 94303 96688</strong> (Mon–Sat, 10:00–19:00 IST)'
      ),
      version = version + 1,
      updated_at = NOW()
  WHERE slug = 'refund-policy'
    AND deleted_at IS NULL
    AND content LIKE '%or send a WhatsApp message to <strong>[Insert Contact Number]</strong>%';
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0095 refund placeholder skipped: %', SQLERRM;
END $$;
--> statement-breakpoint

-- 4. Support email. khilonajunction.in has no MX record, so mail to
--    care@khilonaJunction.in (shown on the site and printed on invoices) cannot
--    be delivered. khilonajunction.com has Hostinger MX and SPF, and the live
--    footer (CMS site chrome) already shows care@khilonajunction.com: same
--    mailbox, correct domain. store_email held a placeholder on a domain
--    that does not exist.
DO $$
BEGIN
  UPDATE settings
  SET value = 'care@khilonajunction.com'
  WHERE key = 'support_email'
    AND lower(value) = 'care@khilonajunction.in';

  UPDATE settings
  SET value = 'care@khilonajunction.com'
  WHERE key = 'store_email'
    AND lower(value) = 'support@toyecom.com';
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0095 support email skipped: %', SQLERRM;
END $$;
--> statement-breakpoint

-- 5. Brand slugs with leading or trailing whitespace. The "Khilona Junction"
--    brand (292 products) was saved as "khilona-junction ", so
--    /brands/khilona-junction 404s and the brand is missing from the sitemap.
--    Trim, skipping any brand whose trimmed slug would collide with another
--    live brand, and keep the old path as a 301.
DO $$
BEGIN
  CREATE TEMP TABLE kj_0095_brand_slugs ON COMMIT DROP AS
  SELECT b.id, b.slug AS old_slug, btrim(b.slug) AS new_slug
  FROM brands b
  WHERE b.deleted_at IS NULL
    AND b.slug <> btrim(b.slug)
    AND NOT EXISTS (
      SELECT 1 FROM brands o
      WHERE o.id <> b.id AND o.deleted_at IS NULL AND o.slug = btrim(b.slug)
    );

  UPDATE brands b
  SET slug = t.new_slug, updated_at = NOW()
  FROM kj_0095_brand_slugs t
  WHERE b.id = t.id;

  BEGIN
    INSERT INTO redirects (from_path, to_path, status_code, is_active, notes)
    SELECT '/brands/' || t.old_slug, '/brands/' || t.new_slug, 301, true,
           'Migration 0095: whitespace trimmed from brand slug'
    FROM kj_0095_brand_slugs t
    ON CONFLICT (from_path) DO NOTHING;

    INSERT INTO slug_history (entity_type, entity_id, slug, redirected_to)
    SELECT 'brand', t.id, t.old_slug, '/brands/' || t.new_slug
    FROM kj_0095_brand_slugs t;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '0095 brand slug redirect not recorded: %', SQLERRM;
  END;

  DROP TABLE IF EXISTS kj_0095_brand_slugs;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0095 brand slug trim skipped: %', SQLERRM;
END $$;
--> statement-breakpoint

-- 6. A category named "Barbie Dolls" holds unbranded fashion dolls (brands
--    "Generic" and "Khilona Junction"). Barbie is a Mattel trademark; using it
--    for other dolls is a trademark and accuracy problem. Rename it and its copy
--    to describe what is actually sold, and keep the old URL as a 301.
DO $$
DECLARE
  cat_id uuid;
BEGIN
  SELECT id INTO cat_id FROM categories WHERE slug = 'barbie-dolls' AND deleted_at IS NULL;
  IF cat_id IS NULL OR EXISTS (SELECT 1 FROM categories WHERE slug = 'fashion-dolls' AND deleted_at IS NULL) THEN
    RETURN;
  END IF;

  UPDATE categories
  SET name = 'Fashion Dolls',
      slug = 'fashion-dolls',
      description = 'Fashion dolls with gowns, handbags and accessories for dress-up, pretend play and storytelling. Choose from different outfits and styles, including gift-ready dolls for birthdays.',
      meta_title = 'Fashion Dolls for Girls | Dolls with Gowns & Play Sets',
      meta_description = 'Shop fashion dolls with gowns, handbags and accessories for dress-up and pretend play. Gift-ready dolls, delivered across India.',
      updated_at = NOW()
  WHERE id = cat_id;

  BEGIN
    INSERT INTO redirects (from_path, to_path, status_code, is_active, notes)
    VALUES ('/categories/barbie-dolls', '/categories/fashion-dolls', 301, true,
            'Migration 0095: category renamed from the Barbie trademark')
    ON CONFLICT (from_path) DO NOTHING;

    INSERT INTO slug_history (entity_type, entity_id, slug, redirected_to)
    VALUES ('category', cat_id, 'barbie-dolls', '/categories/fashion-dolls');
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '0095 category redirect not recorded: %', SQLERRM;
  END;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0095 category rename skipped: %', SQLERRM;
END $$;
--> statement-breakpoint

-- 7. FAQs. The seed inserted its two FAQs without a guard, so production held
--    each question four times, and one answer said "Free shipping on orders
--    above ₹999" while checkout gives free delivery from ₹300. Retire exactly
--    those seed rows (any FAQ an admin wrote is untouched) and add answers
--    taken from the live Shipping, Return & Refund and Cancellation policies
--    and the checkout rules. Each is inserted only if that question is absent.
DO $$
BEGIN
  UPDATE faqs
  SET deleted_at = NOW(), is_active = false, updated_at = NOW()
  WHERE deleted_at IS NULL
    AND (
      (question = 'Do you offer free shipping?' AND answer = 'Free shipping on orders above ₹999.')
      OR (question = 'What is your return policy?' AND answer = 'Returns accepted within 7 days of delivery for unused items.')
    );

  INSERT INTO faqs (question, answer, category, sort_order, is_active)
  SELECT v.question, v.answer, v.category, v.sort_order, true
  FROM (VALUES
    ('How much does delivery cost?',
     'Delivery is free on orders of ₹300 or more. Orders with a merchandise subtotal below ₹300 have a delivery charge of ₹49. The charge is shown in your cart and at checkout before you pay.',
     'Delivery & charges', 10),
    ('Is there an extra charge for Cash on Delivery?',
     'Yes. Cash on Delivery orders carry a handling fee of ₹10. Prepaid orders paid by UPI, card, net banking or wallet have no COD fee.',
     'Delivery & charges', 20),
    ('Do you deliver to my pincode?',
     'We deliver to serviceable pincodes across India. Enter your pincode on any product page to check delivery to your address before you order.',
     'Delivery & charges', 30),
    ('How long will delivery take?',
     'The product page and checkout show an estimated delivery date for your pincode. It depends on your location, the courier and the time of year, so treat it as an estimate rather than a guaranteed date.',
     'Delivery & charges', 40),
    ('How can I track my order?',
     'Use the Track Order page with your order details, or open the order in your account. Tracking updates come from the courier and can take a few hours to appear after dispatch.',
     'Delivery & charges', 50),
    ('Which payment methods can I use?',
     'You can pay online by UPI, debit or credit card, net banking or wallet, or choose Cash on Delivery, which carries a ₹10 handling fee.',
     'Orders & payments', 60),
    ('Can I cancel my order?',
     'Contact customer care as soon as possible with your order number. An order that has not entered processing can usually be cancelled. Once it is packed or dispatched, cancellation may not be possible, and you can use the return process after delivery instead. A cancellation is final only when we confirm it.',
     'Orders & payments', 70),
    ('Will I get a GST invoice?',
     'Yes. A tax invoice is issued when your order is confirmed, and you can download it from the order page in your account. Orders are sold by Matosia Infotech (Khilona Junction), GSTIN 07EPFPK1839K1ZL.',
     'Orders & payments', 80),
    ('What is your return policy?',
     'Raise a return within 7 days of delivery. The toy must be unused and unwashed, in its original packaging with all tags, accessories and manuals. If an item arrives damaged or is not what you ordered, tell us within 48 hours of delivery with photos or an unboxing video.',
     'Returns & refunds', 90),
    ('Which items cannot be returned?',
     'Opened teethers, rattles, pacifiers and infant feeding accessories; opened craft kits, slime, playdough, paints and consumable stationery; assembled furniture, battery-operated ride-ons that have been used outdoors, and toys showing wear; and items marked Final Sale or bought in a clearance event.',
     'Returns & refunds', 100),
    ('When will I get my refund?',
     'We check returned items within 2 to 3 business days of receiving them. Approved refunds on prepaid orders go back to your original payment method within 5 to 7 business days. For Cash on Delivery orders, we transfer the refund to your bank account by NEFT or UPI once you share your account details.',
     'Returns & refunds', 110),
    ('How do I choose a toy for my child''s age?',
     'Check the age range on the product page and on the box, or browse the Shop by Age section. Follow the age grading: toys with small parts are marked as unsuitable for children under 3 because they are a choking hazard.',
     'Choosing toys', 120),
    ('How do I contact customer care?',
     'Email care@khilonajunction.com or call +91 94303 96688, Monday to Saturday, 10:00 to 19:00 IST. Keep your order number handy.',
     'Help', 130)
  ) AS v(question, answer, category, sort_order)
  WHERE NOT EXISTS (
    SELECT 1 FROM faqs f WHERE f.question = v.question AND f.deleted_at IS NULL
  );
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0095 FAQs skipped: %', SQLERRM;
END $$;
