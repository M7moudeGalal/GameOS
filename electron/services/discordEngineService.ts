import { execFile, execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { DesktopAppStatus } from '../types';
import { focusGameWindowByProcessNames } from './windowFocusService';

const execFileAsync = promisify(execFile);

export interface DiscordInstallTarget {
  kind: 'squirrel' | 'direct';
  exePath: string;
  processStartName?: string;
}

export function findDiscordDesktopTarget(): DiscordInstallTarget | null {
  if (process.platform !== 'win32') return null;

  const localAppData = process.env.LOCALAPPDATA || '';
  if (!localAppData) return null;

  const variants: Array<{ folder: string; exeName: string }> = [
    { folder: 'Discord', exeName: 'Discord.exe' },
    { folder: 'DiscordPTB', exeName: 'DiscordPTB.exe' },
    { folder: 'DiscordCanary', exeName: 'DiscordCanary.exe' },
  ];

  // Prefer Squirrel Update.exe because it always targets the newest app-* version
  // AND restores Discord cleanly if it is currently minimized to the Windows System Tray.
  for (const variant of variants) {
    const updateExe = path.join(localAppData, variant.folder, 'Update.exe');
    try {
      if (fs.existsSync(updateExe)) {
        return {
          kind: 'squirrel',
          exePath: updateExe,
          processStartName: variant.exeName,
        };
      }
    } catch {
      // Ignore permission errors
    }

    // Fallback: newest app-* subfolder
    const rootDir = path.join(localAppData, variant.folder);
    try {
      if (fs.existsSync(rootDir)) {
        const appDirs = fs
          .readdirSync(rootDir, { withFileTypes: true })
          .filter((d) => d.isDirectory() && d.name.toLowerCase().startsWith('app-'))
          .map((d) => d.name)
          .sort()
          .reverse();
        for (const appDir of appDirs) {
          const directExe = path.join(rootDir, appDir, variant.exeName);
          if (fs.existsSync(directExe)) {
            return { kind: 'direct', exePath: directExe };
          }
        }
      }
    } catch {
      // Ignore permission errors
    }
  }

  return null;
}

async function isDiscordDesktopRunning(): Promise<boolean> {
  if (process.platform !== 'win32') return false;
  try {
    const { stdout } = await execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], {
      timeout: 4000,
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
    });
    const lower = stdout.toLowerCase();
    return (
      lower.includes('"discord.exe"') ||
      lower.includes('"discordptb.exe"') ||
      lower.includes('"discordcanary.exe"')
    );
  } catch {
    return false;
  }
}

/**
 * Launches or brings to front the user's native Discord Desktop application directly
 * (no webview). Mirrors SpotifyEngineService and tracks whether GameOS started Discord
 * so it can shut down cleanly on launcher exit if launched by GameOS.
 */
export class DiscordEngineService {
  private launchedByGameOS = false;

  async getStatus(): Promise<DesktopAppStatus> {
    const target = findDiscordDesktopTarget();
    const running = await isDiscordDesktopRunning();
    return {
      installed: Boolean(target) || running,
      running,
      exePath: target?.exePath ?? null,
    };
  }

  async openDesktopApp(
    openExternalUri?: (uri: string) => Promise<void>
  ): Promise<{ success: boolean; error?: string }> {
    const target = findDiscordDesktopTarget();
    const running = await isDiscordDesktopRunning();

    // 1. If Discord already has a visible/minimized window, restore & focus it immediately
    if (running) {
      const focused = await focusGameWindowByProcessNames([
        'Discord',
        'DiscordPTB',
        'DiscordCanary',
      ]);
      if (focused.success) {
        return { success: true };
      }
      // If focus returned false, Discord is likely minimized to the Windows System Tray
      // (MainWindowHandle == 0); falling through to Update.exe / discord: wakes its window up!
    }

    // 2. Launch (or wake from Tray) via Squirrel Update.exe or direct Discord.exe
    if (target) {
      try {
        const args =
          target.kind === 'squirrel' && target.processStartName
            ? ['--processStart', target.processStartName]
            : [];
        const child = spawn(target.exePath, args, {
          detached: true,
          stdio: 'ignore',
          windowsHide: target.kind === 'squirrel',
        });
        child.unref();
        if (!running) {
          this.launchedByGameOS = true;
        }
        return { success: true };
      } catch {
        // Fallback to discord: URI below
      }
    }

    // 3. Fallback via official discord: URI protocol
    if (openExternalUri) {
      try {
        if (!running) {
          this.launchedByGameOS = true;
        }
        await openExternalUri('discord://-/channels/@me');
        return { success: true };
      } catch (err) {
        return {
          success: false,
          error: err instanceof Error ? err.message : 'Failed to open Discord Desktop.',
        };
      }
    }

    return {
      success: false,
      error: 'Discord Desktop app was not found on this PC.',
    };
  }

  shutdownIfLaunchedByGameOS(): void {
    if (!this.launchedByGameOS || process.platform !== 'win32') return;
    this.launchedByGameOS = false;
    for (const img of ['Discord.exe', 'DiscordPTB.exe', 'DiscordCanary.exe']) {
      try {
        execFileSync('taskkill', ['/IM', img, '/T', '/F'], {
          stdio: 'ignore',
          windowsHide: true,
          timeout: 2500,
        });
      } catch {
        // Ignore if not running
      }
    }
  }
}
