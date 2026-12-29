import type { LocalDatabase } from './database';

export class SettingsRepo {
  constructor(private readonly db: LocalDatabase) {}

  get(key: string): string | null {
    const row = this.db.queryOne<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
      key,
    ]);
    return row ? String(row.value) : null;
  }

  set(key: string, value: string): void {
    this.db.run(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [key, value]
    );
  }

  getJson<T>(key: string, fallback: T): T {
    const raw = this.get(key);
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  setJson(key: string, value: unknown): void {
    this.set(key, JSON.stringify(value));
  }
}
