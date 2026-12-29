import { motion } from 'framer-motion';
import {
  BarChart3,
  Clock,
  Database,
  FolderOpen,
  LayoutGrid,
  Plus,
  Radar,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import type { AppInfo, Game, NavFilter, ProgressionData } from '../types';
import { formatPlaytime, getCoverGradient, toLocalMediaUrl } from '../utils/format';

interface SidebarProps {
  games: Game[];
  activeFilter: NavFilter;
  selectedGameId: number | null;
  isActivityView: boolean;
  isReplayView: boolean;
  isRanksView: boolean;
  runningGameIds: Set<number>;
  appInfo: AppInfo | null;
  progression: ProgressionData | null;
  onSelectFilter: (filter: NavFilter) => void;
  onSelectGame: (gameId: number) => void;
  onOpenActivity: () => void;
  onOpenReplay: () => void;
  onOpenRanks: () => void;
  onScanGames: () => void;
  onAddGame: () => void;
  onOpenVault: () => void;
}

export function Sidebar({
  games,
  activeFilter,
  selectedGameId,
  isActivityView,
  isReplayView,
  isRanksView,
  runningGameIds,
  appInfo,
  progression,
  onSelectFilter,
  onSelectGame,
  onOpenActivity,
  onOpenReplay,
  onOpenRanks,
  onScanGames,
  onAddGame,
  onOpenVault,
}: SidebarProps) {
  const favoriteCount = games.filter((g) => g.is_favorite).length;
  const recentCount = games.filter((g) => g.last_played_at !== null).length;
  const totalPlaytime = games.reduce((sum, g) => sum + g.playtime_seconds, 0);

  const navItems: Array<{
    id: NavFilter;
    label: string;
    icon: typeof LayoutGrid;
    count: number;
  }> = [
    { id: 'all', label: 'All Games', icon: LayoutGrid, count: games.length },
    { id: 'favorites', label: 'Favorites', icon: Star, count: favoriteCount },
    { id: 'recent', label: 'Recently Played', icon: Clock, count: recentCount },
  ];

  return (
    <aside className="w-60 shrink-0 h-full bg-[#0b0f19]/95 backdrop-blur-xl border-r border-slate-800/80 flex flex-col select-none">
      {/* Primary Scan & Add CTAs */}
      <div className="px-3.5 pt-4 pb-2 space-y-1.5">
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
          onClick={onScanGames}
          className="btn-shine relative w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-white text-xs font-bold shadow-lg shadow-indigo-600/25 transition-all cursor-pointer"
        >
          <Radar className="w-4 h-4" />
          <span>Scan PC Games</span>
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          onClick={onAddGame}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/65 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-medium border border-slate-700/40 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Manually</span>
        </motion.button>
      </div>

      {/* Library Filters */}
      <div className="px-3 py-2">
        <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Library
        </p>
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              !isActivityView &&
              !isReplayView &&
              !isRanksView &&
              selectedGameId === null &&
              activeFilter === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectFilter(item.id)}
                className={`relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/45'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-nav-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-500/20 to-cyan-500/15 border border-indigo-400/30 shadow-inner"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${active ? 'text-cyan-300' : 'opacity-80'}`} />
                  <span>{item.label}</span>
                </span>
                <span
                  className={`relative z-10 text-xs px-1.5 py-0.5 rounded-md font-semibold ${
                    active ? 'bg-indigo-500/30 text-indigo-100' : 'bg-slate-800/80 text-slate-400'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}

          <button
            onClick={onOpenActivity}
            className={`relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
              isActivityView
                ? 'text-white'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/45'
            }`}
          >
            {isActivityView && (
              <motion.span
                layoutId="sidebar-nav-pill"
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-500/20 to-cyan-500/15 border border-indigo-400/30 shadow-inner"
              />
            )}
            <span className="relative z-10 flex items-center gap-2.5">
              <BarChart3 className={`w-4 h-4 ${isActivityView ? 'text-cyan-300' : 'opacity-80'}`} />
              <span>Playtime &amp; Log</span>
            </span>
          </button>

          <button
            onClick={onOpenReplay}
            className={`relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
              isReplayView
                ? 'text-white'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/45'
            }`}
          >
            {isReplayView && (
              <motion.span
                layoutId="sidebar-nav-pill"
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-500/20 to-cyan-500/20 border border-cyan-400/35 shadow-inner"
              />
            )}
            <span className="relative z-10 flex items-center gap-2.5">
              <Sparkles className={`w-4 h-4 ${isReplayView ? 'text-cyan-300' : 'opacity-80'}`} />
              <span>GameOS Replay</span>
            </span>
          </button>

          <button
            onClick={onOpenRanks}
            className={`relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
              isRanksView
                ? 'text-white'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/45'
            }`}
          >
            {isRanksView && (
              <motion.span
                layoutId="sidebar-nav-pill"
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-500/20 to-amber-500/15 border border-amber-400/35 shadow-inner"
              />
            )}
            <span className="relative z-10 flex items-center gap-2.5">
              <Trophy className={`w-4 h-4 ${isRanksView ? 'text-amber-300' : 'opacity-80'}`} />
              <span>Ranks &amp; Badges</span>
            </span>
            {progression && (
              <span
                className={`relative z-10 text-[10px] px-1.5 py-0.5 rounded-md font-bold font-mono ${
                  isRanksView
                    ? 'bg-amber-500/25 text-amber-100'
                    : 'bg-slate-800/80 text-amber-300/90'
                }`}
              >
                {progression.stats.unlockedAchievementsCount}/
                {progression.stats.totalAchievementsCount}
              </span>
            )}
          </button>
        </nav>
      </div>

      {/* Quick Game List with Mini Cover Thumbnails */}
      <div className="flex-1 min-h-0 flex flex-col px-3 pt-2 border-t border-slate-800/60 mt-1 overflow-hidden">
        <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Quick Access
        </p>
        <div className="flex-1 overflow-y-auto space-y-1 pr-1">
          {games.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-slate-500">No games added yet.</p>
          ) : (
            games.map((game) => {
              const isSelected = selectedGameId === game.id;
              const isRunning = runningGameIds.has(game.id);
              const thumbUrl = toLocalMediaUrl(game.cover_path);
              const grad = getCoverGradient(game.name);
              return (
                <motion.button
                  key={game.id}
                  whileHover={{ x: 3 }}
                  transition={{ duration: 0.15 }}
                  onClick={() => onSelectGame(game.id)}
                  className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl text-left text-sm transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-800/95 text-white font-semibold border border-slate-700/80 shadow-md'
                      : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100 border border-transparent'
                  }`}
                >
                  <div className="relative w-7 h-7 rounded-lg overflow-hidden shrink-0 border border-white/10 bg-slate-900">
                    {thumbUrl ? (
                      <img src={thumbUrl} alt={game.name} className="w-full h-full object-cover" />
                    ) : (
                      <div
                        className={`w-full h-full bg-gradient-to-br ${grad} flex items-center justify-center text-[10px] font-bold text-white/60`}
                      >
                        {game.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    {isRunning && (
                      <span className="absolute bottom-0.5 right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-slate-950 animate-pulse" />
                    )}
                  </div>

                  <span className="truncate flex-1 text-xs">{game.name}</span>
                </motion.button>
              );
            })
          )}
        </div>
      </div>

      {/* Footer Competitive Rank Strip, Stats & Local Vault Link */}
      <div className="p-3 border-t border-slate-800/70 bg-[#080b13] space-y-2">
        {progression && (
          <button
            onClick={onOpenRanks}
            title="Open Competitive Ranks, Achievements & Frames Locker"
            className={`w-full rounded-xl border p-2 text-left transition-all cursor-pointer ${
              isRanksView
                ? 'bg-indigo-500/20 border-indigo-400/50 shadow-md'
                : 'bg-gradient-to-r from-[#11172a] via-[#0e1424] to-[#11172a] border-slate-800/90 hover:border-indigo-400/45'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={progression.playtimeRank.current.icon}
                  alt={progression.playtimeRank.current.name}
                  className="w-7 h-7 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <p
                    className="text-xs font-black truncate leading-tight"
                    style={{ color: progression.playtimeRank.current.accent }}
                  >
                    {progression.playtimeRank.current.name}
                  </p>
                  <p className="text-[10px] text-slate-400 truncate">
                    {progression.collectorRank.current.name} • Lv.{progression.stats.gamerLevel}
                  </p>
                </div>
              </div>
              <img
                src={progression.collectorRank.current.icon}
                alt={progression.collectorRank.current.name}
                className="w-6 h-6 object-contain shrink-0 opacity-90"
              />
            </div>
            <div className="mt-1.5 h-1 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-400 to-cyan-400"
                style={{ width: `${Math.max(5, progression.playtimeRank.progressPct)}%` }}
              />
            </div>
          </button>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={onOpenActivity}
            title="Open Playtime & Session Record"
            className={`rounded-xl border px-2.5 py-1.5 text-left transition-all cursor-pointer ${
              isActivityView
                ? 'bg-indigo-500/20 border-indigo-400/45 shadow-md shadow-indigo-500/15'
                : 'bg-slate-900/80 border-slate-800/80 hover:border-indigo-500/45 hover:bg-slate-800/80'
            }`}
          >
            <div className="flex items-center gap-1 text-[10px] text-slate-400">
              <Clock className="w-3 h-3 text-indigo-400" />
              <span>Playtime</span>
            </div>
            <p className="text-xs font-bold text-slate-100 mt-0.5 truncate">
              {totalPlaytime > 0 ? formatPlaytime(totalPlaytime) : '0m'}
            </p>
          </button>
          <button
            onClick={onOpenRanks}
            title="Open Achievements & Ranks"
            className={`rounded-xl border px-2.5 py-1.5 text-left transition-all cursor-pointer ${
              isRanksView
                ? 'bg-amber-500/20 border-amber-400/45 shadow-md shadow-amber-500/15'
                : 'bg-slate-900/80 border-slate-800/80 hover:border-amber-500/45 hover:bg-slate-800/80'
            }`}
          >
            <div className="flex items-center gap-1 text-[10px] text-slate-400">
              <Trophy className="w-3 h-3 text-amber-400" />
              <span>Badges</span>
            </div>
            <p className="text-xs font-bold text-slate-100 mt-0.5">
              {progression
                ? `${progression.stats.unlockedAchievementsCount}/${progression.stats.totalAchievementsCount}`
                : '0/16'}
            </p>
          </button>
        </div>

        <button
          onClick={onOpenVault}
          title={appInfo?.userDataPath || 'Open Local GameOS Data'}
          className="w-full flex items-center justify-between px-2.5 py-1 rounded-lg text-[11px] text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-slate-500" />
            <span>Local GameOS Data</span>
          </span>
          <FolderOpen className="w-3.5 h-3.5 opacity-70" />
        </button>
      </div>
    </aside>
  );
}
