import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { GamesRepo } from '../db/gamesRepo';
import type { AutoTrackSettings } from '../types';
import { collectGameProcessNames, GENERIC_SYSTEM_EXES } from './launcherService';
import { VOICE_LISTENER_PS1_SOURCE } from './voiceCommandService';

export interface WatcherGameEntry {
  id: number;
  name: string;
  exes: string[];
}

export interface WatcherConfigFile {
  enabled: boolean;
  openLauncherOnDetect: boolean;
  voiceGameMode: boolean;
  pollIntervalMs: number;
  appLaunch: {
    executable: string;
    args: string[];
    cwd: string;
  };
  games: WatcherGameEntry[];
}

const WATCHER_VERSION = 2;

const WATCHER_SCRIPT_SOURCE = `'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');

const WATCHER_VERSION = 2;
const watcherDir = __dirname;
const configPath = path.join(watcherDir, 'watcher-config.json');
const mainPidPath = path.join(watcherDir, 'main-app.pid');
const selfPidPath = path.join(watcherDir, 'watcher.pid');
const voiceScriptPath = path.join(watcherDir, 'voice-listener.ps1');

function isPidAlive(pid) {
  if (!pid || typeof pid !== 'number' || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === 'EPERM');
  }
}

function isMainAppRunning() {
  try {
    if (!fs.existsSync(mainPidPath)) return false;
    const raw = JSON.parse(fs.readFileSync(mainPidPath, 'utf8'));
    return isPidAlive(Number(raw && raw.pid));
  } catch {
    return false;
  }
}

function readConfig() {
  try {
    if (!fs.existsSync(configPath)) return null;
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch {
    return null;
  }
}

function parseTasklistCsv(csvOutput) {
  const running = new Set();
  const lines = String(csvOutput || '').split(/\\r?\\n/);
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

function getRunningProcs() {
  return new Promise((resolve) => {
    execFile(
      'tasklist',
      ['/FO', 'CSV', '/NH'],
      { timeout: 5000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => {
        if (err) return resolve(new Set());
        resolve(parseTasklistCsv(stdout));
      }
    );
  });
}

const activeTriggeredGameIds = new Set();
let initialized = false;
let busy = false;
let lastLaunchAt = 0;
let voiceProc = null;
let voiceBuf = '';

try {
  fs.writeFileSync(selfPidPath, JSON.stringify({ pid: process.pid, version: WATCHER_VERSION, startedAt: Date.now() }));
} catch {}

function stopVoiceStandby() {
  if (voiceProc && !voiceProc.killed) {
    try { voiceProc.kill(); } catch {}
  }
  voiceProc = null;
  voiceBuf = '';
}

function launchGameOS(cfg, extraArgs) {
  const now = Date.now();
  if (now - lastLaunchAt < 4500) return;
  lastLaunchAt = now;

  const launch = cfg && cfg.appLaunch;
  if (!launch || !launch.executable || !fs.existsSync(launch.executable)) return;

  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.VITE_DEV_SERVER_URL;

  const args = [...(Array.isArray(launch.args) ? launch.args : []), ...extraArgs];
  const child = spawn(launch.executable, args, {
    cwd: launch.cwd || path.dirname(launch.executable),
    env,
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  });
  child.unref();
}

function ensureVoiceStandby(shouldRun) {
  if (!shouldRun) {
    stopVoiceStandby();
    return;
  }
  if (voiceProc && !voiceProc.killed) return;
  if (!fs.existsSync(voiceScriptPath)) return;

  try {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', voiceScriptPath],
      { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }
    );
    voiceProc = child;
    voiceBuf = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      voiceBuf += chunk;
      const lines = voiceBuf.split(/\\r?\\n/);
      voiceBuf = lines.pop() || '';
      for (const line of lines) {
        if (line.trim().startsWith('VOICE_CMD:ENTER_GAME_MODE')) {
          const cfg = readConfig();
          if (cfg && cfg.voiceGameMode && !isMainAppRunning()) {
            stopVoiceStandby();
            launchGameOS(cfg, ['--game-mode']);
          }
        }
      }
    });
    child.on('exit', () => {
      if (voiceProc === child) voiceProc = null;
    });
    child.on('error', () => {
      if (voiceProc === child) voiceProc = null;
    });
  } catch {}
}

function cleanup() {
  stopVoiceStandby();
  try {
    if (fs.existsSync(selfPidPath)) {
      const cur = JSON.parse(fs.readFileSync(selfPidPath, 'utf8'));
      if (cur && cur.pid === process.pid) {
        fs.unlinkSync(selfPidPath);
      }
    }
  } catch {}
}
process.on('exit', cleanup);
process.on('SIGTERM', () => { cleanup(); process.exit(0); });
process.on('SIGINT', () => { cleanup(); process.exit(0); });

async function tick() {
  if (busy) return;
  busy = true;
  try {
    const cfg = readConfig();
    const watchGames = Boolean(cfg && cfg.enabled && cfg.openLauncherOnDetect);
    const watchVoice = Boolean(cfg && cfg.voiceGameMode);

    if (!watchGames && !watchVoice) {
      cleanup();
      process.exit(0);
      return;
    }

    const mainRunning = isMainAppRunning();

    // Only hold the microphone in standby while GameOS itself is closed
    ensureVoiceStandby(watchVoice && !mainRunning);

    if (!watchGames) return;

    const games = Array.isArray(cfg.games) ? cfg.games : [];
    if (games.length === 0) return;

    const runningProcs = await getRunningProcs();
    const currentlyRunningGames = [];

    for (const game of games) {
      const exes = Array.isArray(game.exes) ? game.exes : [];
      if (exes.some((e) => runningProcs.has(String(e).toLowerCase()))) {
        currentlyRunningGames.push(game);
      }
    }

    const runningIds = new Set(currentlyRunningGames.map((g) => g.id));

    for (const prevId of Array.from(activeTriggeredGameIds)) {
      if (!runningIds.has(prevId)) {
        activeTriggeredGameIds.delete(prevId);
      }
    }

    if (!initialized) {
      initialized = true;
      for (const id of runningIds) {
        activeTriggeredGameIds.add(id);
      }
      return;
    }

    const newlyStarted = currentlyRunningGames.filter((g) => !activeTriggeredGameIds.has(g.id));
    if (newlyStarted.length === 0) return;

    for (const g of newlyStarted) {
      activeTriggeredGameIds.add(g.id);
    }

    if (mainRunning) return;

    stopVoiceStandby();
    launchGameOS(cfg, ['--auto-opened-game=' + newlyStarted[0].id]);
  } finally {
    busy = false;
  }
}

const initialCfg = readConfig();
const intervalMs = Math.max(1500, Number(initialCfg && initialCfg.pollIntervalMs) || 2500);
void tick();
setInterval(() => {
  void tick();
}, intervalMs);
`;

function isProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    return code === 'EPERM';
  }
}

export function findNodeBinaryForWatcher(): string | null {
  if (process.platform !== 'win32') return process.execPath;

  const candidates = [
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'nodejs', 'node.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'nodejs', 'node.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'nodejs', 'node.exe'),
  ];
  for (const c of candidates) {
    try {
      if (c && fs.existsSync(c)) return c;
    } catch {
      // Ignore
    }
  }

  try {
    const found = execFileSync('where.exe', ['node.exe'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 3000,
    })
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find((s) => s && fs.existsSync(s));
    if (found) return found;
  } catch {
    // Ignore
  }

  return null;
}

export interface BackgroundWatcherOptions {
  userDataDir: string;
  appLaunch: {
    executable: string;
    args: string[];
    cwd: string;
  };
  scriptRunnerExe?: string;
}

/**
 * Manages a tiny, standalone, zero-window background watcher process so that even when
 * GameOS is completely closed:
 * 1) Launching any library game from Desktop / Epic / Steam automatically wakes up GameOS.
 * 2) Saying "Game Mode" wakes up GameOS straight into Fullscreen Game Mode.
 *
 * Uses tasklist & Windows offline System.Speech only — 100% Anti-Cheat safe & private.
 */
export class BackgroundWatcherService {
  private readonly watcherDir: string;
  private readonly scriptPath: string;
  private readonly voiceScriptPath: string;
  private readonly configPath: string;
  private readonly mainPidPath: string;
  private readonly watcherPidPath: string;
  private readonly vbsLauncherPath: string;

