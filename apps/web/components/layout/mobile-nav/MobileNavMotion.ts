'use client';

import { headerEaseOut, headerMotion, overlayMotion, staggerMotion } from '@/lib/header-motion';

export const mobileNavBackdrop = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: overlayMotion.openDuration, ease: headerEaseOut } },
  exit: { opacity: 0, transition: { duration: overlayMotion.closeDuration, ease: headerEaseOut } },
};

export const mobileNavDrawer = {
  initial: { x: '-100%', opacity: 0.96 },
  animate: { x: 0, opacity: 1, transition: { duration: overlayMotion.openDuration, ease: headerEaseOut } },
  exit: { x: '-100%', opacity: 0, transition: { duration: overlayMotion.closeDuration, ease: headerEaseOut } },
};

export const mobileNavHeader = {
  initial: { opacity: 0, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: overlayMotion.openDuration, delay: 0.05, ease: headerEaseOut },
  },
};

export const mobileNavCard = (index: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: staggerMotion.itemDuration,
      delay: staggerMotion.initialDelay + index * (staggerMotion.staggerMs / 1000),
      ease: headerEaseOut,
    },
  },
});

export const mobileNavFade = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: headerMotion.swift + 0.05, ease: headerEaseOut } },
};
