import { execFile, execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { GamesRepo } from '../db/gamesRepo';
import type { Game, GameRunStateEvent, RunningGameState } from '../types';

const execFileAsync = promisify(execFile);

const HELPER_EXE_PATTERNS = [
  /unins/i,
  /uninstall/i,
  /setup/i,
  /redist/i,
  /vcredist/i,
  /dxsetup/i,
  /prereq/i,
  /crash/i,
  /bugreport/i,
  /webhelper/i,
  /cefprocess/i,
  /subprocess/i,
  /overlay/i,
  /updater/i,
  /easyanticheat_eos_setup/i,
  /battleye/i,
  /unitycrashhandler/i,
];

const IGNORED_SUBDIRS = new Set([
  '_commonredist',
  '__installer',
  'redist',
  'directx',
  'vcredist',
  'crashreportclient',
  'node_modules',
]);

// Generic system/launcher binaries that should never trigger external game auto-detection
export const GENERIC_SYSTEM_EXES = new Set([
  'explorer.exe',
  'cmd.exe',
  'powershell.exe',
  'pwsh.exe',
  'node.exe',
  'electron.exe',
  'chrome.exe',
  'msedge.exe',
  'brave.exe',
  'firefox.exe',
  'steam.exe',
  'epicgameslauncher.exe',
  'discord.exe',
  'spotify.exe',
  'notepad.exe',
]);

export function parseLaunchArgs(rawArgs: string): string[] {
  const trimmed = rawArgs.trim();
  if (!trimmed) return [];

  const args: string[] = [];
  let current = '';
  let quoteChar: '"' | "'" | null = null;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (quoteChar) {
      if (ch === quoteChar) {
        quoteChar = null;
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quoteChar = ch;
    } else if (/\s/.test(ch)) {
      if (current.length > 0) {
        args.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }

  if (current.length > 0) {
    args.push(current);
  }

  return args;
}

/**
 * Given a game executable path (e.g. C:\Users\x\Epic Games\Fortnite\FortniteGame\Binaries\Win64\FortniteBootstrapper.exe),
 * returns the game's root install folder so process monitoring discovers all real game binaries
 * (like FortniteClient-Win64-Shipping.exe) spawned by launchers/bootstrappers.
 */
export function getGameWatchRoot(exePath: string): string {
  let dir = path.dirname(path.resolve(exePath));
  const nestedSegments = new Set(['win64', 'win32', 'x64', 'x86', 'binaries', 'bin']);

  for (let i = 0; i < 4; i++) {
    const base = path.basename(dir).toLowerCase();
    const parent = path.dirname(dir);
    if (parent === dir) break;

    if (nestedSegments.has(base) || base.endsWith('game')) {
      dir = parent;
    } else {
      break;
    }
  }

  return dir;
}

/**
 * Collects lowercase .exe filenames belonging to the game (excluding crash handlers,
 * web helpers, uninstallers, and redistributables). Matching by image name via tasklist
 * works reliably even for EasyAntiCheat / BattlEye protected processes where WMI hides ExecutablePath.
 */
export function collectGameProcessNames(exePath: string): Set<string> {
  const names = new Set<string>();
  const primaryBase = path.basename(exePath).toLowerCase();
  if (primaryBase.endsWith('.exe')) {
    names.add(primaryBase);
  }

  const watchRoot = getGameWatchRoot(exePath);
  if (!fs.existsSync(watchRoot)) return names;

  const walk = (dir: string, depth: number) => {
    if (depth > 4) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (IGNORED_SUBDIRS.has(entry.name.toLowerCase())) continue;
        walk(fullPath, depth + 1);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.exe')) {
        if (HELPER_EXE_PATTERNS.some((re) => re.test(entry.name))) continue;
        names.add(entry.name.toLowerCase());
      }
    }
  };

  walk(watchRoot, 0);
  return names;
}

export function parseTasklistCsv(csvOutput: string): Set<string> {
  const running = new Set<string>();
  const lines = csvOutput.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('"')) continue;
    const endQuote = trimmed.indexOf('"', 1);
    if (endQuote > 1) {
      running.add(trimmed.slice(1, endQuote).toLowerCase());
    }
  }
  return running;
}

