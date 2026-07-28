type ApiLogLevel = 'info' | 'warn' | 'error';

export interface ApiLogEntry {
  level: ApiLogLevel;
  url: string;
  method: string;
  status?: number;
  durationMs: number;
  requestId: string;
  error?: string;
  stack?: string;
}

function emit(entry: ApiLogEntry): void {
  const payload = {
    ts: new Date().toISOString(),
    scope: 'admin-api',
    ...entry,
  };

  if (entry.level === 'error') {
    console.error('[admin-api]', payload);
  } else if (entry.level === 'warn') {
    console.warn('[admin-api]', payload);
  } else if (process.env.NODE_ENV === 'development') {
    console.debug('[admin-api]', payload);
  }
}

export function logApiRequest(entry: Omit<ApiLogEntry, 'level'> & { level?: ApiLogLevel }): void {
  const level: ApiLogLevel =
    entry.level ??
    (entry.error ? 'error' : entry.status && entry.status >= 400 ? 'warn' : 'info');

  emit({ ...entry, level });
}

export function createRequestId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}
