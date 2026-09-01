import styles from './auth-background.module.css';

/**
 * Layered backdrop for the auth screens.
 *
 * Replaces a single flat five-stop rainbow gradient dotted with twelve
 * emoji glyphs — emoji render differently on every platform (Segoe UI Emoji
 * vs Apple Color Emoji vs Noto), so the page literally looked like a
 * different design per device, and twelve independently animated spans was
 * twelve compositor layers for decoration.
 *
 * Three deliberate layers instead:
 *   1. a warm two-stop wash — brand cream into a soft blush
 *   2. two large, low-opacity radial "lights" for depth
 *   3. a small set of original vector toys, drawn once as an SVG sprite,
 *      hidden below `md` because on a phone the form should own the screen
 *
 * No motion at all: the mascot is the thing that moves.
 */
export function AuthBackground() {
  return (
    <div className={styles.root} aria-hidden>
      <div className={styles.wash} />
      <div className={styles.glowWarm} />
      <div className={styles.glowCool} />

      <svg className={styles.toys} viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        {/* Ferris wheel */}
        <g transform="translate(150 180)" stroke="#B4530A" strokeWidth="3" fill="none" opacity="0.16">
          <circle r="72" />
          <circle r="14" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line
              key={deg}
              x1="0"
              y1="0"
              x2={72 * Math.cos((deg * Math.PI) / 180)}
              y2={72 * Math.sin((deg * Math.PI) / 180)}
            />
          ))}
          <path d="M-40 100 0 14 40 100" />
        </g>

        {/* Building blocks */}
        <g transform="translate(1210 640)" opacity="0.15">
          <rect x="0" y="60" width="62" height="62" rx="8" fill="#B4530A" />
          <rect x="70" y="60" width="62" height="62" rx="8" fill="#8A6A12" />
          <rect x="35" y="-4" width="62" height="62" rx="8" fill="#B4530A" />
        </g>

        {/* Toy train */}
        <g transform="translate(1180 190)" opacity="0.14" fill="#8A6A12">
          <rect x="0" y="30" width="96" height="40" rx="8" />
          <rect x="72" y="4" width="34" height="30" rx="6" />
          <circle cx="22" cy="78" r="13" />
          <circle cx="74" cy="78" r="13" />
        </g>

        {/* Kite */}
        <g transform="translate(210 690)" opacity="0.15" stroke="#B4530A" strokeWidth="3" fill="none">
          <path d="M40 0 80 44 40 96 0 44Z" />
          <path d="M40 0v96M0 44h80" />
          <path d="M40 96q18 22 0 42t0 34" />
        </g>

      </svg>
    </div>
  );
}
