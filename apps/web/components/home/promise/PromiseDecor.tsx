/** Subtle railway / toy atmosphere for The Khilona Junction Promise. */
export function PromiseDecor() {
  const ink = '#0B1220';
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.055]" aria-hidden>
      {/* Ticket */}
      <svg className="absolute left-[5%] top-[12%] h-10 w-14 md:h-12 md:w-16" viewBox="0 0 80 56" fill="none">
        <rect x="4" y="8" width="72" height="40" rx="6" stroke={ink} strokeWidth="2" strokeDasharray="4 3" />
        <circle cx="4" cy="28" r="6" fill="#FFFBE8" stroke={ink} strokeWidth="2" />
        <circle cx="76" cy="28" r="6" fill="#FFFBE8" stroke={ink} strokeWidth="2" />
      </svg>

      {/* Star */}
      <svg className="absolute right-[8%] top-[10%] h-7 w-7 md:h-9 md:w-9" viewBox="0 0 40 40" fill={ink}>
        <path d="M20 2l5 12h13l-10 8 4 13-12-8-12 8 4-13-10-8h13z" />
      </svg>

      {/* Tiny star */}
      <svg className="absolute left-[42%] top-[8%] h-4 w-4" viewBox="0 0 18 18" fill={ink}>
        <path d="M9 1l2 6h6l-5 3.5 2 6L9 13l-5 3.5 2-6L1 7h6z" />
      </svg>

      {/* Teddy */}
      <svg
        className="absolute bottom-[22%] left-[6%] h-10 w-10 md:h-11 md:w-11"
        viewBox="0 0 48 48"
        fill="none"
        stroke={ink}
        strokeWidth="2"
      >
        <circle cx="14" cy="12" r="7" />
        <circle cx="34" cy="12" r="7" />
        <circle cx="24" cy="26" r="14" />
      </svg>

      {/* Puzzle */}
      <svg
        className="absolute bottom-[18%] right-[7%] h-9 w-9 md:h-10 md:w-10"
        viewBox="0 0 44 44"
        fill="none"
        stroke={ink}
        strokeWidth="2"
      >
        <path d="M6 6h12v6a4 4 0 108 0V6h12v12h-6a4 4 0 100 8h6v12H26v-6a4 4 0 10-8 0v6H6V26h6a4 4 0 100-8H6V6z" />
      </svg>

      {/* Train silhouette */}
      <svg
        className="absolute right-[18%] top-[38%] hidden h-8 w-16 md:block"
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

      {/* Soft dots */}
      <div
        className="absolute inset-0 opacity-50"
        style={{
          backgroundImage: 'radial-gradient(rgba(11,18,32,0.07) 0.55px, transparent 0.55px)',
          backgroundSize: '14px 14px',
        }}
      />
    </div>
  );
}

/** Editorial station scene — child + teddy waiting for the toy train. */
export function PromiseIllustration({ className }: { className?: string }) {
  return (
    <div className={className} role="img" aria-label="Toy train arriving at a cheerful station platform">
      <svg viewBox="0 0 420 200" className="mx-auto h-auto w-full max-w-lg" fill="none">
        {/* Soft ground glow */}
        <ellipse cx="210" cy="168" rx="160" ry="18" fill="#FFD400" opacity="0.18" />

        {/* Station canopy */}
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

        {/* Platform */}
        <rect x="48" y="128" width="324" height="10" rx="2" fill="#0B1220" opacity="0.08" />
        <path d="M48 138h324" stroke="#0B1220" strokeWidth="2" opacity="0.2" />

        {/* Tracks */}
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

        {/* Train */}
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
          {/* Gift box on train */}
          <rect x="64" y="-2" width="18" height="14" rx="1.5" fill="#FFD400" stroke="#0B1220" strokeWidth="1.25" />
          <path d="M64 5h18M73 -2v14" stroke="#0B1220" strokeWidth="1.25" />
        </g>

        {/* Child + teddy waiting */}
        <g transform="translate(78,78)">
          {/* Teddy */}
          <circle cx="18" cy="22" r="10" fill="#FFF8DC" stroke="#0B1220" strokeWidth="1.5" />
          <circle cx="12" cy="14" r="4.5" fill="#FFF8DC" stroke="#0B1220" strokeWidth="1.5" />
          <circle cx="24" cy="14" r="4.5" fill="#FFF8DC" stroke="#0B1220" strokeWidth="1.5" />
          <circle cx="15" cy="21" r="1.2" fill="#0B1220" />
          <circle cx="21" cy="21" r="1.2" fill="#0B1220" />
          {/* Child */}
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

        {/* Signal */}
        <g transform="translate(360,70)">
          <rect x="6" y="0" width="4" height="58" fill="#0B1220" opacity="0.25" />
          <circle cx="8" cy="10" r="6" fill="#FFD400" stroke="#0B1220" strokeWidth="1.5" />
          <circle cx="8" cy="26" r="6" fill="#FFF8DC" stroke="#0B1220" strokeWidth="1.5" />
        </g>
      </svg>
    </div>
  );
}
