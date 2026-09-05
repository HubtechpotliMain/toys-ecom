import { router } from 'expo-router';
import { useAuthStore } from './store';

/**
 * After any successful sign-in/sign-up: close the auth modal and continue to
 * the screen that asked for authentication (orders, wishlist, a deep link…).
 */
export function finishLogin() {
  const pending = useAuthStore.getState().pendingRedirect;
  useAuthStore.getState().setPendingRedirect(null);
  if (router.canGoBack()) router.back();
  else router.replace('/(tabs)');
  if (pending) {
    try {
      const target = JSON.parse(pending) as { pathname: string; params?: Record<string, string> };
      setTimeout(() => router.push(target as never), 50);
    } catch {
      /* ignore malformed redirect */
    }
  }
}
