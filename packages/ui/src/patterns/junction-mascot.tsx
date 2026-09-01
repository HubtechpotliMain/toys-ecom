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
  focus: 'Guddu is watching you fill in the form.',
  typing: 'Guddu is watching you fill in the form.',
  valid: 'Guddu is happy — that looks right.',
  loading: 'Signing you in.',
  success: 'Signed in.',
  error: 'Something went wrong signing in.',
};

/**
 * "Guddu, the Junction Conductor" — Khilona Junction's own mascot.
 *
 * An original character: a toy-train station conductor. Deliberately NOT a
 * licensed cartoon and not a generic 3D blob — flat vector geometry, four
 * brand colours, and the same squared cap silhouette as the wordmark's train.
 *
 * Lives in @repo/ui so the storefront and the admin panel render ONE
 * implementation rather than two drifting copies.
 *
 * Plain server component: one inline SVG, no client JavaScript, no animation
 * library, no Rive/Lottie runtime. State arrives as a prop and is expressed
 * purely through a `data-state` attribute that CSS keys off, so the whole
 * interactive character costs zero extra bytes of JS on a page whose job is to
 * load fast and take one credential.
 *
 * Styles ship as a scoped <style> block rather than a CSS module: this package
 * is consumed by two Next apps via `transpilePackages` and contains no other
 * CSS modules, so an inline stylesheet keeps it portable with no per-app build
 * configuration. Class names are `kjm-` prefixed to stay collision-free.
 */

