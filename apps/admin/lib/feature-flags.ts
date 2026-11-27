/**
 * The feature_flags row as the API returns it ({ key, name, isEnabled, ... }),
 * and the body POST /admin/feature-flags needs. The page used to send
 * `enabled` and no `name`: creating a flag failed (name is NOT NULL) and a
 * toggle never changed is_enabled, and it read `enabled` so every flag looked off.
 */
export interface FeatureFlag {
  key: string;
  name: string;
  enabled: boolean;
  description: string | null;
}

export function toFeatureFlags(data: unknown): FeatureFlag[] {
  if (Array.isArray(data)) {
    return data
      .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object' && typeof (r as { key?: unknown }).key === 'string')
      .map((r) => ({
        key: r.key as string,
        name: typeof r.name === 'string' && r.name ? r.name : (r.key as string),
        enabled: r.isEnabled === true || r.enabled === true,
        description: typeof r.description === 'string' ? r.description : null,
      }));
  }
  if (data && typeof data === 'object') {
    return Object.entries(data as Record<string, unknown>).map(([key, enabled]) => ({ key, name: key, enabled: Boolean(enabled), description: null }));
  }
  return [];
}

export function flagUpsertBody(flag: { key: string; name?: string; description?: string | null }, enabled: boolean) {
  const key = flag.key.trim();
  return { key, name: flag.name?.trim() || key, ...(flag.description ? { description: flag.description } : {}), isEnabled: enabled };
}
