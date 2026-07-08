-- imghash.hash(buffer, 16) returns 64 hex chars; column was incorrectly sized at 32
ALTER TABLE "media_assets" ALTER COLUMN "phash" TYPE varchar(64);
-- blur placeholder is a short data-URI/base64 preview; widen for safety
ALTER TABLE "media_assets" ALTER COLUMN "blur_hash" TYPE varchar(255);
