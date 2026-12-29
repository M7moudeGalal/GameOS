import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { GamesRepo } from '../db/gamesRepo';
import type { AutoSyncResult, DiscoveredGame, Game, GameSource } from '../types';

const execFileAsync = promisify(execFile);

const IGNORED_EXE_PATTERNS = [
  /unins/i,
  /uninstall/i,
  /setup/i,
  /install/i,
  /redist/i,
  /vcredist/i,
  /dxsetup/i,
  /directx/i,
  /dotnet/i,
  /ndp\d/i,
  /prereq/i,
  /crash/i,
  /bugreport/i,
  /report/i,
  /updater/i,
  /update/i,
  /patcher/i,
  /helper/i,
  /service/i,
  /daemon/i,
  /server/i,
  /dedicated/i,
  /benchmark/i,
  /config/i,
  /settings/i,
  /editor/i,
  /modtool/i,
  /sdk/i,
  /cefprocess/i,
  /subprocess/i,
  /webhelper/i,
  /overlay/i,
  /easyanticheat/i,
  /battleye/i,
  /beclient/i,
  /eac_/i,
  /activation/i,
  /cleanup/i,
  /touchup/i,
  /unitycrashhandler/i,
  /ue4prereq/i,
  /ueprereq/i,
  /vc_redist/i,
  /physx/i,
  /openal/i,
  /7z/i,
  /ffmpeg/i,
  /node\.exe$/i,
  /python/i,
];

const IGNORED_DIR_NAMES = new Set([
  '_commonredist',
  '__installer',
  'redist',
  'redistributables',
  'directx',
  'vcredist',
  'dotnet',
  'support',
  'installers',
  'prerequisites',
  'easyanticheat',
  'battleye',
  'crashreportclient',
  'node_modules',
  '.git',
  'logs',
  'temp',
  'cache',
  'shaders',
]);

const STEAM_IGNORED_NAMES = [
  /^steamworks common redistributables$/i,
  /^proton /i,
  /^steam linux runtime/i,
  /^wallpaper engine/i,
];

function normalizeKey(filePath: string): string {
  return path.resolve(filePath).toLowerCase();
}

function tokenizeName(str: string): string[] {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function isIgnoredExe(fileName: string): boolean {
  return IGNORED_EXE_PATTERNS.some((re) => re.test(fileName));
}

function collectCandidateExes(rootDir: string, maxDepth = 4): Array<{ fullPath: string; depth: number; size: number }> {
  const results: Array<{ fullPath: string; depth: number; size: number }> = [];

  const walk = (dir: string, depth: number) => {
    if (depth > maxDepth) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (IGNORED_DIR_NAMES.has(entry.name.toLowerCase())) continue;
        walk(fullPath, depth + 1);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.exe')) {
        if (isIgnoredExe(entry.name)) continue;
        try {
          const stat = fs.statSync(fullPath);
          results.push({ fullPath, depth, size: stat.size });
        } catch {
          // Ignore unreadable file
        }
      }
    }
  };

  walk(rootDir, 0);
  return results;
}

export function pickBestExecutable(gameRootDir: string, gameName: string): string | null {
  const candidates = collectCandidateExes(gameRootDir, 4);
  if (candidates.length === 0) return null;

  const gameTokens = tokenizeName(gameName);
  const compactGameName = gameName.toLowerCase().replace(/[^a-z0-9]/g, '');

  let bestPath = candidates[0].fullPath;
  let bestScore = -Infinity;

  for (const item of candidates) {
    const baseName = path.basename(item.fullPath, '.exe');
    const compactExe = baseName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const exeTokens = tokenizeName(baseName);

    let score = 0;

    // Exact or substring name match with game title
    if (compactGameName && compactExe === compactGameName) {
      score += 120;
    } else if (
      compactGameName.length >= 4 &&
      (compactExe.includes(compactGameName) || compactGameName.includes(compactExe))
    ) {
      score += 65;
    }

    // Token overlap
    for (const token of gameTokens) {
      if (exeTokens.includes(token)) score += 22;
    }

    // Unreal Engine / shipping binaries are usually the actual game executable
    if (/win64-shipping$/i.test(baseName) || /shipping$/i.test(baseName)) {
      score += 45;
    }

    // Prefer shallower depth (root or 1 level down)
    score -= item.depth * 14;

    // Prefer real binaries over tiny launchers/stubs, log-scaled
    if (item.size > 1_000_000) {
      score += Math.min(35, Math.log10(item.size / 1_000_000) * 18 + 10);
    } else if (item.size < 100_000) {
      score -= 25;
    }

    // Mild penalty for generic "launcher" if a direct game binary exists
    if (/launcher/i.test(baseName)) {
      score -= 10;
    }

    if (score > bestScore) {
      bestScore = score;
      bestPath = item.fullPath;
    }
  }

  return bestPath;
}

