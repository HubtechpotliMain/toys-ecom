'use client';

import { motion, useReducedMotion } from 'framer-motion';

function TrainSvg({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 120 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect x="8" y="10" width="72" height="22" rx="4" fill="#0B1220" />
      <rect x="14" y="14" width="14" height="10" rx="1.5" fill="#FFD400" />
      <rect x="34" y="14" width="14" height="10" rx="1.5" fill="#FFD400" />
      <rect x="54" y="14" width="14" height="10" rx="1.5" fill="#FFD400" />
      <path d="M80 14h18l10 10v8H80V14Z" fill="#0B1220" />
      <circle cx="26" cy="34" r="5" fill="#394150" stroke="#FFD400" strokeWidth="2" />
      <circle cx="58" cy="34" r="5" fill="#394150" stroke="#FFD400" strokeWidth="2" />
      <circle cx="92" cy="34" r="5" fill="#394150" stroke="#FFD400" strokeWidth="2" />
      <rect x="96" y="18" width="6" height="8" rx="1" fill="#FFC400" />
    </svg>
  );
}

/** Slow train pass along the top border every ~25s */
export function FooterTrainMarquee() {
  const reduce = useReducedMotion();

  return (
    <div
      className="relative h-11 overflow-hidden border-b"
      style={{ backgroundColor: '#FFD400', borderColor: 'rgba(11,18,32,0.12)' }}
      aria-hidden
    >
      <div
        className="pointer-events-none absolute inset-x-0 bottom-1 h-[3px] opacity-50"
        style={{
          backgroundImage:
            'repeating-linear-gradient(90deg, #0B1220 0 16px, transparent 16px 26px)',
        }}
      />
      {/*
        One element tree AND one initial transform for both motion preferences,
        never a `reduce ? A : B` swap.

        useReducedMotion() returns null during SSR and its real value after
        mount. Branching on it rendered a bare <svg> on the server and a
        <div><svg></div> on the client — a hydration mismatch that threw away
        and re-rendered the whole footer subtree on every page showing it.
        `initial` has to match for the same reason: it is serialised into the
        SSR style attribute, so it cannot depend on a value the server does not
        have. Only `animate`/`transition` vary, and those run after mount —
        reduced motion parks the train mid-bar instantly instead of driving it
        across.
      */}
      <motion.div
        className="absolute top-1/2 will-change-transform"
        style={{ y: '-50%' }}
        initial={{ x: '-12%' }}
        animate={reduce ? { x: '50vw' } : { x: '112vw' }}
        transition={
          reduce
            ? { duration: 0 }
            : { duration: 18, ease: 'linear', repeat: Infinity, repeatDelay: 8 }
        }
      >
        <TrainSvg className="h-7 w-auto" />
      </motion.div>
    </div>
  );
}

export function RailwayTrackDivider({ dark = false }: { dark?: boolean }) {
  const color = dark ? 'rgba(255,255,255,0.28)' : 'rgba(11,18,32,0.22)';
  return (
    <div className="relative my-2 h-5 w-full overflow-hidden" aria-hidden>
      <div
        className="absolute inset-x-0 top-[40%] h-[2px]"
        style={{ backgroundColor: color }}
      />
      <div
        className="absolute inset-x-0 top-[60%] h-[2px]"
        style={{ backgroundColor: color }}
      />
      <div
        className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2"
        style={{
          backgroundImage: `repeating-linear-gradient(90deg, ${color} 0 8px, transparent 8px 20px)`,
          backgroundPosition: 'center',
          backgroundSize: '100% 2px',
          backgroundRepeat: 'repeat-x',
        }}
      />
    </div>
  );
}

export function StationSign({ label }: { label: string }) {
  return (
    <div className="mb-4 inline-flex items-center gap-2">
      <span
        className="inline-flex h-6 min-w-[1.75rem] items-center justify-center rounded-sm border-2 px-1 font-display text-[10px] font-bold tracking-wider"
        style={{ borderColor: '#0B1220', color: '#0B1220', backgroundColor: '#FFD400' }}
        aria-hidden
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
          <path d="M2 1.5v7l6-3.5L2 1.5Z" />
        </svg>
      </span>
      <h3
        className="font-display text-sm font-bold uppercase tracking-[0.14em]"
        style={{ color: '#0B1220' }}
      >
        {label}
      </h3>
    </div>
  );
}

function Doodle({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span className={className} aria-hidden>
      {children}
    </span>
  );
}

export function FooterDoodles() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.07]" aria-hidden>
      <Doodle className="absolute left-[7%] top-[10%]">
        <svg width="36" height="36" viewBox="0 0 36 36" fill="#0B1220">
          <circle cx="18" cy="14" r="8" />
          <ellipse cx="18" cy="28" rx="12" ry="6" />
        </svg>
      </Doodle>
      <Doodle className="absolute right-[10%] top-[16%]">
        <svg width="28" height="28" viewBox="0 0 28 28" fill="#0B1220">
          <path d="M14 2l3 9h9l-7 5 3 9-8-6-8 6 3-9-7-5h9l3-9z" />
        </svg>
      </Doodle>
      <Doodle className="absolute bottom-[18%] left-[16%]">
        <svg width="32" height="32" viewBox="0 0 32 32" fill="#0B1220">
          <path d="M16 4l4 10h10l-8 6 3 10-9-7-9 7 3-10-8-6h10z" opacity="0.9" />
          <rect x="14" y="2" width="4" height="14" rx="1" />
        </svg>
      </Doodle>
      <Doodle className="absolute bottom-[12%] right-[20%]">
        <svg width="40" height="24" viewBox="0 0 40 24" fill="#0B1220">
          <rect x="2" y="2" width="10" height="10" rx="1" />
          <rect x="14" y="2" width="10" height="10" rx="1" />
          <rect x="8" y="12" width="10" height="10" rx="1" />
        </svg>
      </Doodle>
    </div>
  );
}

export function TrainWatermark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 200 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect x="20" y="20" width="110" height="36" rx="6" fill="#0B1220" opacity="0.12" />
      <rect x="30" y="28" width="22" height="14" rx="2" fill="#0B1220" opacity="0.1" />
      <rect x="60" y="28" width="22" height="14" rx="2" fill="#0B1220" opacity="0.1" />
      <rect x="90" y="28" width="22" height="14" rx="2" fill="#0B1220" opacity="0.1" />
      <path d="M130 26h28l16 16v14H130V26Z" fill="#0B1220" opacity="0.12" />
      <circle cx="48" cy="62" r="8" fill="#0B1220" opacity="0.12" />
      <circle cx="98" cy="62" r="8" fill="#0B1220" opacity="0.12" />
      <circle cx="148" cy="62" r="8" fill="#0B1220" opacity="0.12" />
    </svg>
  );
}
