ALTER TABLE "customer_preferences" ADD COLUMN IF NOT EXISTS "marketing_email" boolean DEFAULT false NOT NULL;
