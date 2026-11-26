'use client';

import { useEffect, useState } from 'react';
import styles from './load-more.module.css';

/**
 * A way back up a long list. Appears once the shopper is two screens down;
 * sits above the mobile bottom bar (`--kj-bottom-chrome`). One passive scroll
 * listener, at most one state change per animation frame.
 */
export function BackToTop() {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      setShown(window.scrollY > window.innerHeight * 2);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(check);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    check();
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  if (!shown) return null;
  return (
    <button
      type="button"
      className={styles.toTop}
      onClick={() => {
        const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
      }}
    >
      <svg aria-hidden viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 16V4M4.5 9.5 10 4l5.5 5.5" />
      </svg>
      Back to top
    </button>
  );
}
