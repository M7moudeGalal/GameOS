import { execFile, execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { SpotifyEngineStatus } from '../types';
import { focusGameWindowByProcessNames } from './windowFocusService';

const execFileAsync = promisify(execFile);

export function findSpotifyDesktopExe(): string | null {
  if (process.platform !== 'win32') return null;

  const candidates = [
    process.env.APPDATA ? path.join(process.env.APPDATA, 'Spotify', 'Spotify.exe') : '',
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WindowsApps', 'Spotify.exe')
      : '',
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore permission errors
    }
  }
  return null;
}

async function isSpotifyDesktopRunning(): Promise<boolean> {
  if (process.platform !== 'win32') return false;
  try {
    const { stdout } = await execFileAsync(
      'tasklist',
      ['/FI', 'IMAGENAME eq Spotify.exe', '/FO', 'CSV', '/NH'],
      { timeout: 4000, windowsHide: true }
    );
    return stdout.toLowerCase().includes('"spotify.exe"');
  } catch {
    return false;
  }
}

/**
 * Launches or brings to front the user's native Spotify Desktop application directly
 * (no webview). Tracks whether GameOS started it so it can close cleanly on launcher exit.
 */
export class SpotifyEngineService {
  private launchedByGameOS = false;

  async getStatus(): Promise<SpotifyEngineStatus> {
    const exePath = findSpotifyDesktopExe();
    const running = await isSpotifyDesktopRunning();
    return {
      installed: Boolean(exePath) || running,
      running,
      exePath,
    };
  }

  async openDesktopApp(
    openExternalUri?: (uri: string) => Promise<void>
  ): Promise<{ success: boolean; error?: string }> {
    const status = await this.getStatus();

    // If Spotify Desktop is already running, restore and bring its window directly to front
    if (status.running) {
      const focused = await focusGameWindowByProcessNames(['Spotify']);
      if (focused.success) {
        return { success: true };
      }
    }

    // Launch via official spotify: protocol (works for both Store and classic installers)
    if (openExternalUri) {
      try {
        if (!status.running) {
          this.launchedByGameOS = true;
        }
        await openExternalUri('spotify:');
        return { success: true };
      } catch {
        // Fallback to direct exe launch below
      }
    }

    if (!status.exePath) {
      return {
        success: false,
        error: 'Spotify Desktop app was not found on this PC.',
      };
    }

    try {
      const child = spawn(status.exePath, [], {
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      child.unref();
      if (!status.running) {
        this.launchedByGameOS = true;
      }
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to open Spotify Desktop.',
      };
    }
  }

  shutdownIfLaunchedByGameOS(): void {
    if (!this.launchedByGameOS || process.platform !== 'win32') return;
    this.launchedByGameOS = false;
    try {
      execFileSync('taskkill', ['/IM', 'Spotify.exe', '/T'], {
        stdio: 'ignore',
        windowsHide: true,
        timeout: 2500,
      });
    } catch {
      // Ignore if already closed
    }
  }
}
