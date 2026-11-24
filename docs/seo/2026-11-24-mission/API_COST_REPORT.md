# API Cost Report

> **Update, 24 Nov 2026 (later the same day).** The four commits described here were approved, merged to `main` on both repositories and deployed at 02:20 UTC (`5a7a0f82`). Post-deploy checks on the live site passed. Phase 2 work is on the same branch, not yet deployed. Spend is still $0. Alt text on Claude vision is now built (row D below said it was not buildable). Current figures: `../CLAUDE_API_USAGE_AND_COST.md`.

**Date:** 24 Nov 2026

## 1. Spend in this session

| Item | Tokens | Cost |
|---|---|---|
| Calls to the website's Claude API integration | 0 | **$0.00** |
| Calls to OpenAI or Gemini through the website | 0 | $0.00 |
| Batches submitted | 0 | $0.00 |

**No product content was generated through the site's API tonight.** The reasons:

1. Generation is started from the admin panel (`/ai/claude-drafts`) or an admin API route. Both require an admin sign-in, which this session does not have and does not enter.
2. Whether `ANTHROPIC_API_KEY` and `AI_CLAUDE_ENABLED` are set on Railway cannot be seen from here. The environment files are deliberately unreadable to this session.
3. The audit showed the catalogue's titles and meta descriptions are already present and in range, so a whole-catalogue rewrite is not justified. The work that is justified is narrower (§3).

The analysis, code and reports in this session were produced by the coding assistant itself, which is billed to your Claude subscription, not to the website's API key.

## 2. Controls already in place (verified in code)

| Control | Setting |
|---|---|
| Hard ceiling | `AI_CLAUDE_BUDGET_USD`, default **$90**. Checked before every call and batch against recorded spend **plus** the reserved cost of open batches. Processing stops when it is reached |
| Unknown model | Throws rather than running at an unknown price |
| Batch discount | Message Batches (50% of every token) is the default path for bulk work |
| Prompt caching | The system prompt holds no per-product data, so it is cacheable |
| Customer features | Never routed to Claude, so shopper traffic cannot spend the credit |
| Live writes | Disabled unless `AI_PRODUCT_COMPLETE_LIVE_WRITES=true`. Everything lands as a draft |
| Logging | Every call in `ai_request_logs` with provider, model, tokens (cache tokens included) and cost; failed attempts are logged too |
| Frontend exposure | The key is read only on the server. No `NEXT_PUBLIC_` variable carries it |

Added tonight: the admin SEO page shows whether Claude is configured, its content model and its spend cap.

## 3. What a justified run would cost

Unit costs are from `docs/audits/2026-11-codebase-audit/AI_COST_ESTIMATE.md` (22 Nov). They are **estimates with stated token assumptions, expected within ±30%**, not measurements. Product counts are measured today.

| Run | Products | Model plan | Per product (batch) | Estimated total |
|---|---|---|---|---|
| **A. Thin descriptions only** (under 120 characters) | 162 | Opus 5.5 text + Sonnet 5.5 judge | $0.079 | **about $13** |
| **B. All short descriptions** (under 300 characters) | 221 | same | $0.079 | **about $17** |
| B on Sonnet 5.5 text + Haiku 5.5 judge | 221 | economical | $0.035 | about $8 |
| C. Whole catalogue content packs | 749 | Opus text + Sonnet judge | $0.079 | about $59 |
| D. Alt text for every gallery image, if run on Claude Sonnet 5.5 vision | 749 (about 3,400 images) | vision | $0.014 | about $10. **Not buildable today**: images are routed to the Gemini/OpenAI chain and there is no batch job |
| 20-product comparison before any run | 20 | 4 contenders | — | about $5 |

**Recommendation: evaluation ($5), then run B ($17).** Total about $22 of the $90 ceiling. Run C is not recommended: it would regenerate content that is already acceptable.

**Deadline that matters:** the $100 promotional credit recorded on 22 Nov **expires on 3 Dec 2026**, nine days from now. After that the same work is billed normally.

## 4. Order of work once a key is confirmed

1. In admin → SEO, confirm the Claude line reads "configured".
2. Run the evaluation script in dry-run mode for the cost only: `apps/api/scripts/ai-eval/run-content-eval.mjs --dry-run`.
3. Run it for real on 20 products; staff score the blind CSV.
4. In `/ai/claude-drafts`, submit a batch for the products flagged `short_description` in `data/product-inventory.csv`.
5. Press Check when the batch finishes; review drafts with the fact-check flags; approve per product.
6. Watch the spend figure on the same page. It must stay under the ceiling by construction.

## 5. What would raise costs without benefit

- Regenerating titles and meta descriptions that already pass.
- Running the content pack on products whose facts are wrong or missing (wrong category, placeholder brand). The draft inherits the error. Fix facts first.
- Using the standard API instead of batches for bulk work: double the price.
- Re-running a batch because results were not collected. Collection is by `custom_id` and is idempotent, so press Check again instead.
