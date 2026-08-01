import type { PromiseIconId, PromiseStatIconId } from './promise-data';

/** Two-tone station icons — ink outline + accent fill. */
export function PromisePlatformIcon({
  id,
  accent,
  className,
}: {
  id: PromiseIconId;
  accent: string;
  className?: string;
}) {
  const ink = '#0B1220';

  switch (id) {
    case 'quality':
      return (
        <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden>
          <circle cx="20" cy="20" r="16" fill={accent} opacity="0.22" />
          <path
            d="M20 8l2.6 8H31l-6.8 4.8 2.6 8L20 24.8 13.2 28.8l2.6-8L9 16h8.4L20 8z"
            fill={accent}
            stroke={ink}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'safe':
      return (
        <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden>
          <circle cx="20" cy="20" r="16" fill={accent} opacity="0.2" />
          <path
            d="M20 7l11 4.5v8c0 6.8-4.7 11.6-11 13.5-6.3-1.9-11-6.7-11-13.5v-8L20 7z"
            fill={accent}
            opacity="0.55"
            stroke={ink}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M14.5 19.5l3.8 3.8 7.2-7.2"
            stroke={ink}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'delivery':
      return (
        <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden>
          <circle cx="20" cy="20" r="16" fill={accent} opacity="0.18" />
          <rect x="5" y="13" width="18" height="12" rx="2" fill={accent} opacity="0.45" stroke={ink} strokeWidth="1.4" />
          <path d="M23 16h6l4 4.5V25H23V16z" fill="#FFD400" stroke={ink} strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="11" cy="28" r="2.8" fill="#FFFBE8" stroke={ink} strokeWidth="1.4" />
          <circle cx="21" cy="28" r="2.8" fill="#FFFBE8" stroke={ink} strokeWidth="1.4" />
          <circle cx="30" cy="28" r="2.2" fill="#FFFBE8" stroke={ink} strokeWidth="1.4" />
        </svg>
      );
    case 'returns':
      return (
        <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden>
          <circle cx="20" cy="20" r="16" fill={accent} opacity="0.2" />
          <path
            d="M28 16a8 8 0 10-2.8 6.1"
            stroke={ink}
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M28 12v5h-5" stroke={ink} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="20" cy="20" r="3" fill={accent} />
        </svg>
      );
    case 'support':
      return (
        <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden>
          <circle cx="20" cy="20" r="16" fill={accent} opacity="0.18" />
          <circle cx="15" cy="14" r="4" fill={accent} opacity="0.55" stroke={ink} strokeWidth="1.4" />
          <circle cx="25" cy="15" r="3.2" fill="#FFFBE8" stroke={ink} strokeWidth="1.4" />
          <path
            d="M8 30c1.2-5 4-7.5 7.5-7.5S21.5 25 23 30"
            stroke={ink}
            strokeWidth="1.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M20 30c.7-3.8 2.5-5.5 5-5.5s4 1.8 4.6 5.5"
            stroke={ink}
            strokeWidth="1.5"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      );
    case 'curated':
      return (
        <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden>
          <circle cx="20" cy="20" r="16" fill={accent} opacity="0.18" />
          <rect x="11" y="14" width="18" height="14" rx="2" fill={accent} opacity="0.5" stroke={ink} strokeWidth="1.4" />
          <path d="M11 19h18" stroke={ink} strokeWidth="1.4" />
          <path d="M20 14v14" stroke={ink} strokeWidth="1.4" />
          <path d="M16 14c0-2.5 1.8-4 4-4s4 1.5 4 4" stroke={ink} strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    default:
      return null;
  }
}

export function PromiseStatIcon({ id, className }: { id: PromiseStatIconId; className?: string }) {
  const stroke = 'currentColor';
  switch (id) {
    case 'brands':
      return (
        <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden>
          <path d="M8 10h16v14a2 2 0 01-2 2H10a2 2 0 01-2-2V10z" stroke={stroke} strokeWidth="1.6" />
          <path d="M12 10V8a4 4 0 018 0v2" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="16" cy="18" r="2.5" fill="#FFD400" opacity="0.9" />
        </svg>
      );
    case 'families':
      return (
        <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden>
          <circle cx="11" cy="11" r="3.5" stroke={stroke} strokeWidth="1.6" />
          <circle cx="21" cy="12" r="3" stroke={stroke} strokeWidth="1.6" />
          <path d="M4 26c1-5 3.5-7.5 7-7.5S17 21 18 26" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M16 26c.8-4 2.8-6 5-6s4 2 4.8 6" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'toys':
      return (
        <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden>
          <circle cx="10" cy="10" r="5" stroke={stroke} strokeWidth="1.6" />
          <circle cx="22" cy="10" r="5" stroke={stroke} strokeWidth="1.6" />
          <circle cx="16" cy="20" r="6" stroke={stroke} strokeWidth="1.6" />
          <circle cx="14" cy="19" r="1" fill={stroke} />
          <circle cx="18" cy="19" r="1" fill={stroke} />
        </svg>
      );
    case 'rating':
      return (
        <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden>
          <path
            d="M16 4l2.8 8.2H28l-7.2 5.2 2.8 8.2L16 20.4 8.4 25.6l2.8-8.2L4 12.2h9.2L16 4z"
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M16 10l1.2 3.6H21l-3 2.2 1.2 3.6L16 17.2l-3.2 2.2 1.2-3.6-3-2.2h3.8L16 10z"
            fill="#FFD400"
            opacity="0.85"
          />
        </svg>
      );
    default:
      return null;
  }
}
