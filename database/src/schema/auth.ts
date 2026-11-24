import {
  pgTable,
  varchar,
  text,
  boolean,
  integer,
  timestamp,
  uuid,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';
import { id, timestamps, softDelete, metadataColumn } from './_shared';

export const roles = pgTable(
  'roles',
  {
    id: id(),
    name: varchar('name', { length: 50 }).notNull().unique(),
    description: text('description'),
    ...timestamps,
  },
  (table) => [index('idx_roles_name').on(table.name)],
);

export const permissions = pgTable('permissions', {
  id: id(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  description: text('description'),
  module: varchar('module', { length: 50 }).notNull(),
  ...timestamps,
});

export const rolePermissions = pgTable(
  'role_permissions',
  {
    id: id(),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionId: uuid('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_role_permission').on(table.roleId, table.permissionId),
    index('idx_role_permissions_role').on(table.roleId),
  ],
);

export const users = pgTable(
  'users',
  {
    id: id(),
    /**
     * Nullable to support phone-first (OTP-only) customers who never set an
     * email. Unique partial index below enforces uniqueness only for non-null
     * emails, preserving compatibility with existing email-based accounts.
     */
    email: varchar('email', { length: 255 }),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    phone: varchar('phone', { length: 20 }),
    phoneVerifiedAt: timestamp('phone_verified_at', { withTimezone: true }),
    passwordHash: varchar('password_hash', { length: 255 }),
    firstName: varchar('first_name', { length: 100 }),
    lastName: varchar('last_name', { length: 100 }),
    avatarUrl: text('avatar_url'),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id),
    googleId: varchar('google_id', { length: 255 }),
    status: varchar('status', { length: 20 }).notNull().default('active'),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    marketingOptIn: boolean('marketing_opt_in').notNull().default(false),
    failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }),
    ...metadataColumn,
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_users_email_active').on(table.email).where(sql`deleted_at IS NULL AND email IS NOT NULL`),
    /** One account per phone number — required for idempotent OTP login. */
    uniqueIndex('uq_users_phone_active').on(table.phone).where(sql`deleted_at IS NULL AND phone IS NOT NULL`),
    index('idx_users_role').on(table.roleId),
    index('idx_users_status').on(table.status),
  ],
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 255 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    /**
     * Set ONLY when this token was consumed by a normal refresh rotation —
     * never when it was revoked by logout, password change or reuse defence.
     * That distinction is what lets refresh() tell a harmless concurrent
     * replay (several tabs/requests refreshing at once with the same cookie)
     * apart from genuine token theft. Without it, every parallel refresh was
     * read as a stolen token and nuked every session on every device.
     */
    rotatedAt: timestamp('rotated_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_refresh_tokens_user').on(table.userId),
    index('idx_refresh_tokens_expires').on(table.expiresAt),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    refreshTokenId: uuid('refresh_token_id').references(() => refreshTokens.id),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    deviceFingerprint: varchar('device_fingerprint', { length: 255 }),
    /**
     * How this session's refresh token is delivered to the client.
     *
     * `cookie` (default) is the browser contract: the token also travels in an
     * HttpOnly cookie and unsafe requests carrying that cookie must pass the
     * CSRF double-submit check. `bearer` is the native-app contract: the token
     * is returned only in the JSON body, no cookie is ever set, and a refresh
     * for this session presented via the cookie fallback is refused. Fixed at
     * issuance; never derived from a per-request claim.
     */
    transport: varchar('transport', { length: 10 }).notNull().default('cookie'),
    /** Informational only (session list / attribution): ios | android | web. */
    clientPlatform: varchar('client_platform', { length: 16 }),
    /** Informational only: the app build that opened the session. */
    appVersion: varchar('app_version', { length: 32 }),
    ...timestamps,
  },
  (table) => [
    index('idx_sessions_user').on(table.userId),
    index('idx_sessions_refresh_token').on(table.refreshTokenId),
    index('idx_sessions_expires').on(table.expiresAt),
  ],
);

