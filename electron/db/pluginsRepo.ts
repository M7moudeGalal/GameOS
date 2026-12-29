import type { PluginId, PluginState } from '../types';
import type { LocalDatabase } from './database';

export const BUILTIN_PLUGINS: Array<Omit<PluginState, 'enabled'>> = [
  {
    id: 'ytmusic',
    name: 'YT Music',
    description:
      'Stream music directly inside GameOS with native built-in audio playback and zero external apps required.',
    url: 'https://music.youtube.com',
    partition: 'persist:plugin-ytmusic',
    accent: '#FF0033',
  },
];

export class PluginsRepo {
  constructor(private readonly db: LocalDatabase) {}

  getAll(): PluginState[] {
    const rows = this.db.queryAll<{ id: string; enabled: number }>('SELECT id, enabled FROM plugins');
    const stateMap = new Map<string, boolean>();
    for (const row of rows) {
      stateMap.set(String(row.id), Boolean(row.enabled));
    }

    return BUILTIN_PLUGINS.map((meta) => ({
      ...meta,
      enabled: stateMap.has(meta.id) ? Boolean(stateMap.get(meta.id)) : true,
    }));
  }

  setEnabled(id: PluginId, enabled: boolean): PluginState {
    const meta = BUILTIN_PLUGINS.find((p) => p.id === id);
    if (!meta) {
      throw new Error(`Unknown plugin: ${id}`);
    }

    this.db.run(
      `INSERT INTO plugins (id, enabled, updated_at)
       VALUES (?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(id) DO UPDATE SET enabled = excluded.enabled, updated_at = CURRENT_TIMESTAMP`,
      [id, enabled ? 1 : 0]
    );

    return { ...meta, enabled };
  }
}
