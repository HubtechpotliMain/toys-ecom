import type { LucideIcon } from 'lucide-react';
import { Blocks, Gift, Star, Trophy, TrainFront, Gauge } from 'lucide-react';

/** Journey platforms shown as cards on mobile (no platform numbers) */
export const MOBILE_JOURNEY_PLATFORM_IDS = [
  'little-explorers',
  'creative-builders',
  'collectors-club',
  'speed-garage',
] as const;

export const MOBILE_PLATFORM_ICONS: Record<string, LucideIcon> = {
  'little-explorers': TrainFront,
  'creative-builders': Blocks,
  'collectors-club': Trophy,
  'speed-garage': Gauge,
  'gift-station': Gift,
  'premium-brands': Star,
};

export const GIFT_STATION_LINKS = [
  // Was: an empty collection, an ignored filter (the whole catalogue) and a 404.
  { label: 'Birthday Gifts', href: '/explore/occasion/birthday-gifts' },
  { label: 'Return Gifts', href: '/explore/occasion/return-gifts' },
  { label: 'Gift Finder', href: '/explore/gift-finder' },
] as const;

export const STATION_SERVICES = [
  { label: 'Orders', href: '/account/orders', icon: 'Package' },
  { label: 'Wishlist', href: '/wishlist', icon: 'Heart' },
  { label: 'Track Journey', href: '/account/orders', icon: 'Route' },
  { label: 'Support', href: '/contact', icon: 'LifeBuoy' },
  { label: 'About', href: '/about', icon: 'Info' },
  { label: 'Contact', href: '/contact', icon: 'Mail' },
  { label: 'Account', href: '/account', icon: 'User' },
] as const;
