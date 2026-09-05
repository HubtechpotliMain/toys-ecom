import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useAuthStore } from '@/features/auth/store';
import { analytics } from '@/core/analytics/analytics';
import { logger } from '@/core/observability/logger';
import { pushNotifications } from '@/core/notifications/push';
import { resolveDeepLink, type ResolvedRoute } from './routes';

let started = false;

function navigate(route: ResolvedRoute, source: 'link' | 'push') {
  const auth = useAuthStore.getState();
  analytics.track('deep_link_open', { path: route.pathname, source });
  const target = { pathname: route.pathname, params: route.params } as never;
  if (route.requiresAuth && auth.status !== 'authenticated') {
    auth.setPendingRedirect(JSON.stringify(target));
    router.push('/auth/login');
    return;
  }
  router.push(target);
}

export function openIncomingUrl(url: string, source: 'link' | 'push' = 'link') {
  const route = resolveDeepLink(url);
  if (!route) {
    logger.info('deeplink.unmatched', { url: url.slice(0, 200) });
    return false;
  }
  navigate(route, source);
  return true;
}

/**
 * Cold-start URL, warm-start URL events and notification taps all go through
 * the same allowlist. Universal links are delivered by the OS only after the
 * association files on the web domain verify (docs §11).
 */
export function startLinkingHandler() {
  if (started) return () => undefined;
  started = true;

  void Linking.getInitialURL().then((url) => {
    if (url) setTimeout(() => openIncomingUrl(url, 'link'), 0);
  });
  const urlSub = Linking.addEventListener('url', ({ url }) => openIncomingUrl(url, 'link'));

  void Notifications.getLastNotificationResponseAsync().then((response) => {
    const url = pushNotifications.urlFromResponse(response);
    if (url) setTimeout(() => openIncomingUrl(url, 'push'), 0);
  });
  const notifSub = Notifications.addNotificationResponseReceivedListener((response) => {
    const url = pushNotifications.urlFromResponse(response);
    if (url) openIncomingUrl(url, 'push');
  });

  return () => {
    urlSub.remove();
    notifSub.remove();
    started = false;
  };
}