const STYLES = `
.kjm-root { width: 100%; height: auto; display: block; overflow: visible; }

/* Breathing — always on, very small */
.kjm-body { transform-origin: 100px 150px; animation: kjm-breathe 4.2s ease-in-out infinite; }
@keyframes kjm-breathe {
  0%, 100% { transform: translateY(0) scaleY(1); }
  50% { transform: translateY(-1.5px) scaleY(1.012); }
}

/* Head tilts toward the field on focus, tips back on error */
.kjm-head { transform-origin: 100px 108px; transition: transform 420ms cubic-bezier(0.22,1,0.36,1); }
.kjm-root[data-state='focus'] .kjm-head,
.kjm-root[data-state='typing'] .kjm-head { transform: rotate(4deg) translateY(2px); }
.kjm-root[data-state='valid'] .kjm-head,
.kjm-root[data-state='success'] .kjm-head { transform: rotate(-2deg) translateY(-2px); }
.kjm-root[data-state='error'] .kjm-head { transform: rotate(-5deg); }

/* Eyes */
.kjm-pupils { transition: transform 300ms cubic-bezier(0.22,1,0.36,1); }
.kjm-root[data-state='focus'] .kjm-pupils { transform: translate(2.5px, 3px); }
.kjm-root[data-state='typing'] .kjm-pupils { transform: translate(3.5px, 3.5px); }
.kjm-root[data-state='loading'] .kjm-pupils { animation: kjm-glance 1.1s ease-in-out infinite alternate; }
@keyframes kjm-glance {
  from { transform: translate(-3px, 1px); }
  to { transform: translate(3px, 1px); }
}

.kjm-lids { transform-origin: 100px 104px; animation: kjm-blink 6.5s infinite; }
@keyframes kjm-blink {
  0%, 92%, 100% { transform: scaleY(0); }
  94%, 97% { transform: scaleY(1); }
}
.kjm-root[data-state='success'] .kjm-lids { animation: none; transform: scaleY(1); }

/* Mouths — one path per mood, cross-faded */
.kjm-mouth { opacity: 0; transition: opacity 220ms ease-out; }
.kjm-root[data-state='idle'] .kjm-mouthIdle,
.kjm-root[data-state='focus'] .kjm-mouthIdle,
.kjm-root[data-state='loading'] .kjm-mouthIdle,
.kjm-root[data-state='typing'] .kjm-mouthCurious,
.kjm-root[data-state='valid'] .kjm-mouthHappy,
.kjm-root[data-state='success'] .kjm-mouthHappy,
.kjm-root[data-state='error'] .kjm-mouthConcerned { opacity: 1; }

.kjm-brows { opacity: 0; transition: opacity 220ms ease-out; }
.kjm-root[data-state='error'] .kjm-brows { opacity: 1; }

/* Signal paddle — raised to wave you through */
.kjm-paddle {
  transform-origin: 152px 138px;
  transform: rotate(16deg);
  transition: transform 480ms cubic-bezier(0.34,1.56,0.64,1);
}
.kjm-root[data-state='valid'] .kjm-paddle,
.kjm-root[data-state='success'] .kjm-paddle { transform: rotate(-32deg); }
.kjm-root[data-state='loading'] .kjm-paddle { animation: kjm-wave 900ms ease-in-out infinite alternate; }
@keyframes kjm-wave {
  from { transform: rotate(6deg); }
  to { transform: rotate(-16deg); }
}

/* Loading — a toy train shunts along the track */
.kjm-train, .kjm-track { opacity: 0; transition: opacity 200ms ease-out; }
.kjm-root[data-state='loading'] .kjm-track { opacity: 1; }
.kjm-root[data-state='loading'] .kjm-train { opacity: 1; animation: kjm-shunt 1.5s linear infinite; }
@keyframes kjm-shunt {
  from { transform: translateX(-46px); }
  to { transform: translateX(58px); }
}

/* Success — three sparks pop outward, once */
.kjm-spark { opacity: 0; transform-origin: 100px 100px; }
.kjm-root[data-state='success'] .kjm-spark { animation: kjm-pop 700ms cubic-bezier(0.22,1,0.36,1) forwards; }
.kjm-root[data-state='success'] .kjm-spark:nth-of-type(2) { animation-delay: 80ms; }
.kjm-root[data-state='success'] .kjm-spark:nth-of-type(3) { animation-delay: 160ms; }
@keyframes kjm-pop {
  0% { opacity: 0; transform: scale(0.3); }
  45% { opacity: 1; transform: scale(1.15); }
  100% { opacity: 0; transform: scale(1.5) translateY(-10px); }
}

/* Error — one short shake, never looping */
.kjm-root[data-state='error'] .kjm-body { animation: kjm-shake 420ms ease-in-out 1; }
@keyframes kjm-shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-4px); }
  75% { transform: translateX(4px); }
}

@media (prefers-reduced-motion: reduce) {
  .kjm-body, .kjm-head, .kjm-pupils, .kjm-lids,
  .kjm-paddle, .kjm-train, .kjm-spark, .kjm-mouth, .kjm-brows {
    animation: none !important;
    transition: none !important;
  }
  .kjm-lids { transform: scaleY(0); }
}
`;

