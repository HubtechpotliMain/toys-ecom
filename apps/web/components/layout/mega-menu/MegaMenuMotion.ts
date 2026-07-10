'use client';

import { headerEaseOut, headerMotion, overlayMotion } from '@/lib/header-motion';

export const megaMenuPanelMotion = {
  initial: { opacity: 0, y: 12 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: overlayMotion.openDuration, ease: headerEaseOut },
  },
  exit: {
    opacity: 0,
    transition: { duration: overlayMotion.closeDuration, ease: headerEaseOut },
  },
};

export const featuredPanelMotion = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: { duration: headerMotion.swift + 0.05, ease: headerEaseOut },
  },
  exit: {
    opacity: 0,
    transition: { duration: overlayMotion.closeDuration, ease: headerEaseOut },
  },
};
