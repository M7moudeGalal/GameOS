import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalDatabase } from '../electron/db/database';
import { GamesRepo } from '../electron/db/gamesRepo';
import {
  GameScannerService,
  parseEpicUninstallRegistry,
  parseSteamAppManifest,
  parseSteamLibraryFoldersVdf,
  pickBestExecutable,
} from '../electron/services/gameScannerService';

describe('GameScannerService Auto-Discovery Suite', () => {
  let tmpRoot: string;
  let db: LocalDatabase;
  let gamesRepo: GamesRepo;
  let scanner: GameScannerService;

  beforeEach(async () => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gameos-scanner-'));
    db = new LocalDatabase(path.join(tmpRoot, 'launcher.db'));
    await db.init();
    gamesRepo = new GamesRepo(db);
    scanner = new GameScannerService(gamesRepo);
  });

  afterEach(() => {
    db.close();
    if (fs.existsSync(tmpRoot)) {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('parses Steam libraryfolders.vdf and appmanifest_*.acf correctly', () => {
    const vdf = `
      "libraryfolders"
      {
        "0" { "path" "C:\\\\Program Files (x86)\\\\Steam" }
        "1" { "path" "D:\\\\SteamLibrary" }
      }
    `;
    expect(parseSteamLibraryFoldersVdf(vdf)).toEqual([
      'C:\\Program Files (x86)\\Steam',
      'D:\\SteamLibrary',
    ]);

    const acf = `
      "AppState"
      {
        "appid" "1091500"
        "name" "Cyberpunk 2077"
        "installdir" "Cyberpunk 2077"
      }
    `;
    expect(parseSteamAppManifest(acf)).toEqual({
      appid: '1091500',
      name: 'Cyberpunk 2077',
      installdir: 'Cyberpunk 2077',
    });
  });

  it('picks the real game executable and ignores uninstallers/crash handlers', () => {
    const gameDir = path.join(tmpRoot, 'Hollow Knight');
    fs.mkdirSync(path.join(gameDir, '_CommonRedist'), { recursive: true });
    fs.mkdirSync(path.join(gameDir, 'Mods'), { recursive: true });

    fs.writeFileSync(path.join(gameDir, 'unins000.exe'), Buffer.alloc(500_000));
    fs.writeFileSync(path.join(gameDir, 'UnityCrashHandler64.exe'), Buffer.alloc(1_500_000));
    fs.writeFileSync(path.join(gameDir, '_CommonRedist', 'vcredist_x64.exe'), Buffer.alloc(2_000_000));
    fs.writeFileSync(path.join(gameDir, 'hollow_knight.exe'), Buffer.alloc(3_000_000));

    const picked = pickBestExecutable(gameDir, 'Hollow Knight');
    expect(picked).toBe(path.join(gameDir, 'hollow_knight.exe'));
  });

  it('discovers Steam, Epic, and Custom Folder games and deduplicates imports', async () => {
    // 1. Mock Steam library
    const steamRoot = path.join(tmpRoot, 'Steam');
    const steamGameDir = path.join(steamRoot, 'steamapps', 'common', 'Hades');
    fs.mkdirSync(steamGameDir, { recursive: true });
    fs.mkdirSync(path.join(steamRoot, 'appcache', 'librarycache'), { recursive: true });
    fs.writeFileSync(path.join(steamGameDir, 'Hades.exe'), Buffer.alloc(2_000_000));
    fs.writeFileSync(
      path.join(steamRoot, 'appcache', 'librarycache', '1145360_header.jpg'),
      'fake-jpg'
    );
    fs.writeFileSync(
      path.join(steamRoot, 'steamapps', 'appmanifest_1145360.acf'),
      `"AppState" { "appid" "1145360" "name" "Hades" "installdir" "Hades" }`
    );

    const steamFound = await scanner.scanSteam([steamRoot]);
    expect(steamFound.length).toBe(1);
    expect(steamFound[0].name).toBe('Hades');
    expect(steamFound[0].cover_path).toContain('1145360_header.jpg');

    // 2. Mock Epic Games manifest
    const epicManifests = path.join(tmpRoot, 'EpicManifests');
    const epicGameDir = path.join(tmpRoot, 'EpicGames', 'RocketLeague');
    fs.mkdirSync(epicManifests, { recursive: true });
    fs.mkdirSync(path.join(epicGameDir, 'Binaries'), { recursive: true });
    fs.writeFileSync(path.join(epicGameDir, 'Binaries', 'RocketLeague.exe'), Buffer.alloc(2_000_000));
    fs.writeFileSync(
      path.join(epicManifests, 'rl.item'),
      JSON.stringify({
        DisplayName: 'Rocket League',
        InstallLocation: epicGameDir,
        LaunchExecutable: 'Binaries/RocketLeague.exe',
      })
    );

    const epicFound = await scanner.scanEpic(epicManifests);
    expect(epicFound.length).toBe(1);
    expect(epicFound[0].name).toBe('Rocket League');
    expect(epicFound[0].source).toBe('epic');

    // 2b. Verify modern Per-User Epic Uninstall Registry parser (e.g. Fortnite)
    const regSample = `
HKEY_CURRENT_USER\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\EpicGames-Fortnite
    DisplayName    REG_SZ    Fortnite
    InstallLocation    REG_SZ    C:\\Users\\demo\\Epic Games\\Fortnite
    Publisher    REG_SZ    Epic Games
    DisplayIcon    REG_SZ    C:\\Users\\demo\\Epic Games\\Fortnite\\FortniteGame\\Binaries\\Win64\\FortniteBootstrapper.exe,0
    EpicAppId    REG_SZ    fn:4fe75bbc5a674f4f9b356b5c90567da5:Fortnite

HKEY_CURRENT_USER\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\EpicGamesLauncher
    DisplayName    REG_SZ    Epic Games Launcher
    InstallLocation    REG_SZ    C:\\Users\\demo\\AppData\\Local\\Epic Games\\Launcher
    Publisher    REG_SZ    Epic Games
`;
    const parsedReg = parseEpicUninstallRegistry(regSample);
    expect(parsedReg.length).toBe(1);
    expect(parsedReg[0].name).toBe('Fortnite');
    expect(parsedReg[0].iconExe).toBe(
      'C:\\Users\\demo\\Epic Games\\Fortnite\\FortniteGame\\Binaries\\Win64\\FortniteBootstrapper.exe'
    );

    // 3. Mock Custom Folder
    const customDir = path.join(tmpRoot, 'MyGames');
    const customGame = path.join(customDir, 'Celeste');
    fs.mkdirSync(path.join(customGame, 'Mods'), { recursive: true });
    fs.writeFileSync(path.join(customGame, 'Celeste.exe'), Buffer.alloc(1_500_000));

    const customFound = await scanner.scanCustomFolder(customDir);
    expect(customFound.length).toBe(1);
    expect(customFound[0].name).toBe('Celeste');
    expect(customFound[0].alreadyAdded).toBe(false);

    // 4. Bulk import & deduplication check
    const firstImport = scanner.importDiscoveredGames(customFound);
    expect(firstImport.added.length).toBe(1);
    expect(firstImport.skipped).toBe(0);

    const secondImport = scanner.importDiscoveredGames(customFound);
    expect(secondImport.added.length).toBe(0);
    expect(secondImport.skipped).toBe(1);

    const rescanned = await scanner.scanCustomFolder(customDir);
    expect(rescanned[0].alreadyAdded).toBe(true);
  });
});
