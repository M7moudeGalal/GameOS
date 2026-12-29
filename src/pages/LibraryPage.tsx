import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpDown,
  BarChart3,
  Clock,
  Dices,
  Gamepad2,
  Loader2,
  Play,
  Plus,
  Radar,
  Search,
  Share2,
  Sparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { GameCard } from '../components/GameCard';
import type { Game, NavFilter, ProgressionData, ReplayData, ReplayPeriod } from '../types';
import { formatLastPlayed, formatPlaytime, getCoverGradient, toLocalMediaUrl } from '../utils/format';
import { computeRouletteWeights } from '../utils/roulettePicker';

type SortOption = 'recent' | 'name' | 'playtime';

interface LibraryPageProps {
  games: Game[];
  activeFilter: NavFilter;
  runningGameIds: Set<number>;
  autoScanning: boolean;
  weeklyReplay: ReplayData | null;
  progression: ProgressionData | null;
  onSelectGame: (gameId: number) => void;
  onPlayGame: (gameId: number) => void;
  onToggleFavorite: (gameId: number) => void;
  onScanGames: () => void;
  onAddGame: () => void;
  onOpenSurpriseMe: () => void;
  onOpenReplay: (period?: ReplayPeriod) => void;
}

const FILTER_TITLES: Record<NavFilter, { title: string; subtitle: string }> = {
  all: {
    title: 'Game Library',
    subtitle: 'Launch games, track playtime, and climb competitive ranks from one cockpit.',
  },
  favorites: {
    title: 'Favorite Games',
    subtitle: 'Your pinned titles for instant launch.',
  },
  recent: {
    title: 'Recently Played',
    subtitle: 'Jump right back into your latest sessions.',
  },
};

