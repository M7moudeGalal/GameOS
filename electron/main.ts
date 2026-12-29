import electron, {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  net,
  protocol,
  screen,
  session,
  shell,
  Tray,
  type WebContents,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { LocalDatabase } from './db/database';
import { GamesRepo } from './db/gamesRepo';
import { BUILTIN_PLUGINS, PluginsRepo } from './db/pluginsRepo';
import { SessionsRepo } from './db/sessionsRepo';
import { SettingsRepo } from './db/settingsRepo';
import { detectAntiCheat } from './services/antiCheatGuard';
import { BackgroundWatcherService } from './services/backgroundWatcherService';
import { CoverArtService } from './services/coverArtService';
import { DiscordEngineService } from './services/discordEngineService';
import { GameScannerService } from './services/gameScannerService';
import { LauncherService } from './services/launcherService';
import { getNowPlayingInfo, sendGlobalMediaCommand } from './services/mediaControlService';
import { ProgressionService } from './services/progressionService';
import { SpotifyEngineService } from './services/spotifyEngineService';
import { VoiceCommandService } from './services/voiceCommandService';
import { focusGameWindowByProcessNames } from './services/windowFocusService';
import type {
  ActivityRange,
  AutoTrackSettings,
  CreateGameInput,
  DiscoveredGame,
  Game,
  GamerProfileSettings,
  GameRunStateEvent,
  MediaCommand,
  PluginId,
  ReplayPeriod,
  UpdateGameInput,
} from './types';

const CHROME_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36';

interface CastlabsComponentsApi {
  whenReady: () => Promise<void>;
  status?: () => Record<string, { version?: string; status?: string }>;
}

function getCastlabsComponents(): CastlabsComponentsApi | null {
  const mod = electron as unknown as { components?: CastlabsComponentsApi };
  return mod.components && typeof mod.components.whenReady === 'function' ? mod.components : null;
}

let widevineReady = false;

function attachGlobalSwitchShortcuts(contents: WebContents): void {
  contents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;

    if (input.key === 'F11' && !input.control && !input.alt && !input.meta) {
      event.preventDefault();
      setGameMode(!gameModeActive);
      return;
    }

    if ((input.control || input.meta) && !input.alt && !input.shift) {
      if (input.key === '1') {
        event.preventDefault();
        sendToRenderer('nav:switchWorkspace', 'games');
      } else if (input.key === '2') {
        event.preventDefault();
        void discordEngineService?.openDesktopApp((uri) => shell.openExternal(uri));
      } else if (input.key === '3') {
        event.preventDefault();
        sendToRenderer('nav:switchWorkspace', 'ytmusic');
      } else if (input.key === '4') {
        event.preventDefault();
        void spotifyEngineService?.openDesktopApp((uri) => shell.openExternal(uri));
      }
    }
  });
}

const ALLOWED_PLUGIN_PERMISSIONS = new Set([
  'media',
  'mediaKeySystem',
  'notifications',
  'fullscreen',
  'clipboard-read',
  'clipboard-sanitized-write',
  'audioCapture',
  'speaker-selection',
]);

// Align userData folder with %APPDATA%/game-mod-launcher
app.setName('game-mod-launcher');

function parseAutoOpenedGameId(argv: string[]): number | null {
  for (const arg of argv) {
    const m = /^--auto-opened-game=(\d+)$/.exec(arg);
    if (m) return Number(m[1]);
  }
  return null;
}

// Single-instance lock: if GameOS is already running (e.g. in System Tray), restore it cleanly
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    bringMainWindowToFront();
    if (argv.includes('--game-mode')) {
      setGameMode(true);
    }
    const gameId = parseAutoOpenedGameId(argv);
    if (gameId !== null) {
      sendToRenderer('nav:openGame', gameId);
      void launcherService?.scanForExternalGamesOnce();
    }
  });
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'local-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
    },
  },
]);

const ALLOWED_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif']);

const OVERLAY_COLLAPSED_SIZE = 48;
const OVERLAY_EXPANDED_SIZE = 196;

const DEFAULT_AUTO_TRACK: AutoTrackSettings = {
  detectExternalGames: true,
  openLauncherOnDetect: true,
  minimizeToTrayOnClose: false,
  startWithWindows: true,
  voiceGameMode: true,
};

let mainWindow: BrowserWindow | null = null;
let overlayWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let forceQuit = false;
let autoTrackSettings: AutoTrackSettings = { ...DEFAULT_AUTO_TRACK };
let overlayEnabled = true;
let gameModeActive = false;
let overlayCurrentlyShown = false;
let overlayExpanded = false;
let overlayCenter: { x: number; y: number } | null = null;
let overlayDragTimer: ReturnType<typeof setInterval> | null = null;
let overlayKeepTopTimer: ReturnType<typeof setInterval> | null = null;
let localDb: LocalDatabase | null = null;
let gamesRepo: GamesRepo;
let pluginsRepo: PluginsRepo;
let sessionsRepo: SessionsRepo;
let settingsRepo: SettingsRepo;
let launcherService: LauncherService;
let gameScannerService: GameScannerService;
let coverArtService: CoverArtService;
let spotifyEngineService: SpotifyEngineService;
let discordEngineService: DiscordEngineService;
let backgroundWatcherService: BackgroundWatcherService;
let progressionService: ProgressionService;
let voiceCommandService: VoiceCommandService;

