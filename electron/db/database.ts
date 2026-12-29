import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database, type SqlJsStatic, type SqlValue } from 'sql.js';

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS games (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    exe_path TEXT NOT NULL,
    launch_args TEXT DEFAULT '',
    launch_uri TEXT DEFAULT '',
    cover_path TEXT DEFAULT '',
    mods_dir TEXT DEFAULT '',
    playtime_seconds INTEGER DEFAULT 0,
    last_played_at TEXT DEFAULT NULL,
    is_favorite INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS mods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    version TEXT DEFAULT '1.0',
    notes TEXT DEFAULT '',
    vault_path TEXT NOT NULL,
    is_enabled INTEGER DEFAULT 0,
    installed_files TEXT DEFAULT '[]',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ignored_games (
    exe_path TEXT PRIMARY KEY,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS plugins (
    id TEXT PRIMARY KEY,
    enabled INTEGER DEFAULT 1,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS play_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id INTEGER NOT NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT NOT NULL,
    duration_seconds INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_mods_game_id ON mods(game_id);
CREATE INDEX IF NOT EXISTS idx_play_sessions_game_id ON play_sessions(game_id);
CREATE INDEX IF NOT EXISTS idx_play_sessions_started_at ON play_sessions(started_at);
`;

function resolveWasmPath(): string {
  const candidates: string[] = [];
  try {
    const resolved = require.resolve('sql.js/dist/sql-wasm.wasm');
    if (resolved.includes('app.asar')) {
      candidates.push(resolved.replace('app.asar', 'app.asar.unpacked'));
    }
    candidates.push(resolved);
  } catch {
    // Fallback paths
  }
  candidates.push(
    path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    path.join(__dirname, '..', '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm')
  );

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(`Unable to locate sql-wasm.wasm. Checked: ${candidates.join(', ')}`);
}

let cachedSqlJs: Promise<SqlJsStatic> | null = null;

async function getSqlJs(): Promise<SqlJsStatic> {
  if (!cachedSqlJs) {
    const wasmPath = resolveWasmPath();
    const wasmBuf = fs.readFileSync(wasmPath);
    const wasmBinary = wasmBuf.buffer.slice(
      wasmBuf.byteOffset,
      wasmBuf.byteOffset + wasmBuf.byteLength
    );
    cachedSqlJs = initSqlJs({ wasmBinary });
  }
  return cachedSqlJs;
}

export class LocalDatabase {
  private db: Database | null = null;
  private readonly dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  async init(): Promise<void> {
    const dir = path.dirname(this.dbPath);
    fs.mkdirSync(dir, { recursive: true });

    const SQL = await getSqlJs();
    if (fs.existsSync(this.dbPath)) {
      const fileBuffer = fs.readFileSync(this.dbPath);
      this.db = new SQL.Database(new Uint8Array(fileBuffer));
    } else {
      this.db = new SQL.Database();
    }

    this.db.run(SCHEMA_SQL);
    this.runMigrations();
    this.save();
  }

  private runMigrations(): void {
    const columns = this.queryAll<{ name: string }>('PRAGMA table_info(games)');
    const colNames = new Set(columns.map((c) => c.name));
    if (!colNames.has('launch_uri')) {
      this.getDb().run("ALTER TABLE games ADD COLUMN launch_uri TEXT DEFAULT ''");
    }

    // One-time backfill: if play_sessions is empty and games already have recorded playtime,
    // seed an initial session per played game so the Activity dashboard immediately reflects past play.
    const seededRow = this.queryOne<{ value: string }>(
      "SELECT value FROM settings WHERE key = 'play_sessions_backfilled'"
    );
    if (!seededRow) {
      const existingCount = this.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) as cnt FROM play_sessions'
      );
      if ((existingCount?.cnt ?? 0) === 0) {
        const playedGames = this.queryAll<{
          id: number;
          playtime_seconds: number;
          last_played_at: string | null;
        }>(
          'SELECT id, playtime_seconds, last_played_at FROM games WHERE playtime_seconds > 0 AND last_played_at IS NOT NULL'
        );
        for (const g of playedGames) {
          const endMs = new Date(String(g.last_played_at)).getTime();
          if (Number.isNaN(endMs)) continue;
          const dur = Math.max(1, Number(g.playtime_seconds));
          const startIso = new Date(endMs - dur * 1000).toISOString();
          const endIso = new Date(endMs).toISOString();
          const stmt = this.getDb().prepare(
            'INSERT INTO play_sessions (game_id, started_at, ended_at, duration_seconds) VALUES (?, ?, ?, ?)'
          );
          try {
            stmt.bind([Number(g.id), startIso, endIso, dur]);
            stmt.step();
          } finally {
            stmt.free();
          }
        }
      }
      const markStmt = this.getDb().prepare(
        "INSERT OR REPLACE INTO settings (key, value) VALUES ('play_sessions_backfilled', 'true')"
      );
      try {
        markStmt.step();
      } finally {
        markStmt.free();
      }
    }
  }

  private getDb(): Database {
    if (!this.db) {
      throw new Error('Database has not been initialized. Call init() first.');
    }
    return this.db;
  }

  save(): void {
    const db = this.getDb();
    const data = db.export();
    const buffer = Buffer.from(data);
    const dir = path.dirname(this.dbPath);
    fs.mkdirSync(dir, { recursive: true });

    const tmpPath = `${this.dbPath}.tmp`;
    try {
      fs.writeFileSync(tmpPath, buffer);
      fs.renameSync(tmpPath, this.dbPath);
    } catch {
      // Fallback for Windows transient file lock on rename
      fs.writeFileSync(this.dbPath, buffer);
      if (fs.existsSync(tmpPath)) {
        try {
          fs.unlinkSync(tmpPath);
        } catch {
          // Ignore cleanup error
        }
      }
    }
  }

  queryAll<T>(sql: string, params: SqlValue[] = []): T[] {
    const db = this.getDb();
    const stmt = db.prepare(sql);
    try {
      stmt.bind(params);
      const rows: T[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  queryOne<T>(sql: string, params: SqlValue[] = []): T | null {
    const rows = this.queryAll<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  run(sql: string, params: SqlValue[] = []): { lastInsertRowid: number; changes: number } {
    const db = this.getDb();
    db.run('PRAGMA foreign_keys = ON;');
    const stmt = db.prepare(sql);
    try {
      stmt.bind(params);
      stmt.step();
    } finally {
      stmt.free();
    }
    const changes = db.getRowsModified();
    const idRow = this.queryOne<{ id: number }>('SELECT last_insert_rowid() as id');
    this.save();
    return {
      lastInsertRowid: idRow?.id ?? 0,
      changes,
    };
  }

  close(): void {
    if (this.db) {
      this.save();
      this.db.close();
      this.db = null;
    }
  }

  getPath(): string {
    return this.dbPath;
  }
}
