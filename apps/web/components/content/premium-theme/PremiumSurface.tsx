'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Official Khilona Junction informational surface — maps to design tokens (cream + spark). */
export const PREMIUM_THEME = {
  ink: 'hsl(var(--surface-ink))',
  muted: 'hsl(var(--surface-ink-muted))',
  cream: 'hsl(var(--surface-cream))',
  creamAlt: 'hsl(var(--color-spark-100, 48 100% 85%))',
  creamHero: 'hsl(var(--surface-cream))',
  gold: 'hsl(var(--color-spark-500))',
  goldHover: 'hsl(var(--color-spark-600))',
  white: 'hsl(var(--surface-snow))',
  navy: 'hsl(var(--surface-ink))',
} as const;

export function PremiumDoodles({ className }: { className?: string }) {
  return (
    <div
      className={cn('pointer-events-none absolute inset-0 overflow-hidden opacity-[0.07]', className)}
      aria-hidden
    >
      <span className="absolute left-[7%] top-[8%]">
        <svg width="36" height="36" viewBox="0 0 36 36" fill={PREMIUM_THEME.ink}>
          <circle cx="18" cy="14" r="8" />
          <ellipse cx="18" cy="28" rx="12" ry="6" />
        </svg>
      </span>
      <span className="absolute right-[9%] top-[14%]">
        <svg width="28" height="28" viewBox="0 0 28 28" fill={PREMIUM_THEME.ink}>
          <path d="M14 2l3 9h9l-7 5 3 9-8-6-8 6 3-9-7-5h9l3-9z" />
        </svg>
      </span>
      <span className="absolute bottom-[16%] left-[14%]">
        <svg width="32" height="32" viewBox="0 0 32 32" fill={PREMIUM_THEME.ink}>
          <rect x="14" y="2" width="4" height="14" rx="1" />
          <path d="M16 4l4 10h10l-8 6 3 10-9-7-9 7 3-10-8-6h10z" opacity="0.9" />
        </svg>
      </span>
      <span className="absolute bottom-[10%] right-[18%]">
        <svg width="40" height="24" viewBox="0 0 40 24" fill={PREMIUM_THEME.ink}>
          <rect x="2" y="2" width="10" height="10" rx="1" />
          <rect x="14" y="2" width="10" height="10" rx="1" />
          <rect x="8" y="12" width="10" height="10" rx="1" />
        </svg>
      </span>
      <span className="absolute left-[48%] top-[42%]">
        <svg width="18" height="18" viewBox="0 0 18 18" fill={PREMIUM_THEME.ink}>
          <path d="M9 1l2 6h6l-5 3.5 2 6L9 13l-5 3.5 2-6L1 7h6z" />
        </svg>
      </span>
      {/* soft noise via CSS gradient dots */}
      <div
        className="absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            'radial-gradient(rgba(11,18,32,0.06) 0.6px, transparent 0.6px)',
          backgroundSize: '12px 12px',
        }}
      />
    </div>
  );
}

export function PremiumRadialGlows() {
  return (
    <>
      <div
        className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-spark-500/35 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -bottom-28 -left-20 h-72 w-72 rounded-full bg-spark-600/25 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute left-1/3 top-1/4 h-56 w-56 rounded-full bg-white/40 blur-3xl"
        aria-hidden
      />
    </>
  );
}

interface PremiumSurfaceProps {
  children: ReactNode;
  className?: string;
  /** hero | body | full */
  variant?: 'hero' | 'body' | 'full';
}

export function PremiumSurface({ children, className, variant = 'body' }: PremiumSurfaceProps) {
  const bg =
    variant === 'hero'
      ? `linear-gradient(180deg, ${PREMIUM_THEME.creamHero} 0%, ${PREMIUM_THEME.white} 100%)`
      : variant === 'full'
        ? `linear-gradient(180deg, ${PREMIUM_THEME.creamHero} 0%, ${PREMIUM_THEME.cream} 40%, ${PREMIUM_THEME.creamAlt} 100%)`
        : `linear-gradient(180deg, ${PREMIUM_THEME.cream} 0%, ${PREMIUM_THEME.creamAlt} 100%)`;

  return (
    <div className={cn('relative overflow-hidden', className)} style={{ background: bg, color: PREMIUM_THEME.ink }}>
      <PremiumRadialGlows />
      <PremiumDoodles />
      <div className="relative z-[1]">{children}</div>
    </div>
  );
}

export function PremiumTrackDivider({ dark = false, className }: { dark?: boolean; className?: string }) {
  const color = dark ? 'rgba(255,255,255,0.28)' : 'rgba(11,18,32,0.18)';
  return (
    <div className={cn('relative my-2 h-5 w-full overflow-hidden', className)} aria-hidden>
      <div className="absolute inset-x-0 top-[40%] h-[2px]" style={{ backgroundColor: color }} />
      <div className="absolute inset-x-0 top-[60%] h-[2px]" style={{ backgroundColor: color }} />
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
