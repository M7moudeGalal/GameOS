import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Compass,
  ExternalLink,
  Gamepad2,
  Maximize,
  Minimize,
  Music2,
  Pause,
  Play,
  Puzzle,
  RefreshCw,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  ActiveWorkspaceView,
  Game,
  MediaCommand,
  NowPlayingInfo,
  PluginId,
  PluginState,
  ProgressionData,
  RunningGameState,
} from '../types';
import { formatLiveSession } from '../utils/format';
import { DiscordIcon, PluginIcon, SpotifyIcon } from './PluginIcons';

interface TopNavBarProps {
  workspaceView: ActiveWorkspaceView;
  plugins: PluginState[];
  mountedPluginIds: Set<PluginId>;
  runningGame: Game | null;
  runningState: RunningGameState | undefined;
  nowPlaying: NowPlayingInfo | null;
  progression: ProgressionData | null;
  isFullscreen: boolean;
  overlayEnabled: boolean;
  onSelectGames: () => void;
  onOpenRanks: () => void;
  onSelectPlugin: (id: PluginId) => void;
  onOpenDiscordDesktop: () => void;
  onOpenSpotifyDesktop: () => void;
  onOpenPlugins: () => void;
  onSelectRunningGame: (gameId: number) => void;
  onToggleFullscreen: () => void;
  onToggleOverlay: () => void;
  onMediaCommand: (cmd: MediaCommand) => void;
  onPluginBack: () => void;
  onPluginForward: () => void;
  onPluginReload: () => void;
  onPluginOpenExternal: () => void;
}

