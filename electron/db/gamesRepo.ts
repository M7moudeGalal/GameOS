import type { CreateGameInput, Game, GameRecord, UpdateGameInput } from '../types';
import type { LocalDatabase } from './database';

function mapGame(row: GameRecord): Game {
  return {
    id: Number(row.id),
    name: String(row.name),
    exe_path: String(row.exe_path),
    launch_args: String(row.launch_args ?? ''),
    launch_uri: String(row.launch_uri ?? ''),
    cover_path: String(row.cover_path ?? ''),
    playtime_seconds: Number(row.playtime_seconds ?? 0),
    last_played_at: row.last_played_at ? String(row.last_played_at) : null,
    is_favorite: Boolean(row.is_favorite),
    created_at: String(row.created_at),
  };
}

const GAME_SELECT_SQL = `SELECT g.* FROM games g`;

export class GamesRepo {
  constructor(private readonly db: LocalDatabase) {}

  getAll(): Game[] {
    const rows = this.db.queryAll<GameRecord>(
      `${GAME_SELECT_SQL} ORDER BY g.is_favorite DESC, g.last_played_at DESC, g.name COLLATE NOCASE ASC`
    );
    return rows.map(mapGame);
  }

  getById(id: number): Game | null {
    const row = this.db.queryOne<GameRecord>(`${GAME_SELECT_SQL} WHERE g.id = ?`, [id]);
    return row ? mapGame(row) : null;
  }

  create(input: CreateGameInput): Game {
    const name = input.name.trim();
    const exePath = input.exe_path.trim();
    if (!name) throw new Error('Game name is required.');
    if (!exePath) throw new Error('Executable path is required.');

    const { lastInsertRowid } = this.db.run(
      `INSERT INTO games (name, exe_path, launch_args, launch_uri, cover_path, mods_dir, is_favorite)
       VALUES (?, ?, ?, ?, ?, '', ?)`,
      [
        name,
        exePath,
        (input.launch_args ?? '').trim(),
        (input.launch_uri ?? '').trim(),
        (input.cover_path ?? '').trim(),
        input.is_favorite ? 1 : 0,
      ]
    );

    // If user adds a previously ignored game back, remove it from ignored_games
    this.unignoreExePath(exePath);

    const created = this.getById(lastInsertRowid);
    if (!created) {
      throw new Error('Failed to load newly created game.');
    }
    return created;
  }

  update(id: number, input: UpdateGameInput): Game {
    const existing = this.getById(id);
    if (!existing) {
      throw new Error(`Game with id ${id} not found.`);
    }

    const nextName = input.name !== undefined ? input.name.trim() : existing.name;
    const nextExe = input.exe_path !== undefined ? input.exe_path.trim() : existing.exe_path;
    if (!nextName) throw new Error('Game name cannot be empty.');
    if (!nextExe) throw new Error('Executable path cannot be empty.');

    this.db.run(
      `UPDATE games
       SET name = ?, exe_path = ?, launch_args = ?, launch_uri = ?, cover_path = ?, is_favorite = ?
       WHERE id = ?`,
      [
        nextName,
        nextExe,
        input.launch_args !== undefined ? input.launch_args.trim() : existing.launch_args,
        input.launch_uri !== undefined ? input.launch_uri.trim() : existing.launch_uri,
        input.cover_path !== undefined ? input.cover_path.trim() : existing.cover_path,
        input.is_favorite !== undefined ? (input.is_favorite ? 1 : 0) : (existing.is_favorite ? 1 : 0),
        id,
      ]
    );

    const updated = this.getById(id);
    if (!updated) {
      throw new Error(`Failed to load updated game ${id}.`);
    }
    return updated;
  }

  toggleFavorite(id: number): Game {
    const existing = this.getById(id);
    if (!existing) {
      throw new Error(`Game with id ${id} not found.`);
    }
    return this.update(id, { is_favorite: !existing.is_favorite });
  }

  recordPlaySession(
    id: number,
    elapsedSeconds: number,
    endedAtIso: string,
    startedAtIso?: string
  ): Game | null {
    const safeSeconds = Math.max(0, Math.round(elapsedSeconds));
    this.db.run(
      `UPDATE games
       SET playtime_seconds = playtime_seconds + ?, last_played_at = ?
       WHERE id = ?`,
      [safeSeconds, endedAtIso, id]
    );

    if (safeSeconds > 0) {
      const endMs = new Date(endedAtIso).getTime();
      const computedStartIso =
        startedAtIso ??
        (!Number.isNaN(endMs) ? new Date(endMs - safeSeconds * 1000).toISOString() : endedAtIso);
      this.db.run(
        `INSERT INTO play_sessions (game_id, started_at, ended_at, duration_seconds)
         VALUES (?, ?, ?, ?)`,
        [id, computedStartIso, endedAtIso, safeSeconds]
      );
    }

    return this.getById(id);
  }

  delete(id: number, rememberAsIgnored = false): boolean {
    const existing = rememberAsIgnored ? this.getById(id) : null;
    const { changes } = this.db.run('DELETE FROM games WHERE id = ?', [id]);
    if (changes > 0 && existing) {
      this.ignoreExePath(existing.exe_path);
    }
    return changes > 0;
  }

  ignoreExePath(exePath: string): void {
    const key = exePath.trim().toLowerCase();
    if (!key) return;
    this.db.run('INSERT OR IGNORE INTO ignored_games (exe_path) VALUES (?)', [key]);
  }

  unignoreExePath(exePath: string): void {
    const key = exePath.trim().toLowerCase();
    if (!key) return;
    this.db.run('DELETE FROM ignored_games WHERE exe_path = ?', [key]);
  }

  getIgnoredExePaths(): Set<string> {
    const rows = this.db.queryAll<{ exe_path: string }>('SELECT exe_path FROM ignored_games');
    return new Set(rows.map((r) => String(r.exe_path).toLowerCase()));
  }
}