async function getRunningWindowsProcessNames(): Promise<Set<string>> {
  if (process.platform !== 'win32') return new Set();
  try {
    const { stdout } = await execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], {
      timeout: 5000,
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
    });
    return parseTasklistCsv(stdout);
  } catch {
    return new Set();
  }
}

interface ActiveSession {
  gameId: number;
  phase: 'launching' | 'running';
  startedAt: number | null;
  lastSeenAliveAt: number | null;
  targetProcessNames: Set<string>;
  detectedExternally?: boolean;
  child?: ChildProcess;
  pollTimer?: ReturnType<typeof setInterval>;
}

export interface LauncherCallbacks {
  onStateChanged?: (event: GameRunStateEvent) => void;
  onGameUpdated?: (game: Game) => void;
  onExternalGameDetected?: (game: Game) => void;
  openExternalUri?: (uri: string) => Promise<void>;
  getRunningProcessNames?: () => Promise<Set<string>>;
}

export class LauncherService {
  private readonly activeSessions = new Map<number, ActiveSession>();
  private externalScanTimer: ReturnType<typeof setInterval> | null = null;
  private externalScanning = false;
  private cachedProcessMap = new Map<number, { exePath: string; names: Set<string> }>();

  constructor(
    private readonly gamesRepo: GamesRepo,
    private readonly callbacks: LauncherCallbacks = {}
  ) {}

  getRunningGames(): RunningGameState[] {
    return Array.from(this.activeSessions.values()).map((session) => ({
      gameId: session.gameId,
      phase: session.phase,
      startedAt: session.startedAt,
      pid: session.child?.pid,
    }));
  }

  isRunning(gameId: number): boolean {
    return this.activeSessions.has(gameId);
  }

  /**
   * Returns lowercase Windows process names (without ".exe") for all currently active
   * game sessions so the foreground monitor can detect when the user is actively inside a game.
   */
  getActiveGameProcessNames(): Set<string> {
    const names = new Set<string>();
    for (const session of this.activeSessions.values()) {
      for (const exeName of session.targetProcessNames) {
        names.add(exeName.replace(/\.exe$/i, '').toLowerCase());
      }
    }
    return names;
  }

  private getWatchNamesForGame(game: Game): Set<string> {
    const cached = this.cachedProcessMap.get(game.id);
    if (cached && cached.exePath === game.exe_path) {
      return cached.names;
    }
    const rawNames = collectGameProcessNames(game.exe_path);
    const filtered = new Set<string>();
    for (const name of rawNames) {
      if (!GENERIC_SYSTEM_EXES.has(name)) {
        filtered.add(name);
      }
    }
    this.cachedProcessMap.set(game.id, { exePath: game.exe_path, names: filtered });
    return filtered;
  }

  /**
   * Scans running Windows processes once and attaches playtime tracking to any library game
   * that was launched outside GameOS (e.g., from Desktop shortcut, Steam, or Epic directly).
   */
  async scanForExternalGamesOnce(): Promise<Game[]> {
    if (this.externalScanning) return [];
    this.externalScanning = true;
    try {
      const games = this.gamesRepo.getAll();
      const candidates = games.filter((g) => !this.activeSessions.has(g.id));
      if (candidates.length === 0) return [];

      const getProcs = this.callbacks.getRunningProcessNames ?? getRunningWindowsProcessNames;
      const runningNames = await getProcs();
      if (runningNames.size === 0) return [];

      const detected: Game[] = [];
      for (const game of candidates) {
        const targetNames = this.getWatchNamesForGame(game);
        if (targetNames.size === 0) continue;

        let matched = false;
        for (const exeName of targetNames) {
          if (runningNames.has(exeName)) {
            matched = true;
            break;
          }
        }
        if (!matched) continue;

        const startedAt = Date.now();
        const session: ActiveSession = {
          gameId: game.id,
          phase: 'running',
          startedAt,
          lastSeenAliveAt: startedAt,
          targetProcessNames: targetNames,
          detectedExternally: true,
        };
        this.activeSessions.set(game.id, session);

        this.callbacks.onStateChanged?.({
          gameId: game.id,
          isRunning: true,
          phase: 'running',
          startedAt,
          detectedExternally: true,
        });
        this.callbacks.onExternalGameDetected?.(game);

        this.startProcessWatcher(game, session, startedAt);
        detected.push(game);
      }

      return detected;
    } finally {
      this.externalScanning = false;
    }
  }

