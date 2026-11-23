# AI Cost Estimate

**Date:** 22 Nov 2026

**Catalogue size:** 749 product URLs in the live sitemap. All figures below are calculated for **750 products**.

**Budget:** $100 of Anthropic promotional API credit, **expiring 3 Dec 2026, which is 11 days from this audit.**

**Note on the Claude Max subscription:** it covers claude.ai and Claude Code use. It does **not** pay for API calls. API usage is billed separately against the credits.

**These are estimates, not measurements.** Token counts are assumptions, stated below. The real cost will be known after the 20-product evaluation (CLAUDE_API_ARCHITECTURE §4). Expect ±30%.

---

## 1. Prices used

Prices are Anthropic first-party API rates, in USD per million tokens, cached 3 Nov 2026.

| Model | Input | Output | Cache read | Batch API |
|---|---|---|---|---|
| Claude Opus 5.5 | 4.00 | 20.00 | 0.20 | 50% of every token |
| Claude Sonnet 5.5 | 2.00 | 10.00 | 0.10 | 50% |
| Claude Haiku 5.5 | 0.10 | 0.50 | — | 50% |
| Claude Fable 5.2 (for comparison) | 8.00 | 40.00 | 0.20 | 50% |

- Cache writes cost 1.25× the input price on the 5-minute cache.
- Images cost roughly one token per 28×28 pixel patch. A 1280×720 image is about 1,200 tokens.
- For comparison, current production prices from `apps/api/src/modules/ai/cost/token-pricing.ts`:
  - `gpt-4o-mini`: $0.15 in / $0.60 out
  - `gemini-3.5-flash`: $0.08 in / $0.30 out

## 2. Token assumptions per product

| Call | Input tokens | Output tokens | Notes |
|---|---|---|---|
| Content pack (SEO title, meta, short + long description, selling points, FAQs, `missing_facts`) | 2,500 cached system prompt + 1,500 product facts | 3,000 visible + ~3,000 thinking at effort `high` | **Output is about 90% of the cost.** |
| Image analysis + alt text (all images in one call) | 5 images × ~1,200 + 500 prompt = 6,500 | 500 visible + ~1,000 thinking | Images sent as the 1280px variant, not the original |
| Fact-check judge | 1,500 facts + 3,000 draft + 1,000 rubric = 5,500 | ~1,000 | Runs on a *different* model from the writer |
| Missing-info report, duplicate detection, SEO monitoring | — | — | **Deterministic code, $0** |

## 3. Cost per product

| Step | Standard rate | Batch API |
|---|---|---|
| Content pack, **Opus 5.5** | $0.127 | $0.068 |
| Content pack, Sonnet 5.5 | $0.063 | $0.034 |
| Images + alt text, Opus 5.5 | $0.056 | $0.028 |
| Images + alt text, **Sonnet 5.5** | $0.028 | $0.014 |
| Judge, **Sonnet 5.5** (when Opus wrote) | $0.021 | $0.011 |
| Judge, Haiku 5.5 (when Sonnet wrote) | $0.001 | $0.0005 |

## 4. Cost per 100 products and for the whole catalogue

| Scenario | Per product (batch) | Per 100 (batch) | **750 products (batch)** | 750 at standard rate |
|---|---|---|---|---|
| **A. Recommended quality:** Opus text + Sonnet vision + Sonnet judge | $0.093 | $9.30 | **≈ $69** | ≈ $132 |
| B. All Sonnet: Sonnet text + Sonnet vision + Haiku judge | $0.049 | $4.90 | **≈ $37** | ≈ $69 |
| C. All Opus: Opus text + Opus vision + Sonnet judge | $0.107 | $10.70 | **≈ $80** | ≈ $153 |
| Text only (Opus), no images, no judge | $0.068 | $6.80 | ≈ $51 | ≈ $95 |
| Fable 5.2 text (for comparison) | $0.136 | $13.60 | ≈ $102 | ≈ $190 |

Notes on the table:
- The standard-rate column assumes the cached system prompt is reused. The batch column assumes no cache hits, which is conservative.
- For comparison, the current OpenAI and Gemini setup costs **under $0.002 per product**. Claude Opus costs about **50–70× more per product**. The reason to pay that is quality and factual reliability. The eval must show the difference is real.

## 5. Recommended use of the $100

| Item | Cost | When |
|---|---|---|
| 20-product comparison eval (4 contenders, plus 3 consistency repeats on 5 products) | ≈ $5 | Day 1–2 after approval |
| Catalogue backlog, scenario A or B (chosen by eval) | ≈ $37–69 | One batch run, drafts only |
| Retry and regeneration reserve (≈10%) | ≈ $4–7 | — |
| New products until 3 Dec at standard rate (≈ $0.18 each in scenario A) | ≈ $10 for about 50 products | Ongoing |
| **Total** | **≈ $56–91** | Fits within $100 |

**Do not spend credits on:**
- repeated full-catalogue test runs (test on the 20-product set only);
- customer chat or gift finder (keep these on Gemini);
- SEO monitoring (deterministic);
- regenerating products whose fields staff have already edited.

**Timing risk:**
- The credits expire 11 days from this audit.
- The full safe pipeline (provenance, snapshots, writer, review UI) takes longer than that (see IMPLEMENTATION_PLAN).
- The realistic path is:
  1. ship the Claude adapter, schema validation, budget guard and batch runner;
  2. run the eval;
  3. run the backlog **into the existing draft review queue** (`ai_generated_content`), with no automatic application.
- Drafts generated now remain useful after the credits expire. Staff can review them at their own pace.

## 6. Monthly operating cost after 3 Dec 2026

These figures are on the standard API bill. The intake volume of new products is **not known from the code**, so the table uses a range.

| Item | Assumption | Scenario A | Scenario B |
|---|---|---|---|
| New products | 50–150 per month, processed in a nightly batch | $4.70–14 | $2.50–7.40 |
| Same, processed instantly at standard rate | 50–150 per month | $9–26 | $4.50–14 |
| Monthly re-optimisation of low-CTR products (needs GSC data, phase 3) | 30 products | ≈ $3–5 | ≈ $1.50–2.50 |
| Image analysis for new images on existing products | 100 images | ≈ $0.30 | ≈ $0.30 |
| SEO and site monitoring | deterministic | $0 | $0 |
| Customer AI (chat, gift finder) | stays on Gemini | unchanged | unchanged |
| **Estimated monthly total** | | **≈ $8–32** | **≈ $5–17** |

To keep these figures true in production:
- Set an Anthropic Console spend limit, plus the `BudgetGuard` monthly cap (CLAUDE_API_ARCHITECTURE §2.5). Start at $40 per month.
- Track the real figures daily from `ai_request_logs` once the cost-accounting fixes (task C3) ship.

## 7. Levers if real costs come in higher

| Lever | Saving |
|---|---|
| Opus effort `medium` instead of `high` on the content pack | About 25–35% of text cost |
| Sonnet 5.5 instead of Opus 5.5 for text | 50% |
| Downscale images to 768px before sending | About 50–60% of image cost |
| Use the Batch API for everything that is not urgent | 50% |
| Generate FAQs only for products with enough facts (skip sparse products, list them as missing info) | Variable; also improves quality |
