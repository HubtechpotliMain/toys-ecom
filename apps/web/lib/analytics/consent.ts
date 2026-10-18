import { CONSENT_STORAGE_KEY, consentRuntime } from './consent-bootstrap';

export interface ConsentChoice {
  analytics: boolean;
  marketing: boolean;
}

export interface StoredConsent extends ConsentChoice {
  essential: true;
  decidedAt: string;
}

/** The visitor's current, unexpired choice — null means "not decided yet". */
export function readConsent(): ConsentChoice | null {
  const runtime = consentRuntime();
  if (runtime) return runtime.read();
  return null;
}

/** First-party cookies the tags set; removed when consent is withdrawn. */
const TRACKING_COOKIE = /^(_ga|_ga_.+|_gid|_gat.*|_gcl_.+|_fbp|_fbc|_clck|_clsk|CLID|MUID)$/;

function clearTrackingCookies(): void {
  const host = window.location.hostname;
  const domains = ['', host, `.${host.replace(/^www\./, '')}`];
  for (const part of document.cookie.split(';')) {
    const name = part.split('=')[0]?.trim();
    if (!name || !TRACKING_COOKIE.test(name)) continue;
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ''}`;
    }
  }
}

/**
 * Records a choice and applies it immediately.
 *
 * Granting starts the permitted tags without a reload. Withdrawing a purpose
 * that was granted clears the tracking cookies and reloads, because a tag that
 * has already started (Clarity inside GTM, for instance) cannot be unloaded —
 * after the reload the bootstrap simply never starts it.
 */
export function saveConsent(choice: ConsentChoice): { reloaded: boolean } {
  const previous = readConsent();
  const stored: StoredConsent = {
    essential: true,
    analytics: choice.analytics,
    marketing: choice.marketing,
    decidedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(stored));
  } catch {
    /* storage unavailable: the choice still applies for this page */
  }

  const withdrew =
    (previous?.analytics === true && !choice.analytics) ||
    (previous?.marketing === true && !choice.marketing);

  consentRuntime()?.apply(choice);
  window.dispatchEvent(new CustomEvent(CONSENT_CHANGED_EVENT, { detail: choice }));

  if (withdrew) {
    clearTrackingCookies();
    window.location.reload();
    return { reloaded: true };
  }
  return { reloaded: false };
}

export const CONSENT_CHANGED_EVENT = 'kj:consent-changed';
export const OPEN_CONSENT_EVENT = 'kj:open-consent-settings';

/** Re-opens the consent banner (footer "Cookie settings") so a choice can be changed or withdrawn. */
export function openConsentSettings(): void {
  window.dispatchEvent(new Event(OPEN_CONSENT_EVENT));
}