  startExternalGameDetection(intervalMs = 4500): void {
    if (this.externalScanTimer) return;
    void this.scanForExternalGamesOnce();
    this.externalScanTimer = setInterval(() => {
      void this.scanForExternalGamesOnce();
    }, intervalMs);
  }

  stopExternalGameDetection(): void {
    if (this.externalScanTimer) {
      clearInterval(this.externalScanTimer);
      this.externalScanTimer = null;
    }
  }

  async launchGame(
    gameId: number
  ): Promise<{ success: boolean; startedAt?: number | null; error?: string }> {
    if (this.activeSessions.has(gameId)) {
      return { success: false, error: 'This game is already running.' };
    }

    const game = this.gamesRepo.getById(gameId);
    if (!game) {
      return { success: false, error: 'Game not found in library.' };
    }

    if (game.launch_uri && game.launch_uri.trim()) {
      return this.launchViaUri(game);
    }

    return this.launchDirectExe(game);
  }

  private startProcessWatcher(
    game: Game,
    session: ActiveSession,
    alreadyActiveStartedAt: number | null
  ): void {
    const targetNames =
      session.targetProcessNames.size > 0
        ? session.targetProcessNames
        : collectGameProcessNames(game.exe_path);
    session.targetProcessNames = targetNames;
    const getProcs = this.callbacks.getRunningProcessNames ?? getRunningWindowsProcessNames;

    const launchRequestedAt = Date.now();
    const startupGraceMs = 180_000; // Wait up to 3 min for Epic/Steam + EAC updates/boot
    let sawGameProcess = alreadyActiveStartedAt !== null;
    let activeStartedAt = alreadyActiveStartedAt;
    let lastSeenAliveAt = alreadyActiveStartedAt;
    session.lastSeenAliveAt = lastSeenAliveAt;
    let consecutiveMisses = 0;
    let polling = false;

    const finishSession = (recordPlaytime: boolean) => {
      if (session.pollTimer) {
        clearInterval(session.pollTimer);
        session.pollTimer = undefined;
      }
      if (!this.activeSessions.has(game.id)) return;
      this.activeSessions.delete(game.id);

      // Compute exact duration between first seen alive and last seen alive
      // (does NOT include confirmation miss delay or pre-launch store loading time!)
      let elapsedSeconds = 0;
      if (recordPlaytime && activeStartedAt !== null && lastSeenAliveAt !== null) {
        elapsedSeconds = Math.max(1, Math.round((lastSeenAliveAt - activeStartedAt) / 1000));
      }

      let updatedGame: Game | null = null;
      if (recordPlaytime && elapsedSeconds > 0 && activeStartedAt !== null) {
        const endTs = lastSeenAliveAt ?? Date.now();
        updatedGame = this.gamesRepo.recordPlaySession(
          game.id,
          elapsedSeconds,
          new Date(endTs).toISOString(),
          new Date(activeStartedAt).toISOString()
        );
      }

      this.callbacks.onStateChanged?.({
        gameId: game.id,
        isRunning: false,
        phase: 'stopped',
        startedAt: null,
        elapsedSeconds,
      });

      if (updatedGame) {
        this.callbacks.onGameUpdated?.(updatedGame);
      }
    };

    const pollOnce = async () => {
      if (polling || !this.activeSessions.has(game.id)) return;
      polling = true;
      try {
        const runningNames = await getProcs();
        let alive = false;
        for (const candidate of targetNames) {
          if (runningNames.has(candidate)) {
            alive = true;
            break;
          }
        }

        const now = Date.now();
        if (alive) {
          if (!sawGameProcess) {
            sawGameProcess = true;
            activeStartedAt = now;
            session.phase = 'running';
            session.startedAt = activeStartedAt;
            // Notify UI at the exact moment gameplay actually begins so live timer matches DB
            this.callbacks.onStateChanged?.({
              gameId: game.id,
              isRunning: true,
              phase: 'running',
              startedAt: activeStartedAt,
            });
          }
          lastSeenAliveAt = now;
          session.lastSeenAliveAt = now;
          consecutiveMisses = 0;
        } else if (sawGameProcess) {
          consecutiveMisses += 1;
          // 2 consecutive misses (6s) handles bootstrapper -> game binary handoff cleanly
          if (consecutiveMisses >= 2) {
            finishSession(true);
          }
        } else if (now - launchRequestedAt > startupGraceMs) {
          finishSession(false);
        }
      } finally {
        polling = false;
      }
    };

    session.pollTimer = setInterval(pollOnce, 3000);
    // Run an immediate check after 1.5s so fast-starting games transition promptly
    setTimeout(pollOnce, 1500);
  }

