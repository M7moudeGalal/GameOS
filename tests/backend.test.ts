import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalDatabase } from '../electron/db/database';
import { GamesRepo } from '../electron/db/gamesRepo';
import { PluginsRepo } from '../electron/db/pluginsRepo';
import { SessionsRepo } from '../electron/db/sessionsRepo';
import { SettingsRepo } from '../electron/db/settingsRepo';
import { detectAntiCheat } from '../electron/services/antiCheatGuard';
import { BackgroundWatcherService } from '../electron/services/backgroundWatcherService';
import { DiscordEngineService } from '../electron/services/discordEngineService';
import {
  collectGameProcessNames,
  getGameWatchRoot,
  LauncherService,
  parseLaunchArgs,
  parseTasklistCsv,
} from '../electron/services/launcherService';
import {
  ProgressionService,
  resolveCollectorRank,
  resolvePlaytimeRank,
} from '../electron/services/progressionService';
import { parseVoiceListenerLine } from '../electron/services/voiceCommandService';
import { readNormalizedGamepad } from '../src/utils/gamepadMapper';
import { computeRouletteWeights, pickWeightedGame } from '../src/utils/roulettePicker';

describe('GameOS Backend Verification Suite', () => {
  let tmpRoot: string;
  let userDataDir: string;
  let dbPath: string;
  let db: LocalDatabase;
  let gamesRepo: GamesRepo;

  beforeEach(async () => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gameos-test-'));
    userDataDir = path.join(tmpRoot, 'userdata');
    dbPath = path.join(userDataDir, 'launcher.db');
    db = new LocalDatabase(dbPath);
    await db.init();
    gamesRepo = new GamesRepo(db);
  });

  afterEach(() => {
    db.close();
    if (fs.existsSync(tmpRoot)) {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('parses launch arguments and resolves nested Binaries watch roots', () => {
    expect(parseLaunchArgs('')).toEqual([]);
    expect(parseLaunchArgs('-windowed -profile "My Profile" --mode \'ultra high\'')).toEqual([
      '-windowed',
      '-profile',
      'My Profile',
      '--mode',
      'ultra high',
    ]);

    const watchRoot = getGameWatchRoot(
      'C:\\Users\\demo\\Epic Games\\Fortnite\\FortniteGame\\Binaries\\Win64\\FortniteBootstrapper.exe'
    );
    expect(watchRoot.toLowerCase()).toBe('c:\\users\\demo\\epic games\\fortnite');
  });

  it('launches URI-backed Epic/Steam games via openExternalUri and tracks protected processes via tasklist', async () => {
    const csvSample = [
      '"EpicGamesLauncher.exe","17984","Console","2","70,748 K"',
      '"FortniteClient-Win64-Shipping.exe","22520","Console","2","2,748,032 K"',
    ].join('\r\n');
    const parsed = parseTasklistCsv(csvSample);
    expect(parsed.has('fortniteclient-win64-shipping.exe')).toBe(true);
    expect(parsed.has('epicgameslauncher.exe')).toBe(true);

    // Build mock Fortnite directory with real game binaries + ignored helpers
    const fnRoot = path.join(tmpRoot, 'Fortnite');
    const binDir = path.join(fnRoot, 'FortniteGame', 'Binaries', 'Win64');
    const engDir = path.join(fnRoot, 'Engine', 'Binaries', 'Win64');
    fs.mkdirSync(binDir, { recursive: true });
    fs.mkdirSync(engDir, { recursive: true });
    const bootstrapper = path.join(binDir, 'FortniteBootstrapper.exe');
    fs.writeFileSync(bootstrapper, 'bin');
    fs.writeFileSync(path.join(binDir, 'FortniteClient-Win64-Shipping.exe'), 'bin');
    fs.writeFileSync(path.join(engDir, 'CrashReportClient.exe'), 'bin');
    fs.writeFileSync(path.join(engDir, 'EpicWebHelper.exe'), 'bin');

    const watchedNames = collectGameProcessNames(bootstrapper);
    expect(watchedNames.has('fortniteclient-win64-shipping.exe')).toBe(true);
    expect(watchedNames.has('crashreportclient.exe')).toBe(false);
    expect(watchedNames.has('epicwebhelper.exe')).toBe(false);

    const game = gamesRepo.create({
      name: 'Fortnite',
      exe_path: bootstrapper,
      launch_uri: 'com.epicgames.launcher://apps/fn:123:Fortnite?action=launch',
    });

    const openedUris: string[] = [];
    const phases: string[] = [];
    const launcher = new LauncherService(gamesRepo, {
      openExternalUri: async (uri) => {
        openedUris.push(uri);
      },
      getRunningProcessNames: async () => new Set(['fortniteclient-win64-shipping.exe']),
      onStateChanged: (evt) => {
        phases.push(evt.phase);
      },
    });

    const res = await launcher.launchGame(game.id);
    expect(res.success).toBe(true);
    expect(openedUris).toEqual(['com.epicgames.launcher://apps/fn:123:Fortnite?action=launch']);
    expect(phases[0]).toBe('launching');
    expect(launcher.isRunning(game.id)).toBe(true);
    launcher.dispose();
  });

  it('launches an executable, tracks playtime, and persists across DB restarts', async () => {
    const game = gamesRepo.create({
      name: 'Playtime Test App',
      exe_path: process.execPath,
      launch_args: '-e "setTimeout(() => process.exit(0), 1200)"',
    });

    const events: Array<{ isRunning: boolean; elapsedSeconds?: number }> = [];
    let resolveDone!: () => void;
    const donePromise = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });

    const launcher = new LauncherService(gamesRepo, {
      onStateChanged: (evt) => {
        events.push({ isRunning: evt.isRunning, elapsedSeconds: evt.elapsedSeconds });
        if (!evt.isRunning) resolveDone();
      },
    });

    const res = await launcher.launchGame(game.id);
    expect(res.success).toBe(true);
    expect(launcher.isRunning(game.id)).toBe(true);

    await donePromise;

    expect(events.length).toBe(2);
    expect(events[0].isRunning).toBe(true);
    expect(events[1].isRunning).toBe(false);
    expect((events[1].elapsedSeconds ?? 0)).toBeGreaterThanOrEqual(1);

    // Close DB and reopen from disk to confirm SQLite persistence
    db.close();
    const reopenedDb = new LocalDatabase(dbPath);
    await reopenedDb.init();
    const reopenedGames = new GamesRepo(reopenedDb);
    const persisted = reopenedGames.getById(game.id);
    expect(persisted).not.toBeNull();
    expect(persisted!.playtime_seconds).toBeGreaterThanOrEqual(1);
    expect(persisted!.last_played_at).not.toBeNull();
    reopenedDb.close();
  });

  it('detects Anti-Cheat protected games cleanly for safety badges', () => {
    const acGameDir = path.join(tmpRoot, 'ACGame');
    fs.mkdirSync(path.join(acGameDir, 'EasyAntiCheat'), { recursive: true });
    const acExe = path.join(acGameDir, 'ACGame.exe');
    fs.writeFileSync(acExe, 'bin');

    const acStatus = detectAntiCheat(acExe, 'ACGame');
    expect(acStatus.detected).toBe(true);
    expect(acStatus.name).toBe('Easy Anti-Cheat');
  });

  it('terminates running games and saves playtime on shutdownAllRunningGames', async () => {
    const game = gamesRepo.create({
      name: 'Long Running Test',
      exe_path: process.execPath,
      launch_args: '-e "setTimeout(() => process.exit(0), 60000)"',
    });

    const launcher = new LauncherService(gamesRepo);
    const launchRes = await launcher.launchGame(game.id);
    expect(launchRes.success).toBe(true);
    expect(launcher.isRunning(game.id)).toBe(true);

    // Let it run 1.1s then force launcher shutdown
    await new Promise((r) => setTimeout(r, 1100));
    launcher.shutdownAllRunningGames();

    expect(launcher.isRunning(game.id)).toBe(false);
    const updated = gamesRepo.getById(game.id);
    expect(updated!.playtime_seconds).toBeGreaterThanOrEqual(1);
  });

  it('persists YT Music plugin enabled states in SQLite', () => {
    const pluginsRepo = new PluginsRepo(db);
    const initial = pluginsRepo.getAll();
    expect(initial.map((p) => p.id)).toEqual(['ytmusic']);
    expect(initial.every((p) => p.enabled)).toBe(true);

    pluginsRepo.setEnabled('ytmusic', false);
    const afterDisable = pluginsRepo.getAll();
    expect(afterDisable.find((p) => p.id === 'ytmusic')?.enabled).toBe(false);

    pluginsRepo.setEnabled('ytmusic', true);
    expect(pluginsRepo.getAll().find((p) => p.id === 'ytmusic')?.enabled).toBe(true);
  });

  it('syncs BackgroundWatcherService config with library EXEs and filters generic binaries', async () => {
    const gameDir = path.join(tmpRoot, 'WatchTestGame');
    fs.mkdirSync(gameDir, { recursive: true });
    const gameExe = path.join(gameDir, 'WatchHero.exe');
    fs.writeFileSync(gameExe, 'bin');

    const g1 = gamesRepo.create({ name: 'Watch Hero', exe_path: gameExe });
    gamesRepo.create({ name: 'Ignored Generic', exe_path: process.execPath });

    const watcher = new BackgroundWatcherService(gamesRepo, {
      userDataDir,
      appLaunch: { executable: process.execPath, args: [], cwd: tmpRoot },
    });

    const cfg = watcher.syncConfig({
      detectExternalGames: true,
      openLauncherOnDetect: true,
      minimizeToTrayOnClose: false,
      startWithWindows: false,
      voiceGameMode: true,
    });

    expect(cfg.enabled).toBe(true);
    expect(cfg.openLauncherOnDetect).toBe(true);
    expect(cfg.voiceGameMode).toBe(true);
    expect(cfg.games.length).toBe(1);
    expect(cfg.games[0].id).toBe(g1.id);
    expect(cfg.games[0].exes).toContain('watchhero.exe');
    expect(fs.existsSync(watcher.getConfigPath())).toBe(true);
    expect(fs.existsSync(path.join(watcher.getWatcherDir(), 'game-watcher.cjs'))).toBe(true);
    expect(fs.existsSync(path.join(watcher.getWatcherDir(), 'voice-listener.ps1'))).toBe(true);

    watcher.writeMainAppPid(12345);
    expect(fs.existsSync(path.join(watcher.getWatcherDir(), 'main-app.pid'))).toBe(true);
    watcher.clearMainAppPid();
    expect(fs.existsSync(path.join(watcher.getWatcherDir(), 'main-app.pid'))).toBe(false);

    const discordSvc = new DiscordEngineService();
    const status = await discordSvc.getStatus();
    expect(typeof status.installed).toBe('boolean');
    expect(typeof status.running).toBe('boolean');
  });

  it('persists In-Game Quick Hub enabled flag and dragged position in SQLite settings', () => {
    const settingsRepo = new SettingsRepo(db);
    expect(settingsRepo.getJson('overlay_enabled', true)).toBe(true);
    settingsRepo.setJson('overlay_enabled', false);
    settingsRepo.setJson('overlay_position', { x: 420, y: 180 });

    expect(settingsRepo.getJson('overlay_enabled', true)).toBe(false);
    expect(settingsRepo.getJson<{ x: number; y: number } | null>('overlay_position', null)).toEqual({
      x: 420,
      y: 180,
    });
  });

  it('tracks individual play sessions and aggregates Today / 7d / All-Time activity dashboard', () => {
    const sessionsRepo = new SessionsRepo(db);
    const g1 = gamesRepo.create({ name: 'Fortnite', exe_path: process.execPath });
    const g2 = gamesRepo.create({ name: 'R.E.P.O', exe_path: process.execPath });

    const now = new Date(2026, 11, 28, 19, 0, 0); // Dec 28, 2026 19:00 local
    const todayS1End = new Date(2026, 11, 28, 14, 30, 0).toISOString();
    const todayS2End = new Date(2026, 11, 28, 18, 0, 0).toISOString();
    const todayRepoEnd = new Date(2026, 11, 28, 16, 0, 0).toISOString();
    const twoDaysAgoEnd = new Date(2026, 11, 26, 20, 0, 0).toISOString();

    gamesRepo.recordPlaySession(g1.id, 1800, todayS1End); // 30m today
    gamesRepo.recordPlaySession(g1.id, 1200, todayS2End); // 20m today
    gamesRepo.recordPlaySession(g2.id, 900, todayRepoEnd); // 15m today
    gamesRepo.recordPlaySession(g2.id, 3600, twoDaysAgoEnd); // 60m 2 days ago

    const todayDash = sessionsRepo.getDashboard('today', now);
    expect(todayDash.total_sessions).toBe(3);
    expect(todayDash.total_seconds).toBe(3900);
    expect(todayDash.most_played_game?.game_name).toBe('Fortnite');
    expect(todayDash.most_played_game?.session_count).toBe(2);
    expect(todayDash.games_breakdown.length).toBe(2);
    expect(todayDash.last_7_days.length).toBe(7);
    expect(todayDash.last_7_days[6].label).toBe('Today');
    expect(todayDash.last_7_days[6].total_seconds).toBe(3900);

    const weekDash = sessionsRepo.getDashboard('7d', now);
    expect(weekDash.total_sessions).toBe(4);
    expect(weekDash.total_seconds).toBe(7500);
    expect(weekDash.most_played_game?.game_name).toBe('R.E.P.O');
    expect(weekDash.most_played_game?.total_seconds).toBe(4500);
  });

  it('auto-detects externally launched library games, ignores generic system EXEs, and records playtime', async () => {
    const extDir = path.join(tmpRoot, 'ExternalGame');
    fs.mkdirSync(extDir, { recursive: true });
    const extExe = path.join(extDir, 'MyExternalHeroGame.exe');
    fs.writeFileSync(extExe, 'bin');

    const externalGame = gamesRepo.create({
      name: 'My External Hero Game',
      exe_path: extExe,
    });
    // A generic binary like node.exe must never trigger false-positive external game detection
    gamesRepo.create({
      name: 'Generic Node Test',
      exe_path: process.execPath,
    });

    const detectedGames: number[] = [];
    const stateEvents: Array<{ gameId: number; isRunning: boolean; detectedExternally?: boolean }> =
      [];

    let mockRunning = new Set<string>(['myexternalherogame.exe', 'node.exe', 'explorer.exe']);
    const launcher = new LauncherService(gamesRepo, {
      getRunningProcessNames: async () => mockRunning,
      onExternalGameDetected: (g) => {
        detectedGames.push(g.id);
      },
      onStateChanged: (evt) => {
        stateEvents.push({
          gameId: evt.gameId,
          isRunning: evt.isRunning,
          detectedExternally: evt.detectedExternally,
        });
      },
    });

    const found = await launcher.scanForExternalGamesOnce();
    expect(found.map((g) => g.id)).toEqual([externalGame.id]);
    expect(detectedGames).toEqual([externalGame.id]);
    expect(launcher.isRunning(externalGame.id)).toBe(true);
    expect(stateEvents[0]).toEqual({
      gameId: externalGame.id,
      isRunning: true,
      detectedExternally: true,
    });

    // Scanning again while already running must not duplicate detection
    const foundAgain = await launcher.scanForExternalGamesOnce();
    expect(foundAgain).toEqual([]);

    // Let watcher poll at 1.5s while game is running, then detach cleanly on shutdown
    await new Promise((r) => setTimeout(r, 1750));
    mockRunning = new Set<string>(['node.exe']);
    launcher.shutdownAllRunningGames();

    expect(launcher.isRunning(externalGame.id)).toBe(false);
    const updated = gamesRepo.getById(externalGame.id);
    expect(updated!.playtime_seconds).toBeGreaterThanOrEqual(1);
    const sessionsRepo = new SessionsRepo(db);
    const dash = sessionsRepo.getDashboard('all');
    expect(dash.total_sessions).toBe(1);
    expect(dash.most_played_game?.game_id).toBe(externalGame.id);
  });

  it('computes all 12 Playtime Ranks, 10 Collector Ranks, achievements, personalities, and profile frames accurately', () => {
    // Verify exact Playtime Rank tier boundaries
    const playtimeCases: Array<[number, string]> = [
      [0, 'Rookie'],
      [49 * 3600, 'Rookie'],
      [50 * 3600, 'Pathfinder'],
      [150 * 3600, 'Vanguard'],
      [300 * 3600, 'Sentinel'],
      [500 * 3600, 'Ace'],
      [750 * 3600, 'Phantom'],
      [1000 * 3600, 'Apex'],
      [1500 * 3600, 'Overlord'],
      [2000 * 3600, 'Ascendant'],
      [3000 * 3600, 'Paragon'],
      [4000 * 3600, 'Eternal'],
      [5000 * 3600, 'Transcendent'],
    ];
    for (const [sec, expected] of playtimeCases) {
      expect(resolvePlaytimeRank(sec).current.name).toBe(expected);
    }

    // Verify exact Collector Rank tier boundaries
    const collectorCases: Array<[number, string]> = [
      [1, 'Starter'],
      [4, 'Starter'],
      [5, 'Scout'],
      [10, 'Curator'],
      [20, 'Collector'],
      [35, 'Vault Keeper'],
      [50, 'Elite Collector'],
      [75, 'Grand Collector'],
      [100, 'Legendary Collector'],
      [150, 'Mythic Collector'],
      [200, 'Infinite Collector'],
    ];
    for (const [count, expected] of collectorCases) {
      expect(resolveCollectorRank(count).current.name).toBe(expected);
    }

    const settingsRepo = new SettingsRepo(db);
    const progSvc = new ProgressionService(db, gamesRepo, settingsRepo);

    // Seed baseline silently
    expect(progSvc.detectNewUnlocks()).toEqual([]);

    // Add 5 games -> climbs from Starter to Scout, unlocks Treasure Starter & Frost Frame!
    const createdGames = [];
    for (let i = 1; i <= 5; i++) {
      createdGames.push(gamesRepo.create({ name: `Game ${i}`, exe_path: process.execPath }));
    }
    // Record 2 late-night sessions (2.5h + 1h) on Game 1
    gamesRepo.recordPlaySession(
      createdGames[0].id,
      9000,
      new Date(2026, 11, 28, 2, 0, 0).toISOString(),
      new Date(2026, 11, 27, 23, 30, 0).toISOString()
    );
    gamesRepo.recordPlaySession(
      createdGames[0].id,
      3600,
      new Date(2026, 11, 29, 1, 0, 0).toISOString(),
      new Date(2026, 11, 29, 0, 0, 0).toISOString()
    );

    const unlocks = progSvc.detectNewUnlocks();
    expect(unlocks.some((u) => u.kind === 'collector_rank' && u.title.includes('Scout'))).toBe(true);
    expect(unlocks.some((u) => u.kind === 'achievement' && u.title.includes('First Strike'))).toBe(true);
    expect(unlocks.some((u) => u.kind === 'achievement' && u.title.includes('Deep Focus'))).toBe(true);
    // Second call must not re-fire already notified unlocks
    expect(progSvc.detectNewUnlocks()).toEqual([]);

    const data = progSvc.getProgression();
    expect(data.collectorRank.current.name).toBe('Scout');
    expect(data.playtimeRank.current.name).toBe('Rookie');
    expect(data.classifications.find((c) => c.id === 'night_owl')?.matched).toBe(true);
    expect(data.classifications.find((c) => c.id === 'main_game_player')?.matched).toBe(true);
    expect(data.frames.find((f) => f.id === 'frost_crystal')?.unlocked).toBe(true);

    const updated = progSvc.updateProfile({
      displayName: 'ProGamer',
      equippedFrameId: 'frost_crystal',
    });
    expect(updated.profile.displayName).toBe('ProGamer');
    expect(updated.profile.equippedFrameId).toBe('frost_crystal');
  });

  it('normalizes PS4 DualShock 4 standard & raw USB HID inputs and parses offline voice commands', () => {
    const mkBtn = (pressed = false) => ({ pressed, touched: pressed, value: pressed ? 1 : 0 });

    // 1. Standard mapping (PS4 Bluetooth / DS4Windows)
    const stdButtons = Array.from({ length: 17 }, () => mkBtn(false));
    stdButtons[0] = mkBtn(true); // Cross
    stdButtons[12] = mkBtn(true); // D-Pad Up
    stdButtons[9] = mkBtn(true); // Options
    const stdState = readNormalizedGamepad({
      id: 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)',
      mapping: 'standard',
      buttons: stdButtons,
      axes: [0, 0, 0, 0.75],
    });
    expect(stdState.cross).toBe(true);
    expect(stdState.circle).toBe(false);
    expect(stdState.up).toBe(true);
    expect(stdState.options).toBe(true);
    expect(stdState.rightStickY).toBe(0.75);

    // 2. Raw Windows DualShock 4 USB HID mapping (mapping === "")
    const rawButtons = Array.from({ length: 14 }, () => mkBtn(false));
    rawButtons[1] = mkBtn(true); // Raw DS4 Cross = button 1
    rawButtons[2] = mkBtn(false); // Raw DS4 Circle = button 2
    rawButtons[0] = mkBtn(true); // Raw DS4 Square = button 0
    const rawAxes = [0, 0, 0, 0, 0, -0.6, 0, 0, 0, -0.4285]; // Axis 9 HAT = Right, Axis 5 = Right Stick Y
    const rawState = readNormalizedGamepad({
      id: 'Wireless Controller (Vendor: 054c Product: 09cc)',
      mapping: '',
      buttons: rawButtons,
      axes: rawAxes,
    });
    expect(rawState.cross).toBe(true);
    expect(rawState.square).toBe(true);
    expect(rawState.right).toBe(true);
    expect(rawState.up).toBe(false);
    expect(rawState.rightStickY).toBe(-0.6);

    // 3. Offline voice listener protocol parsing
    expect(parseVoiceListenerLine('VOICE_CMD:ENTER_GAME_MODE:0.94')).toBe('enter_game_mode');
    expect(parseVoiceListenerLine('VOICE_CMD:EXIT_GAME_MODE:0.88')).toBe('exit_game_mode');
    expect(parseVoiceListenerLine('VOICE_STATUS:READY')).toBeNull();
  });

  it('computes Weekly / Monthly / Yearly GameOS Replay stats and Surprise Me neglected weights', () => {
    const sessionsRepo = new SessionsRepo(db);
    const g1 = gamesRepo.create({ name: 'Fortnite', exe_path: process.execPath });
    const g2 = gamesRepo.create({ name: 'R.E.P.O', exe_path: process.execPath });
    const g3 = gamesRepo.create({ name: 'Unplayed Indie', exe_path: process.execPath });

    const now = new Date(2026, 11, 29, 6, 0, 0);
    // Prior week (same month): 1h Fortnite (recorded first chronologically)
    gamesRepo.recordPlaySession(
      g1.id,
      3600,
      new Date(2026, 11, 18, 21, 0, 0).toISOString(),
      new Date(2026, 11, 18, 20, 0, 0).toISOString()
    );
    // This week: 30m R.E.P.O + 2h Fortnite (just played 5h ago)
    gamesRepo.recordPlaySession(
      g2.id,
      1800,
      new Date(2026, 11, 27, 20, 0, 0).toISOString(),
      new Date(2026, 11, 27, 19, 30, 0).toISOString()
    );
    gamesRepo.recordPlaySession(
      g1.id,
      7200,
      new Date(2026, 11, 29, 1, 0, 0).toISOString(),
      new Date(2026, 11, 28, 23, 0, 0).toISOString()
    );

    const weekReplay = sessionsRepo.getReplay('week', now);
    expect(weekReplay.total_seconds).toBe(9000);
    expect(weekReplay.previous_period_seconds).toBe(3600);
    expect(weekReplay.delta_pct).toBe(150);
    expect(weekReplay.top_game?.game_name).toBe('Fortnite');
    expect(weekReplay.top_game?.share_pct).toBe(80);
    expect(weekReplay.chart.length).toBe(7);

    const monthReplay = sessionsRepo.getReplay('month', now);
    expect(monthReplay.total_seconds).toBe(12600);
    expect(monthReplay.total_sessions).toBe(3);

    const yearReplay = sessionsRepo.getReplay('year', now);
    expect(yearReplay.chart.length).toBe(12);
    expect(yearReplay.total_seconds).toBe(12600);

    // Surprise Me neglected weighting must heavily favor Unplayed Indie over recently played Fortnite
    const allGames = gamesRepo.getAll();
    const weights = computeRouletteWeights(allGames, 'neglected', now.getTime());
    const unplayedW = weights.find((w) => w.game.id === g3.id)!.weight;
    const recentW = weights.find((w) => w.game.id === g1.id)!.weight;
    expect(unplayedW).toBeGreaterThan(recentW * 3);
    expect(pickWeightedGame(weights, () => 0.99)).not.toBeNull();
  });
});
