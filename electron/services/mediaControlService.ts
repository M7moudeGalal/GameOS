import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { MediaCommand, NowPlayingInfo } from '../types';

const execFileAsync = promisify(execFile);

const VK_CODES: Record<MediaCommand, number> = {
  playPause: 0xb3, // VK_MEDIA_PLAY_PAUSE
  next: 0xb0, // VK_MEDIA_NEXT_TRACK
  previous: 0xb1, // VK_MEDIA_PREV_TRACK
};

const EMPTY_NOW_PLAYING: NowPlayingInfo = {
  active: false,
  title: '',
  artist: '',
  isPlaying: false,
  sourceApp: '',
};

/**
 * Sends a standard Windows hardware media key event so the user can control
 * Spotify, YouTube Music, or system audio from GameOS without leaving the launcher.
 */
export async function sendGlobalMediaCommand(
  command: MediaCommand
): Promise<{ success: boolean; error?: string }> {
  if (process.platform !== 'win32') {
    return { success: false, error: 'Global media keys are only supported on Windows.' };
  }

  const vk = VK_CODES[command];
  if (!vk) {
    return { success: false, error: `Unknown media command: ${command}` };
  }

  const script = `
    Add-Type -TypeDefinition @"
      using System;
      using System.Runtime.InteropServices;
      public static class MediaKeySender {
        [DllImport("user32.dll")]
        public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
      }
"@
    [MediaKeySender]::keybd_event(${vk}, 0, 0, [UIntPtr]::Zero)
    [MediaKeySender]::keybd_event(${vk}, 0, 2, [UIntPtr]::Zero)
  `;

  try {
    await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      timeout: 4000,
      windowsHide: true,
    });
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to send media key.',
    };
  }
}

const GSMTC_SCRIPT = `
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
Function Await($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  $netTask.Result
}
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$sess = $mgr.GetCurrentSession()
if ($sess) {
  $props = Await ($sess.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
  $pb = $sess.GetPlaybackInfo()
  [PSCustomObject]@{
    active = $true
    title = [string]$props.Title
    artist = [string]$props.Artist
    isPlaying = ("$($pb.PlaybackStatus)" -eq 'Playing')
    sourceApp = [string]$sess.SourceAppUserModelId
  } | ConvertTo-Json -Compress
} else {
  '{"active":false,"title":"","artist":"","isPlaying":false,"sourceApp":""}'
}
`;

export async function getNowPlayingInfo(): Promise<NowPlayingInfo> {
  if (process.platform !== 'win32') return EMPTY_NOW_PLAYING;
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', GSMTC_SCRIPT],
      { timeout: 4500, windowsHide: true }
    );
    const trimmed = stdout.trim();
    if (!trimmed) return EMPTY_NOW_PLAYING;
    const parsed = JSON.parse(trimmed) as Partial<NowPlayingInfo>;
    return {
      active: Boolean(parsed.active && parsed.title),
      title: String(parsed.title ?? ''),
      artist: String(parsed.artist ?? ''),
      isPlaying: Boolean(parsed.isPlaying),
      sourceApp: String(parsed.sourceApp ?? ''),
    };
  } catch {
    return EMPTY_NOW_PLAYING;
  }
}
