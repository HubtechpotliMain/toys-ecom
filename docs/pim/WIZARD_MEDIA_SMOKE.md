# Wizard + MediaResolver smoke checklist

Use after deploying MediaResolver + WizardSaveManager + AI jobs.

## Media

- [ ] **Wizard upload (PIM-only):** Product with images only in `product_media` shows thumbnail on New Arrivals / PLP / search; PDP gallery matches.
- [ ] **Existing product:** Previously working cards still show images.
- [ ] **Legacy-only:** Product with only `product_images` still resolves a thumbnail.
- [ ] **Mixed:** Prefer PIM thumbnail/primary over legacy.

## Save

- [ ] Save Draft on Attributes / Specs / Content / Compliance / Gifting → indicator returns to **Saved** without hard refresh.
- [ ] Type quickly then idle 25s → autosave fires once after idle (not mid-keystroke).
- [ ] Two rapid Save Draft clicks → latest wins; no stale “Saved” from older request.
- [ ] Autosave + manual Save overlap → UI ends in Saved for the latest success.

## AI

- [ ] Generate All Content → job created; poll with backoff; busy clears on done; content visible after invalidate.
- [ ] Failure path shows actionable error + Retry.
- [ ] **Cancel** stops client poll and cancels job.
- [ ] Close tab mid-job → reopen product → resume poll / see completed result.

## Variants

- [ ] Persist success + reload fail → Saved + “Couldn't refresh preview. Retry” (not treated as save failure).
- [ ] Persist fail → error + Retry.
- [ ] Duplicate save / network timeout → requestId guard; no stuck Saving…