  constructor(
    private readonly gamesRepo: GamesRepo,
    private readonly options: BackgroundWatcherOptions
  ) {
    this.watcherDir = path.join(options.userDataDir, 'watcher');
    this.scriptPath = path.join(this.watcherDir, 'game-watcher.cjs');
    this.voiceScriptPath = path.join(this.watcherDir, 'voice-listener.ps1');
    this.configPath = path.join(this.watcherDir, 'watcher-config.json');
    this.mainPidPath = path.join(this.watcherDir, 'main-app.pid');
    this.watcherPidPath = path.join(this.watcherDir, 'watcher.pid');
    this.vbsLauncherPath = path.join(this.watcherDir, 'start-watcher-hidden.vbs');
  }

  getWatcherDir(): string {
    return this.watcherDir;
  }

  getConfigPath(): string {
    return this.configPath;
  }

  getHiddenVbsPath(): string {
    return this.vbsLauncherPath;
  }

  private ensureDir(): void {
    fs.mkdirSync(this.watcherDir, { recursive: true });
  }

  writeMainAppPid(pid: number = process.pid): void {
    this.ensureDir();
    fs.writeFileSync(this.mainPidPath, JSON.stringify({ pid, updatedAt: Date.now() }), 'utf8');
  }

  clearMainAppPid(): void {
    try {
      if (fs.existsSync(this.mainPidPath)) {
        fs.unlinkSync(this.mainPidPath);
      }
    } catch {
      // Ignore
    }
  }

  buildConfig(settings: AutoTrackSettings): WatcherConfigFile {
    const games = this.gamesRepo.getAll();
    const entries: WatcherGameEntry[] = [];

    for (const game of games) {
      const rawNames = collectGameProcessNames(game.exe_path);
      const filtered = Array.from(rawNames).filter((n) => !GENERIC_SYSTEM_EXES.has(n));
      if (filtered.length > 0) {
        entries.push({
          id: game.id,
          name: game.name,
          exes: filtered,
        });
      }
    }

    return {
      enabled: settings.detectExternalGames,
      openLauncherOnDetect: settings.openLauncherOnDetect,
      voiceGameMode: Boolean(settings.voiceGameMode),
      pollIntervalMs: 2500,
      appLaunch: this.options.appLaunch,
      games: entries,
    };
  }

  syncConfig(settings: AutoTrackSettings): WatcherConfigFile {
    this.ensureDir();
    const cfg = this.buildConfig(settings);
    fs.writeFileSync(this.configPath, JSON.stringify(cfg, null, 2), 'utf8');
    fs.writeFileSync(this.scriptPath, WATCHER_SCRIPT_SOURCE, 'utf8');
    fs.writeFileSync(this.voiceScriptPath, VOICE_LISTENER_PS1_SOURCE, 'utf8');

    const runner = this.resolveScriptRunner();
    if (runner) {
      this.writeHiddenStartupVbs(runner.exe, Boolean(runner.extraEnv?.ELECTRON_RUN_AS_NODE));
    }
    return cfg;
  }

  isWatcherRunning(): boolean {
    try {
      if (!fs.existsSync(this.watcherPidPath)) return false;
      const raw = JSON.parse(fs.readFileSync(this.watcherPidPath, 'utf8')) as {
        pid?: number;
        version?: number;
      };
      return isProcessAlive(Number(raw?.pid));
    } catch {
      return false;
    }
  }

  private isWatcherCurrentVersion(): boolean {
    try {
      if (!fs.existsSync(this.watcherPidPath)) return false;
      const raw = JSON.parse(fs.readFileSync(this.watcherPidPath, 'utf8')) as {
        pid?: number;
        version?: number;
      };
      return isProcessAlive(Number(raw?.pid)) && Number(raw?.version ?? 0) >= WATCHER_VERSION;
    } catch {
      return false;
    }
  }

  private resolveScriptRunner(): { exe: string; extraEnv?: Record<string, string> } | null {
    if (this.options.scriptRunnerExe && fs.existsSync(this.options.scriptRunnerExe)) {
      return { exe: this.options.scriptRunnerExe };
    }
    const nodeExe = findNodeBinaryForWatcher();
    if (nodeExe) {
      return { exe: nodeExe };
    }
    if (this.options.appLaunch.executable && fs.existsSync(this.options.appLaunch.executable)) {
      return {
        exe: this.options.appLaunch.executable,
        extraEnv: { ELECTRON_RUN_AS_NODE: '1' },
      };
    }
    return null;
  }