  private async launchViaUri(
    game: Game
  ): Promise<{ success: boolean; startedAt?: number | null; error?: string }> {
    const uri = game.launch_uri.trim();

    try {
      if (this.callbacks.openExternalUri) {
        await this.callbacks.openExternalUri(uri);
      } else if (process.platform === 'win32') {
        spawn('cmd.exe', ['/c', 'start', '', uri], { stdio: 'ignore', windowsHide: true });
      } else {
        return { success: false, error: `Cannot open URI on this platform: ${uri}` };
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to open game launcher URI.';
      return { success: false, error: message };
    }

    const session: ActiveSession = {
      gameId: game.id,
      phase: 'launching',
      startedAt: null,
      lastSeenAliveAt: null,
      targetProcessNames: collectGameProcessNames(game.exe_path),
    };
    this.activeSessions.set(game.id, session);

    this.callbacks.onStateChanged?.({
      gameId: game.id,
      isRunning: true,
      phase: 'launching',
      startedAt: null,
    });

    this.startProcessWatcher(game, session, null);
    return { success: true, startedAt: null };
  }

  private launchDirectExe(
    game: Game
  ): { success: boolean; startedAt?: number; error?: string } {
    if (!fs.existsSync(game.exe_path)) {
      return {
        success: false,
        error: `Executable not found: ${game.exe_path}`,
      };
    }

    const args = parseLaunchArgs(game.launch_args);
    const cwd = path.dirname(game.exe_path);
    const startedAt = Date.now();

    let child: ChildProcess;
    try {
      child = spawn(game.exe_path, args, {
        cwd,
        stdio: 'ignore',
        windowsHide: false,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to launch executable.';
      return { success: false, error: message };
    }

    const session: ActiveSession = {
      gameId: game.id,
      phase: 'running',
      startedAt,
      lastSeenAliveAt: startedAt,
      targetProcessNames: collectGameProcessNames(game.exe_path),
      child,
    };
    this.activeSessions.set(game.id, session);

    this.callbacks.onStateChanged?.({
      gameId: game.id,
      isRunning: true,
      phase: 'running',
      startedAt,
    });

    let finalized = false;
    const finalize = (errorMessage?: string) => {
      if (finalized || !this.activeSessions.has(game.id)) return;
      finalized = true;
      this.activeSessions.delete(game.id);

      const elapsedSeconds = Math.max(0, Math.round((Date.now() - startedAt) / 1000));
      let updatedGame: Game | null = null;

      if (!errorMessage && elapsedSeconds > 0) {
        updatedGame = this.gamesRepo.recordPlaySession(
          game.id,
          elapsedSeconds,
          new Date().toISOString(),
          new Date(startedAt).toISOString()
        );
      }

      this.callbacks.onStateChanged?.({
        gameId: game.id,
        isRunning: false,
        phase: 'stopped',
        startedAt: null,
        elapsedSeconds: errorMessage ? 0 : elapsedSeconds,
        error: errorMessage,
      });

      if (updatedGame) {
        this.callbacks.onGameUpdated?.(updatedGame);
      }
    };

    child.on('error', (err) => {
      finalize(err.message || 'Process failed to start.');
    });

    child.on('exit', async () => {
      // If a direct .exe exited quickly (< 5s), check if it handed off to a DIFFERENT sibling game binary
      const ranMs = Date.now() - startedAt;
      if (!finalized && ranMs < 5000 && process.platform === 'win32') {
        const primaryBase = path.basename(game.exe_path).toLowerCase();
        const siblingNames = Array.from(collectGameProcessNames(game.exe_path)).filter(
          (n) => n !== primaryBase
        );
        if (siblingNames.length > 0) {
          const getProcs = this.callbacks.getRunningProcessNames ?? getRunningWindowsProcessNames;
          const running = await getProcs();
          const siblingAlive = siblingNames.some((n) => running.has(n));
          if (siblingAlive) {
            session.child = undefined;
            this.startProcessWatcher(game, session, startedAt);
            return;
          }
        }
      }
      finalize();
    });

    return { success: true, startedAt };
  }

  /**
   * Called when the GameOS Launcher is closing:
   * 1. Saves accrued playtime for any active sessions.
   * 2. Stops all background polling timers.
   * 3. Cleanly terminates every game process that was launched by GameOS in this session.
   */
  shutdownAllRunningGames(): void {
    this.stopExternalGameDetection();
    const sessions = Array.from(this.activeSessions.values());
    this.activeSessions.clear();

    for (const session of sessions) {
      if (session.pollTimer) {
        clearInterval(session.pollTimer);
        session.pollTimer = undefined;
      }

      // Persist playtime accrued up until launcher shutdown
      if (session.phase === 'running' && session.startedAt !== null) {
        const endTs = session.child ? Date.now() : (session.lastSeenAliveAt ?? Date.now());
        const elapsedSeconds = Math.max(0, Math.round((endTs - session.startedAt) / 1000));
        if (elapsedSeconds > 0) {
          try {
            this.gamesRepo.recordPlaySession(
              session.gameId,
              elapsedSeconds,
              new Date(endTs).toISOString(),
              new Date(session.startedAt).toISOString()
            );
          } catch {
            // Ignore DB error during shutdown
          }
        }
      }

      // Terminate direct child process tree
      if (session.child) {
        session.child.removeAllListeners('exit');
        session.child.removeAllListeners('error');
      }
      if (session.child && session.child.pid && !session.child.killed) {
        if (process.platform === 'win32') {
          try {
            execFileSync('taskkill', ['/PID', String(session.child.pid), '/T', '/F'], {
              stdio: 'ignore',
              windowsHide: true,
              timeout: 4000,
            });
          } catch {
            // Process may have already exited
          }
        } else {
          try {
            session.child.kill('SIGTERM');
          } catch {
            // Ignore
          }
        }
      }

      // Terminate tracked game binaries for URI-launched or handed-off sessions
      // (Never kill games that were started externally outside GameOS — only detach & save playtime)
      if (
        !session.child &&
        !session.detectedExternally &&
        process.platform === 'win32' &&
        session.targetProcessNames.size > 0
      ) {
        for (const imageName of session.targetProcessNames) {
          // Graceful close first (WM_CLOSE), then force close if still running
          try {
            execFileSync('taskkill', ['/IM', imageName, '/T'], {
              stdio: 'ignore',
              windowsHide: true,
              timeout: 2500,
            });
          } catch {
            // Ignore if not running or needs /F
          }
          try {
            execFileSync('taskkill', ['/IM', imageName, '/T', '/F'], {
              stdio: 'ignore',
              windowsHide: true,
              timeout: 2500,
            });
          } catch {
            // Ignore if already closed
          }
        }
      }
    }
  }

  dispose(): void {
    this.stopExternalGameDetection();
    for (const session of this.activeSessions.values()) {
      if (session.pollTimer) {
        clearInterval(session.pollTimer);
      }
    }
    this.activeSessions.clear();
  }
}
