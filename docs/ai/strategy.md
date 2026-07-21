# Khilona Junction — AI Strategy

**Document:** AI Strategy (Deliverable 6)  
**Version:** 1.1  
**Last updated:** July 20, 2026

> **Superseded for architecture by Document 010:** see [`01-architecture.md`](./01-architecture.md), [`02-implementation-plan.md`](./02-implementation-plan.md), [`03-api-contracts.md`](./03-api-contracts.md).  
> Phase **10.1 AI Foundation** is implemented (Gateway, providers, prompts schema, logging).

All AI capabilities for Khilona Junction with human-in-the-loop rules, architecture, and future roadmap.

**Core principle:** AI assists humans; humans approve important content. (See [Enterprise Constitution](../001-enterprise-constitution.md))

---

## AI Architecture

```mermaid
flowchart TB
    subgraph clients [Clients]
        Web[Storefront]
        Admin[Admin Panel]
    end

    subgraph api [API Layer]
        Gateway[AI Gateway Service]
    end

    subgraph packages [packages/ai - Planned]
        Prompts[Prompt Templates]
        Schemas[Input/Output Schemas]
        Jobs[Job Handlers]
    end

    subgraph external [External]
        OpenAI[OpenAI API]
    end

    subgraph queue [BullMQ]
        AIQueue[ai queue]
    end

    Web --> Gateway
    Admin --> Gateway
    Gateway --> Prompts
    Gateway --> OpenAI
    Admin --> AIQueue
    AIQueue --> Gateway
    Gateway --> Schemas
```

### AI Gateway Responsibilities

| Function | Detail |
|----------|--------|
| Model routing | GPT-4o for quality; GPT-4o-mini for bulk/cheap tasks |
| Rate limiting | Per-admin and global token budgets |
| Cost tracking | Log tokens per job type; monthly budget alerts |
| Prompt versioning | Immutable prompt templates with version IDs |
| Retry logic | 3 retries with backoff on transient failures |
| PII filtering | Strip customer PII before sending to OpenAI |
| Response validation | Zod schema validation on all AI outputs |

### Planned Package: `packages/ai`

```
packages/ai/
  docs/
  src/
    prompts/       # Versioned prompt templates
    schemas/       # Zod input/output schemas
    gateway/       # OpenAI client wrapper
    jobs/          # BullMQ job definitions
```

---

## Capability Matrix

| Capability | Automation Level | Human Approval | Phase |
|------------|------------------|----------------|-------|
| AI Search | Auto | No | 4 |
| Semantic Search | Auto | No | 4 |
| Recommendations | Auto (A/B tested) | No | 4 |
| Product descriptions | Generate | **Required before publish** | 4 |
| SEO meta generation | Generate | **Required before publish** | 4 |
| FAQ generation | Generate | **Required before publish** | 4 |
| Blog drafts | Generate | **Required before publish** | 4 |
| Alt text | Generate | **Required before publish** | 4 |
| Review summaries | Auto (approved reviews only) | No | 4 |
| Customer assistant | Auto with escalation | Human on escalation | 4 |
| Image tagging | Generate | Admin confirm | 4 |
| Product classification | Suggest | Admin confirm | 4 |
| Inventory insights | Suggest | Admin review | 6 |
| Marketing copy | Generate | Marketing approve | 4 |

---

## AI Search

### Purpose

Natural language product discovery beyond keyword matching.

### Examples

| Query | Expected Behavior |
|-------|-------------------|
| "Educational toy for 5 year old who likes dinosaurs" | Filter age 4-6, STEM tags, dinosaur theme |
| "Birthday gift for girl turning 7 under ₹2000" | Gender-neutral unless specified; price filter; gift-suitable |
| "Safe teething toy" | Age 0-2, safety certified, material filters |

### Architecture

1. Parse intent with LLM → structured filters + semantic terms
2. Execute Meilisearch with structured filters
3. Re-rank top 50 results with semantic similarity
4. Return results with explanation chips ("Matched: age 4-6, educational")

### Performance

- Target: < 500ms total (200ms LLM + 100ms search + 200ms rerank)
- Cache common query patterns

---

## Semantic Search

Embedding-based similarity for:

- "More like this" on PDP
- Related products when exact matches are sparse
- Cross-category discovery ("similar play pattern")

**Model:** OpenAI `text-embedding-3-small`  
**Storage:** Meilisearch vector search or dedicated Vectorize index (evaluate at scale)

---

## Recommendation Engine

### Types