export function LibraryPage({
  games,
  activeFilter,
  runningGameIds,
  autoScanning,
  weeklyReplay,
  progression,
  onSelectGame,
  onPlayGame,
  onToggleFavorite,
  onScanGames,
  onAddGame,
  onOpenSurpriseMe,
  onOpenReplay,
}: LibraryPageProps) {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('recent');

  const visibleGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = games.filter((game) => {
      if (activeFilter === 'favorites' && !game.is_favorite) return false;
      if (activeFilter === 'recent' && !game.last_played_at) return false;
      if (q && !game.name.toLowerCase().includes(q)) return false;
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'playtime') {
        return b.playtime_seconds - a.playtime_seconds || a.name.localeCompare(b.name);
      }
      const aTime = a.last_played_at ? new Date(a.last_played_at).getTime() : 0;
      const bTime = b.last_played_at ? new Date(b.last_played_at).getTime() : 0;
      return (
        bTime - aTime ||
        Number(b.is_favorite) - Number(a.is_favorite) ||
        a.name.localeCompare(b.name)
      );
    });

    return list;
  }, [games, activeFilter, search, sortBy]);

  // Featured game for the top Hero Spotlight Banner (only when not searching)
  const featuredGame = useMemo(() => {
    if (search.trim() || visibleGames.length === 0) return null;
    return visibleGames.find((g) => Boolean(g.cover_path)) ?? visibleGames[0];
  }, [visibleGames, search]);

  const featuredCoverUrl = featuredGame ? toLocalMediaUrl(featuredGame.cover_path) : null;
  const featuredRunning = featuredGame ? runningGameIds.has(featuredGame.id) : false;

  const topNeglectedHint = useMemo(() => {
    const weighted = computeRouletteWeights(games, 'neglected').sort((a, b) => b.weight - a.weight);
    return weighted[0] ?? null;
  }, [games]);

  const header = FILTER_TITLES[activeFilter];

  return (
    <div className="h-full flex flex-col overflow-hidden relative bg-[#070a10]">
      {/* Ambient Animated Aurora Glows */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="animate-aurora absolute -top-28 -left-20 w-[520px] h-[520px] rounded-full bg-indigo-600/15 blur-[130px]" />
        <div className="animate-aurora-slow absolute top-1/3 -right-28 w-[460px] h-[460px] rounded-full bg-cyan-500/12 blur-[130px]" />
      </div>

      {/* Top Glass Header */}
      <header className="relative z-10 px-8 py-5 border-b border-slate-800/70 bg-[#0b0f18]/75 backdrop-blur-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">{header.title}</h1>
          <p className="text-xs text-slate-400 mt-0.5">{header.subtitle}</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search games..."
              className="w-60 rounded-xl bg-[#111622]/90 border border-slate-800 pl-10 pr-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
            />
          </div>

          <div className="relative flex items-center">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="rounded-xl bg-[#111622]/90 border border-slate-800 pl-8 pr-3.5 py-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="recent">Recently Played</option>
              <option value="name">Name (A-Z)</option>
              <option value="playtime">Most Played</option>
            </select>
          </div>
        </div>
      </header>

      {/* Scrollable Content */}
      <div className="relative z-10 flex-1 overflow-y-auto px-8 py-7 space-y-7">
        {autoScanning && games.length === 0 ? (
          <div className="h-full min-h-[360px] flex flex-col items-center justify-center text-center max-w-md mx-auto">
            <motion.div
              animate={{ scale: [1, 1.08, 1] }}
              transition={{ repeat: Infinity, duration: 2 }}
              className="w-16 h-16 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 mb-4 shadow-lg shadow-cyan-500/20"
            >
              <Loader2 className="w-8 h-8 animate-spin" />
            </motion.div>
            <h2 className="text-lg font-bold text-white">Detecting your installed games...</h2>
            <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
              Automatically scanning Steam, Epic Games, GOG, and local drive game folders.
            </p>
          </div>
        ) : visibleGames.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="h-full min-h-[360px] flex flex-col items-center justify-center text-center max-w-md mx-auto"
          >
            <div className="w-16 h-16 rounded-2xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-400 mb-4">
              <Gamepad2 className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-bold text-white">
              {games.length === 0
                ? 'Your library is empty'
                : search.trim()
                ? 'No matching games'
                : activeFilter === 'favorites'
                ? 'No favorite games yet'
                : 'No recently played games'}
            </h2>
            <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
              {games.length === 0
                ? 'Scan your PC or pick a custom games folder to import all your installed games automatically.'
                : search.trim()
                ? `We couldn't find any games matching "${search}".`
                : activeFilter === 'favorites'
                ? 'Star any game card to pin it to your Favorites view.'
                : 'Launch a game to start tracking your play sessions.'}
            </p>
            {games.length === 0 && (
              <div className="mt-5 flex items-center gap-3">
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={onScanGames}
                  className="btn-shine relative inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white text-sm font-semibold shadow-lg shadow-indigo-600/25 transition-all cursor-pointer"
                >
                  <Radar className="w-4 h-4" />
                  <span>Scan PC / Custom Folder</span>
                </motion.button>
                <button
                  onClick={onAddGame}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Manually</span>
                </button>
              </div>
            )}
          </motion.div>
        ) : (
          <>
            {/* Featured Spotlight Hero Banner */}
            {featuredGame && (
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => onSelectGame(featuredGame.id)}
                className="group relative rounded-3xl overflow-hidden border border-slate-700/60 bg-[#101522] min-h-[230px] flex items-end cursor-pointer shadow-2xl shadow-black/50 hover:border-indigo-400/50 transition-colors duration-300"
              >
                {featuredCoverUrl ? (
                  <img
                    src={featuredCoverUrl}
                    alt={featuredGame.name}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                ) : (
                  <div
                    className={`absolute inset-0 bg-gradient-to-br ${getCoverGradient(
                      featuredGame.name
                    )}`}
                  />
                )}

                {/* Rich Cinematic Vignette */}
                <div className="absolute inset-0 bg-gradient-to-r from-[#070a10]/95 via-[#070a10]/65 to-transparent" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#070a10] via-transparent to-black/25" />

                <div className="relative z-10 p-7 w-full flex flex-col md:flex-row md:items-end justify-between gap-5">
                  <div className="max-w-xl">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest bg-indigo-500/25 border border-indigo-400/35 text-indigo-200 backdrop-blur-md mb-3">
                      <Sparkles className="w-3 h-3 text-cyan-300" />
                      {featuredGame.last_played_at ? 'Jump Back In' : 'Featured in Library'}
                    </span>

                    <h2 className="text-3xl font-black tracking-tight text-white drop-shadow-lg">
                      {featuredGame.name}
                    </h2>

                    <div className="flex items-center gap-4 mt-2.5 text-xs text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{formatPlaytime(featuredGame.playtime_seconds)}</span>
                      </span>
                      {featuredGame.last_played_at && (
                        <span className="text-slate-400">
                          Last played {formatLastPlayed(featuredGame.last_played_at)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <motion.button
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!featuredRunning) onPlayGame(featuredGame.id);
                      }}
                      disabled={featuredRunning}
                      className={`btn-shine relative inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-bold shadow-xl cursor-pointer transition-all ${
                        featuredRunning
                          ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 cursor-default'
                          : 'bg-gradient-to-r from-indigo-500 via-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-white shadow-indigo-600/35'
                      }`}
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>{featuredRunning ? 'Currently Running' : 'Play Now'}</span>
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* Animated Game Grid */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">
                  All Titles ({visibleGames.length})
                </h3>
              </div>

              <motion.div
                layout
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5"
              >
                <AnimatePresence mode="popLayout">
                  {visibleGames.map((game, idx) => (
                    <GameCard
                      key={game.id}
                      game={game}
                      index={idx}
                      isRunning={runningGameIds.has(game.id)}
                      onOpen={onSelectGame}
                      onPlay={onPlayGame}
                      onToggleFavorite={onToggleFavorite}
                    />
                  ))}
                </AnimatePresence>
              </motion.div>
            </div>

            {/* Bottom Home Page Interactive Dock: Surprise Me (Game Roulette) & GameOS Replay */}
            {!search.trim() && (
              <div className="pt-2 pb-4">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">
                    Discover &amp; Replay
                  </h3>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                  {/* Card 1: Surprise Me — Game Roulette */}
                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35 }}
                    whileHover={{ y: -4 }}
                    onClick={onOpenSurpriseMe}
                    className="group relative rounded-3xl border border-fuchsia-500/30 bg-gradient-to-br from-[#1b1234] via-[#12152a] to-[#0b1020] p-5 overflow-hidden cursor-pointer shadow-xl shadow-black/40 hover:border-fuchsia-400/60 transition-all"
                  >
                    <div className="pointer-events-none absolute -top-16 -right-12 w-52 h-52 rounded-full bg-fuchsia-500/18 blur-[65px] group-hover:bg-fuchsia-500/28 transition-colors" />

                    <div className="relative z-10 flex flex-col justify-between h-full gap-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="p-2 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400/35 text-fuchsia-300">
                              <Dices className="w-4 h-4" />
                            </span>
                            <div>
                              <h4 className="text-base font-black text-white leading-tight">
                                Surprise Me
                              </h4>
                              <p className="text-[11px] font-semibold text-fuchsia-300/90">
                                Game Roulette
                              </p>
                            </div>
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed pt-1">
                            Can&apos;t decide what to play? Spin the roulette — smartly prioritizes
                            games you haven&apos;t played or haven&apos;t opened in a while.
                          </p>
                        </div>

                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenSurpriseMe();
                          }}
                          className="btn-shine relative shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold bg-gradient-to-r from-fuchsia-600 via-violet-600 to-indigo-500 text-white shadow-lg shadow-fuchsia-700/35 cursor-pointer"
                        >
                          <Dices className="w-3.5 h-3.5" />
                          <span>Spin Now</span>
                        </motion.button>
                      </div>

                      {/* Mini Visual Roulette Preview Strip */}
                      <div className="relative rounded-2xl border border-white/10 bg-[#080b16]/90 p-2.5 overflow-hidden">
                        <div className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2px] z-20 bg-gradient-to-b from-cyan-300 via-fuchsia-400 to-cyan-300 shadow-[0_0_10px_rgba(232,121,249,0.9)]" />
                        <div className="grid grid-cols-4 gap-2">
                          {games.slice(0, 4).map((g) => {
                            const thumb = toLocalMediaUrl(g.cover_path);
                            return (
                              <div
                                key={g.id}
                                className="relative aspect-[16/9] rounded-lg overflow-hidden border border-white/10 bg-slate-900"
                              >
                                {thumb ? (
                                  <img
                                    src={thumb}
                                    alt={g.name}
                                    className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-500"
                                  />
                                ) : (
                                  <div
                                    className={`w-full h-full bg-gradient-to-br ${getCoverGradient(
                                      g.name
                                    )}`}
                                  />
                                )}
                                <div className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-black/70 text-[9px] font-bold text-slate-200 truncate">
                                  {g.name}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {topNeglectedHint && (
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span className="truncate">
                            Boosted pick:{' '}
                            <strong className="text-fuchsia-200">
                              {topNeglectedHint.game.name}
                            </strong>{' '}
                            ({topNeglectedHint.reason})
                          </span>
                        </div>
                      )}
                    </div>
                  </motion.div>

                  {/* Card 2: GameOS Replay — Weekly / Monthly / Yearly Recap + Share Image */}
                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: 0.06 }}
                    whileHover={{ y: -4 }}
                    onClick={() => onOpenReplay('week')}
                    className="group relative rounded-3xl border border-cyan-500/30 bg-gradient-to-br from-[#0d1c34] via-[#10162b] to-[#0a0f1e] p-5 overflow-hidden cursor-pointer shadow-xl shadow-black/40 hover:border-cyan-400/60 transition-all"
                  >
                    <div className="pointer-events-none absolute -top-16 -right-12 w-52 h-52 rounded-full bg-cyan-500/18 blur-[65px] group-hover:bg-cyan-500/28 transition-colors" />

                    <div className="relative z-10 flex flex-col justify-between h-full gap-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="p-2 rounded-xl bg-cyan-500/20 border border-cyan-400/35 text-cyan-300">
                              <BarChart3 className="w-4 h-4" />
                            </span>
                            <div>
                              <h4 className="text-base font-black text-white leading-tight">
                                GameOS Replay
                              </h4>
                              <p className="text-[11px] font-semibold text-cyan-300/90">
                                Weekly • Monthly • Yearly Recap
                              </p>
                            </div>
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed pt-1">
                            Your top game, hours played, rank progression &amp; achievements — with
                            a ready-to-share HD poster for Discord.
                          </p>
                        </div>

                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenReplay('week');
                          }}
                          className="btn-shine relative shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold bg-gradient-to-r from-indigo-500 via-sky-500 to-cyan-400 text-slate-950 shadow-lg shadow-cyan-700/30 cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>Open Replay</span>
                        </motion.button>
                      </div>

                      {/* Mini Live Weekly Recap Preview */}
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="rounded-xl bg-[#080d1a]/90 border border-white/8 p-2.5">
                          <p className="text-[10px] text-slate-400 font-semibold">This Week</p>
                          <p className="text-sm font-black text-white mt-0.5 font-mono">
                            {weeklyReplay && weeklyReplay.total_seconds > 0
                              ? formatPlaytime(weeklyReplay.total_seconds)
                              : '0m'}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#080d1a]/90 border border-white/8 p-2.5">
                          <p className="text-[10px] text-slate-400 font-semibold">#1 Game</p>
                          <p className="text-sm font-black text-cyan-300 mt-0.5 truncate">
                            {weeklyReplay?.top_game?.game_name ?? '—'}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#080d1a]/90 border border-white/8 p-2.5">
                          <p className="text-[10px] text-slate-400 font-semibold">Badges</p>
                          <p className="text-sm font-black text-amber-300 mt-0.5 font-mono">
                            {progression
                              ? `${progression.stats.unlockedAchievementsCount}/${progression.stats.totalAchievementsCount}`
                              : '0/16'}
                          </p>
                        </div>
                      </div>

                      {/* Quick Period Switcher Buttons */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {(['week', 'month', 'year'] as ReplayPeriod[]).map((p) => (
                            <button
                              key={p}
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenReplay(p);
                              }}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/5 hover:bg-cyan-500/20 border border-white/10 hover:border-cyan-400/45 text-slate-200 transition-colors cursor-pointer"
                            >
                              {p === 'week' ? 'Weekly' : p === 'month' ? 'Monthly' : 'Yearly'}
                            </button>
                          ))}
                        </div>
                        <span className="text-[11px] text-cyan-300/80 font-semibold">
                          HD Share Card Ready →
                        </span>
                      </div>
                    </div>
                  </motion.div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