function notifyNewProgressionUnlocks(): void {
  if (!progressionService) return;
  try {
    const events = progressionService.detectNewUnlocks();
    if (events.length > 0) {
      sendToRenderer('progression:unlocked', events);
    }
  } catch {
    // Non-fatal
  }
}

function resolveBrandIconPath(filename: string): string | null {
  const candidates = [
    path.join(__dirname, '..', 'dist', 'assets', 'brand', filename),
    path.join(__dirname, '..', 'public', 'assets', 'brand', filename),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function syncBackgroundWatcher(): void {
  backgroundWatcherService?.applySettings(autoTrackSettings);
}

let isShuttingDown = false;

function enrichGameWithSafety(game: Game): Game {
  const ac = detectAntiCheat(game.exe_path, game.name);
  return {
    ...game,
    has_anticheat: ac.detected,
    anticheat_name: ac.name,
  };
}

function sendToRenderer(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function createTrayIcon(): Electron.NativeImage {
  // Prefer the real GameOS brand emblem icon extracted into assets/brand
  const iconPath = resolveBrandIconPath('app-icon-32.png') ?? resolveBrandIconPath('app-icon-256.png');
  if (iconPath) {
    const img = nativeImage.createFromPath(iconPath);
    if (!img.isEmpty()) {
      return img.resize({ width: 16, height: 16, quality: 'best' });
    }
  }
  // Fallback 16x16 indigo-to-cyan orb icon
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const outerR = 7.2;
  const innerR = 2.6;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist <= outerR) {
        const t = (x + y) / (2 * (size - 1));
        const r = Math.round(79 + (34 - 79) * t);
        const g = Math.round(70 + (211 - 70) * t);
        const b = Math.round(229 + (238 - 229) * t);
        if (dist <= innerR) {
          // Bright white center dot
          buf[idx] = 255;
          buf[idx + 1] = 255;
          buf[idx + 2] = 255;
          buf[idx + 3] = 255;
        } else {
          // BGRA byte order on Windows nativeImage.createFromBitmap
          buf[idx] = b;
          buf[idx + 1] = g;
          buf[idx + 2] = r;
          buf[idx + 3] = dist > outerR - 0.8 ? 190 : 255;
        }
      }
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

function refreshTrayMenu(): void {
  if (!tray) return;
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open GameOS',
      click: () => bringMainWindowToFront(),
    },
    {
      label: 'Auto-Detect External Games',
      type: 'checkbox',
      checked: autoTrackSettings.detectExternalGames,
      click: (item) => {
        applyAutoTrackSettings({ detectExternalGames: item.checked });
      },
    },
    { type: 'separator' },
    {
      label: 'Quit GameOS Completely',
      click: () => {
        forceQuit = true;
        performFullShutdown();
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(contextMenu);
}

function ensureTrayExists(): void {
  if (tray) {
    refreshTrayMenu();
    return;
  }
  tray = new Tray(createTrayIcon());
  tray.setToolTip('GameOS — Background Game Tracker');
  tray.on('click', () => bringMainWindowToFront());
  tray.on('double-click', () => bringMainWindowToFront());
  refreshTrayMenu();
}

function destroyTrayIfUnused(): void {
  if (!tray) return;
  if (!autoTrackSettings.minimizeToTrayOnClose && !autoTrackSettings.startWithWindows) {
    tray.destroy();
    tray = null;
  }
}

function applyAutoTrackSettings(patch: Partial<AutoTrackSettings>): AutoTrackSettings {
  autoTrackSettings = {
    ...autoTrackSettings,
    ...patch,
  };
  settingsRepo?.setJson('auto_track_settings', autoTrackSettings);

  if (launcherService) {
    if (autoTrackSettings.detectExternalGames) {
      launcherService.startExternalGameDetection(2500);
    } else {
      launcherService.stopExternalGameDetection();
    }
  }

  if (voiceCommandService) {
    if (autoTrackSettings.voiceGameMode) {
      voiceCommandService.start();
    } else {
      voiceCommandService.stop();
    }
  }

  // Keep the standalone Background Game Watcher synchronized (handles auto-opening & voice even when closed)
  backgroundWatcherService?.applySettings(autoTrackSettings);

  // Register/unregister Windows login auto-start for packaged app tray mode if requested
  if (process.platform === 'win32' && app.isPackaged) {
    try {
      app.setLoginItemSettings({
        openAtLogin: autoTrackSettings.startWithWindows && autoTrackSettings.minimizeToTrayOnClose,
        args: ['--background'],
      });
    } catch {
      // Ignore login item error on restricted profiles
    }
  }

  if (autoTrackSettings.minimizeToTrayOnClose || autoTrackSettings.startWithWindows) {
    ensureTrayExists();
  } else {
    destroyTrayIfUnused();
  }

  sendToRenderer('settings:autoTrackChanged', autoTrackSettings);
  return autoTrackSettings;
}

function getDefaultOverlayCenter(): { x: number; y: number } {
  const { workArea } = screen.getPrimaryDisplay();
  return {
    x: workArea.x + workArea.width - 96,
    y: workArea.y + workArea.height - 110,
  };
}

function clampOverlayCenter(cx: number, cy: number): { x: number; y: number } {
  const display = screen.getDisplayNearestPoint({ x: cx, y: cy });
  const { bounds } = display;
  const half = Math.ceil(OVERLAY_EXPANDED_SIZE / 2);
  return {
    x: Math.max(bounds.x + half, Math.min(bounds.x + bounds.width - half, Math.round(cx))),
    y: Math.max(bounds.y + half, Math.min(bounds.y + bounds.height - half, Math.round(cy))),
  };
}

function applyOverlayBounds(): void {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (!overlayCenter) {
    overlayCenter = getDefaultOverlayCenter();
  }
  const center = clampOverlayCenter(overlayCenter.x, overlayCenter.y);
  overlayCenter = center;
  const size = overlayExpanded ? OVERLAY_EXPANDED_SIZE : OVERLAY_COLLAPSED_SIZE;
  const x = Math.round(center.x - size / 2);
  const y = Math.round(center.y - size / 2);
  overlayWindow.setBounds({ x, y, width: size, height: size }, false);
}

function setOverlayExpanded(expanded: boolean): void {
  if (overlayExpanded === expanded) return;
  overlayExpanded = expanded;
  applyOverlayBounds();
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.webContents.send('overlay:expandedChanged', overlayExpanded);
  }
}

function stopOverlayDrag(savePos = true): void {
  if (overlayDragTimer) {
    clearInterval(overlayDragTimer);
    overlayDragTimer = null;
  }
  if (savePos && overlayCenter) {
    settingsRepo?.setJson('overlay_center', overlayCenter);
  }
}

function bringMainWindowToFront(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  // Brief topmost nudge overcomes Windows Foreground Lock reliably
  mainWindow.setAlwaysOnTop(true);
  mainWindow.show();
  mainWindow.focus();
  mainWindow.setAlwaysOnTop(false);
  if (overlayWindow && !overlayWindow.isDestroyed() && overlayCurrentlyShown) {
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  }
}

function keepOverlayOnTop(forceReassert = false): void {
  if (!gameModeActive || !overlayEnabled) return;
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (!overlayWindow.isVisible()) {
    overlayWindow.showInactive();
  }
  if (forceReassert) {
    // Switching level forces Windows SetWindowPos(HWND_TOPMOST) instead of Chromium's same-level no-op
    overlayWindow.setAlwaysOnTop(true, 'floating');
  }
  overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  overlayCurrentlyShown = true;
}

function startOverlayKeepTopLoop(): void {
  if (overlayKeepTopTimer) return;
  overlayKeepTopTimer = setInterval(() => {
    // Avoid disturbing hover/drag interactions while the user is actively using the wheel
    if (overlayExpanded || overlayDragTimer) return;
    keepOverlayOnTop(true);
  }, 1500);
}

function stopOverlayKeepTopLoop(): void {
  if (overlayKeepTopTimer) {
    clearInterval(overlayKeepTopTimer);
    overlayKeepTopTimer = null;
  }
}

/**
 * Quick Hub is strictly scoped to Game Mode:
 * - While Game Mode is active (and overlayEnabled), the floating Quick Hub stays
 *   pinned on top everywhere (over games, Spotify, Discord, GameOS) so it never hides
 *   behind a returning game window.
 * - The moment you exit Game Mode, it hides completely and stops its keep-on-top loop.
 */
function syncOverlayVisibility(): void {
  const shouldShow = gameModeActive && overlayEnabled;

  if (shouldShow) {
    if (!overlayWindow || overlayWindow.isDestroyed()) {
      createOverlayWindow();
    }
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      if (!overlayCurrentlyShown) {
        overlayExpanded = false;
        applyOverlayBounds();
        overlayWindow.webContents.send('overlay:expandedChanged', false);
      }
      keepOverlayOnTop(true);
      startOverlayKeepTopLoop();
    }
  } else {
    stopOverlayKeepTopLoop();
    stopOverlayDrag(false);
    overlayExpanded = false;
    if (overlayWindow && !overlayWindow.isDestroyed() && overlayCurrentlyShown) {
      overlayWindow.webContents.send('overlay:expandedChanged', false);
      overlayWindow.hide();
    }
    overlayCurrentlyShown = false;
  }
}

function setGameMode(active: boolean): boolean {
  gameModeActive = active;
  if (active && !overlayEnabled) {
    overlayEnabled = true;
    settingsRepo?.setJson('overlay_enabled', true);
    sendToRenderer('overlay:enabledChanged', true);
  }
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen() !== active) {
    mainWindow.setFullScreen(active);
  }
  syncOverlayVisibility();
  if (active) {
    // Re-assert overlay above mainWindow right after Windows finishes fullscreen transition
    setTimeout(() => keepOverlayOnTop(true), 200);
    setTimeout(() => keepOverlayOnTop(true), 600);
  }
  sendToRenderer('window:fullscreenChanged', gameModeActive);
  return gameModeActive;
}

function setOverlayEnabled(enabled: boolean): boolean {
  overlayEnabled = enabled;
  settingsRepo?.setJson('overlay_enabled', enabled);
  if (enabled && !gameModeActive) {
    // Turning Quick Hub ON enters Game Mode so it appears right away instead of doing nothing
    setGameMode(true);
  } else {
    syncOverlayVisibility();
  }
  sendToRenderer('overlay:enabledChanged', overlayEnabled);
  return overlayEnabled;
}

function createOverlayWindow(): void {
  if (overlayWindow && !overlayWindow.isDestroyed()) return;

  const savedCenter = settingsRepo?.getJson<{ x: number; y: number } | null>('overlay_center', null);
  overlayCenter = savedCenter
    ? clampOverlayCenter(savedCenter.x, savedCenter.y)
    : getDefaultOverlayCenter();
  overlayExpanded = false;

  const size = OVERLAY_COLLAPSED_SIZE;
  const x = Math.round(overlayCenter.x - size / 2);
  const y = Math.round(overlayCenter.y - size / 2);

  overlayWindow = new BrowserWindow({
    width: size,
    height: size,
    x,
    y,
    transparent: true,
    frame: false,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    focusable: true,
    alwaysOnTop: true,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    overlayWindow.loadURL(`${devServerUrl}#overlay`);
  } else {
    overlayWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
      hash: 'overlay',
    });
  }

  overlayWindow.on('blur', () => {
    if (!overlayDragTimer && overlayExpanded) {
      setOverlayExpanded(false);
    }
  });

  overlayWindow.on('closed', () => {
    stopOverlayDrag(false);
    overlayWindow = null;
    overlayCurrentlyShown = false;
    overlayExpanded = false;
  });
}

