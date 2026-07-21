-- Document 016 Phase 16 completion — guest wishlist + CX A/B seed

ALTER TABLE "wishlists" ALTER COLUMN "user_id" DROP NOT NULL;
ALTER TABLE "wishlists" ADD COLUMN IF NOT EXISTS "guest_id" varchar(255);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_wishlists_guest" ON "wishlists" ("guest_id") WHERE "guest_id" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "idx_wishlists_guest" ON "wishlists" ("guest_id");

INSERT INTO "marketing_ab_tests" ("slug", "name", "test_type", "status", "traffic_split")
SELECT 'cx-recommendation-strategy', 'CX Recommendation Strategy', 'recommendation', 'running', 50
WHERE NOT EXISTS (SELECT 1 FROM "marketing_ab_tests" WHERE "slug" = 'cx-recommendation-strategy');

INSERT INTO "marketing_ab_test_variants" ("test_id", "name", "variant_config")
SELECT t.id, 'control_heuristic', '{"preferAi": false, "strategyBoost": "trending"}'::jsonb
FROM "marketing_ab_tests" t
WHERE t.slug = 'cx-recommendation-strategy'
  AND NOT EXISTS (
    SELECT 1 FROM "marketing_ab_test_variants" v
    WHERE v.test_id = t.id AND v.name = 'control_heuristic'
  );

INSERT INTO "marketing_ab_test_variants" ("test_id", "name", "variant_config")
SELECT t.id, 'treatment_ai', '{"preferAi": true, "strategyBoost": "ai_recommendations"}'::jsonb
FROM "marketing_ab_tests" t
WHERE t.slug = 'cx-recommendation-strategy'
  AND NOT EXISTS (
    SELECT 1 FROM "marketing_ab_test_variants" v
    WHERE v.test_id = t.id AND v.name = 'treatment_ai'
  );
