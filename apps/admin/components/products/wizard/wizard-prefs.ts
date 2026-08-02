'use client';

const FAVORITES_KEY = 'kj_wizard_favorites_v1';
const ONBOARDING_KEY = 'kj_wizard_onboarding_v1';
const MODE_KEY = 'kj_wizard_mode_v1';
const PUBLISH_COUNT_KEY = 'kj_wizard_publish_count_v1';

export type WizardUiMode = 'guided' | 'quick';

export type WizardFavorites = {
  templates: string[];
  categories: string[];
  collections: string[];
};

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function getWizardFavorites(): WizardFavorites {
  return readJson(FAVORITES_KEY, { templates: [], categories: [], collections: [] });
}

export function toggleFavorite(
  kind: keyof WizardFavorites,
  id: string,
): WizardFavorites {
  const cur = getWizardFavorites();
  const set = new Set(cur[kind]);
  if (set.has(id)) set.delete(id);
  else set.add(id);
  const next = { ...cur, [kind]: [...set] };
  writeJson(FAVORITES_KEY, next);
  return next;
}

export function isFavorite(kind: keyof WizardFavorites, id: string): boolean {
  return getWizardFavorites()[kind].includes(id);
}

export function getWizardUiMode(): WizardUiMode {
  return readJson(MODE_KEY, 'guided');
}

export function setWizardUiMode(mode: WizardUiMode): void {
  writeJson(MODE_KEY, mode);
}

export function hasSeenOnboarding(): boolean {
  return readJson(ONBOARDING_KEY, false);
}

export function markOnboardingSeen(): void {
  writeJson(ONBOARDING_KEY, true);
}

export function getPublishCount(): number {
  return readJson(PUBLISH_COUNT_KEY, 0);
}

export function incrementPublishCount(): number {
  const n = getPublishCount() + 1;
  writeJson(PUBLISH_COUNT_KEY, n);
  if (n >= 5) setWizardUiMode('quick');
  return n;
}