export function JunctionMascot({
  state = 'idle',
  className,
}: {
  state?: MascotState;
  className?: string;
}) {
  return (
    <div className={className}>
      <style dangerouslySetInnerHTML={{ __html: STYLES }} />
      <svg
        viewBox="0 0 200 175"
        className="kjm-root"
        data-state={state}
        role="img"
        aria-label={STATUS_LABEL[state]}
      >
        <g className="kjm-body">
          {/* Track + shunting toy train (loading only) */}
          <g className="kjm-track">
            <rect x="18" y="163" width="164" height="2.5" rx="1.25" fill="#111827" opacity="0.18" />
            {[26, 46, 66, 86, 106, 126, 146, 166].map((x) => (
              <rect key={x} x={x} y="160" width="2.5" height="9" rx="1" fill="#111827" opacity="0.14" />
            ))}
          </g>
          <g className="kjm-train">
            <rect x="86" y="148" width="24" height="13" rx="3" fill="#F97316" />
            <rect x="104" y="141" width="10" height="9" rx="2" fill="#F97316" />
            <rect x="90" y="151" width="7" height="6" rx="1.5" fill="#FFF7E0" />
            <circle cx="93" cy="163" r="3.6" fill="#111827" />
            <circle cx="107" cy="163" r="3.6" fill="#111827" />
          </g>

          {/* Torso + uniform */}
          <path d="M62 175v-18c0-14 17-24 38-24s38 10 38 24v18Z" fill="#1E3A5F" />
          <path d="M100 133 84 152l16 8 16-8Z" fill="#FFF7E0" />
          <circle cx="100" cy="158" r="2.4" fill="#FFEA00" />
          <circle cx="100" cy="168" r="2.4" fill="#FFEA00" />

          {/* Raised signal paddle */}
          <g className="kjm-paddle">
            <rect x="149" y="112" width="4.5" height="30" rx="2.2" fill="#8B5E34" />
            <circle cx="151.5" cy="110" r="11" fill="#FFEA00" stroke="#111827" strokeWidth="3" />
          </g>
          <path d="M132 146c8-4 15-12 18-20" stroke="#1E3A5F" strokeWidth="12" strokeLinecap="round" fill="none" />

          <g className="kjm-head">
            <circle cx="70" cy="110" r="7" fill="#E8B58A" />
            <circle cx="130" cy="110" r="7" fill="#E8B58A" />

            <rect x="70" y="80" width="60" height="56" rx="24" fill="#F2C9A0" />

            {/* Cap — squared crown echoing the wordmark's train roof */}
            <path d="M68 84c0-16 14-26 32-26s32 10 32 26Z" fill="#1E3A5F" />
            <rect x="66" y="82" width="68" height="8" rx="4" fill="#FFEA00" />
            <path d="M64 90h30c0 6-7 10-16 10s-14-4-14-10Z" fill="#111827" opacity="0.85" />
            <path d="m100 64 2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.8Z" fill="#FFEA00" />

            <g className="kjm-brows">
              <path d="M82 98l12 4" stroke="#5B3A21" strokeWidth="3" strokeLinecap="round" />
              <path d="M118 98l-12 4" stroke="#5B3A21" strokeWidth="3" strokeLinecap="round" />
            </g>

            <g>
              <circle cx="88" cy="107" r="6" fill="#FFFFFF" />
              <circle cx="112" cy="107" r="6" fill="#FFFFFF" />
              <g className="kjm-pupils">
                <circle cx="88" cy="107" r="3.2" fill="#111827" />
                <circle cx="112" cy="107" r="3.2" fill="#111827" />
              </g>
              <g className="kjm-lids">
                <circle cx="88" cy="107" r="6.4" fill="#F2C9A0" />
                <circle cx="112" cy="107" r="6.4" fill="#F2C9A0" />
                <path d="M82 107h12M106 107h12" stroke="#5B3A21" strokeWidth="2.4" strokeLinecap="round" />
              </g>
            </g>

            <circle cx="80" cy="118" r="4.5" fill="#E88B6A" opacity="0.35" />
            <circle cx="120" cy="118" r="4.5" fill="#E88B6A" opacity="0.35" />

            <path className="kjm-mouth kjm-mouthIdle" d="M92 122q8 5 16 0" stroke="#5B3A21" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <ellipse className="kjm-mouth kjm-mouthCurious" cx="100" cy="123" rx="4" ry="4.6" fill="#5B3A21" />
            <path className="kjm-mouth kjm-mouthHappy" d="M89 120q11 12 22 0Z" fill="#5B3A21" />
            <path className="kjm-mouth kjm-mouthConcerned" d="M93 126q7-5 14 0" stroke="#5B3A21" strokeWidth="2.8" strokeLinecap="round" fill="none" />
          </g>

          <g>
            <circle className="kjm-spark" cx="62" cy="72" r="4" fill="#FFEA00" />
            <circle className="kjm-spark" cx="140" cy="66" r="3.2" fill="#F97316" />
            <circle className="kjm-spark" cx="152" cy="90" r="3.6" fill="#FFEA00" />
          </g>
        </g>
      </svg>
    </div>
  );
}
