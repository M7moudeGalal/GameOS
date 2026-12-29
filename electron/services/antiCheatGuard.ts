import fs from 'node:fs';
import path from 'node:path';
import { getGameWatchRoot } from './launcherService';

const ANTICHEAT_SIGNATURES: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /easyanticheat/i, label: 'Easy Anti-Cheat' },
  { pattern: /battleye/i, label: 'BattlEye' },
  { pattern: /vgtray|vanguard|vgk\.sys/i, label: 'Riot Vanguard' },
  { pattern: /ricochet/i, label: 'RICOCHET Anti-Cheat' },
  { pattern: /eaanticheat|eaaanticheat/i, label: 'EA AntiCheat' },
  { pattern: /nprotect|gameguard/i, label: 'nProtect GameGuard' },
  { pattern: /xigncode/i, label: 'XIGNCODE3' },
  { pattern: /fortniteclient/i, label: 'Easy Anti-Cheat (Fortnite)' },
];

const ANTICHEAT_KNOWN_TITLES = [
  /^fortnite$/i,
  /^valorant$/i,
  /^apex legends$/i,
  /^call of duty/i,
  /^destiny 2$/i,
  /^pubg/i,
  /^rainbow six/i,
  /^dead by daylight$/i,
  /^rust$/i,
  /^lost ark$/i,
];

export interface AntiCheatStatus {
  detected: boolean;
  name: string | null;
}

/**
 * Inspects the game's installation folder (read-only) to detect common kernel/online
 * anti-cheat systems so Mod Switcher can lock file modifications and protect the user's account.
 */
export function detectAntiCheat(exePath: string, gameName = ''): AntiCheatStatus {
  if (gameName && ANTICHEAT_KNOWN_TITLES.some((re) => re.test(gameName.trim()))) {
    return { detected: true, name: 'Online Anti-Cheat' };
  }

  if (!exePath) return { detected: false, name: null };

  const rootDir = getGameWatchRoot(exePath);
  if (!fs.existsSync(rootDir)) return { detected: false, name: null };

  const scan = (dir: string, depth: number): AntiCheatStatus | null => {
    if (depth > 3) return null;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return null;
    }

    for (const entry of entries) {
      for (const sig of ANTICHEAT_SIGNATURES) {
        if (sig.pattern.test(entry.name)) {
          return { detected: true, name: sig.label };
        }
      }
      if (entry.isDirectory()) {
        const sub = scan(path.join(dir, entry.name), depth + 1);
        if (sub) return sub;
      }
    }
    return null;
  };

  return scan(rootDir, 0) ?? { detected: false, name: null };
}
