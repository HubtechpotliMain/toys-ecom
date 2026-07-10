# Khilona Junction — Header System Freeze

**Official freeze record for storefront chrome (header, navigation, search, commerce icons)**

| Field | Value |
|-------|--------|
| **Version** | 1.0 |
| **Status** | **Frozen** |
| **Last Updated** | July 2026 |
| **Owner** | Storefront Engineering |

---

## Freeze Policy

The header system is **frozen**.

| Allowed | Not allowed |
|---------|-------------|
| Bug fixes (layout, a11y, focus, z-index, crash) | New nav items without product approval |
| Security patches | Visual redesign |
| Performance regressions fixes | New header features |
| Token alignment with design system | Copy/experiment changes |
| Dependency security updates | Scope creep into hero/footer |

**Rule:** If it is not broken, do not touch it.

---

## System Overview

The Khilona Junction header is a **dual-shell** system:

- **Desktop (lg+):** Sticky glass header + Station Directory mega menu + Journey Finder search + commerce icons + profile
- **Mobile (<lg):** Compact header + lazy Station Directory drawer + lazy search overlay + commerce icons

Brand metaphor: **"The Station of Joy"** — railway station directory, not a generic ecommerce hamburger menu.

---

## Component Inventory

### Orchestration

| Component | Path | Role |
|-----------|------|------|
| `Header` | `components/layout/Header.tsx` | Shell orchestrator (desktop + mobile + mobile nav host) |
| `SiteChrome` | `components/layout/SiteChrome.tsx` | Mounts header, lazy drawers/overlays |

### Desktop Header

| Component | Path |
|-----------|------|
| `HeaderDesktop` | `components/layout/HeaderDesktop.tsx` |
| `HeaderNavLink` | `components/layout/HeaderNavLink.tsx` |
| `HeaderSearch` | `components/layout/HeaderSearch.tsx` |
| `ProfileMenu` | `components/layout/ProfileMenu.tsx` |
| `useHeaderScroll` | `components/layout/useHeaderScroll.ts` |

### Desktop Mega Menu (Station Directory)

| Component | Path |
|-----------|------|
| `DesktopMegaMenu` | `components/layout/mega-menu/DesktopMegaMenu.tsx` |
| `StationDirectoryPanel` | `components/layout/mega-menu/StationDirectoryPanel.tsx` |
| `PlatformCard` | `components/layout/mega-menu/PlatformCard.tsx` |
| `FeaturedJourneyPanel` | `components/layout/mega-menu/FeaturedJourneyPanel.tsx` |
| `CollectionLinks` | `components/layout/mega-menu/CollectionLinks.tsx` |
| `MegaMenuMotion` | `components/layout/mega-menu/MegaMenuMotion.ts` |

### Mobile Header

| Component | Path |
|-----------|------|
| `HeaderMobile` | `components/layout/HeaderMobile.tsx` |
| `HeaderMobileMenuButton` | `components/layout/HeaderMobileMenuButton.tsx` |
| `HeaderMobileLogo` | `components/layout/HeaderMobileLogo.tsx` |
| `HeaderMobileSearch` | `components/layout/HeaderMobileSearch.tsx` |

### Mobile Navigation (Station Directory)

| Component | Path |
|-----------|------|
| `MobileNavHost` | `components/layout/mobile-nav/MobileNavHost.tsx` |
| `MobileNavigation` | `components/layout/mobile-nav/MobileNavigation.tsx` |
| `MobileStationHeader` | `components/layout/mobile-nav/MobileStationHeader.tsx` |
| `StationDirectoryTitle` | `components/layout/mobile-nav/StationDirectoryTitle.tsx` |
| `PlatformCardMobile` | `components/layout/mobile-nav/PlatformCardMobile.tsx` |
| `PlatformList` | `components/layout/mobile-nav/PlatformList.tsx` |
| `RecentlyVisited` | `components/layout/mobile-nav/RecentlyVisited.tsx` |
| `StationServices` | `components/layout/mobile-nav/StationServices.tsx` |
| `MobileNavMotion` | `components/layout/mobile-nav/MobileNavMotion.ts` |

