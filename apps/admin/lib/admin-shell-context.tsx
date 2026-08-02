'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

const COLLAPSED_KEY = 'kj_admin_sidebar_collapsed';
const WIZARD_PREF_SEEN_KEY = 'kj_wizard_sidebar_pref_seen';

type AdminShellContextValue = {
  collapsed: boolean;
  setCollapsed: (next: boolean) => void;
  toggleCollapsed: () => void;
  /** First wizard visit only: collapse icons; never force again after user preference is recorded. */
  applyWizardFirstVisitCollapse: () => void;
};

const AdminShellContext = createContext<AdminShellContextValue | null>(null);

function readBool(key: string, fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw == null) return fallback;
    return raw === 'true';
  } catch {
    return fallback;
  }
}

function writeBool(key: string, value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value ? 'true' : 'false');
  } catch {
    /* ignore */
  }
}

export function AdminShellProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsedState] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setCollapsedState(readBool(COLLAPSED_KEY, false));
    setHydrated(true);
  }, []);

  const setCollapsed = useCallback((next: boolean) => {
    setCollapsedState(next);
    writeBool(COLLAPSED_KEY, next);
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsedState((prev) => {
      const next = !prev;
      writeBool(COLLAPSED_KEY, next);
      return next;
    });
  }, []);

  const applyWizardFirstVisitCollapse = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (readBool(WIZARD_PREF_SEEN_KEY, false)) return;
    writeBool(WIZARD_PREF_SEEN_KEY, true);
    setCollapsed(true);
  }, [setCollapsed]);

  const value = useMemo(
    () => ({
      collapsed: hydrated ? collapsed : false,
      setCollapsed,
      toggleCollapsed,
      applyWizardFirstVisitCollapse,
    }),
    [collapsed, hydrated, setCollapsed, toggleCollapsed, applyWizardFirstVisitCollapse],
  );

  return <AdminShellContext.Provider value={value}>{children}</AdminShellContext.Provider>;
}

export function useAdminShell(): AdminShellContextValue {
  const ctx = useContext(AdminShellContext);
  if (!ctx) {
    throw new Error('useAdminShell must be used within AdminShellProvider');
  }
  return ctx;
}

/** Safe for components that may render outside provider during tests. */
export function useAdminShellOptional(): AdminShellContextValue | null {
  return useContext(AdminShellContext);
}