function registerLocalMediaProtocol(): void {
  protocol.handle('local-media', (request) => {
    try {
      const url = new URL(request.url);
      const filePath = url.searchParams.get('path');
      if (!filePath || !fs.existsSync(filePath)) {
        return new Response('File not found', { status: 404 });
      }
      const ext = path.extname(filePath).toLowerCase();
      if (!ALLOWED_IMAGE_EXTS.has(ext)) {
        return new Response('Unsupported media type', { status: 403 });
      }
      return net.fetch(pathToFileURL(filePath).toString());
    } catch {
      return new Response('Invalid media request', { status: 400 });
    }
  });
}

async function initBackend(): Promise<void> {
  const userDataDir = app.getPath('userData');
  const dbPath = path.join(userDataDir, 'launcher.db');

  localDb = new LocalDatabase(dbPath);
  await localDb.init();

  gamesRepo = new GamesRepo(localDb);
  pluginsRepo = new PluginsRepo(localDb);
  sessionsRepo = new SessionsRepo(localDb);
  settingsRepo = new SettingsRepo(localDb);
  overlayEnabled = settingsRepo.getJson<boolean>('overlay_enabled', true);
  autoTrackSettings = {
    ...DEFAULT_AUTO_TRACK,
    ...settingsRepo.getJson<Partial<AutoTrackSettings>>('auto_track_settings', {}),
  };

  gameScannerService = new GameScannerService(gamesRepo);
  coverArtService = new CoverArtService(gamesRepo, userDataDir);
  spotifyEngineService = new SpotifyEngineService();
  discordEngineService = new DiscordEngineService();
  progressionService = new ProgressionService(localDb, gamesRepo, settingsRepo);
  progressionService.detectNewUnlocks(); // Seed initial baseline silently

  voiceCommandService = new VoiceCommandService(userDataDir, (action) => {
    if (action === 'enter_game_mode') {
      bringMainWindowToFront();
      setGameMode(true);
      sendToRenderer('voice:triggered', 'enter_game_mode');
    } else if (action === 'exit_game_mode') {
      setGameMode(false);
      sendToRenderer('voice:triggered', 'exit_game_mode');
    }
  });

  // Prefer the standalone packaged GameOS Launcher.exe so external game auto-launch works instantly
  const standaloneExe = path.join(
    app.getAppPath(),
    'release',
    'win-unpacked',
    'GameOS Launcher.exe'
  );
  const watcherAppLaunch = app.isPackaged
    ? {
        executable: process.execPath,
        args: [] as string[],
        cwd: path.dirname(process.execPath),
      }
    : fs.existsSync(standaloneExe)
    ? {
        executable: standaloneExe,
        args: [] as string[],
        cwd: path.dirname(standaloneExe),
      }
    : {
        executable: process.execPath,
        args: [app.getAppPath()],
        cwd: app.getAppPath(),
      };

  backgroundWatcherService = new BackgroundWatcherService(gamesRepo, {
    userDataDir,
    appLaunch: watcherAppLaunch,
  });
  backgroundWatcherService.writeMainAppPid();

  launcherService = new LauncherService(gamesRepo, {
    onStateChanged: (event: GameRunStateEvent) => {
      sendToRenderer('launcher:stateChanged', event);
    },
    onGameUpdated: (game: Game) => {
      sendToRenderer('games:updated', enrichGameWithSafety(game));
      notifyNewProgressionUnlocks();
    },
    onExternalGameDetected: (game: Game) => {
      sendToRenderer('games:externalDetected', enrichGameWithSafety(game));
      if (autoTrackSettings.openLauncherOnDetect && mainWindow && !mainWindow.isDestroyed()) {
        // Surface GameOS clearly onto the detected game's page without staying pinned over fullscreen games
        if (mainWindow.isMinimized()) {
          mainWindow.restore();
        }
        mainWindow.show();
        mainWindow.setAlwaysOnTop(true);
        mainWindow.setAlwaysOnTop(false);
        mainWindow.flashFrame(true);
        sendToRenderer('nav:openGame', game.id);
      }
    },
    openExternalUri: async (uri: string) => {
      await shell.openExternal(uri);
    },
  });

  if (autoTrackSettings.detectExternalGames) {
    launcherService.startExternalGameDetection(2500);
  }
  if (autoTrackSettings.voiceGameMode) {
    voiceCommandService.start();
  }
  backgroundWatcherService.applySettings(autoTrackSettings);
  if (autoTrackSettings.minimizeToTrayOnClose || autoTrackSettings.startWithWindows) {
    ensureTrayExists();
  }
}

