/** One decorative language: ticket, train, teddy — ~5% opacity. */
export function PromiseDecor() {
  const ink = '#0B1220';
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.05]" aria-hidden>
      <svg className="absolute left-[6%] top-[14%] h-11 w-16" viewBox="0 0 80 56" fill="none">
        <rect x="4" y="8" width="72" height="40" rx="6" stroke={ink} strokeWidth="2" strokeDasharray="4 3" />
        <circle cx="4" cy="28" r="6" fill="#FFFBE8" stroke={ink} strokeWidth="2" />
        <circle cx="76" cy="28" r="6" fill="#FFFBE8" stroke={ink} strokeWidth="2" />
      </svg>

      <svg
        className="absolute right-[7%] top-[22%] h-8 w-16"
        viewBox="0 0 64 32"
        fill="none"
        stroke={ink}
        strokeWidth="1.75"
      >
        <rect x="4" y="8" width="36" height="14" rx="2" />
        <path d="M40 12h10l6 6v4H40V12z" />
        <circle cx="14" cy="26" r="4" />
        <circle cx="30" cy="26" r="4" />
        <circle cx="48" cy="26" r="3" />
      </svg>

      <svg
        className="absolute bottom-[28%] left-[8%] h-11 w-11"
        viewBox="0 0 48 48"
        fill="none"
        stroke={ink}
        strokeWidth="2"
      >
        <circle cx="14" cy="12" r="7" />
        <circle cx="34" cy="12" r="7" />
        <circle cx="24" cy="26" r="14" />
      </svg>

      <svg className="absolute bottom-[20%] right-[10%] h-10 w-14" viewBox="0 0 80 56" fill="none">
        <rect x="4" y="8" width="72" height="40" rx="6" stroke={ink} strokeWidth="2" strokeDasharray="4 3" />
        <circle cx="4" cy="28" r="6" fill="#FFFBE8" stroke={ink} strokeWidth="2" />
        <circle cx="76" cy="28" r="6" fill="#FFFBE8" stroke={ink} strokeWidth="2" />
      </svg>

      <svg
        className="absolute left-[48%] top-[42%] hidden h-7 w-14 md:block"
        viewBox="0 0 64 32"
        fill="none"
        stroke={ink}
        strokeWidth="1.75"
      >
        <rect x="4" y="8" width="36" height="14" rx="2" />
        <path d="M40 12h10l6 6v4H40V12z" />
        <circle cx="14" cy="26" r="4" />
        <circle cx="30" cy="26" r="4" />
        <circle cx="48" cy="26" r="3" />
      </svg>
    </div>
  );
}

