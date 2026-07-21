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
 * A complete production artwork and its collection destination.
 */
export interface JourneyPlatform {
  /** Stable unique identifier used as the React key. */
  id: string;
  /** Accessible platform title. */
  title: string;
  /** Descriptive image text for search engines and assistive technology. */
  alt: string;
  /** Public-folder path to the complete WebP artwork. */
  image: string;
  /** Collection destination for the complete clickable card. */
  href: string;
  /** Hidden from the section when false. */
  isActive: boolean;
  /** Lower numbers render first. */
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