function configurePluginSessions(): void {
  for (const plugin of BUILTIN_PLUGINS) {
    const pluginSession = session.fromPartition(plugin.partition);
    pluginSession.setUserAgent(CHROME_USER_AGENT);
    pluginSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      callback(ALLOWED_PLUGIN_PERMISSIONS.has(permission));
    });
    pluginSession.setPermissionCheckHandler((_webContents, permission) => {
      return ALLOWED_PLUGIN_PERMISSIONS.has(permission);
    });
  }
}

function registerIpcHandlers(): void {
  // Games CRUD
  ipcMain.handle('games:list', () => gamesRepo.getAll().map(enrichGameWithSafety));
  ipcMain.handle('games:get', (_event, id: number) => {
    const g = gamesRepo.getById(id);
    return g ? enrichGameWithSafety(g) : null;
  });
  ipcMain.handle('games:create', (_event, input: CreateGameInput) => {
    const created = enrichGameWithSafety(gamesRepo.create(input));
    syncBackgroundWatcher();
    notifyNewProgressionUnlocks();
    if (!created.cover_path) {
      void coverArtService
        .fetchAndCacheCoverForGame(created.id, false)
        .then((refreshed) => {
          if (refreshed && refreshed.cover_path) {
            sendToRenderer('games:updated', enrichGameWithSafety(refreshed));
          }
        })
        .catch(() => {});
    }
    return created;
  });
  ipcMain.handle('games:fetchCover', async (_event, id: number, force = true) => {
    const refreshed = await coverArtService.fetchAndCacheCoverForGame(id, force);
    if (!refreshed) return null;
    const enriched = enrichGameWithSafety(refreshed);
    sendToRenderer('games:updated', enriched);
    return enriched;
  });
  ipcMain.handle('games:update', (_event, id: number, input: UpdateGameInput) => {
    const updated = enrichGameWithSafety(gamesRepo.update(id, input));
    syncBackgroundWatcher();
    return updated;
  });
  ipcMain.handle('games:toggleFavorite', (_event, id: number) => {
    const updated = enrichGameWithSafety(gamesRepo.toggleFavorite(id));
    notifyNewProgressionUnlocks();
    return updated;
  });
  ipcMain.handle('games:delete', (_event, id: number) => {
    const ok = gamesRepo.delete(id, true);
    syncBackgroundWatcher();
    return ok;
  });

  // Launcher
  ipcMain.handle('launcher:launch', async (_event, gameId: number) => {
    return launcherService.launchGame(gameId);
  });
  ipcMain.handle('launcher:running', () => launcherService.getRunningGames());

  // Auto-Discovery Game Scanner
  ipcMain.handle('scanner:scanAll', (_event, extraFolders?: string[]) =>
    gameScannerService.scanAll(extraFolders)
  );
  ipcMain.handle('scanner:scanFolder', (_event, folderPath: string) =>
    gameScannerService.scanCustomFolder(folderPath)
  );
  ipcMain.handle('scanner:import', (_event, items: DiscoveredGame[]) => {
    const res = gameScannerService.importDiscoveredGames(items);
    syncBackgroundWatcher();
    notifyNewProgressionUnlocks();
    void coverArtService
      .fetchMissingCovers((updatedGame) => {
        sendToRenderer('games:updated', enrichGameWithSafety(updatedGame));
      })
      .catch(() => {});
    return res;
  });
  ipcMain.handle('scanner:autoSync', async () => {
    const res = await gameScannerService.autoSync();
    syncBackgroundWatcher();
    notifyNewProgressionUnlocks();
    // Fetch HD covers in parallel without blocking initial library render
    void coverArtService
      .fetchMissingCovers((updatedGame) => {
        sendToRenderer('games:updated', enrichGameWithSafety(updatedGame));
      })
      .catch(() => {});
    return res;
  });

  // Native Dialogs
  ipcMain.handle('dialog:selectExe', async () => {
    const win = BrowserWindow.getFocusedWindow() ?? mainWindow;
    const options: Electron.OpenDialogOptions = {
      title: 'Select Game Executable',
      properties: ['openFile'],
      filters: [
        { name: 'Executables', extensions: ['exe', 'bat', 'cmd'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
  });

  ipcMain.handle('dialog:selectImage', async () => {
    const win = BrowserWindow.getFocusedWindow() ?? mainWindow;
    const options: Electron.OpenDialogOptions = {
      title: 'Select Cover Image',
      properties: ['openFile'],
      filters: [
        { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'] },
      ],
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
  });

  ipcMain.handle('dialog:selectFolder', async (_event, title?: string) => {
    const win = BrowserWindow.getFocusedWindow() ?? mainWindow;
    const options: Electron.OpenDialogOptions = {
      title: title || 'Select Folder',
      properties: ['openDirectory'],
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
  });

  // Activity & Playtime Sessions Dashboard
  ipcMain.handle('activity:dashboard', (_event, range: ActivityRange = 'today') =>
    sessionsRepo.getDashboard(range)
  );

  // GameOS Replay (Weekly / Monthly / Yearly Recap & Shareable PNG Export)
  ipcMain.handle('replay:get', (_event, period: ReplayPeriod = 'week') =>
    sessionsRepo.getReplay(period)
  );
  ipcMain.handle(
    'replay:saveImage',
    async (_event, pngDataUrl: string, defaultFileName = 'GameOS-Replay.png') => {
      try {
        const base64 = pngDataUrl.replace(/^data:image\/png;base64,/, '');
        const buf = Buffer.from(base64, 'base64');
        const win = BrowserWindow.getFocusedWindow() ?? mainWindow;
        const safeName = defaultFileName.replace(/[^a-zA-Z0-9._ -]/g, '_');
        const defaultPath = path.join(app.getPath('desktop'), safeName);
        const options: Electron.SaveDialogOptions = {
          title: 'Save GameOS Replay Card',
          defaultPath,
          filters: [{ name: 'PNG Image', extensions: ['png'] }],
        };
        const res = win
          ? await dialog.showSaveDialog(win, options)
          : await dialog.showSaveDialog(options);
        if (res.canceled || !res.filePath) {
          return { success: false, canceled: true };
        }
        fs.writeFileSync(res.filePath, buf);
        return { success: true, filePath: res.filePath };
      } catch (err) {
        return {
          success: false,
          error: err instanceof Error ? err.message : 'Failed to save replay image.',
        };
      }
    }
  );
  ipcMain.handle('replay:copyImage', (_event, pngDataUrl: string) => {
    try {
      const base64 = pngDataUrl.replace(/^data:image\/png;base64,/, '');
      const buf = Buffer.from(base64, 'base64');
      const img = nativeImage.createFromBuffer(buf);
      if (img.isEmpty()) {
        return { success: false, error: 'Generated image was empty.' };
      }
      clipboard.writeImage(img);
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to copy image to clipboard.',
      };
    }
  });

  // Competitive Ranks, Achievements & Gamer Profile
  ipcMain.handle('progression:get', () => progressionService.getProgression());
  ipcMain.handle(
    'progression:updateProfile',
    (_event, patch: Partial<GamerProfileSettings>) => progressionService.updateProfile(patch)
  );

  // Auto-Track & Background Tray Settings
  ipcMain.handle('settings:getAutoTrack', () => autoTrackSettings);
  ipcMain.handle('settings:setAutoTrack', (_event, patch: Partial<AutoTrackSettings>) =>
    applyAutoTrackSettings(patch)
  );
  ipcMain.handle('settings:watcherStatus', () => ({
    running: backgroundWatcherService?.isWatcherRunning() ?? false,
    voiceActive: voiceCommandService?.isRunning() ?? false,
  }));

  // Plugins (Discord, Spotify, etc.)
  ipcMain.handle('plugins:list', () => pluginsRepo.getAll());
  ipcMain.handle('plugins:setEnabled', (_event, id: PluginId, enabled: boolean) =>
    pluginsRepo.setEnabled(id, enabled)
  );
  ipcMain.handle('plugins:clearSession', async (_event, id: PluginId) => {
    const meta = BUILTIN_PLUGINS.find((p) => p.id === id);
    if (!meta) return { success: false };
    const pluginSession = session.fromPartition(meta.partition);
    await pluginSession.clearStorageData();
    await pluginSession.clearCache();
    return { success: true };
  });
  ipcMain.handle('plugins:widevineStatus', () => ({ ready: widevineReady }));

  // Floating Game-Mode Quick Hub (Zero injection, zero setIgnoreMouseEvents glitch)
  ipcMain.handle('overlay:isEnabled', () => overlayEnabled);
  ipcMain.handle('overlay:toggleEnabled', () => setOverlayEnabled(!overlayEnabled));
  ipcMain.handle('overlay:setEnabled', (_event, enabled: boolean) => setOverlayEnabled(enabled));
  ipcMain.on('overlay:setExpanded', (_event, expanded: boolean) => {
    if (overlayDragTimer) return;
    setOverlayExpanded(expanded);
  });
  ipcMain.on('overlay:startDrag', () => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    stopOverlayDrag(false);
    setOverlayExpanded(false);
    if (!overlayCenter) overlayCenter = getDefaultOverlayCenter();

    const startCursor = screen.getCursorScreenPoint();
    const offsetX = startCursor.x - overlayCenter.x;
    const offsetY = startCursor.y - overlayCenter.y;

    // 60fps OS-level cursor tracking on the compact 48x48 orb
    overlayDragTimer = setInterval(() => {
      if (!overlayWindow || overlayWindow.isDestroyed()) {
        stopOverlayDrag(false);
        return;
      }
      const pt = screen.getCursorScreenPoint();
      overlayCenter = clampOverlayCenter(pt.x - offsetX, pt.y - offsetY);
      applyOverlayBounds();
    }, 16);
  });
  ipcMain.on('overlay:endDrag', () => {
    stopOverlayDrag(true);
  });
  ipcMain.handle(
    'overlay:action',
    async (
      _event,
      action:
        | 'resumeGame'
        | 'games'
        | 'discord'
        | 'spotify'
        | 'ytmusic'
        | 'playPause'
        | 'next'
        | 'previous'
    ) => {
      if (action === 'playPause' || action === 'next' || action === 'previous') {
        return sendGlobalMediaCommand(action);
      }

      // Collapse back to compact 48x48 orb right away before switching windows
      setOverlayExpanded(false);

      if (action === 'spotify') {
        const res = await spotifyEngineService.openDesktopApp((uri) => shell.openExternal(uri));
        setTimeout(() => keepOverlayOnTop(true), 250);
        setTimeout(() => keepOverlayOnTop(true), 900);
        return res;
      }

      if (action === 'discord') {
        const res = await discordEngineService.openDesktopApp((uri) => shell.openExternal(uri));
        setTimeout(() => keepOverlayOnTop(true), 250);
        setTimeout(() => keepOverlayOnTop(true), 900);
        return res;
      }

      if (action === 'resumeGame') {
        const activeNames = Array.from(launcherService.getActiveGameProcessNames());
        if (activeNames.length > 0) {
          const focused = await focusGameWindowByProcessNames(activeNames);
          if (focused.success) {
            setTimeout(() => keepOverlayOnTop(true), 200);
            setTimeout(() => keepOverlayOnTop(true), 750);
            return focused;
          }
        }
        bringMainWindowToFront();
        sendToRenderer('nav:switchWorkspace', 'games');
        setTimeout(() => keepOverlayOnTop(true), 200);
        return { success: true };
      }

      // Games or YT Music inside GameOS
      bringMainWindowToFront();
      sendToRenderer('nav:switchWorkspace', action);
      setTimeout(() => keepOverlayOnTop(true), 180);
      return { success: true };
    }
  );

  // Global Media Keys, Live Now Playing, Native Desktop App Launchers & Game Mode Fullscreen
  ipcMain.handle('media:control', (_event, command: MediaCommand) =>
    sendGlobalMediaCommand(command)
  );
  ipcMain.handle('media:nowPlaying', () => getNowPlayingInfo());
  ipcMain.handle('spotify:status', () => spotifyEngineService.getStatus());
  ipcMain.handle('spotify:openDesktop', () =>
    spotifyEngineService.openDesktopApp((uri) => shell.openExternal(uri))
  );
  ipcMain.handle('discord:status', () => discordEngineService.getStatus());
  ipcMain.handle('discord:openDesktop', () =>
    discordEngineService.openDesktopApp((uri) => shell.openExternal(uri))
  );
  ipcMain.handle('window:toggleFullscreen', () => {
    return setGameMode(!gameModeActive);
  });
  ipcMain.handle('window:isFullscreen', () => {
    return gameModeActive;
  });

  // Shell & App Info
  ipcMain.handle('shell:openExternal', async (_event, url: string) => {
    try {
      const parsed = new URL(url);
      if (!['https:', 'http:', 'spotify:', 'discord:'].includes(parsed.protocol)) {
        return { success: false, error: 'Unsupported URL protocol.' };
      }
      await shell.openExternal(url);
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to open URL.',
      };
    }
  });
  ipcMain.handle('shell:openPath', async (_event, targetPath: string) => {
    if (!targetPath || !fs.existsSync(targetPath)) {
      return { success: false, error: 'Path does not exist on disk.' };
    }
    const stat = fs.statSync(targetPath);
    const dirToOpen = stat.isFile() ? path.dirname(targetPath) : targetPath;
    const errorMessage = await shell.openPath(dirToOpen);
    if (errorMessage) {
      return { success: false, error: errorMessage };
    }
    return { success: true };
  });

  ipcMain.handle('app:info', () => ({
    userDataPath: app.getPath('userData'),
    dbPath: localDb?.getPath() ?? '',
    version: app.getVersion(),
  }));
}

function createWindow(): void {
  const appIconPath = resolveBrandIconPath('app-icon-256.png');
  const appIcon = appIconPath ? nativeImage.createFromPath(appIconPath) : undefined;
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0b0e14',
    title: 'GameOS — Play • Track • Achieve',
    icon: appIcon && !appIcon.isEmpty() ? appIcon : undefined,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
    },
  });

  Menu.setApplicationMenu(null);

  // Harden embedded plugin webviews (Discord / Spotify)
  mainWindow.webContents.on('will-attach-webview', (event, webPreferences, params) => {
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
    webPreferences.plugins = true;

    const allowedPrefixes = [
      'https://music.youtube.com',
      'https://accounts.google.com',
    ];
    if (!allowedPrefixes.some((prefix) => params.src.startsWith(prefix))) {
      event.preventDefault();
    }
  });

  attachGlobalSwitchShortcuts(mainWindow.webContents);

  mainWindow.on('enter-full-screen', () => {
    gameModeActive = true;
    syncOverlayVisibility();
    setTimeout(() => keepOverlayOnTop(true), 180);
    sendToRenderer('window:fullscreenChanged', true);
  });
  mainWindow.on('leave-full-screen', () => {
    // Only auto-exit Game Mode if mainWindow is focused (user exited via Escape/OS chrome),
    // not if another fullscreen game transiently displaced mainWindow in the background.
    if (gameModeActive && mainWindow && mainWindow.isFocused()) {
      gameModeActive = false;
      syncOverlayVisibility();
      sendToRenderer('window:fullscreenChanged', false);
    }
  });

  const launchedInBackground = process.argv.includes('--background');
  const launchedInGameMode = process.argv.includes('--game-mode');
  const autoOpenedGameId = parseAutoOpenedGameId(process.argv);

  mainWindow.once('ready-to-show', () => {
    if (!launchedInBackground) {
      mainWindow?.show();
      if (launchedInGameMode) {
        bringMainWindowToFront();
        setGameMode(true);
      }
    } else {
      ensureTrayExists();
    }
  });

  mainWindow.webContents.once('did-finish-load', () => {
    if (autoOpenedGameId !== null) {
      sendToRenderer('nav:openGame', autoOpenedGameId);
    }
    if (autoTrackSettings.detectExternalGames) {
      void launcherService?.scanForExternalGamesOnce();
    }
  });

  mainWindow.on('close', (event) => {
    if (autoTrackSettings.minimizeToTrayOnClose && !forceQuit) {
      event.preventDefault();
      ensureTrayExists();
      if (gameModeActive) {
        setGameMode(false);
      }
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

if (gotSingleInstanceLock) {
  app.whenReady().then(async () => {
    const ecsComponents = getCastlabsComponents();
  if (ecsComponents) {
    try {
      await ecsComponents.whenReady();
      widevineReady = true;
      console.log('[GameOS] Widevine CDM ready:', ecsComponents.status?.());
    } catch (err) {
      console.warn('[GameOS] Widevine CDM failed to initialize:', err);
    }
  }

  registerLocalMediaProtocol();
  configurePluginSessions();
  await initBackend();
  registerIpcHandlers();
  createWindow();
  createOverlayWindow();

  // Global shortcut Ctrl+Q toggles the Quick Hub
  globalShortcut.register('CommandOrControl+Q', () => {
    setOverlayEnabled(!overlayEnabled);
  });

  app.on('web-contents-created', (_event, contents) => {
    if (contents.getType() === 'webview') {
      contents.setUserAgent(CHROME_USER_AGENT);
      attachGlobalSwitchShortcuts(contents);
      contents.setWindowOpenHandler(({ url }) => {
        // Allow OAuth/login popups inside Electron for Discord/Spotify sign-in
        if (
          url.startsWith('https://accounts.google.com/') ||
          url.startsWith('https://accounts.spotify.com/') ||
          url.startsWith('https://appleid.apple.com/') ||
          url.startsWith('https://www.facebook.com/') ||
          url.startsWith('https://discord.com/')
        ) {
          return {
            action: 'allow',
            overrideBrowserWindowOptions: {
              width: 520,
              height: 680,
              autoHideMenuBar: true,
              backgroundColor: '#0b0e14',
              webPreferences: {
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true,
              },
            },
          };
        }
        // Open regular external links in the user's system browser
        if (url.startsWith('https://') || url.startsWith('http://')) {
          void shell.openExternal(url);
        }
        return { action: 'deny' };
      });
    }
  });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });
}

function performFullShutdown(): void {
  if (isShuttingDown) return;
  isShuttingDown = true;
  try {
    globalShortcut.unregisterAll();
  } catch {
    // Ignore
  }
  stopOverlayKeepTopLoop();
  stopOverlayDrag(false);
  if (tray) {
    tray.destroy();
    tray = null;
  }
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.destroy();
    overlayWindow = null;
  }
  voiceCommandService?.stop();
  launcherService?.shutdownAllRunningGames();
  spotifyEngineService?.shutdownIfLaunchedByGameOS();
  discordEngineService?.shutdownIfLaunchedByGameOS();
  backgroundWatcherService?.clearMainAppPid();
  backgroundWatcherService?.applySettings(autoTrackSettings);
  localDb?.close();
}

app.on('window-all-closed', () => {
  if (autoTrackSettings.minimizeToTrayOnClose && !forceQuit) {
    return;
  }
  performFullShutdown();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  performFullShutdown();
});

app.on('will-quit', () => {
  performFullShutdown();
});
