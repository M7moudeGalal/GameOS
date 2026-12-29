import { motion } from 'framer-motion';
import {
  AppWindow,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Keyboard,
  Mic,
  MonitorDown,
  Power,
  Puzzle,
  Radar,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { DiscordIcon, PluginIcon, SpotifyIcon } from '../components/PluginIcons';
import type {
  AutoTrackSettings,
  DiscordEngineStatus,
  PluginId,
  PluginState,
  SpotifyEngineStatus,
} from '../types';

interface PluginsPageProps {
  plugins: PluginState[];
  mountedPluginIds: Set<PluginId>;
  onTogglePlugin: (id: PluginId, enabled: boolean) => Promise<void>;
  onOpenPlugin: (id: PluginId) => void;
  onOpenDiscordDesktop: () => void;
  onOpenSpotifyDesktop: () => void;
  onClearSession: (id: PluginId) => Promise<void>;
}

const PLUGIN_FEATURES: Record<PluginId, string[]> = {
  ytmusic: ['100% Direct Built-In Audio', 'No DRM Restrictions', 'Persistent Login', 'Ctrl+3'],
};

export function PluginsPage({
  plugins,
  mountedPluginIds,
  onTogglePlugin,
  onOpenPlugin,
  onOpenDiscordDesktop,
  onOpenSpotifyDesktop,
  onClearSession,
}: PluginsPageProps) {
  const [busyId, setBusyId] = useState<PluginId | null>(null);
  const [spotifyStatus, setSpotifyStatus] = useState<SpotifyEngineStatus | null>(null);
  const [discordStatus, setDiscordStatus] = useState<DiscordEngineStatus | null>(null);
  const [watcherRunning, setWatcherRunning] = useState<boolean>(false);
  const [voiceActive, setVoiceActive] = useState<boolean>(false);
  const [autoTrack, setAutoTrack] = useState<AutoTrackSettings>({
    detectExternalGames: true,
    openLauncherOnDetect: true,
    minimizeToTrayOnClose: false,
    startWithWindows: true,
    voiceGameMode: true,
  });
  const [savingAutoTrack, setSavingAutoTrack] = useState(false);

  const refreshWatcherStatus = () => {
    window.api.settings
      .getWatcherStatus()
      .then((res) => {
        setWatcherRunning(res.running);
        setVoiceActive(res.voiceActive);
      })
      .catch(() => {});
  };

  useEffect(() => {
    window.api.spotify
      .getStatus()
      .then(setSpotifyStatus)
      .catch(() => {});
    window.api.discord
      .getStatus()
      .then(setDiscordStatus)
      .catch(() => {});
    window.api.settings
      .getAutoTrack()
      .then(setAutoTrack)
      .catch(() => {});
    refreshWatcherStatus();
    const offAutoTrack = window.api.settings.onAutoTrackChanged((next) => {
      setAutoTrack(next);
      refreshWatcherStatus();
    });
    return () => offAutoTrack();
  }, []);

  const updateAutoTrack = async (patch: Partial<AutoTrackSettings>) => {
    setSavingAutoTrack(true);
    try {
      const updated = await window.api.settings.setAutoTrack(patch);
      setAutoTrack(updated);
      refreshWatcherStatus();
    } finally {
      setSavingAutoTrack(false);
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden relative bg-[#070a10]">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="animate-aurora absolute -top-24 right-10 w-[440px] h-[440px] rounded-full bg-indigo-600/12 blur-[120px]" />
        <div className="animate-aurora-slow absolute bottom-0 left-10 w-[400px] h-[400px] rounded-full bg-emerald-500/10 blur-[120px]" />
      </div>

      <header className="relative z-10 px-8 py-5 border-b border-slate-800/70 bg-[#0b0f18]/75 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-500/15 border border-indigo-500/25 text-indigo-300">
            <Puzzle className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              Plugins &amp; Auto-Track Settings
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Configure automatic external game tracking, background tray mode, Discord, YouTube
              Music, and native Spotify Desktop.
            </p>
          </div>
        </div>
      </header>

      <div className="relative z-10 flex-1 overflow-y-auto p-8 max-w-6xl w-full mx-auto space-y-6">
        {/* Shortcuts Strip */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-indigo-500/25 bg-gradient-to-r from-indigo-950/50 via-[#111622] to-cyan-950/30 p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <Keyboard className="w-5 h-5 text-cyan-300 shrink-0" />
            <div className="text-xs text-slate-300">
              <strong className="text-white">Instant Switching Shortcuts:</strong> Works anywhere —
              even while focused inside Discord or YT Music.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200">
              Ctrl+1 Games
            </span>
            <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-indigo-300">
              Ctrl+2 Discord App
            </span>
            <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-rose-300">
              Ctrl+3 YT Music
            </span>
            <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-emerald-300">
              Ctrl+4 Spotify App
            </span>
            <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-cyan-300">
              Ctrl+Q Quick Hub
            </span>
            <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-cyan-300">
              F11 Game Mode
            </span>
          </div>
        </motion.div>

        {/* Auto-Track External Games & Background Tray Settings */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.04 }}
          className="rounded-2xl border border-cyan-500/25 bg-[#111622]/95 shadow-xl shadow-black/30 overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-cyan-950/35 via-[#111622] to-indigo-950/25">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 flex items-center justify-center shrink-0">
                <Radar className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-extrabold text-white">
                    Auto-Track External Games &amp; Background Watcher
                  </h2>
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                      autoTrack.detectExternalGames
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {autoTrack.detectExternalGames
                      ? watcherRunning
                        ? 'Background Watcher Live'
                        : 'Active'
                      : 'Paused'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Automatically surfaces GameOS and counts playtime whenever you open any library
                  game from Desktop, Steam, or Epic — even outside Game Mode.
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-800/70">
            {/* Option 1: Detect external games */}
            <div className="px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <Radar className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-slate-100">
                    Detect Games Launched Outside GameOS
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Checks running processes safely every 4.5s (100% Anti-Cheat safe — zero
                    injection or memory access) and records playtime &amp; sessions automatically.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoTrack.detectExternalGames}
                disabled={savingAutoTrack}
                onClick={() =>
                  updateAutoTrack({ detectExternalGames: !autoTrack.detectExternalGames })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 ${
                  autoTrack.detectExternalGames ? 'bg-cyan-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition duration-200 ${
                    autoTrack.detectExternalGames ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Option 2: Auto-open launcher on external game start */}
            <div
              className={`px-6 py-4 flex items-center justify-between gap-4 transition-opacity ${
                autoTrack.detectExternalGames ? 'opacity-100' : 'opacity-45'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <AppWindow className="w-4 h-4 text-indigo-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-slate-100">
                    Auto-Open Launcher When a Game Starts (Even When Closed)
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Keeps a tiny zero-window watcher ready so launching any library game from
                    Desktop, Epic, or Steam automatically wakes up GameOS and tracks playtime.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoTrack.openLauncherOnDetect}
                disabled={savingAutoTrack || !autoTrack.detectExternalGames}
                onClick={() =>
                  updateAutoTrack({ openLauncherOnDetect: !autoTrack.openLauncherOnDetect })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  autoTrack.openLauncherOnDetect ? 'bg-indigo-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition duration-200 ${
                    autoTrack.openLauncherOnDetect ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Option 3: Keep watching in System Tray on close */}
            <div className="px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <MonitorDown className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-slate-100">
                    Keep Watching in System Tray on Close
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Clicking <strong className="text-slate-200">X</strong> hides GameOS to the
                    Windows System Tray so it keeps detecting games launched later. Use{' '}
                    <span className="text-slate-200">Tray → Quit GameOS Completely</span> to shut
                    everything down.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoTrack.minimizeToTrayOnClose}
                disabled={savingAutoTrack}
                onClick={() =>
                  updateAutoTrack({ minimizeToTrayOnClose: !autoTrack.minimizeToTrayOnClose })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 ${
                  autoTrack.minimizeToTrayOnClose ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition duration-200 ${
                    autoTrack.minimizeToTrayOnClose ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Option 5: Offline Voice Command ("Game Mode") */}
            <div className="px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <Mic
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    voiceActive && autoTrack.voiceGameMode ? 'text-rose-400' : 'text-slate-400'
                  }`}
                />
                <div>
                  <p className="text-sm font-bold text-slate-100 flex items-center gap-2">
                    <span>Voice Command: Say &quot;Game Mode&quot;</span>
                    {autoTrack.voiceGameMode && (
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/35">
                        Offline Mic
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    100% offline Windows Speech listener — say{' '}
                    <strong className="text-slate-200">&quot;Game Mode&quot;</strong> anytime (even
                    when GameOS is minimized or closed) to launch GameOS straight into Fullscreen
                    Game Mode. Say <strong className="text-slate-200">&quot;Exit Game Mode&quot;</strong> to
                    leave fullscreen.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoTrack.voiceGameMode}
                disabled={savingAutoTrack}
                onClick={() => updateAutoTrack({ voiceGameMode: !autoTrack.voiceGameMode })}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 ${
                  autoTrack.voiceGameMode ? 'bg-rose-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition duration-200 ${
                    autoTrack.voiceGameMode ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Option 4: Start with Windows */}
            <div className="px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <Power className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-slate-100">
                    Start Game Watcher Quietly with Windows
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Registers the lightweight silent watcher on Windows sign-in so opening any game
                    after a PC restart automatically launches GameOS and records your session.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoTrack.startWithWindows}
                disabled={savingAutoTrack}
                onClick={() =>
                  updateAutoTrack({ startWithWindows: !autoTrack.startWithWindows })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 ${
                  autoTrack.startWithWindows ? 'bg-amber-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition duration-200 ${
                    autoTrack.startWithWindows ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>
        </motion.section>

        {/* Plugin & Desktop App Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {plugins.map((plugin, idx) => {
            const isLoaded = mountedPluginIds.has(plugin.id);
            const busy = busyId === plugin.id;

            return (
              <motion.div
                key={plugin.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.06 }}
                className={`rounded-2xl border p-5 flex flex-col justify-between gap-5 transition-all ${
                  plugin.enabled
                    ? 'border-slate-700/80 bg-[#111622]/95 shadow-xl shadow-black/30'
                    : 'border-slate-800/60 bg-[#0d111a]/70 opacity-75'
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg shrink-0"
                        style={{
                          backgroundColor: `${plugin.accent}22`,
                          color: plugin.accent,
                          border: `1px solid ${plugin.accent}45`,
                        }}
                      >
                        <PluginIcon id={plugin.id} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h2 className="text-base font-extrabold text-white truncate">
                            {plugin.name}
                          </h2>
                          {isLoaded && plugin.enabled && (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              Live
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                          Built-in Plugin
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={plugin.enabled}
                      disabled={busy}
                      onClick={async () => {
                        setBusyId(plugin.id);
                        try {
                          await onTogglePlugin(plugin.id, !plugin.enabled);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 ${
                        plugin.enabled ? 'bg-indigo-500' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition duration-200 ${
                          plugin.enabled ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">{plugin.description}</p>

                  <div className="flex flex-wrap gap-1.5">
                    {PLUGIN_FEATURES[plugin.id].map((feat) => (
                      <span
                        key={feat}
                        className="text-[10px] px-2 py-0.5 rounded-lg bg-slate-800/80 text-slate-300 border border-slate-700/50"
                      >
                        {feat}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    disabled={!plugin.enabled}
                    onClick={() => onOpenPlugin(plugin.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white shadow-lg transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{ backgroundColor: plugin.accent }}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open</span>
                  </motion.button>

                  <button
                    disabled={busy}
                    onClick={async () => {
                      setBusyId(plugin.id);
                      try {
                        await onClearSession(plugin.id);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    title="Clear cookies and sign out of this plugin"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Login</span>
                  </button>
                </div>
              </motion.div>
            );
          })}

          {/* Native Discord Desktop Launcher Card */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className="rounded-2xl border border-slate-700/80 bg-[#111622]/95 shadow-xl shadow-black/30 p-5 flex flex-col justify-between gap-5"
          >
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg shrink-0"
                    style={{
                      backgroundColor: '#5865F222',
                      color: '#5865F2',
                      border: '1px solid #5865F245',
                    }}
                  >
                    <DiscordIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold text-white truncate">Discord Desktop</h2>
                    <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                      Native Windows App
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Opens or focuses your installed Discord Desktop app directly (no webview). Works
                from the top bar, Ctrl+2, and the floating Game Mode Quick Hub.
              </p>

              {discordStatus && (
                <div
                  className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[11px] border ${
                    discordStatus.installed
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {discordStatus.running
                      ? 'Discord Desktop is currently running.'
                      : discordStatus.installed
                      ? 'Discord Desktop installed & ready.'
                      : 'Discord Desktop not detected on this PC.'}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {['Native Voice & Mic', 'Instant Window Focus', 'Ctrl+2'].map((feat) => (
                  <span
                    key={feat}
                    className="text-[10px] px-2 py-0.5 rounded-lg bg-slate-800/80 text-slate-300 border border-slate-700/50"
                  >
                    {feat}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-3.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                onClick={onOpenDiscordDesktop}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#5865F2] hover:bg-[#4752C4] shadow-lg transition-all cursor-pointer"
              >
                <span>Open Discord App</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </motion.button>
            </div>
          </motion.div>

          {/* Native Spotify Desktop Launcher Card */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="rounded-2xl border border-slate-700/80 bg-[#111622]/95 shadow-xl shadow-black/30 p-5 flex flex-col justify-between gap-5"
          >
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg shrink-0"
                    style={{
                      backgroundColor: '#1DB95422',
                      color: '#1DB954',
                      border: '1px solid #1DB95445',
                    }}
                  >
                    <SpotifyIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold text-white truncate">Spotify Desktop</h2>
                    <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                      Native Windows App
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Opens your installed Spotify Desktop app directly (no web player). GameOS tracks
                what&apos;s playing and controls playback right from the top bar.
              </p>

              {spotifyStatus && (
                <div
                  className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[11px] border ${
                    spotifyStatus.installed
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {spotifyStatus.running
                      ? 'Spotify Desktop is currently open.'
                      : spotifyStatus.installed
                      ? 'Spotify Desktop installed & ready.'
                      : 'Spotify Desktop not detected on this PC.'}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {['Native Audio', 'Top Bar Controls', 'Live Now Playing'].map((feat) => (
                  <span
                    key={feat}
                    className="text-[10px] px-2 py-0.5 rounded-lg bg-slate-800/80 text-slate-300 border border-slate-700/50"
                  >
                    {feat}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-3.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                onClick={onOpenSpotifyDesktop}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-slate-950 bg-[#1DB954] hover:bg-[#1ed760] shadow-lg transition-all cursor-pointer"
              >
                <span>Open Spotify App</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </motion.button>
            </div>
          </motion.div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 px-1">
          <ShieldCheck className="w-4 h-4 text-emerald-500/80 shrink-0" />
          <span>
            Each embedded plugin runs in an isolated sandbox with Node integration disabled and
            zero access to your game files or anti-cheat processes.
          </span>
        </div>
      </div>
    </div>
  );
}