| Type | Algorithm | Surface |
|------|-----------|---------|
| Collaborative | Users who bought X also bought Y | PDP, cart |
| Content-based | Attribute similarity (age, category, brand) | PDP |
| Trending | Velocity of views + purchases | Homepage |
| Personalized | User history + collaborative | Homepage (logged-in) |
| Bundle | Frequently bought together | PDP, checkout |

### Rules

- Never recommend out-of-stock products
- Age-appropriate filtering for child profiles (future)
- A/B test recommendation algorithms; measure CTR and conversion

---

## AI Product Descriptions

### Workflow

```mermaid
sequenceDiagram
    participant Admin
    participant API
    participant AI as AI Gateway
    participant DB

    Admin->>API: Request description generation
    API->>AI: Prompt + product attributes
    AI->>API: Generated description
    API->>DB: Save as status=draft
    Admin->>Admin: Review and edit
    Admin->>API: Approve and publish
    API->>DB: status=approved
```

### Prompt Inputs

- Product title, brand, category, age range
- Materials, dimensions, features (structured attributes)
- Safety certifications
- **Never:** customer data, competitor names, unverified claims

### Quality Controls

- Max length: 300 words
- Tone: warm, informative, parent-friendly
- Prohibited: medical claims, superlatives without evidence
- Admin can regenerate with different tone (playful, educational, concise)

---

## AI SEO Generation

### Auto-Generated (with approval)

| Field | Template |
|-------|----------|
| Meta title | `{Product Name} — {Age Range} | Khilona Junction` (max 60 chars) |
| Meta description | Benefit + age + price range (max 155 chars) |
| FAQ | 3-5 questions from product attributes |
| Alt text | Descriptive, includes product name and key feature |

### Workflow

Same approve-before-publish flow as descriptions. Bulk generate available in admin for batch review.

---

## AI Review Summaries

- Input: All approved reviews for a product
- Output: 2-3 sentence summary highlighting common themes
- Display: PDP below rating breakdown
- Update: Regenerate when 5+ new reviews added
- **No approval needed** — derived from already-moderated content

---

## AI Customer Assistant

### Scope

- Product recommendations ("What's good for a 3 year old?")
- Policy questions (returns, shipping, safety)
- Order status (with order ID verification)

### Out of Scope

- Medical advice
- Price negotiations
- Competitor comparisons

### Escalation

"I'll connect you with our team" → creates support ticket with chat transcript.

### Guardrails

- System prompt with strict boundaries
- RAG over help center articles and policies
- Rate limit: 20 messages per session

---

## AI Image Tagging & Classification

### Image Tagging

On upload: suggest tags (colors, themes, age group, materials). Admin confirms or edits.

### Product Classification

Suggest category placement for new products based on title + description + images. Admin confirms.

---

## AI Inventory Insights (Phase 6)

| Insight | Trigger |
|---------|---------|
| Slow movers | No sale in 60 days; suggest discount or bundle |
| Restock alert | Stock below reorder point based on velocity |
| Seasonal prep | Historical data suggests stock-up before Diwali/summer |
| Dead stock | No views in 90 days; suggest clearance |

Displayed in admin dashboard as actionable cards.

---

## AI Marketing Suggestions

- Campaign ideas based on trending products and seasons
- Email subject line variants for admin to choose
- Social media copy drafts (human approve before use)

---

## Cost Management

| Control | Value |
|---------|-------|
| Monthly budget cap | Configurable in admin settings |
| Per-job token limit | 4,000 tokens output max |
| Model selection | Auto-downgrade to mini for bulk operations |
| Caching | Cache identical product attribute prompts for 24h |

---

## Privacy & Compliance

- No customer PII sent to OpenAI
- Product data only; no payment or address information
- OpenAI API data usage: opt out of training
- Log all AI requests in audit table (admin actions)

---

## Future AI Roadmap

| Feature | Phase | Description |
|---------|-------|-------------|
| Voice search | 5+ | Speech-to-text → AI search |
| Visual search | 5+ | Upload photo → find similar products |
| AR sizing | 6+ | AI estimates toy size in room |
| Dynamic pricing | 6+ | AI suggests promotional pricing (human approve) |
| Chatbot WhatsApp | 5+ | AI assistant on WhatsApp Business |
| Content personalization | 6+ | Homepage copy variants per segment |
| Fraud detection | 7 | AI flags suspicious orders |

---

## Related Documents

- [Enterprise Constitution](../001-enterprise-constitution.md)
- [SEO Strategy](../seo/strategy.md)
- [Technical Architecture](../architecture/technical-architecture.md)
- [Master Roadmap](../roadmap/master-roadmap.md)
