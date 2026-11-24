# Claude API Usage and Cost

**Updated:** 24 Nov 2026, phase 2.

## 1. Spent so far by this work

| Item | Amount |
|---|---|
| Calls to the website's Claude API | **0** |
| Products given new content | **0** |
| Images given alt text | **0** |
| Cost | **$0.00** |

Nothing was generated, in either phase, for two reasons that have not changed:
1. Every generation route needs an admin sign-in. This session has none and does not enter credentials.
2. Whether the key is set in production cannot be seen from here. The code supports Claude; that is not evidence a key exists.

The audit, code and reports were written by the coding assistant, billed to your Claude subscription and not to the website's API key.

**What the site has spent in total** is in admin → AI Platform → Claude drafts (the budget line), and in `ai_request_logs` where `provider = 'claude'`. I could not read either.

## 2. Controls (in code, tested)

| Control | Detail |
|---|---|
| Ceiling | `AI_CLAUDE_BUDGET_USD`, default $90. Every call and batch first checks recorded spend **plus** the reserved cost of batches still running. Alt-text batches are now included in the reservation |
| Refusal | Over the ceiling, the request is refused with HTTP 402 and a message. The ceiling is never raised by code |
| Unknown model | Refused, so a typo cannot run at an unknown price |
| Bulk work | Message Batches: half price on every token |
| Automatic drafting | Off by default; at most 25 products a day when on; never the same product twice |
| Repeat calls | A product with drafts is not auto-drafted again; an image with a waiting draft or existing alt text is not sent |
| Data sent | Content: the product's stored facts. Alt text: the product name, brand, category and the photos. No customer data, no prices history, no keys |
| Retries | The SDK retries twice on transient errors; a failed call is logged with zero cost |
| Logging | Every call in `ai_request_logs`: model, tokens (cache tokens included), cost, prompt version, product, batch id, and whether a draft was automatic |
| Prompt versions | `content_pack.v1`, `alt_text.v1`, stored on each draft with the model name |

## 3. Unit costs

**These are estimates from stated token assumptions, not measurements.** No call has been made, so no real figure exists yet. Prices are the ones in `claude-pricing.ts` (per million tokens: Opus 5.5 $4 in / $20 out, Sonnet 5.5 $2 / $10, Haiku 5.5 $0.10 / $0.50; batches half).

| Task | Assumption | Estimate |
|---|---|---|
| Product content pack, batch, Opus 5.5 | 2,500 tokens in, 6,000 out | about $0.065 per product |
| Same on Sonnet 5.5 | same | about $0.033 |
| Alt text, batch, Sonnet 5.5 | 1,600 tokens per photo in, 90 out | about $0.002 per photo |
| Alt text, synchronous sample | same, full price | about $0.004 per photo |
| Category or brand copy | Not built | — |
| Article draft | Not built | — |

The image figure is the least certain: token use depends on each photo's pixel size. **The 8-product sample is what turns it into a measurement**, and the admin page shows the actual cost per photo after it runs.

## 4. What the justified runs would cost

| Run | Size | Estimate |
|---|---|---|
| Content evaluation | 20 products, several models | about $5 |
| Content for short descriptions | 221 products | about $14 to $17 |
| Alt-text sample | about 8 products, 35 photos | about $0.15 |
| Alt text for the gallery | about 3,400 photos | about $7 to $10 |
| **All of the above** | | **about $27 to $32 of the $90 ceiling** |
| Automatic drafting | up to 25 products a day, not batched (full price, about $0.13 each on Opus) | at most about $3.25 a day |

Whole-catalogue content regeneration (749 products, about $50) is **not recommended**: product titles and meta descriptions already pass, and regenerating good content adds cost and risk for no gain.

## 5. Estimated monthly cost once running

| Item | Basis | Per month |
|---|---|---|
| New products, automatic drafts | 60 new products at about $0.13 | about $8 |
| Alt text for new photos | 300 photos | about $0.60 |
| Re-drafts requested by staff | 30 products at about $0.13 | about $4 |
| **Total** | | **about $13** |

A guess at volumes, not a forecast. The ceiling still applies.

## 6. Deadline

The $100 promotional credit recorded on 22 Nov **expires on 3 Dec 2026**. The content run and the alt-text run both fit inside it if they start before then.

## 7. Order of work once the key is confirmed

1. Admin → SEO → Dashboard: the Claude line reads "configured".
2. Deploy phase 2 (DEPLOYMENT_CHECKLIST.md).
3. Admin → Image alt text → run the sample. Read every result against its photo. Note the cost per photo.
4. If the sample is good, submit the full batch. Review flagged drafts by hand; bulk-approve the clean ones.
5. Admin → Claude drafts → submit a batch for the short-description products. Review with the fact-check flags.
6. Only then consider `AI_CLAUDE_AUTO_DRAFT=true`.
