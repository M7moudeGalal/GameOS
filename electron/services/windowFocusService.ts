import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Restores and brings an active game's main window to the foreground using standard
 * Windows user32 APIs (no injection, no memory access — identical to clicking its taskbar icon).
 */
export async function focusGameWindowByProcessNames(
  processNames: string[]
): Promise<{ success: boolean; error?: string }> {
  if (process.platform !== 'win32' || processNames.length === 0) {
    return { success: false, error: 'No active game window to focus.' };
  }

  const sanitized = processNames
    .map((n) => n.replace(/\.exe$/i, '').replace(/[^a-zA-Z0-9 _.-]/g, '').toLowerCase())
    .filter(Boolean);

  if (sanitized.length === 0) {
    return { success: false, error: 'No valid game process names.' };
  }

  const psList = sanitized.map((n) => `'${n.replace(/'/g, "''")}'`).join(',');
  const script = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class WinFocus {
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
}
"@
$targets = @(${psList})
$proc = Get-Process -ErrorAction SilentlyContinue |
  Where-Object { $targets -contains $_.ProcessName.ToLower() -and $_.MainWindowHandle -ne 0 } |
  Select-Object -First 1
if ($proc) {
  $h = $proc.MainWindowHandle
  if ([WinFocus]::IsIconic($h)) { [WinFocus]::ShowWindowAsync($h, 9) | Out-Null }
  [WinFocus]::ShowWindowAsync($h, 5) | Out-Null
  [WinFocus]::SetForegroundWindow($h) | Out-Null
  'OK'
} else {
  'NOT_FOUND'
}
`;

  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { timeout: 4000, windowsHide: true }
    );
    return stdout.trim() === 'OK'
      ? { success: true }
      : { success: false, error: 'Game window was not found.' };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to focus game window.',
    };
  }
}
