import * as Sentry from '@sentry/react-native';
import { env } from '@/core/config/env';
import { redact } from './logger';

export const navigationIntegration = Sentry.reactNavigationIntegration({ enableTimeToInitialDisplay: true });

let initialised = false;

/**
 * Crash + performance monitoring. Disabled when no DSN is configured (local
 * dev, CI). PII never leaves the device: `sendDefaultPii` is off, breadcrumbs
 * and events are scrubbed, and HTTP breadcrumbs keep only method/path/status.
 */
export function initSentry() {
  if (initialised || !env.sentryDsn) return;
  initialised = true;
  Sentry.init({
    dsn: env.sentryDsn,
    environment: env.appEnv,
    release: `com.khilonajunction.app@${env.appVersion}+${env.buildNumber}`,
    dist: String(env.buildNumber),
    enabled: env.appEnv !== 'development',
    sendDefaultPii: false,
    tracesSampleRate: env.isProduction ? 0.2 : 1.0,
    profilesSampleRate: env.isProduction ? 0.1 : 0,
    enableAutoSessionTracking: true,
    attachScreenshot: false,
    attachViewHierarchy: false,
    enableAppStartTracking: true,
    enableNativeFramesTracking: true,
    integrations: [navigationIntegration],
    beforeBreadcrumb(breadcrumb) {
      if (breadcrumb.category === 'console') return null;
      if (breadcrumb.category === 'xhr' || breadcrumb.category === 'fetch') {
        const url = String(breadcrumb.data?.['url'] ?? '');
        try {
          const u = new URL(url);
          breadcrumb.data = {
            method: breadcrumb.data?.['method'],
            status_code: breadcrumb.data?.['status_code'],
            path: u.pathname,
          };
        } catch {
          breadcrumb.data = { method: breadcrumb.data?.['method'], status_code: breadcrumb.data?.['status_code'] };
        }
      } else if (breadcrumb.data) {
        breadcrumb.data = redact(breadcrumb.data) as Record<string, unknown>;
      }
      return breadcrumb;
    },
    beforeSend(event) {
      if (event.request) {
        delete event.request.cookies;
        delete event.request.headers;
        if (event.request.url) {
          try {
            event.request.url = new URL(event.request.url).pathname;
          } catch {
            delete event.request.url;
          }
        }
      }
      if (event.extra) event.extra = redact(event.extra) as Record<string, unknown>;
      if (event.contexts) event.contexts = redact(event.contexts) as typeof event.contexts;
      if (event.user) event.user = { id: event.user.id };
      return event;
    },
  });
}

/** Identify by opaque user id only. */
export function setSentryUser(userId: string | null) {
  Sentry.setUser(userId ? { id: userId } : null);
}
