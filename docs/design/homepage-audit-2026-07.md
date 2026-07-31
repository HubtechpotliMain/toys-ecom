# Homepage Impeccable Audit — July 2026

Constitution: [`KHILONA_DESIGN_CONSTITUTION.md`](./KHILONA_DESIGN_CONSTITUTION.md)

| Section | Verdict | Findings | Action |
|---------|---------|----------|--------|
| **Hero** | Pass / polish | Full-bleed railway; brand-first. Keep LCP preloads. Avoid overlay clutter. | Light polish only — preserve cinematic hero |
| **Shop by Category** | Polish | CMS-driven; risk of generic equal grid | Keep CMS; ensure editorial spacing; no identical empty cards |
| **Featured Products** | Redesign | Emoji filter pills + orange chips = template smell | Remove emojis; Khilona Yellow active chip; dark text on yellow |
| **Best Sellers** | Polish | Clone of ProductRail | Keep carousel; tighten type; View all uses primary tokens |
| **New Arrivals** | Redesign | Identical to Best Sellers | Editorial cream band + distinct header rhythm |
| **Trending** | Polish | Mist band helps differentiation | Keep band; improve hierarchy |
| **Trusted Brands** | Pass | Premium marquee already intentional | Trim only if noise appears |
| **Featured Collections** | Redesign | Standard 3-up card grid | Featured lead + supporting grid |
| **Shop by Age** | Redesign | Emoji tile grid = AI template | Horizontal journey: type-led age bands, no emoji spam |
| **Choose Your Adventure** | Pass / polish | Campaign editorial; CMS | Preserve CMS; ensure unique vs categories |
| **Why Khilona** | Redesign | Five identical feature cards — anti-AI violation | Editorial stacked / split list, not card grid |
| **Testimonials** | Redesign | Centered + card carousel template | Editorial left header + quote focus; cream band |
| **CMS block path** | Preserve | Composition keys gate sections | Do not break `CmsBlockRenderer` / banner slots |

## Cross-cutting

- Product rails must not be four clones — **differentiated in polish**
- Yellow accent via tokens (`spark` / `primary`); cream via `surface-cloud` / `surface-cream`
- Keep `dynamic()` + `LazySection` for CWV
- CMS content remains admin-configurable

## Quality checklist (post-polish)

Handcrafted · constitution match · no unnecessary decoration · whitespace hierarchy · unique layouts · meaningful motion · performant · premium · retail not template