async function queryWindowsRegistry(keyPath: string, valueName?: string): Promise<string> {
  if (process.platform !== 'win32') return '';
  try {
    const args = valueName ? ['query', keyPath, '/v', valueName] : ['query', keyPath, '/s'];
    const { stdout } = await execFileAsync('reg', args, { timeout: 4000, windowsHide: true });
    return stdout || '';
  } catch {
    return '';
  }
}

function parseRegValue(output: string, valueName: string): string | null {
  const escaped = valueName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = output.match(new RegExp(`${escaped}\\s+REG_\\w+\\s+(.+)`, 'i'));
  return match ? match[1].trim() : null;
}

export function parseSteamLibraryFoldersVdf(vdfContent: string): string[] {
  const paths = new Set<string>();
  const regex = /"path"\s+"([^"]+)"/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(vdfContent)) !== null) {
    const raw = match[1].replace(/\\\\/g, '\\').trim();
    if (raw) paths.add(raw);
  }
  return Array.from(paths);
}

export function parseSteamAppManifest(acfContent: string): {
  appid: string;
  name: string;
  installdir: string;
} | null {
  const appid = acfContent.match(/"appid"\s+"([^"]+)"/i)?.[1]?.trim();
  const name = acfContent.match(/"name"\s+"([^"]+)"/i)?.[1]?.trim();
  const installdir = acfContent.match(/"installdir"\s+"([^"]+)"/i)?.[1]?.trim();
  if (!appid || !name || !installdir) return null;
  return { appid, name, installdir };
}