/** Station scene — hero of the Promise section (~380–420px). */
export function PromiseIllustration({ className }: { className?: string }) {
  return (
    <div
      className={className}
      role="img"
      aria-label="Toy train arriving at a cheerful station platform"
    >
      <svg
        viewBox="0 0 420 200"
        className="mx-auto h-[min(42vw,280px)] w-full max-w-3xl sm:h-[320px] md:h-[380px] lg:h-[420px]"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
      >
        <ellipse cx="210" cy="168" rx="160" ry="18" fill="#FFD400" opacity="0.14" />

        <path d="M70 78h280" stroke="#0B1220" strokeWidth="2" strokeLinecap="round" opacity="0.35" />
        <path d="M90 78V58h240v20" stroke="#0B1220" strokeWidth="2" strokeLinejoin="round" opacity="0.45" />
        <path d="M100 58l20-14h180l20 14" stroke="#0B1220" strokeWidth="2" strokeLinejoin="round" />
        <rect x="188" y="42" width="44" height="16" rx="3" fill="#FFD400" opacity="0.9" />
        <text
          x="210"
          y="54"
          textAnchor="middle"
          fill="#0B1220"
          fontSize="9"
          fontWeight="700"
          fontFamily="system-ui,sans-serif"
        >
          KJ
        </text>

        <rect x="48" y="128" width="324" height="10" rx="2" fill="#0B1220" opacity="0.08" />
        <path d="M48 138h324" stroke="#0B1220" strokeWidth="2" opacity="0.2" />

        <path d="M40 152h340" stroke="#0B1220" strokeWidth="2" opacity="0.25" />
        <path d="M40 160h340" stroke="#0B1220" strokeWidth="2" opacity="0.25" />
        {Array.from({ length: 14 }).map((_, i) => (
          <path
            key={i}
            d={`M${52 + i * 24} 148v16`}
            stroke="#0B1220"
            strokeWidth="2.5"
            opacity="0.18"
          />
        ))}

        <g transform="translate(210,108)">
          <rect x="0" y="8" width="88" height="32" rx="4" fill="#FFF8DC" stroke="#0B1220" strokeWidth="1.75" />
          <rect x="88" y="14" width="36" height="26" rx="3" fill="#FFD400" stroke="#0B1220" strokeWidth="1.75" />
          <rect x="10" y="14" width="16" height="12" rx="1.5" fill="#FFFBE8" stroke="#0B1220" strokeWidth="1.25" />
          <rect x="32" y="14" width="16" height="12" rx="1.5" fill="#FFFBE8" stroke="#0B1220" strokeWidth="1.25" />
          <rect x="54" y="14" width="16" height="12" rx="1.5" fill="#FFFBE8" stroke="#0B1220" strokeWidth="1.25" />
          <rect x="96" y="20" width="14" height="10" rx="1" fill="#FFFBE8" stroke="#0B1220" strokeWidth="1.25" />
          <circle cx="22" cy="42" r="7" fill="#FFF8DC" stroke="#0B1220" strokeWidth="1.75" />
          <circle cx="52" cy="42" r="7" fill="#FFF8DC" stroke="#0B1220" strokeWidth="1.75" />
          <circle cx="82" cy="42" r="7" fill="#FFF8DC" stroke="#0B1220" strokeWidth="1.75" />
          <circle cx="110" cy="42" r="5.5" fill="#FFF8DC" stroke="#0B1220" strokeWidth="1.75" />
          <path d="M124 20h10l8 10v10h-18V20z" fill="#0B1220" opacity="0.12" stroke="#0B1220" strokeWidth="1.5" />
          <rect x="64" y="-2" width="18" height="14" rx="1.5" fill="#FFD400" stroke="#0B1220" strokeWidth="1.25" />
          <path d="M64 5h18M73 -2v14" stroke="#0B1220" strokeWidth="1.25" />
        </g>

        <g transform="translate(78,78)">
          <circle cx="18" cy="22" r="10" fill="#FFF8DC" stroke="#0B1220" strokeWidth="1.5" />
          <circle cx="12" cy="14" r="4.5" fill="#FFF8DC" stroke="#0B1220" strokeWidth="1.5" />
          <circle cx="24" cy="14" r="4.5" fill="#FFF8DC" stroke="#0B1220" strokeWidth="1.5" />
          <circle cx="15" cy="21" r="1.2" fill="#0B1220" />
          <circle cx="21" cy="21" r="1.2" fill="#0B1220" />
          <circle cx="48" cy="18" r="9" fill="#FFFBE8" stroke="#0B1220" strokeWidth="1.5" />
          <path
            d="M36 48c2-12 6-18 12-18s10 6 12 18"
            fill="#FFD400"
            stroke="#0B1220"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M42 16h12" stroke="#0B1220" strokeWidth="1.5" strokeLinecap="round" opacity="0.35" />
        </g>

        <g transform="translate(360,70)">
          <rect x="6" y="0" width="4" height="58" fill="#0B1220" opacity="0.25" />
          <circle cx="8" cy="10" r="6" fill="#FFD400" stroke="#0B1220" strokeWidth="1.5" />
          <circle cx="8" cy="26" r="6" fill="#FFF8DC" stroke="#0B1220" strokeWidth="1.5" />
        </g>
      </svg>
    </div>
  );
}

/** Soft railway bridge into the next homepage band. */
export function PromiseRailTransition() {
  return (
    <div className="relative mt-10 w-full px-4 md:mt-12" aria-hidden>
      <div className="mx-auto max-w-3xl">
        <div className="h-px bg-foreground/10" />
        <div className="relative my-2 flex items-center justify-center">
          <div
            className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, rgba(11,18,32,0.16) 0 10px, transparent 10px 22px)',
            }}
          />
          <svg className="relative z-[1] h-4 w-8 text-foreground/40" viewBox="0 0 28 12" fill="none">
            <rect x="1" y="2" width="16" height="7" rx="1.5" fill="currentColor" opacity="0.85" />
            <path d="M17 4h5l3 3v2H17V4z" fill="#FFD400" stroke="currentColor" strokeWidth="0.8" />
            <circle cx="6" cy="10" r="1.6" fill="currentColor" />
            <circle cx="13" cy="10" r="1.6" fill="currentColor" />
            <circle cx="22" cy="10" r="1.3" fill="currentColor" />
          </svg>
        </div>
        <div className="h-px bg-foreground/10" />
      </div>
    </div>
  );
}
