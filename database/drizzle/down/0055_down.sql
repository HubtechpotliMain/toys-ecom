DROP TABLE IF EXISTS "banner_items";
--> statement-breakpoint
DROP TABLE IF EXISTS "banner_slots";
--> statement-breakpoint
DELETE FROM "settings" WHERE "key" IN (
  'homepage.trainAnimation.enabled',
  'homepage.trainAnimation.defaultDelayMs'
);
