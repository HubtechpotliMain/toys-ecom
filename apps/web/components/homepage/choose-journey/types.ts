/**
 * Choose Your Journey — Type System
 *
 * Designed to be CMS/Admin Panel ready from day one.
 * When the backend is wired up, these interfaces mirror
 * the API payload shape exactly.
 */

// ---------------------------------------------------------------------------
// Platform (individual card)
// ---------------------------------------------------------------------------

/**
 * A single "platform" card on the Choose Your Journey section.
 *
 * `href` is intentionally generic so marketing can point it at
 * /collections/*, /brands/*, /gift-finder, /experience-zone, etc.
 * without touching code.
 */
export interface JourneyPlatform {
  /** Stable unique identifier — used as React key + API reference */
  id: string;
  /** Zero-padded display number, e.g. "01", "02" */
  platformNumber: string;
  /** Primary card heading */
  title: string;
  /** One-sentence supporting description */
  description: string;
  /**
   * Path to the platform illustration.
   * Accepts any public-folder path or remote URL (must be in
   * next.config remotePatterns if remote).
   */
  illustration?: string;
  /** Responsive production badge assets, kept replaceable for the Admin Panel. */
  badgeImage: {
    webp: string;
    png: string;
  };
  /** CTA button label, e.g. "Board Journey" */
  buttonText: string;
  /**
   * Fully generic destination URL.
   * Admin panel stores any internal or external path here.
   *
   * @example "/collections/little-explorers"
   * @example "/brands/lego"
   * @example "/gift-finder"
   */
  href: string;
  /** Hidden from the section when false */
  isActive: boolean;
  /** Lower numbers rendered first */
  displayOrder: number;
}

// ---------------------------------------------------------------------------
// Section-level settings (mirrors Admin Panel → Homepage → Choose Journey)
// ---------------------------------------------------------------------------

export type BackgroundStyle = 'warm-cream' | 'soft-marble' | 'golden-hour';

export interface ChooseJourneySectionData {
  id: string;
  /** Master switch — whole section hidden when false */
  enabled: boolean;
  /** Section <h2> text */
  heading: string;
  /** Subtitle paragraph */
  subtitle: string;
  /** CSS background variant */
  backgroundStyle: BackgroundStyle;
  /** Ordered, filtered list of active platforms */
  platforms: JourneyPlatform[];
}

// ---------------------------------------------------------------------------
// Component prop interfaces
// ---------------------------------------------------------------------------

export interface ChooseJourneySectionProps {
  /** If omitted the section renders with mock data (dev mode) */
  data?: ChooseJourneySectionData;
}

export interface PlatformCardProps {
  platform: JourneyPlatform;
}

export interface BoardJourneyButtonProps {
  href: string;
  label?: string;
  ariaLabel: string;
}