function findSteamCoverImage(steamRoot: string, appid: string): string {
  const cacheDir = path.join(steamRoot, 'appcache', 'librarycache');
  const candidates = [
    path.join(cacheDir, `${appid}_header.jpg`),
    path.join(cacheDir, `${appid}_library_hero.jpg`),
    path.join(cacheDir, `${appid}_library_600x900.jpg`),
    path.join(cacheDir, appid, 'header.jpg'),
    path.join(cacheDir, appid, 'library_hero.jpg'),
    path.join(cacheDir, appid, 'library_600x900.jpg'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return '';
}

export function parseEpicUninstallRegistry(regOutput: string): Array<{
  name: string;
  installDir: string;
  iconExe: string | null;
  epicAppId: string;
}> {
  const results: Array<{
    name: string;
    installDir: string;
    iconExe: string | null;
    epicAppId: string;
  }> = [];
  if (!regOutput) return results;

  const blocks = regOutput.split(/\r?\n\r?\n/);
  for (const block of blocks) {
    const epicAppId = parseRegValue(block, 'EpicAppId');
    const publisher = parseRegValue(block, 'Publisher');
    const name = parseRegValue(block, 'DisplayName');
    const installDir = parseRegValue(block, 'InstallLocation');
    const displayIcon = parseRegValue(block, 'DisplayIcon');

    const isEpicGame =
      Boolean(epicAppId) ||
      (Boolean(publisher && /epic games/i.test(publisher)) &&
        Boolean(name && !/epic games launcher|epic online services|prerequisites/i.test(name)));

    if (!isEpicGame || !name || !installDir) continue;

    let iconExe: string | null = null;
    if (displayIcon) {
      const cleaned = displayIcon.replace(/^"/, '').replace(/,\d+$/, '').replace(/"$/, '').trim();
      if (cleaned.toLowerCase().endsWith('.exe')) {
        iconExe = path.normalize(cleaned);
      }
    }

    results.push({
      name: name.trim(),
      installDir: path.normalize(installDir),
      iconExe,
      epicAppId: epicAppId ?? '',
    });
  }

  return results;
}

function getAvailableDriveRoots(): string[] {
  if (process.platform !== 'win32') return ['/'];
  const drives: string[] = [];
  for (let code = 67; code <= 90; code++) {
    const letter = String.fromCharCode(code);
    const root = `${letter}:\\`;
    try {
      if (fs.existsSync(root)) drives.push(root);
    } catch {
      // Ignore unmounted/optical drives
    }
  }
  return drives;
}

export class GameScannerService {
  constructor(private readonly gamesRepo: GamesRepo) {}

  async scanAll(extraFolders: string[] = []): Promise<DiscoveredGame[]> {
    const existingGames = this.gamesRepo.getAll();
    const existingExeSet = new Set(existingGames.map((g) => normalizeKey(g.exe_path)));

    const discoveredMap = new Map<string, DiscoveredGame>();
    const seenInstallDirs = new Set<string>();

    const addCandidate = (item: Omit<DiscoveredGame, 'alreadyAdded'>) => {
      if (!item.exe_path || !fs.existsSync(item.exe_path)) return;
      const exeKey = normalizeKey(item.exe_path);
      const dirKey = item.install_dir ? normalizeKey(item.install_dir) : '';
      if (discoveredMap.has(exeKey)) return;
      if (dirKey && seenInstallDirs.has(dirKey)) return;

      if (dirKey) seenInstallDirs.add(dirKey);
      discoveredMap.set(exeKey, {
        ...item,
        alreadyAdded: existingExeSet.has(exeKey),
      });
    };

    // 1. Steam Libraries
    const steamGames = await this.scanSteam();
    for (const g of steamGames) addCandidate(g);

    // 2. Epic Games Store (Manifests, LauncherInstalled.dat, Registry EpicAppId, & Epic Games dirs)
    const epicGames = await this.scanEpic();
    for (const g of epicGames) addCandidate(g);

    // 3. GOG Games Registry
    const gogGames = await this.scanGog();
    for (const g of gogGames) addCandidate(g);

    // 4. Common Windows Game Directories (e.g., C:\Games, D:\Games, %USERPROFILE%\Epic Games, etc.) + User Extra Folders
    const folderRoots = new Set<string>(extraFolders.filter(Boolean));
    for (const drive of getAvailableDriveRoots()) {
      for (const common of [
        'Games',
        'PC Games',
        'GOG Games',
        'XboxGames',
        'Riot Games',
        'Epic Games',
        path.join('Program Files', 'Epic Games'),
        path.join('Program Files', 'Rockstar Games'),
      ]) {
        const candidate = path.join(drive, common);
        if (fs.existsSync(candidate)) {
          folderRoots.add(candidate);
        }
      }
    }

    const userProfile = process.env.USERPROFILE || '';
    if (userProfile) {
      for (const userCommon of ['Epic Games', 'Games']) {
        const candidate = path.join(userProfile, userCommon);
        if (fs.existsSync(candidate)) {
          folderRoots.add(candidate);
        }
      }
    }

    for (const folder of folderRoots) {
      const folderGames = this.scanFolder(folder, extraFolders.includes(folder) ? 'custom' : 'folder');
      for (const g of folderGames) addCandidate(g);
    }

    return Array.from(discoveredMap.values()).sort((a, b) => {
      if (a.alreadyAdded !== b.alreadyAdded) return a.alreadyAdded ? 1 : -1;
      return a.name.localeCompare(b.name);
    });
  }

  scanFolder(rootFolder: string, source: GameSource = 'custom'): Array<Omit<DiscoveredGame, 'alreadyAdded'>> {
    const found: Array<Omit<DiscoveredGame, 'alreadyAdded'>> = [];
    if (!rootFolder || !fs.existsSync(rootFolder)) return found;

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(rootFolder, { withFileTypes: true });
    } catch {
      return found;
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const lower = entry.name.toLowerCase();
      if (IGNORED_DIR_NAMES.has(lower)) continue;
      if (lower === 'launcher' || lower === 'social club' || lower === 'gamesave') continue;

      const gameDir = path.join(rootFolder, entry.name);
      const bestExe = pickBestExecutable(gameDir, entry.name);
      if (!bestExe) continue;

      found.push({
        name: entry.name,
        exe_path: bestExe,
        launch_uri: '',
        cover_path: '',
        source,
        install_dir: gameDir,
      });
    }

    return found;
  }

  async scanCustomFolder(folderPath: string): Promise<DiscoveredGame[]> {
    const existingGames = this.gamesRepo.getAll();
    const existingExeSet = new Set(existingGames.map((g) => normalizeKey(g.exe_path)));

    const results = this.scanFolder(folderPath, 'custom');
    return results
      .map((item) => ({
        ...item,
        alreadyAdded: existingExeSet.has(normalizeKey(item.exe_path)),
      }))
      .sort((a, b) => {
        if (a.alreadyAdded !== b.alreadyAdded) return a.alreadyAdded ? 1 : -1;
        return a.name.localeCompare(b.name);
      });
  }

  async scanSteam(customSteamRoots?: string[]): Promise<Array<Omit<DiscoveredGame, 'alreadyAdded'>>> {
    const found: Array<Omit<DiscoveredGame, 'alreadyAdded'>> = [];
    const steamRoots = new Set<string>(customSteamRoots ?? []);

    if (!customSteamRoots) {
      const hkcuOut = await queryWindowsRegistry('HKCU\\Software\\Valve\\Steam', 'SteamPath');
      const hkcuPath = parseRegValue(hkcuOut, 'SteamPath');
      if (hkcuPath) steamRoots.add(path.normalize(hkcuPath));

      const hklmOut = await queryWindowsRegistry(
        'HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam',
        'InstallPath'
      );
      const hklmPath = parseRegValue(hklmOut, 'InstallPath');
      if (hklmPath) steamRoots.add(path.normalize(hklmPath));

      for (const fallback of [
        'C:\\Program Files (x86)\\Steam',
        'C:\\Program Files\\Steam',
        'D:\\Steam',
        'E:\\Steam',
      ]) {
        if (fs.existsSync(fallback)) steamRoots.add(fallback);
      }
    }

    const libraryRoots = new Set<string>();
    let primarySteamRoot = '';

    for (const root of steamRoots) {
      if (!fs.existsSync(root)) continue;
      if (!primarySteamRoot) primarySteamRoot = root;
      libraryRoots.add(root);

      const vdfPath = path.join(root, 'steamapps', 'libraryfolders.vdf');
      if (fs.existsSync(vdfPath)) {
        try {
          const content = fs.readFileSync(vdfPath, 'utf8');
          for (const libPath of parseSteamLibraryFoldersVdf(content)) {
            if (fs.existsSync(libPath)) libraryRoots.add(libPath);
          }
        } catch {
          // Ignore unreadable vdf
        }
      }
    }

    // Also probe root SteamLibrary folders on every drive in case Steam isn't in default path
    if (!customSteamRoots) {
      for (const drive of getAvailableDriveRoots()) {
        const lib = path.join(drive, 'SteamLibrary');
        if (fs.existsSync(path.join(lib, 'steamapps'))) {
          libraryRoots.add(lib);
        }
      }
    }

    for (const libRoot of libraryRoots) {
      const steamappsDir = path.join(libRoot, 'steamapps');
      if (!fs.existsSync(steamappsDir)) continue;

      let files: string[];
      try {
        files = fs.readdirSync(steamappsDir);
      } catch {
        continue;
      }

      for (const file of files) {
        if (!/^appmanifest_\d+\.acf$/i.test(file)) continue;
        try {
          const content = fs.readFileSync(path.join(steamappsDir, file), 'utf8');
          const parsed = parseSteamAppManifest(content);
          if (!parsed) continue;
          if (STEAM_IGNORED_NAMES.some((re) => re.test(parsed.name))) continue;

          const installDir = path.join(steamappsDir, 'common', parsed.installdir);
          if (!fs.existsSync(installDir)) continue;

          const exePath = pickBestExecutable(installDir, parsed.name);
          if (!exePath) continue;

          const coverPath = primarySteamRoot ? findSteamCoverImage(primarySteamRoot, parsed.appid) : '';

          found.push({
            name: parsed.name,
            exe_path: exePath,
            launch_uri: `steam://rungameid/${parsed.appid}`,
            cover_path: coverPath,
            source: 'steam',
            install_dir: installDir,
          });
        } catch {
          // Skip malformed manifest
        }
      }
    }

    return found;
  }

  async scanEpic(customManifestsDir?: string): Promise<Array<Omit<DiscoveredGame, 'alreadyAdded'>>> {
    const found: Array<Omit<DiscoveredGame, 'alreadyAdded'>> = [];
    const seenInstallDirs = new Set<string>();

    const addEpicGame = (
      name: string,
      installDir: string,
      preferredExe: string | null,
      launchUri = ''
    ) => {
      if (!name || !installDir || !fs.existsSync(installDir)) return;
      const normDir = normalizeKey(installDir);
      if (seenInstallDirs.has(normDir)) return;

      let exePath: string | null =
        preferredExe && fs.existsSync(preferredExe) ? preferredExe : null;
      if (!exePath) {
        exePath = pickBestExecutable(installDir, name);
      }
      if (!exePath) return;

      seenInstallDirs.add(normDir);
      found.push({
        name: name.trim(),
        exe_path: exePath,
        launch_uri: launchUri,
        cover_path: '',
        source: 'epic',
        install_dir: installDir,
      });
    };

    // Source A: Classic & Per-User Epic .item Manifests
    const manifestDirs = customManifestsDir
      ? [customManifestsDir]
      : [
          path.join(
            process.env.PROGRAMDATA || 'C:\\ProgramData',
            'Epic',
            'EpicGamesLauncher',
            'Data',
            'Manifests'
          ),
          ...(process.env.LOCALAPPDATA
            ? [
                path.join(process.env.LOCALAPPDATA, 'EpicGamesLauncher', 'Data', 'Manifests'),
                path.join(process.env.LOCALAPPDATA, 'Epic Games', 'Launcher', 'Data', 'Manifests'),
              ]
            : []),
        ];

    for (const manifestsDir of manifestDirs) {
      if (!fs.existsSync(manifestsDir)) continue;
      let files: string[];
      try {
        files = fs.readdirSync(manifestsDir);
      } catch {
        continue;
      }

      for (const file of files) {
        if (!file.toLowerCase().endsWith('.item')) continue;
        try {
          const raw = fs.readFileSync(path.join(manifestsDir, file), 'utf8');
          const data = JSON.parse(raw) as {
            DisplayName?: string;
            InstallLocation?: string;
            LaunchExecutable?: string;
            CatalogNamespace?: string;
            CatalogItemId?: string;
            AppName?: string;
            bIsIncompleteInstall?: boolean;
          };

          if (data.bIsIncompleteInstall) continue;
          if (!data.DisplayName || !data.InstallLocation) continue;

          const installDir = path.normalize(data.InstallLocation);
          const directExe = data.LaunchExecutable
            ? path.join(installDir, data.LaunchExecutable)
            : null;
          const epicAppKey =
            data.CatalogNamespace && data.CatalogItemId && data.AppName
              ? `${data.CatalogNamespace}:${data.CatalogItemId}:${data.AppName}`
              : data.AppName || '';
          const launchUri = epicAppKey
            ? `com.epicgames.launcher://apps/${epicAppKey}?action=launch`
            : '';
          addEpicGame(data.DisplayName, installDir, directExe, launchUri);
        } catch {
          // Ignore broken manifest JSON
        }
      }
    }

    if (customManifestsDir) {
      return found;
    }

    // Source B: LauncherInstalled.dat
    const installedDatCandidates = [
      path.join(
        process.env.PROGRAMDATA || 'C:\\ProgramData',
        'Epic',
        'UnrealEngineLauncher',
        'LauncherInstalled.dat'
      ),
      ...(process.env.LOCALAPPDATA
        ? [path.join(process.env.LOCALAPPDATA, 'EpicGamesLauncher', 'LauncherInstalled.dat')]
        : []),
    ];

    for (const datPath of installedDatCandidates) {
      if (!fs.existsSync(datPath)) continue;
      try {
        const parsed = JSON.parse(fs.readFileSync(datPath, 'utf8')) as {
          InstallationList?: Array<{ InstallLocation?: string; AppName?: string }>;
        };
        for (const item of parsed.InstallationList ?? []) {
          if (!item.InstallLocation || !fs.existsSync(item.InstallLocation)) continue;
          const dirName = path.basename(item.InstallLocation);
          if (/^UE_/i.test(dirName)) continue; // Skip Unreal Engine editor installs
          const launchUri = item.AppName
            ? `com.epicgames.launcher://apps/${item.AppName}?action=launch`
            : '';
          addEpicGame(dirName, path.normalize(item.InstallLocation), null, launchUri);
        }
      } catch {
        // Ignore malformed dat
      }
    }

    // Source C: Windows Uninstall Registry (modern Per-User & System Epic Games entries with EpicAppId)
    const regKeys = [
      'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
      'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
      'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    ];
    for (const key of regKeys) {
      const output = await queryWindowsRegistry(key);
      for (const entry of parseEpicUninstallRegistry(output)) {
        const launchUri = entry.epicAppId
          ? `com.epicgames.launcher://apps/${entry.epicAppId}?action=launch`
          : '';
        addEpicGame(entry.name, entry.installDir, entry.iconExe, launchUri);
      }
    }

    return found;
  }

  async scanGog(): Promise<Array<Omit<DiscoveredGame, 'alreadyAdded'>>> {
    const found: Array<Omit<DiscoveredGame, 'alreadyAdded'>> = [];
    const output = await queryWindowsRegistry('HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\Games');
    if (!output) return found;

    const blocks = output.split(/\r?\n\r?\n/);
    for (const block of blocks) {
      const name = parseRegValue(block, 'gameName');
      const gamePath = parseRegValue(block, 'path');
      const exe = parseRegValue(block, 'exe');

      if (!name || !gamePath) continue;
      const installDir = path.normalize(gamePath);
      if (!fs.existsSync(installDir)) continue;

      let exePath: string | null = exe && fs.existsSync(exe) ? path.normalize(exe) : null;
      if (!exePath) {
        exePath = pickBestExecutable(installDir, name);
      }
      if (!exePath) continue;

      found.push({
        name,
        exe_path: exePath,
        launch_uri: '',
        cover_path: '',
        source: 'gog',
        install_dir: installDir,
      });
    }

    return found;
  }

  importDiscoveredGames(items: DiscoveredGame[]): { added: Game[]; skipped: number } {
    const existingExeSet = new Set(this.gamesRepo.getAll().map((g) => normalizeKey(g.exe_path)));
    const added: Game[] = [];
    let skipped = 0;

    for (const item of items) {
      const key = normalizeKey(item.exe_path);
      if (existingExeSet.has(key)) {
        skipped += 1;
        continue;
      }
      const created = this.gamesRepo.create({
        name: item.name,
        exe_path: item.exe_path,
        launch_uri: item.launch_uri,
        cover_path: item.cover_path,
      });
      existingExeSet.add(key);
      added.push(created);
    }

    return { added, skipped };
  }

  async autoSync(): Promise<AutoSyncResult> {
    const discovered = await this.scanAll();
    const existingList = this.gamesRepo.getAll();
    const ignoredExeSet = this.gamesRepo.getIgnoredExePaths();

    const existingByExe = new Map<string, Game>();
    for (const game of existingList) {
      existingByExe.set(normalizeKey(game.exe_path), game);
    }

    const added: Game[] = [];
    const updated: Game[] = [];

    for (const item of discovered) {
      const exeKey = normalizeKey(item.exe_path);
      const existing = existingByExe.get(exeKey);

      if (existing) {
        // Backfill missing launch_uri or cover_path on already-imported games
        const patch: { launch_uri?: string; cover_path?: string } = {};
        if (!existing.launch_uri && item.launch_uri) patch.launch_uri = item.launch_uri;
        if (!existing.cover_path && item.cover_path) patch.cover_path = item.cover_path;

        if (Object.keys(patch).length > 0) {
          const refreshed = this.gamesRepo.update(existing.id, patch);
          updated.push(refreshed);
        }
        continue;
      }

      // Skip games the user explicitly deleted from the library
      if (ignoredExeSet.has(exeKey)) {
        continue;
      }

      const created = this.gamesRepo.create({
        name: item.name,
        exe_path: item.exe_path,
        launch_uri: item.launch_uri,
        cover_path: item.cover_path,
      });
      existingByExe.set(exeKey, created);
      added.push(created);
    }

    return { added, updated };
  }
}
