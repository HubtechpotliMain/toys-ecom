import { create } from 'zustand';
import type { AuthSessionResponse, AuthUser } from '@repo/types';
import { api } from '@/core/api/client';
import { guestId } from '@/core/auth/guest-id';
import { queryClient } from '@/core/api/query-client';
import { qk } from '@/core/api/query-keys';
import { logger } from '@/core/observability/logger';
import { setSentryUser } from '@/core/observability/sentry';
import { analytics } from '@/core/analytics/analytics';
import { authApi } from './api';
import { cartApi } from '@/features/cart/api';
import { wishlistApi } from '@/features/wishlist/api';
import { pushNotifications } from '@/core/notifications/push';
import { useCheckoutStore } from '@/features/checkout/store';

export type AuthStatus = 'restoring' | 'guest' | 'authenticated';

interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  /** Route to continue to after a login prompted by a protected screen. */
  pendingRedirect: string | null;
  restore: () => Promise<void>;
  completeSignIn: (session: AuthSessionResponse, method: string) => Promise<void>;
  signOut: (opts?: { everywhere?: boolean }) => Promise<void>;
  setPendingRedirect: (route: string | null) => void;
  refreshUser: () => Promise<void>;
}

/**
 * Session snapshot for the UI. The API client owns the tokens; this store only
 * mirrors "who is signed in" so screens can render synchronously.
 */
export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'restoring',
  user: null,
  pendingRedirect: null,

  setPendingRedirect: (route) => set({ pendingRedirect: route }),

  async restore() {
    const { user, hasSession } = await api.restore();
    await guestId.get();
    set({ status: hasSession ? 'authenticated' : 'guest', user });
    setSentryUser(user?.id ?? null);
    if (hasSession) {
      // Refresh in the background; a network failure keeps the cached identity.
      void api.refresh().then(async (ok) => {
        if (ok) {
          await get().refreshUser();
          void pushNotifications.syncRegistration();
        } else if (!api.isAuthenticated) {
          set({ status: 'guest', user: null });
          setSentryUser(null);
        }
      });
    }
  },

  async completeSignIn(session, method) {
    const previousGuest = guestId.peek() ?? (await guestId.get());
    await api.setSession({
      accessToken: session.tokens.accessToken,
      refreshToken: session.tokens.refreshToken,
      expiresIn: session.tokens.expiresIn,
      user: session.user,
    });
    set({ status: 'authenticated', user: session.user });
    setSentryUser(session.user.id);
    analytics.track('login', { method });

    // Guest → user transition: merge the anonymous cart/wishlist, then rotate
    // the guest id so a later logout never resurfaces this person's items.
    await Promise.allSettled([cartApi.merge(previousGuest), wishlistApi.merge(previousGuest)]);
    await guestId.rotate();
    await queryClient.invalidateQueries({ queryKey: qk.cart.all });
    await queryClient.invalidateQueries({ queryKey: qk.wishlist.all });
    await queryClient.invalidateQueries({ queryKey: qk.account.me });
    await queryClient.invalidateQueries({ queryKey: qk.orders.all });
    void pushNotifications.syncRegistration();
  },

  async signOut(opts = {}) {
    const refreshToken = api.peekRefreshToken();
    // Best-effort server-side revocation; local state is cleared regardless.
    await pushNotifications.unregister().catch(() => undefined);
    try {
      if (opts.everywhere) await authApi.logoutAll();
      else if (refreshToken) await authApi.logout(refreshToken);
    } catch (err) {
      logger.warn('auth.logout.remote_failed', { everywhere: Boolean(opts.everywhere), err: String(err) });
    }
    await api.clearSession();
    await guestId.rotate();
    useCheckoutStore.getState().reset(); // never carry an address/email into the next account
    set({ status: 'guest', user: null, pendingRedirect: null });
    setSentryUser(null);
    analytics.track('logout');
    // Drop everything user-scoped from the cache, keep the public catalogue.
    queryClient.removeQueries({ queryKey: qk.cart.all });
    queryClient.removeQueries({ queryKey: qk.wishlist.all });
    queryClient.removeQueries({ queryKey: qk.orders.all });
    queryClient.removeQueries({ queryKey: ['account'] });
    queryClient.removeQueries({ queryKey: qk.notifications.all });
  },

  async refreshUser() {
    if (!api.isAuthenticated) return;
    try {
      const me = await authApi.me();
      const user: AuthUser = { id: me.id, email: me.email, firstName: me.firstName, lastName: me.lastName, role: me.role };
      await api.setUser(user);
      set({ user });
    } catch (err) {
      logger.warn('auth.me.failed', { err: String(err) });
    }
  },
}));

// Keep the store in step with the client (e.g. refresh rejected mid-session).
api.onSessionChange(({ user, status }) => {
  const current = useAuthStore.getState();
  if (status === 'guest' && current.status === 'authenticated') {
    useAuthStore.setState({ status: 'guest', user: null });
    setSentryUser(null);
    queryClient.removeQueries({ queryKey: ['account'] });
    queryClient.removeQueries({ queryKey: qk.orders.all });
  } else if (status === 'authenticated' && user && current.user?.id !== user.id) {
    useAuthStore.setState({ status: 'authenticated', user });
  }
});

export const useIsAuthenticated = () => useAuthStore((s) => s.status === 'authenticated');
export const useCurrentUser = () => useAuthStore((s) => s.user);
