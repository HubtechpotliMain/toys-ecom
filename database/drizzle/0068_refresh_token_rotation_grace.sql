-- Refresh-token rotation: distinguish a rotation from a revocation.
--
-- `revoked_at` alone could not tell "this token was consumed by a normal
-- refresh" apart from "this token was killed by logout / password change /
-- reuse defence". Because of that, two browser requests refreshing at the same
-- moment (the ordinary case once the 15-minute access token expires and a page
-- fires several API calls at once) looked identical to a stolen-token replay,
-- and the reuse handler revoked every refresh token and every session for the
-- user — logging them out of all devices.
--
-- `rotated_at` is written only on the rotation path, so refresh() can treat a
-- recently-rotated token as a concurrent replay within a short grace window
-- and still treat anything else as genuine reuse.
ALTER TABLE "refresh_tokens" ADD COLUMN IF NOT EXISTS "rotated_at" timestamptz;

-- Refresh does a hash lookup on every silent refresh; token_hash is already
-- UNIQUE (and therefore indexed), so no extra index is needed here.
