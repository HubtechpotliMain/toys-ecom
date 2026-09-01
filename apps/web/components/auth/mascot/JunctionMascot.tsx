import styles from './junction-mascot.module.css';

export type MascotState =
  | 'idle'
  | 'focus'
  | 'typing'
  | 'valid'
  | 'loading'
  | 'success'
  | 'error';

const STATUS_LABEL: Record<MascotState, string> = {
  idle: 'Guddu the station conductor is waiting at the junction.',
  focus: 'Guddu is watching you enter your email.',
  typing: 'Guddu is watching you enter your email.',
  valid: 'Guddu is happy — that email looks right.',
  loading: 'Sending your code.',
  success: 'Signed in.',
  error: 'Something went wrong signing in.',
};

/**
 * Guddu, the Khilona Junction conductor — an original brand mascot.
 *
 * This is a plain server component: one inline SVG, no client JavaScript, no
 * animation library, no Rive/Lottie runtime. State comes in as a prop and is
 * expressed entirely through a `data-state` attribute that CSS keys off, so
 * the whole interactive character costs zero extra bytes of JS on a page
 * whose job is to load fast and take one email address.
 *
 * The state machine (idle → focus → typing → valid → loading → success/error)
 * is driven by LoginForm.
 */
export function JunctionMascot({
  state = 'idle',
  className,
}: {
  state?: MascotState;
  className?: string;
}) {
  return (
    <div className={className}>
      <svg
        viewBox="0 0 200 175"
        className={styles.root}
        data-state={state}
        role="img"
        aria-label={STATUS_LABEL[state]}
      >
        <g className={styles.body}>
          {/* ── Track + shunting toy train (loading only) ── */}
          <g className={styles.track}>
            <rect x="18" y="163" width="164" height="2.5" rx="1.25" fill="#111827" opacity="0.18" />
            {[26, 46, 66, 86, 106, 126, 146, 166].map((x) => (
              <rect key={x} x={x} y="160" width="2.5" height="9" rx="1" fill="#111827" opacity="0.14" />
            ))}
          </g>
          <g className={styles.train}>
            <rect x="86" y="148" width="24" height="13" rx="3" fill="#F97316" />
            <rect x="104" y="141" width="10" height="9" rx="2" fill="#F97316" />
            <rect x="90" y="151" width="7" height="6" rx="1.5" fill="#FFF7E0" />
            <circle cx="93" cy="163" r="3.6" fill="#111827" />
            <circle cx="107" cy="163" r="3.6" fill="#111827" />
          </g>

          {/* ── Torso + uniform ── */}
          <path
            d="M62 175v-18c0-14 17-24 38-24s38 10 38 24v18Z"
            fill="#1E3A5F"
          />
          {/* Lapels */}
          <path d="M100 133 84 152l16 8 16-8Z" fill="#FFF7E0" />
          {/* Brass buttons */}
          <circle cx="100" cy="158" r="2.4" fill="#FFEA00" />
          <circle cx="100" cy="168" r="2.4" fill="#FFEA00" />

          {/* ── Raised signal paddle ── */}
          <g className={styles.paddle}>
            <rect x="149" y="112" width="4.5" height="30" rx="2.2" fill="#8B5E34" />
            <circle cx="151.5" cy="110" r="11" fill="#FFEA00" stroke="#111827" strokeWidth="3" />
          </g>
          {/* Arm to the paddle */}
          <path
            d="M132 146c8-4 15-12 18-20"
            stroke="#1E3A5F"
            strokeWidth="12"
            strokeLinecap="round"
            fill="none"
          />

          <g className={styles.head}>
            {/* Ears */}
            <circle cx="70" cy="110" r="7" fill="#E8B58A" />
            <circle cx="130" cy="110" r="7" fill="#E8B58A" />

            {/* Face */}
            <rect x="70" y="80" width="60" height="56" rx="24" fill="#F2C9A0" />

            {/* Cap — squared crown echoing the wordmark's train roof */}
            <path d="M68 84c0-16 14-26 32-26s32 10 32 26Z" fill="#1E3A5F" />
            <rect x="66" y="82" width="68" height="8" rx="4" fill="#FFEA00" />
            <path d="M64 90h30c0 6-7 10-16 10s-14-4-14-10Z" fill="#111827" opacity="0.85" />
            {/* Cap star badge */}
            <path
              d="m100 64 2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.8Z"
              fill="#FFEA00"
            />

            {/* Brows (error only) */}
            <g className={styles.brows}>
              <path d="M82 98l12 4" stroke="#5B3A21" strokeWidth="3" strokeLinecap="round" />
              <path d="M118 98l-12 4" stroke="#5B3A21" strokeWidth="3" strokeLinecap="round" />
            </g>

            {/* Eyes */}
            <g>
              <circle cx="88" cy="107" r="6" fill="#FFFFFF" />
              <circle cx="112" cy="107" r="6" fill="#FFFFFF" />
              <g className={styles.pupils}>
                <circle cx="88" cy="107" r="3.2" fill="#111827" />
                <circle cx="112" cy="107" r="3.2" fill="#111827" />
              </g>
              {/* Lids — scaleY 0 → 1 to blink */}
              <g className={styles.lids}>
                <circle cx="88" cy="107" r="6.4" fill="#F2C9A0" />
                <circle cx="112" cy="107" r="6.4" fill="#F2C9A0" />
                <path d="M82 107h12M106 107h12" stroke="#5B3A21" strokeWidth="2.4" strokeLinecap="round" />
              </g>
            </g>

            {/* Cheeks */}
            <circle cx="80" cy="118" r="4.5" fill="#E88B6A" opacity="0.35" />
            <circle cx="120" cy="118" r="4.5" fill="#E88B6A" opacity="0.35" />

            {/* Mouths — one per mood, cross-faded by CSS */}
            <path
              className={`${styles.mouth} ${styles.mouthIdle}`}
              d="M92 122q8 5 16 0"
              stroke="#5B3A21"
              strokeWidth="2.8"
              strokeLinecap="round"
              fill="none"
            />
            <ellipse
              className={`${styles.mouth} ${styles.mouthCurious}`}
              cx="100"
              cy="123"
              rx="4"
              ry="4.6"
              fill="#5B3A21"
            />
            <path
              className={`${styles.mouth} ${styles.mouthHappy}`}
              d="M89 120q11 12 22 0Z"
              fill="#5B3A21"
            />
            <path
              className={`${styles.mouth} ${styles.mouthConcerned}`}
              d="M93 126q7-5 14 0"
              stroke="#5B3A21"
              strokeWidth="2.8"
              strokeLinecap="round"
              fill="none"
            />
          </g>

          {/* Success sparks */}
          <g>
            <circle className={styles.spark} cx="62" cy="72" r="4" fill="#FFEA00" />
            <circle className={styles.spark} cx="140" cy="66" r="3.2" fill="#F97316" />
            <circle className={styles.spark} cx="152" cy="90" r="3.6" fill="#FFEA00" />
          </g>
        </g>
      </svg>
    </div>
  );
}