### Search (Journey Finder)

| Component | Path |
|-----------|------|
| `SearchOverlayHost` | `components/search/overlay/SearchOverlayHost.tsx` |
| `SearchOverlay` | `components/search/overlay/SearchOverlay.tsx` |
| `SearchInput` | `components/search/overlay/SearchInput.tsx` |
| `EmptyState` | `components/search/overlay/EmptyState.tsx` |
| `SearchResults` | `components/search/overlay/SearchResults.tsx` |
| `ResultCard` | `components/search/overlay/ResultCard.tsx` |
| `ResultSection` | `components/search/overlay/ResultSection.tsx` |
| + supporting sections | `components/search/overlay/*` |

### Commerce Icons & Mini Cart

| Component | Path |
|-----------|------|
| `HeaderWishlist` | `components/commerce/HeaderWishlist.tsx` |
| `HeaderShoppingBag` | `components/commerce/HeaderShoppingBag.tsx` |
| `WishlistBadge` | `components/commerce/WishlistBadge.tsx` |
| `CartBadge` | `components/commerce/CartBadge.tsx` |
| `MiniCartDrawer` | `components/cart/mini-cart/MiniCartDrawer.tsx` |
| + mini-cart children | `components/cart/mini-cart/*` |

### Shared Data & Motion

| Module | Path |
|--------|------|
| Navigation IA | `lib/navigation.ts` |
| Header constants | `lib/header-constants.ts` |
| Header motion tokens | `lib/header-motion.ts` |
| Station directory data | `lib/mega-menu-stations.ts` |
| Mobile station nav data | `lib/mobile-station-nav.ts` |
| Search overlay store | `stores/search-overlay-store.ts` |
| Search utilities | `lib/search/*` |

---

## Layout Specification

### Desktop (`lg+`)

| Property | Value |
|----------|-------|
| Height | `h-16` (64px) |
| Position | `sticky top-0 z-sticky` |
| Padding | `px-comfort` (24px) |
| Logo | `max-h-10` → `max-h-9` on scroll |
| Search | Pill `h-12`, max-width 360–450px |
| Actions | Wishlist + Bag + Profile, `h-11` touch targets |
| Scroll glass | `duration-delight` (250ms), `ease-delight` |

### Mobile (`<lg`)

| Property | Value |
|----------|-------|
| Height | `h-16` + `safe-area-inset-top` |
| Layout | Menu \| centered logo \| Search + Wishlist + Bag |
| Side zones | `w-[4.75rem]` / `sm:w-20` |
| Drawer width | `max-w-[min(100vw,24rem)]` |

### Responsive QA Breakpoints (verified)

`320` · `360` · `375` · `390` · `412` · `430` · `768` · `1024` · `1280` · `1440` · `1920`

---

## Motion System (Frozen)

**Source of truth:** `lib/header-motion.ts` → `packages/config/tokens/brand-motion.ts`

| Token | Duration | Use |
|-------|----------|-----|
| `swift` | 150ms | Tap, hover, badge, micro feedback |
| `delight` | 250ms | Drawer/menu/search open, scroll glass |
| `gentle` | 400ms | Logo fade (once per session) |

| Curve | Value | Use |
|-------|-------|-----|
| `headerEaseOut` | `cubic-bezier(0, 0, 0.2, 1)` | Enter animations |
| `headerEaseDelight` | `cubic-bezier(0.4, 0, 0.2, 1)` | CSS transitions |

### Overlay choreography (all panels)

| Phase | Duration | Easing |
|-------|----------|--------|
| Open | 250ms (`delight`) | ease-out |
| Close | 150ms (`swift`) | ease-out |
| Stagger (lists) | 50ms between items | ease-out |

**Applies to:** Mega menu, mobile station directory, search overlay, mini cart drawer.

**Rules:**
- No bounce, no overshoot
- GPU transforms only (`transform`, `opacity`)
- `prefers-reduced-motion` respected everywhere
- Exit faster than enter

