import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const IS_OPTIONAL_AUTH_KEY = 'isOptionalAuth';
export const OptionalAuth = () => SetMetadata(IS_OPTIONAL_AUTH_KEY, true);

export const PERMISSIONS_KEY = 'permissions';
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export const CUSTOMER_PERMISSIONS_KEY = 'customerPermissions';
export const RequireCustomerPermissions = (...permissions: string[]) =>
  SetMetadata(CUSTOMER_PERMISSIONS_KEY, permissions);

export const IS_ADMIN_KEY = 'isAdmin';
export const AdminOnly = () => SetMetadata(IS_ADMIN_KEY, true);

/**
 * Marks a route as requiring recent re-authentication (password + TOTP within
 * `ADMIN_STEP_UP_TTL_MS`) on top of the caller's normal permissions.
 *
 * Apply to operations that are irreversible, move money, or change who can do
 * what: RBAC edits, admin lifecycle changes, 2FA/password resets on another
 * account, refund approval, customer export, integration settings.
 */
export const REQUIRE_STEP_UP_KEY = 'requireStepUp';
export const RequireStepUp = () => SetMetadata(REQUIRE_STEP_UP_KEY, true);

/**
 * Explicit opt-out for admin routes that intentionally carry no permission
 * requirement. `PermissionsGuard` denies undeclared admin routes by default, so
 * this exists to make each exception a visible, reviewable decision rather than
 * an omission.
 */
export const NO_PERMISSION_REQUIRED_KEY = 'noPermissionRequired';
export const NoPermissionRequired = () => SetMetadata(NO_PERMISSION_REQUIRED_KEY, true);

export const GUEST_ID_HEADER = 'x-guest-id';

/**
 * Exempts one route from the double-submit CSRF check.
 *
 * Reserved for the session refresh: it is the route that RE-ISSUES the CSRF
 * cookie, so requiring that cookie to call it means a browser that has lost
 * the cookie can never get it back and is signed out for no reason. Refresh
 * changes nothing an attacker can use: the response is unreadable cross-origin
 * and the SameSite=Lax session cookie is not sent on a cross-site POST.
 */
export const SKIP_CSRF_KEY = 'skipCsrf';
export const SkipCsrf = () => SetMetadata(SKIP_CSRF_KEY, true);
