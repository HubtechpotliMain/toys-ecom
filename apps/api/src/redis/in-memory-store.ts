type Entry = { value: string; expiresAt?: number };

/** Dev fallback when Redis is unavailable (local dev without Docker). */
export class InMemoryStore {
  private readonly data = new Map<string, Entry>();

  private purgeExpired(key: string) {
    const entry = this.data.get(key);
    if (entry?.expiresAt && entry.expiresAt <= Date.now()) {
      this.data.delete(key);
    }
  }

  async get(key: string): Promise<string | null> {
    this.purgeExpired(key);
    return this.data.get(key)?.value ?? null;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    const expiresAt = ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined;
    this.data.set(key, { value, expiresAt });
  }

  async incr(key: string, ttlSeconds?: number): Promise<number> {
    this.purgeExpired(key);
    const current = Number(this.data.get(key)?.value ?? 0) + 1;
    const existing = this.data.get(key);
    const expiresAt =
      existing?.expiresAt ?? (ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined);
    this.data.set(key, { value: String(current), expiresAt });
    return current;
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    this.purgeExpired(key);
    const entry = this.data.get(key);
    if (!entry) return;
    this.data.set(key, { ...entry, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async ttl(key: string): Promise<number> {
    this.purgeExpired(key);
    const entry = this.data.get(key);
    if (!entry) return -2;
    if (!entry.expiresAt) return -1;
    return Math.max(0, Math.ceil((entry.expiresAt - Date.now()) / 1000));
  }

  async del(key: string): Promise<void> {
    this.data.delete(key);
  }

  scanKeys(pattern: string): string[] {
    const prefix = pattern.endsWith('*') ? pattern.slice(0, -1) : pattern;
    const keys: string[] = [];
    for (const key of this.data.keys()) {
      this.purgeExpired(key);
      if (this.data.has(key) && key.startsWith(prefix)) keys.push(key);
    }
    return keys;
  }

  async ping(): Promise<string> {
    return 'PONG';
  }

  async quit(): Promise<void> {
    this.data.clear();
  }
}