  private writeHiddenStartupVbs(runnerExe: string, useRunAsNode: boolean): void {
    const escapedExe = runnerExe.replace(/"/g, '""');
    const escapedScript = this.scriptPath.replace(/"/g, '""');
    const envLines = useRunAsNode
      ? 'Set env = sh.Environment("PROCESS")\nenv("ELECTRON_RUN_AS_NODE") = "1"\n'
      : '';
    const vbs = `Set sh = CreateObject("WScript.Shell")\n${envLines}sh.Run """${escapedExe}"" ""${escapedScript}""", 0, False\n`;
    fs.writeFileSync(this.vbsLauncherPath, vbs, 'utf8');
  }

  setWindowsLoginStartup(enabled: boolean): void {
    if (process.platform !== 'win32') return;
    const regKey = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
    const valueName = 'GameOSGameWatcher';

    if (enabled) {
      const runner = this.resolveScriptRunner();
      if (!runner) return;
      this.ensureDir();
      this.writeHiddenStartupVbs(runner.exe, Boolean(runner.extraEnv?.ELECTRON_RUN_AS_NODE));
      try {
        execFileSync(
          'reg.exe',
          [
            'add',
            regKey,
            '/v',
            valueName,
            '/t',
            'REG_SZ',
            '/d',
            `wscript.exe "${this.vbsLauncherPath}"`,
            '/f',
          ],
          { stdio: 'ignore', windowsHide: true, timeout: 4000 }
        );
      } catch {
        // Ignore restricted registry environments
      }
    } else {
      try {
        execFileSync('reg.exe', ['delete', regKey, '/v', valueName, '/f'], {
          stdio: 'ignore',
          windowsHide: true,
          timeout: 4000,
        });
      } catch {
        // Value may not exist
      }
    }
  }

  startWatcherIfNeeded(settings: AutoTrackSettings): boolean {
    this.syncConfig(settings);
    const needed =
      (settings.detectExternalGames && settings.openLauncherOnDetect) ||
      Boolean(settings.voiceGameMode);
    if (!needed) {
      this.stopWatcher();
      return false;
    }

    if (this.isWatcherCurrentVersion()) {
      return true;
    }

    // Stop any older watcher version cleanly before launching the updated watcher
    if (this.isWatcherRunning()) {
      this.stopWatcher();
    }

    const runner = this.resolveScriptRunner();
    if (!runner) return false;

    try {
      // On Windows, launching via wscript.exe runs completely hidden with zero console window
      // and detaches cleanly outside Electron's process tree.
      if (process.platform === 'win32' && fs.existsSync(this.vbsLauncherPath)) {
        const child = spawn('wscript.exe', [this.vbsLauncherPath], {
          cwd: this.watcherDir,
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        });
        child.unref();
        return true;
      }

      const env = {
        ...process.env,
        ...(runner.extraEnv ?? {}),
      };
      const child = spawn(runner.exe, [this.scriptPath], {
        cwd: this.watcherDir,
        env,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
      if (child.pid) {
        fs.writeFileSync(
          this.watcherPidPath,
          JSON.stringify({ pid: child.pid, startedAt: Date.now() }),
          'utf8'
        );
      }
      return true;
    } catch {
      return false;
    }
  }

  stopWatcher(): void {
    try {
      if (!fs.existsSync(this.watcherPidPath)) return;
      const raw = JSON.parse(fs.readFileSync(this.watcherPidPath, 'utf8')) as { pid?: number };
      const pid = Number(raw?.pid);
      if (isProcessAlive(pid)) {
        try {
          process.kill(pid, 'SIGTERM');
        } catch {
          if (process.platform === 'win32') {
            try {
              execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
                stdio: 'ignore',
                windowsHide: true,
                timeout: 3000,
              });
            } catch {
              // Ignore
            }
          }
        }
      }
      if (fs.existsSync(this.watcherPidPath)) {
        fs.unlinkSync(this.watcherPidPath);
      }
    } catch {
      // Ignore
    }
  }

  applySettings(settings: AutoTrackSettings): void {
    this.syncConfig(settings);
    const needed =
      (settings.detectExternalGames && settings.openLauncherOnDetect) ||
      Boolean(settings.voiceGameMode);
    if (needed) {
      this.startWatcherIfNeeded(settings);
      this.setWindowsLoginStartup(settings.startWithWindows);
    } else {
      this.stopWatcher();
      this.setWindowsLoginStartup(false);
    }
  }
}