---

## Accessibility (Frozen)

| Requirement | Implementation |
|-------------|----------------|
| Touch targets | Minimum `44px` (`h-11 w-11`) on all header actions |
| Keyboard | Tab / Shift+Tab through all interactive elements |
| Escape | Closes mega menu, mobile nav, search overlay, mini cart |
| Focus trap | Mobile station directory, search overlay, mini cart |
| Focus visible | `focus-visible:ring-2 ring-joy-500` on all controls |
| Screen reader | `aria-label`, `aria-modal`, `aria-haspopup`, `sr-only` live regions |
| Skip link | `SkipLink` → `#main-content` in `SiteChrome` |
| Color contrast | WCAG AA via design tokens |

---

## Performance & Bundle Strategy

### Eager (initial header shell)

- `Header`, `HeaderDesktop`, `HeaderMobile`
- Commerce icon buttons (`HeaderWishlist`, `HeaderShoppingBag`)
- `DesktopMegaMenu` trigger (desktop only, CSS hidden on mobile)

### Lazy (`next/dynamic`, `ssr: false`)

| Chunk | Trigger |
|-------|---------|
| `MiniCartDrawer` | First bag open |
| `SearchOverlay` | First search open (`SearchOverlayHost`) |
| `MobileNavigation` | First menu tap (`MobileNavHost`) |

**Goal:** Header shell stays lean; heavy overlays load on first interaction.

---

## Lighthouse Targets

| Category | Target |
|----------|--------|
| Performance | 95+ |
| Accessibility | 95+ |
| SEO | 95+ |
| Best Practices | 95+ |

Run against homepage with header visible:

```bash
npx lighthouse http://localhost:3000 --only-categories=performance,accessibility,best-practices,seo --preset=desktop
```

---

## Removed / Deprecated (v1.0 cleanup)

The following were removed during freeze QA:

| Item | Reason |
|------|--------|
| `MegaMenu.tsx` | Dead orchestrator; `DesktopMegaMenu` wired directly |
| `MobileMegaMenu.tsx` | Replaced by Station Directory mobile nav |
| `FloatingSearch.tsx` | Unused re-export alias |
| `MAIN_NAV`, `EXPLORE_SECTIONS`, `MEGA_QUICK_LINKS` | Unused navigation exports |
| `DEFAULT_STATIONS` | Unused; use `buildStationDirectory()` |
| `MOBILE_HEADER_HEIGHT` | Unused constant |
| `toggle` on search store | Unused API |
| Unused `discovery` fetch in `Header` | Mobile nav uses station directory data |

---

## Related Documentation

| Document | Role |
|----------|------|
| [VISION.md](./VISION.md) | Brand positioning |
| [02_BRAND_GUIDELINES.md](./02_BRAND_GUIDELINES.md) | Brand voice & visual identity |
| [03_DESIGN_TOKENS.md](./03_DESIGN_TOKENS.md) | Token architecture |
| [08_MOTION_SYSTEM.md](./08_MOTION_SYSTEM.md) | Global motion language |
| [11_COMPONENT_LIBRARY.md](./11_COMPONENT_LIBRARY.md) | Component patterns |
| [14_LAYOUT_SYSTEM.md](./14_LAYOUT_SYSTEM.md) | Layout grid & spacing |
| [15_RESPONSIVE_SYSTEM.md](./15_RESPONSIVE_SYSTEM.md) | Breakpoints |
| [16_ACCESSIBILITY_SYSTEM.md](./16_ACCESSIBILITY_SYSTEM.md) | A11y standards |
| [17_STOREFRONT_BLUEPRINT.md](./17_STOREFRONT_BLUEPRINT.md) | Storefront architecture |

---

## Change Request Process

1. File a product/design ticket with **bug evidence** or **measurable regression**
2. Engineering reviews impact on frozen components
3. Fix must be minimal scope — no drive-by refactors
4. Update this document **only** if component inventory or motion tokens change

---

*Khilona Junction Header System v1.0 — Frozen July 2026*
