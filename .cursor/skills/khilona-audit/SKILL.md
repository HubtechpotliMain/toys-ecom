---
name: khilona-audit
description: >-
  Impeccable-style audit of a page or homepage section for Khilona Junction.
  Use when auditing storefront UI quality, anti-AI template smells, CWV risks,
  or before polish/redesign. Trigger with /audit or "audit this section".
---

# Khilona Audit (/audit)

For each section or page, answer:

- Does it have purpose?
- Does it feel premium?
- Does it look handcrafted?
- Does it look like a luxury retail experience instead of an AI-generated template?
- Is there a better layout?
- Can whitespace improve hierarchy?
- Are animations meaningful?
- Is it performant?

Also flag: identical card grids, empty cards, purple/random gradients, center-everything, pill spam, clone product rails, hardcoded CMS content, LCP/CLS risks.

## Output format

Markdown table or list per section: **Verdict** (Pass / Polish / Redesign) · **Findings** · **Recommended action** · **CMS safe?** · **CWV notes**

Write durable audits under `docs/design/homepage-audit-*.md` when auditing the homepage.