export const deviceHistory = pgTable(
  'device_history',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    deviceName: varchar('device_name', { length: 255 }),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (table) => [index('idx_device_history_user').on(table.userId)],
);

export const otpCodes = pgTable(
  'otp_codes',
  {
    id: id(),
    identifier: varchar('identifier', { length: 255 }).notNull(),
    type: varchar('type', { length: 10 }).notNull(),
    codeHash: varchar('code_hash', { length: 255 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    lastSentAt: timestamp('last_sent_at', { withTimezone: true }),
    providerMessageId: varchar('provider_message_id', { length: 255 }),
    requestIp: varchar('request_ip', { length: 45 }),
    userAgent: varchar('user_agent', { length: 255 }),
    ...timestamps,
  },
  (table) => [
    index('idx_otp_identifier').on(table.identifier, table.type),
  ],
);

export const loginHistory = pgTable(
  'login_history',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    email: varchar('email', { length: 255 }).notNull(),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    success: boolean('success').notNull(),
    failureReason: varchar('failure_reason', { length: 255 }),
    ...timestamps,
  },
  (table) => [
    index('idx_login_history_user').on(table.userId),
    index('idx_login_history_email').on(table.email),
  ],
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 255 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_password_reset_tokens_user').on(table.userId),
    index('idx_password_reset_tokens_expires').on(table.expiresAt),
  ],
);

export const emailVerificationTokens = pgTable(
  'email_verification_tokens',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 255 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index('idx_email_verification_tokens_user').on(table.userId)],
);

export const userRoles = pgTable(
  'user_roles',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_user_role').on(table.userId, table.roleId),
    index('idx_user_roles_user').on(table.userId),
  ],
);

export const adminRoles = pgTable('admin_roles', {
  id: id(),
  name: varchar('name', { length: 50 }).notNull().unique(),
  description: text('description'),
  ...timestamps,
});

