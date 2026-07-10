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
  { label: 'Birthday Gifts', href: '/collections/gift-ideas' },
  { label: 'Return Gifts', href: '/products?category=return-gifts' },
  { label: 'Festival Gifts', href: '/collections/festive-gifts' },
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
