ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "payment_method" varchar(20) DEFAULT 'online' NOT NULL;
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "reservation_expires_at" timestamp with time zone;
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "guest_id" varchar(255);

ALTER TABLE "addresses" ADD COLUMN IF NOT EXISTS "type" varchar(20) DEFAULT 'home';
ALTER TABLE "addresses" ADD COLUMN IF NOT EXISTS "landmark" varchar(255);
ALTER TABLE "addresses" ADD COLUMN IF NOT EXISTS "email" varchar(255);