export const adminPermissions = pgTable('admin_permissions', {
  id: id(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  description: text('description'),
  module: varchar('module', { length: 50 }).notNull(),
  ...timestamps,
});

export const adminRolePermissions = pgTable(
  'admin_role_permissions',
  {
    id: id(),
    roleId: uuid('role_id')
      .notNull()
      .references(() => adminRoles.id, { onDelete: 'cascade' }),
    permissionId: uuid('permission_id')
      .notNull()
      .references(() => adminPermissions.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_admin_role_permission').on(table.roleId, table.permissionId)],
);

/**
 * Admin account lifecycle. Kept separate from `twoFactorStatus` so that
 * authentication state (can this person sign in at all?) is never conflated
 * with enrolment state (have they finished setting up their authenticator?).
 */
export const ADMIN_STATUS = {
  /** Invited but has not yet accepted the invitation and set a password. */
  INVITED: 'invited',
  ACTIVE: 'active',
  /** Temporarily barred — reversible, retains 2FA enrolment. */
  SUSPENDED: 'suspended',
  /** Off-boarded. */
  DISABLED: 'disabled',
} as const;
export type AdminStatus = (typeof ADMIN_STATUS)[keyof typeof ADMIN_STATUS];

export const ADMIN_TWO_FACTOR_STATUS = {
  /** Must enrol before the account can be used. The default for every admin. */
  REQUIRED: 'required',
  ENABLED: 'enabled',
} as const;
export type AdminTwoFactorStatus =
  (typeof ADMIN_TWO_FACTOR_STATUS)[keyof typeof ADMIN_TWO_FACTOR_STATUS];

export const adminUsers = pgTable(
  'admin_users',
  {
    id: id(),
    email: varchar('email', { length: 255 }).notNull().unique(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    firstName: varchar('first_name', { length: 100 }).notNull(),
    lastName: varchar('last_name', { length: 100 }).notNull(),
    roleId: uuid('role_id')
      .notNull()
      .references(() => adminRoles.id),
    avatarUrl: text('avatar_url'),
    /**
     * Retained as the legacy flag every existing query already filters on, and
     * kept in lockstep with `status` (true iff status is 'active' or 'invited').
     * `status` is the source of truth for new code.
     */
    isActive: boolean('is_active').notNull().default(true),
    status: varchar('status', { length: 20 }).notNull().default(ADMIN_STATUS.ACTIVE),
    twoFactorStatus: varchar('two_factor_status', { length: 20 })
      .notNull()
      .default(ADMIN_TWO_FACTOR_STATUS.REQUIRED),
    /** AES-256-GCM ciphertext (`v1:iv:tag:data`). Never returned to any client. */
    totpSecret: text('totp_secret'),
    totpEnrolledAt: timestamp('totp_enrolled_at', { withTimezone: true }),
    passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }),
    /**
     * Bumped whenever the account's privileges or security state change (role
     * change, disable, password reset, 2FA reset). Access tokens carry the
     * value they were minted with, so a stale token is rejected on the very
     * next request instead of retaining old privileges until it expires.
     */
    securityVersion: integer('security_version').notNull().default(1),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index('idx_admin_users_role').on(table.roleId),
    index('idx_admin_users_status').on(table.status),
  ],
);

/**
 * One row per browser/device. `token_hash` holds the CURRENT refresh
 * credential; `prev_token_hash` holds the one it replaced so that concurrent
 * requests racing a rotation are not mistaken for token theft.
 *
 * `expires_at` is the ABSOLUTE ceiling (created_at + 180 days) and is never
 * extended by a rotation — the long-lived experience comes from the session
 * row surviving, not from the access token living long.
 */
export const adminSessions = pgTable(
  'admin_sessions',
  {
    id: id(),
    adminUserId: uuid('admin_user_id')
      .notNull()
      .references(() => adminUsers.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 255 }).notNull().unique(),
    prevTokenHash: varchar('prev_token_hash', { length: 255 }),
    rotatedAt: timestamp('rotated_at', { withTimezone: true }),
    /**
     * Successor credential that has been ISSUED but not yet SEEN.
     *
     * A refresh mints the next token here and leaves `token_hash` valid. The
     * successor is promoted to `token_hash` the first time the browser presents
     * it. If the refresh response never reaches the browser (API restart, a
     * dropped connection, a closed tab), the browser still holds a credential
     * that works, instead of one the server has already retired.
     */
    nextTokenHash: varchar('next_token_hash', { length: 255 }),
    nextIssuedAt: timestamp('next_issued_at', { withTimezone: true }),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    /** Coarse, non-fingerprinting labels parsed from the UA for the sessions list. */
    clientName: varchar('client_name', { length: 80 }),
    clientOs: varchar('client_os', { length: 80 }),
    deviceLabel: varchar('device_label', { length: 120 }),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).notNull().defaultNow(),
    /** When the second factor was satisfied for this device session. */
    mfaVerifiedAt: timestamp('mfa_verified_at', { withTimezone: true }),
    /** Rolling step-up re-authentication timestamp for sensitive operations. */
    stepUpVerifiedAt: timestamp('step_up_verified_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokeReason: varchar('revoke_reason', { length: 64 }),
    ...timestamps,
  },
  (table) => [
    index('idx_admin_sessions_user').on(table.adminUserId),
    index('idx_admin_sessions_prev_token').on(table.prevTokenHash),
    index('idx_admin_sessions_next_token').on(table.nextTokenHash),
  ],
);

/**
 * Pending admin invitations. The raw token is emailed once and never stored:
 * only its SHA-256 hash lives here, so a database read cannot activate an
 * account.
 */
export const adminInvitations = pgTable(
  'admin_invitations',
  {
    id: id(),
    adminUserId: uuid('admin_user_id')
      .notNull()
      .references(() => adminUsers.id, { onDelete: 'cascade' }),
    email: varchar('email', { length: 255 }).notNull(),
    tokenHash: varchar('token_hash', { length: 255 }).notNull().unique(),
    invitedBy: uuid('invited_by').references(() => adminUsers.id, { onDelete: 'set null' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_admin_invitations_admin').on(table.adminUserId),
    index('idx_admin_invitations_email').on(table.email),
  ],
);

export const adminPasswordResets = pgTable(
  'admin_password_resets',
  {
    id: id(),
    adminUserId: uuid('admin_user_id')
      .notNull()
      .references(() => adminUsers.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 255 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    /** Whether a Super Admin forced this reset, as opposed to a self-service request. */
    initiatedBy: uuid('initiated_by').references(() => adminUsers.id, { onDelete: 'set null' }),
    requestIp: varchar('request_ip', { length: 45 }),
    ...timestamps,
  },
  (table) => [index('idx_admin_password_resets_admin').on(table.adminUserId)],
);

/** Single-use 2FA backup codes. Only bcrypt hashes are stored. */
export const adminRecoveryCodes = pgTable(
  'admin_recovery_codes',
  {
    id: id(),
    adminUserId: uuid('admin_user_id')
      .notNull()
      .references(() => adminUsers.id, { onDelete: 'cascade' }),
    codeHash: varchar('code_hash', { length: 255 }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index('idx_admin_recovery_codes_admin').on(table.adminUserId)],
);

/** Recent password hashes, so a "new" password cannot simply be the old one. */
export const adminPasswordHistory = pgTable(
  'admin_password_history',
  {
    id: id(),
    adminUserId: uuid('admin_user_id')
      .notNull()
      .references(() => adminUsers.id, { onDelete: 'cascade' }),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    ...timestamps,
  },
  (table) => [index('idx_admin_password_history_admin').on(table.adminUserId)],
);

export const adminLoginHistory = pgTable(
  'admin_login_history',
  {
    id: id(),
    adminUserId: uuid('admin_user_id').references(() => adminUsers.id, { onDelete: 'set null' }),
    email: varchar('email', { length: 255 }).notNull(),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    success: boolean('success').notNull(),
    failureReason: varchar('failure_reason', { length: 255 }),
    ...timestamps,
  },
  (table) => [
    index('idx_admin_login_history_admin').on(table.adminUserId),
    index('idx_admin_login_history_email').on(table.email),
  ],
);

export const addresses = pgTable(
  'addresses',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    fullName: varchar('full_name', { length: 100 }).notNull(),
    phone: varchar('phone', { length: 15 }).notNull(),
    email: varchar('email', { length: 255 }),
    line1: varchar('line1', { length: 255 }).notNull(),
    line2: varchar('line2', { length: 255 }),
    landmark: varchar('landmark', { length: 255 }),
    city: varchar('city', { length: 100 }).notNull(),
    state: varchar('state', { length: 100 }).notNull(),
    postalCode: varchar('postal_code', { length: 10 }).notNull(),
    country: varchar('country', { length: 2 }).notNull().default('IN'),
    type: varchar('type', { length: 20 }).default('home'),
    isDefault: boolean('is_default').notNull().default(false),
    ...timestamps,
    ...softDelete,
  },
  (table) => [index('idx_addresses_user').on(table.userId)],
);

export const usersRelations = relations(users, ({ one, many }) => ({
  role: one(roles, { fields: [users.roleId], references: [roles.id] }),
  addresses: many(addresses),
  refreshTokens: many(refreshTokens),
  sessions: many(sessions),
}));

export const rolesRelations = relations(roles, ({ many }) => ({
  users: many(users),
  permissions: many(rolePermissions),
}));

export const rolePermissionsRelations = relations(rolePermissions, ({ one }) => ({
  role: one(roles, { fields: [rolePermissions.roleId], references: [roles.id] }),
  permission: one(permissions, {
    fields: [rolePermissions.permissionId],
    references: [permissions.id],
  }),
}));

export const adminUsersRelations = relations(adminUsers, ({ one, many }) => ({
  role: one(adminRoles, { fields: [adminUsers.roleId], references: [adminRoles.id] }),
  sessions: many(adminSessions),
}));
