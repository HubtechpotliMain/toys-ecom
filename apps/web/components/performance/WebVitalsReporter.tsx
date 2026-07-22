'use client';

import { useEffect, useRef } from 'react';
import { reportWebVital } from '@/lib/performance';

function normalizeMetricName(name: string): string {
  const n = name.toLowerCase();
  if (n === 'largest-contentful-paint' || n === 'lcp') return 'lcp';
  if (n === 'first-contentful-paint' || n === 'fcp') return 'fcp';
  if (n === 'cumulative-layout-shift' || n === 'cls') return 'cls';
  if (n === 'interaction-to-next-paint' || n === 'inp') return 'inp';
  if (n === 'time-to-first-byte' || n === 'ttfb') return 'ttfb';
  return n;
}

/** Reports Core Web Vitals to the Performance Platform API (debounced per metric) */
export function WebVitalsReporter() {
  const reported = useRef(new Set<string>());

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const path = window.location.pathname;

    const reportOnce = (rawName: string, value: number) => {
      const name = normalizeMetricName(rawName);
      const key = `${name}:${path}`;
      if (reported.current.has(key)) return;
      reported.current.add(key);
      void reportWebVital(name, value, path);
    };

    if ('PerformanceObserver' in window) {
      try {
        const lcpObs = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1] as PerformanceEntry & { startTime?: number };
          if (last?.startTime) reportOnce('lcp', Math.round(last.startTime));
        });
        lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
      } catch {
        /* unsupported */
      }

      try {
        let cls = 0;
        const clsObs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as Array<PerformanceEntry & { value?: number; hadRecentInput?: boolean }>) {
            if (!entry.hadRecentInput && entry.value) cls += entry.value;
          }
        });
        clsObs.observe({ type: 'layout-shift', buffered: true });
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden' && cls > 0) {
            reportOnce('cls', Math.round(cls * 1000) / 1000);
          }
        });
      } catch {
        /* unsupported */
      }

      try {
        const inpObs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as Array<PerformanceEntry & { duration?: number }>) {
            if (entry.duration) reportOnce('inp', Math.round(entry.duration));
          }
        });
        inpObs.observe({ type: 'event', buffered: true, durationThreshold: 40 } as PerformanceObserverInit);
      } catch {
        /* unsupported */
      }

      try {
        const fcpObs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.name === 'first-contentful-paint') {
              reportOnce('fcp', Math.round(entry.startTime));
            }
          }
        });
        fcpObs.observe({ type: 'paint', buffered: true });
      } catch {
        /* unsupported */
      }
    }

    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (nav?.responseStart) {
      reportOnce('ttfb', Math.round(nav.responseStart));
    }
  }, []);

  return null;
}