export function TopNavBar({
  workspaceView,
  plugins,
  mountedPluginIds,
  runningGame,
  runningState,
  nowPlaying,
  progression,
  isFullscreen,
  overlayEnabled,
  onSelectGames,
  onOpenRanks,
  onSelectPlugin,
  onOpenDiscordDesktop,
  onOpenSpotifyDesktop,
  onOpenPlugins,
  onSelectRunningGame,
  onToggleFullscreen,
  onToggleOverlay,
  onMediaCommand,
  onPluginBack,
  onPluginForward,
  onPluginReload,
  onPluginOpenExternal,
}: TopNavBarProps) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!runningState || runningState.phase !== 'running' || runningState.startedAt === null) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [runningState?.phase, runningState?.startedAt]);

  const enabledPlugins = plugins.filter((p) => p.enabled);
  const isGamesActive =
    workspaceView.kind === 'library' ||
    workspaceView.kind === 'game' ||
    workspaceView.kind === 'activity' ||
    workspaceView.kind === 'replay' ||
    workspaceView.kind === 'ranks';
  const activePluginId = workspaceView.kind === 'plugin' ? workspaceView.pluginId : null;

  return (
    <header className="h-[54px] shrink-0 px-4 bg-[#090d16]/95 backdrop-blur-2xl border-b border-slate-800/80 flex items-center justify-between gap-3 select-none z-40">
      {/* Left: Brand + Context Web Controls */}
      <div className="flex items-center gap-2.5 min-w-[160px]">
        <button
          onClick={onSelectGames}
          className="flex items-center gap-2 group cursor-pointer"
          title="GameOS — Play • Track • Achieve (Ctrl+1)"
        >
          <motion.img
            whileHover={{ rotate: -6, scale: 1.08 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18 }}
            src="./assets/brand/logo-emblem.png"
            alt="GameOS Logo"
            className="w-9 h-9 object-contain drop-shadow-[0_0_10px_rgba(139,92,246,0.55)]"
          />
          <span className="text-sm font-black tracking-tight bg-gradient-to-r from-white via-indigo-100 to-violet-300 bg-clip-text text-transparent">
            GameOS
          </span>
        </button>

        {activePluginId && (
          <motion.div
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-0.5 pl-2 ml-1 border-l border-slate-800"
          >
            <button
              onClick={onPluginBack}
              title="Back"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/90 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onPluginForward}
              title="Forward"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/90 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onPluginReload}
              title="Reload"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/90 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onPluginOpenExternal}
              title="Open in Browser"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/90 transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </div>

      {/* Center: Smooth Full-Screen Platform Switcher */}
      <nav className="flex items-center gap-1 p-1 rounded-2xl bg-[#0e1422] border border-slate-800/90 shadow-inner">
        <button
          onClick={onSelectGames}
          title="Games Library (Ctrl+1)"
          className={`relative flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            isGamesActive ? 'text-white' : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          {isGamesActive && (
            <motion.span
              layoutId="top-workspace-pill"
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600/85 to-cyan-600/80 shadow-md shadow-indigo-600/30"
            />
          )}
          <Gamepad2 className="w-4 h-4 relative z-10" />
          <span className="relative z-10">Games</span>
        </button>

        {enabledPlugins.map((plugin) => {
          const active = activePluginId === plugin.id;
          const loaded = mountedPluginIds.has(plugin.id);
          return (
            <button
              key={plugin.id}
              onClick={() => onSelectPlugin(plugin.id)}
              title={`${plugin.name} (Ctrl+3)`}
              className={`relative flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                active ? 'text-white' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="top-workspace-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl shadow-md"
                  style={{
                    backgroundColor: `${plugin.accent}35`,
                    border: `1px solid ${plugin.accent}70`,
                  }}
                />
              )}
              <span
                className="relative z-10 flex items-center"
                style={{ color: active ? '#ffffff' : plugin.accent }}
              >
                <PluginIcon id={plugin.id} className="w-4 h-4" />
              </span>
              <span className="relative z-10">{plugin.name}</span>
              {loaded && !active && (
                <span
                  className="relative z-10 w-1.5 h-1.5 rounded-full bg-emerald-400"
                  title="Active in background"
                />
              )}
            </button>
          );
        })}

        <div className="w-px h-5 bg-slate-800 mx-0.5" />

        {/* Direct Native Discord Desktop App Tab */}
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.96 }}
          onClick={onOpenDiscordDesktop}
          title="Open your native Discord Desktop App (Ctrl+2)"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-300 hover:text-white hover:bg-[#5865F2]/20 transition-colors cursor-pointer"
        >
          <DiscordIcon className="w-4 h-4 text-[#5865F2]" />
          <span>Discord</span>
          <ArrowUpRight className="w-3 h-3 text-slate-500" />
        </motion.button>

        {/* Direct Native Spotify Desktop App Tab */}
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.96 }}
          onClick={onOpenSpotifyDesktop}
          title="Open your native Spotify Desktop App (Ctrl+4)"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-300 hover:text-white hover:bg-[#1DB954]/15 transition-colors cursor-pointer"
        >
          <SpotifyIcon className="w-4 h-4 text-[#1DB954]" />
          <span>Spotify</span>
          <ArrowUpRight className="w-3 h-3 text-slate-500" />
        </motion.button>
      </nav>

      {/* Right: Running Game + Live Now Playing + Media Controls + Plugins + Game Mode */}
      <div className="flex items-center justify-end gap-2 min-w-[160px]">
        {runningGame && runningState && (
          <button
            onClick={() => onSelectRunningGame(runningGame.id)}
            className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs hover:bg-emerald-500/25 transition-colors cursor-pointer"
            title={`Jump to ${runningGame.name}`}
          >
            <span className="flex items-end gap-[2px] h-2.5">
              <span className="w-[2px] h-full bg-emerald-400 rounded-full eq-bar-1 origin-bottom" />
              <span className="w-[2px] h-full bg-emerald-400 rounded-full eq-bar-2 origin-bottom" />
              <span className="w-[2px] h-full bg-emerald-400 rounded-full eq-bar-3 origin-bottom" />
            </span>
            <span className="font-bold text-emerald-200 max-w-[100px] truncate">
              {runningGame.name}
            </span>
            <span className="font-mono text-[11px] text-emerald-300">
              {runningState.phase === 'launching' || runningState.startedAt === null
                ? '...'
                : formatLiveSession(runningState.startedAt, now)}
            </span>
          </button>
        )}

        {/* Live Now Playing + Media Controls */}
        <div className="flex items-center gap-1 rounded-xl bg-[#0e1422] border border-slate-800/90 px-1.5 py-0.5">
          {nowPlaying?.active && (
            <div
              className="hidden lg:flex items-center gap-1.5 pl-1.5 pr-2 mr-0.5 border-r border-slate-800 max-w-[175px]"
              title={`${nowPlaying.title}${nowPlaying.artist ? ` — ${nowPlaying.artist}` : ''}`}
            >
              <Music2
                className={`w-3.5 h-3.5 shrink-0 ${
                  nowPlaying.isPlaying ? 'text-emerald-400 animate-pulse' : 'text-slate-500'
                }`}
              />
              <span className="text-[11px] font-medium text-slate-200 truncate">
                {nowPlaying.title}
              </span>
            </div>
          )}

          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={() => onMediaCommand('previous')}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Previous Track"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={() => onMediaCommand('playPause')}
            className="p-1.5 rounded-lg text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/15 transition-colors cursor-pointer"
            title={nowPlaying?.isPlaying ? 'Pause' : 'Play'}
          >
            {nowPlaying?.isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={() => onMediaCommand('next')}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Next Track"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </motion.button>
        </div>

        {/* Competitive Rank Pill */}
        {progression && (
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            onClick={onOpenRanks}
            title={`${progression.playtimeRank.current.name} • Lv.${progression.stats.gamerLevel} (${progression.stats.unlockedAchievementsCount}/${progression.stats.totalAchievementsCount} Achievements)`}
            className={`hidden md:flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-xl border transition-all cursor-pointer ${
              workspaceView.kind === 'ranks'
                ? 'bg-indigo-500/25 border-indigo-400/55 shadow-md shadow-indigo-500/20'
                : 'bg-[#0e1422] border-slate-800/90 hover:border-indigo-400/45'
            }`}
          >
            <img
              src={progression.playtimeRank.current.icon}
              alt={progression.playtimeRank.current.name}
              className="w-5 h-5 object-contain"
            />
            <span
              className="text-[11px] font-extrabold"
              style={{ color: progression.playtimeRank.current.accent }}
            >
              {progression.playtimeRank.current.name}
            </span>
            <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-200">
              Lv.{progression.stats.gamerLevel}
            </span>
          </motion.button>
        )}

        {/* Plugins & Auto-Track Settings */}
        <button
          onClick={onOpenPlugins}
          title="Plugins & Auto-Track Settings"
          className={`p-2 rounded-xl border transition-colors cursor-pointer ${
            workspaceView.kind === 'plugins'
              ? 'bg-indigo-500/20 border-indigo-400/45 text-indigo-200'
              : 'bg-[#0e1422] border-slate-800/90 text-slate-400 hover:text-white hover:border-slate-700'
          }`}
        >
          <Puzzle className="w-4 h-4" />
        </button>

        {/* Game Mode Quick Hub Toggle (Ctrl+Q) */}
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.95 }}
          onClick={onToggleOverlay}
          title={
            overlayEnabled
              ? 'Quick Hub ON — floats everywhere while in Game Mode and closes when you exit Game Mode (Ctrl+Q)'
              : 'Quick Hub OFF — click to enable floating switcher inside Game Mode (Ctrl+Q)'
          }
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
            overlayEnabled
              ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200 shadow-lg shadow-cyan-500/15'
              : 'bg-[#0e1422] hover:bg-slate-800 border-slate-800/90 text-slate-400'
          }`}
        >
          <Compass className={`w-3.5 h-3.5 ${overlayEnabled ? 'text-cyan-300' : 'text-slate-500'}`} />
          <span className="hidden md:inline">
            {overlayEnabled ? 'Quick Hub' : 'Hub Off'}
          </span>
        </motion.button>

        {/* Game Mode (Fullscreen) */}
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.95 }}
          onClick={onToggleFullscreen}
          title="Toggle Fullscreen Game Mode (F11)"
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
            isFullscreen
              ? 'bg-indigo-500/25 border-indigo-400/50 text-indigo-100 shadow-lg shadow-indigo-500/20'
              : 'bg-[#0e1422] hover:bg-slate-800 border-slate-800/90 text-slate-200'
          }`}
        >
          {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{isFullscreen ? 'Exit' : 'Game Mode'}</span>
        </motion.button>
      </div>
    </header>
  );
}
