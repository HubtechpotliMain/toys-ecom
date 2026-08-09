# Archived: cinematic train-arrival hero

Archived 2026-08-08 as part of the FirstCry-inspired marketplace redesign.
This was a full-viewport (`100svh`), animated hero — parallax train arrival,
ambient birds, atmospheric haze/dust, heat distortion, a working clock — the
"cinematic hero" the redesign brief explicitly asks to avoid in favor of a
compact, admin-managed banner.

The homepage hero is now driven entirely by the existing banner-slot system
(`position: hero` in `apps/admin/app/(dashboard)/banners`) — no code change
needed to update it, just an admin upload. See `HeroBanner` empty-state
fallback at `apps/web/components/home/HeroBanner.tsx` for what renders when
no hero banner is configured.

These files are otherwise self-contained (no other app code imports from
this directory) and are kept here for reference / possible future reuse,
not deleted.
