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
