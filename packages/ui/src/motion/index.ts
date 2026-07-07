'use client';

import { brandMotion, brandEasing } from '@repo/config/tokens';

export const fadeIn = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: brandMotion.delight / 1000, ease: brandEasing.delight },
};

export const slideUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 12 },
  transition: { duration: brandMotion.gentle / 1000, ease: brandEasing.delight },
};

export const productCardHover = {
  rest: { y: 0 },
  hover: {
    y: -4,
    transition: { duration: brandMotion.delight / 1000, ease: brandEasing.delight },
  },
};

export const productImageHover = {
  rest: { scale: 1 },
  hover: {
    scale: 1.04,
    transition: { duration: brandMotion.gentle / 1000, ease: brandEasing.delight },
  },
};

export const buttonPress = {
  tap: { scale: 0.98 },
  transition: { duration: brandMotion.swift / 1000 },
};

export const cartBump = {
  scale: [1, 1.2, 1],
  transition: { duration: brandMotion.delight / 1000, ease: brandEasing.spring },
};

export const wishlistHeart = {
  tap: { scale: 1.25 },
  transition: { duration: brandMotion.swift / 1000, ease: brandEasing.spring },
};

export const fadeSlideIn = slideUp;

export function getMotionProps(reducedMotion: boolean) {
  if (reducedMotion) {
    return { initial: false, animate: false, transition: { duration: 0 } };
  }
  return {};
}

export function usePrefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
