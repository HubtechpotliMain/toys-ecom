import type { PromiseIconId, PromiseStatIconId } from './promise-data';

const stroke = 'currentColor';

export function PromisePlatformIcon({ id, className }: { id: PromiseIconId; className?: string }) {
  switch (id) {
    case 'quality':
      return (
        <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path
            d="M20 4l3.2 9.8H34l-8.4 6.1 3.2 9.8L20 23.6 11.2 29.7l3.2-9.8L6 13.8h10.8L20 4z"
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <circle cx="20" cy="18" r="3" fill="#FFD400" opacity="0.85" />
        </svg>
      );
    case 'safe':
      return (
        <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path
            d="M20 5l12 5v9c0 7.5-5.2 12.8-12 15-6.8-2.2-12-7.5-12-15V10l12-5z"
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M14.5 19.5l3.8 3.8 7.2-7.2"
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'delivery':
      return (
        <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden>
          <rect x="4" y="12" width="22" height="14" rx="2" stroke={stroke} strokeWidth="1.75" />
          <path d="M26 16h6l4 5v5h-10V16z" stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" />
          <circle cx="12" cy="28" r="3" stroke={stroke} strokeWidth="1.75" />
          <circle cx="30" cy="28" r="3" stroke={stroke} strokeWidth="1.75" />
          <path d="M8 12V9h10v3" stroke={stroke} strokeWidth="1.75" strokeLinecap="round" />
          <rect x="28" y="18" width="4" height="3" fill="#FFD400" opacity="0.9" />
        </svg>
      );
    case 'returns':
      return (
        <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path
            d="M12 16H8a2 2 0 00-2 2v12a2 2 0 002 2h24a2 2 0 002-2V18a2 2 0 00-2-2h-4"
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <path
            d="M14 10l6-5 6 5v8H14V10z"
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M28 22a6 6 0 11-2.2-4.7"
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <path d="M26 14v4h4" stroke={stroke} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'support':
      return (
        <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden>
          <circle cx="20" cy="14" r="5" stroke={stroke} strokeWidth="1.75" />
          <path
            d="M10 32c1.5-5.5 5-8 10-8s8.5 2.5 10 8"
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <path
            d="M7 18a4 4 0 018 0M25 18a4 4 0 018 0"
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <circle cx="32" cy="12" r="2" fill="#FFD400" />
        </svg>
      );
    case 'curated':
      return (
        <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden>
          <rect x="6" y="8" width="12" height="12" rx="1.5" stroke={stroke} strokeWidth="1.75" />
          <rect x="22" y="8" width="12" height="12" rx="1.5" stroke={stroke} strokeWidth="1.75" />
          <rect x="14" y="20" width="12" height="12" rx="1.5" stroke={stroke} strokeWidth="1.75" />
          <path d="M10 14h4M26 14h4M18 26h4" stroke="#FFD400" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    default:
      return null;
  }
}

export function PromiseStatIcon({ id, className }: { id: PromiseStatIconId; className?: string }) {
  switch (id) {
    case 'brands':
      return (
        <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden>
          <path
            d="M8 10h16v14a2 2 0 01-2 2H10a2 2 0 01-2-2V10z"
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path d="M12 10V8a4 4 0 018 0v2" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="16" cy="18" r="2.5" fill="#FFD400" opacity="0.9" />
        </svg>
      );
    case 'families':
      return (
        <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden>
          <circle cx="11" cy="11" r="3.5" stroke={stroke} strokeWidth="1.6" />
          <circle cx="21" cy="12" r="3" stroke={stroke} strokeWidth="1.6" />
          <path
            d="M4 26c1-5 3.5-7.5 7-7.5S17 21 18 26"
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M16 26c.8-4 2.8-6 5-6s4 2 4.8 6"
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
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
