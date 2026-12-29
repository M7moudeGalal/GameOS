import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CalendarClock,
  Clock,
  FolderOpen,
  History,
  ImagePlus,
  Pencil,
  Play,
  ShieldCheck,
  Star,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { Game, PlaySessionItem, RunningGameState } from '../types';
import {
  formatClockTime,
  formatLastPlayed,
  formatLiveSession,
  formatPlaytime,
  formatSessionDayLabel,
  getCoverGradient,
  toLocalMediaUrl,
} from '../utils/format';

interface GameDetailPageProps {
  game: Game;
  runningState: RunningGameState | undefined;
  onBack: () => void;
  onPlay: (gameId: number) => void;
  onEditGame: (game: Game) => void;
  onDeleteGame: (game: Game) => Promise<void>;
  onToggleFavorite: (gameId: number) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => void;
}

export function GameDetailPage({
  game,
  runningState,
  onBack,
  onPlay,
  onEditGame,
  onDeleteGame,
  onToggleFavorite,
  onNotify,
}: GameDetailPageProps) {
  const [fetchingArt, setFetchingArt] = useState(false);
  const [artVersion, setArtVersion] = useState(0);
  const [confirmDeleteGame, setConfirmDeleteGame] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [recentSessions, setRecentSessions] = useState<PlaySessionItem[]>([]);

  useEffect(() => {
    setImgError(false);
    let active = true;
    window.api.activity
      .getDashboard('all')
      .then((dash) => {
        if (!active) return;
        setRecentSessions(dash.recent_sessions.filter((s) => s.game_id === game.id).slice(0, 12));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [game.id, game.cover_path, game.playtime_seconds]);

  // Tick every second only when the game process is actively running
  useEffect(() => {
    if (!runningState || runningState.phase !== 'running' || runningState.startedAt === null) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [runningState?.phase, runningState?.startedAt]);

  const handleFetchArtwork = async () => {
    setFetchingArt(true);
    try {
      const updated = await window.api.games.fetchCover(game.id, true);
      if (updated?.cover_path) {
        setImgError(false);
        setArtVersion((v) => v + 1);
        onNotify('success', 'Artwork Updated', `Downloaded HD cover for "${game.name}".`);
      } else {
        onNotify('warning', 'Artwork Not Found', 'You can pick a custom image via Edit.');
      }
    } catch {
      onNotify('error', 'Failed to Fetch Artwork', 'Check your internet connection and try again.');
    } finally {
      setFetchingArt(false);
    }
  };

  const handleOpenFolder = async (targetPath: string, label: string) => {
    if (!targetPath) {
      onNotify('warning', `${label} Not Set`, 'Edit game settings to configure this path first.');
      return;
    }
    const res = await window.api.shell.openPath(targetPath);
    if (!res.success) {
      onNotify('error', `Could Not Open ${label}`, res.error);
    }
  };

  const rawCoverUrl = !imgError ? toLocalMediaUrl(game.cover_path) : null;
  const coverUrl = rawCoverUrl ? `${rawCoverUrl}&v=${artVersion}` : null;
  const gradient = getCoverGradient(game.name);
  const isRunning = Boolean(runningState);

  return (
    <div className="h-full overflow-y-auto bg-[#070a10]">
      {/* Cinematic Hero Banner */}
      <div className="relative min-h-[300px] border-b border-slate-800/80 overflow-hidden">
        {coverUrl ? (
          <>
            <motion.img
              key={coverUrl}
              initial={{ opacity: 0, scale: 1.12 }}
              animate={{ opacity: 0.45, scale: 1.05 }}
              transition={{ duration: 0.7, ease: 'easeOut' }}
              src={coverUrl}
              alt={game.name}
              onError={() => setImgError(true)}
              className="absolute inset-0 w-full h-full object-cover blur-[6px]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#070a10] via-[#070a10]/65 to-black/35" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#070a10]/85 via-transparent to-[#070a10]/55" />
          </>
        ) : (
          <div className={`absolute inset-0 bg-gradient-to-br ${gradient} opacity-50`}>
            <div className="absolute inset-0 bg-gradient-to-t from-[#070a10] via-[#070a10]/60 to-transparent" />
          </div>
        )}

        <div className="relative z-10 px-8 pt-6 pb-8 max-w-6xl mx-auto">
          {/* Top Navigation Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
            <motion.button
              whileHover={{ x: -3 }}
              whileTap={{ scale: 0.96 }}
              onClick={onBack}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/10 text-sm text-slate-200 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Library</span>
            </motion.button>

            <div className="flex items-center gap-2">
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                onClick={handleFetchArtwork}
                disabled={fetchingArt}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/10 text-xs font-medium text-cyan-200 transition-colors cursor-pointer disabled:opacity-50"
                title="Auto-download HD game artwork"
              >
                <ImagePlus className={`w-3.5 h-3.5 ${fetchingArt ? 'animate-spin' : ''}`} />
                <span>{fetchingArt ? 'Fetching...' : 'Fetch Art'}</span>
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => onToggleFavorite(game.id)}
                className={`p-2 rounded-xl border backdrop-blur-md transition-colors cursor-pointer ${
                  game.is_favorite
                    ? 'bg-amber-500/20 border-amber-400/40 text-amber-400'
                    : 'bg-black/45 border-white/10 text-slate-300 hover:text-amber-300'
                }`}
                title={game.is_favorite ? 'Remove from favorites' : 'Pin to favorites'}
              >
                <Star className={`w-4 h-4 ${game.is_favorite ? 'fill-amber-400' : ''}`} />
              </motion.button>

              <button
                onClick={() => onEditGame(game)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/10 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>

              <button
                onClick={() => setConfirmDeleteGame(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 backdrop-blur-md border border-rose-500/30 text-xs font-medium text-rose-300 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>

          {/* Main Hero Info */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="flex items-end gap-5 min-w-0">
              {/* Animated Cover Thumbnail */}
              <motion.div
                initial={{ opacity: 0, y: 16, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                whileHover={{ scale: 1.04, rotate: -1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                className="hidden sm:block w-44 aspect-[16/10] rounded-2xl overflow-hidden border border-white/20 shadow-2xl shadow-black/70 shrink-0 bg-slate-900"
              >
                {coverUrl ? (
                  <img src={coverUrl} alt={game.name} className="w-full h-full object-cover" />
                ) : (
                  <div
                    className={`w-full h-full bg-gradient-to-br ${gradient} flex items-center justify-center`}
                  >
                    <span className="text-3xl font-black text-white/40">
                      {game.name.slice(0, 2).toUpperCase()}
                    </span>
                  </div>
                )}
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.35, delay: 0.05 }}
                className="min-w-0"
              >
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white truncate drop-shadow">
                    {game.name}
                  </h1>
                  {game.has_anticheat && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 border border-emerald-400/35 text-emerald-300">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Protected
                    </span>
                  )}
                </div>

                {/* Stats Strip */}
                <div className="flex flex-wrap items-center gap-4 mt-4 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/35 border border-white/5">
                    <Clock className="w-4 h-4 text-indigo-400" />
                    <span className="text-slate-400">Playtime:</span>
                    <strong className="text-white">{formatPlaytime(game.playtime_seconds)}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/35 border border-white/5">
                    <CalendarClock className="w-4 h-4 text-cyan-400" />
                    <span className="text-slate-400">Last Played:</span>
                    <strong className="text-white">{formatLastPlayed(game.last_played_at)}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/35 border border-white/5">
                    <History className="w-4 h-4 text-emerald-400" />
                    <span className="text-slate-400">Sessions:</span>
                    <strong className="text-white">{recentSessions.length}</strong>
                  </span>
                </div>
              </motion.div>
            </div>

            {/* Play Action Button */}
            <div className="flex items-center gap-3 shrink-0">
              <motion.button
                whileHover={!isRunning ? { scale: 1.04 } : undefined}
                whileTap={!isRunning ? { scale: 0.96 } : undefined}
                onClick={() => !isRunning && onPlay(game.id)}
                disabled={isRunning}
                className={`btn-shine relative inline-flex items-center gap-2.5 px-8 py-4 rounded-2xl text-base font-extrabold shadow-2xl transition-all cursor-pointer ${
                  isRunning
                    ? runningState?.phase === 'launching'
                      ? 'bg-amber-500/20 border border-amber-400/40 text-amber-300 cursor-default shadow-amber-900/30'
                      : 'bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 cursor-default shadow-emerald-900/40'
                    : 'bg-gradient-to-r from-indigo-500 via-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-white shadow-indigo-600/35'
                }`}
              >
                {isRunning ? (
                  runningState?.phase === 'launching' || runningState?.startedAt === null ? (
                    <>
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
                      <span>Launching...</span>
                    </>
                  ) : (
                    <>
                      <span className="flex items-end gap-[2.5px] h-4 mr-0.5">
                        <span className="w-[3px] h-full bg-emerald-400 rounded-full eq-bar-1 origin-bottom" />
                        <span className="w-[3px] h-full bg-emerald-400 rounded-full eq-bar-2 origin-bottom" />
                        <span className="w-[3px] h-full bg-emerald-400 rounded-full eq-bar-3 origin-bottom" />
                      </span>
                      <span>Running • {formatLiveSession(runningState!.startedAt, now)}</span>
                    </>
                  )
                ) : (
                  <>
                    <Play className="w-5 h-5 fill-current" />
                    <span>Play Game</span>
                  </>
                )}
              </motion.button>
            </div>
          </div>
        </div>
      </div>

      {/* Body Content */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.08 }}
        className="px-8 py-7 max-w-6xl mx-auto space-y-6"
      >
        {/* Quick Folder & Launch Info Bar */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <motion.button
            whileHover={{ y: -2 }}
            onClick={() => handleOpenFolder(game.exe_path, 'Game Folder')}
            className="flex items-center gap-3 p-4 rounded-2xl border border-slate-800/80 bg-[#111622] hover:border-indigo-500/40 hover:bg-[#151c2c] transition-colors text-left cursor-pointer"
          >
            <div className="p-2.5 rounded-xl bg-indigo-500/15 text-indigo-400">
              <FolderOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-200">Open Game Folder</p>
              <p className="text-[11px] text-slate-500 truncate">Browse local installation files</p>
            </div>
          </motion.button>

          <div className="flex items-center gap-3 p-4 rounded-2xl border border-slate-800/80 bg-[#111622]">
            <div className="p-2.5 rounded-xl bg-slate-800 text-slate-400">
              <Terminal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-200">
                {game.launch_uri ? 'Launch Mode' : 'Launch Arguments'}
              </p>
              <p className="text-[11px] font-mono text-slate-400 truncate">
                {game.launch_uri || game.launch_args || 'Direct executable'}
              </p>
            </div>
          </div>
        </div>

        {/* Recent Play Sessions for this Game */}
        <section className="rounded-2xl border border-slate-800/80 bg-[#111622]/90 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <History className="w-4 h-4 text-cyan-400" />
              <div>
                <h2 className="text-sm font-bold text-white">Recent Play Sessions</h2>
                <p className="text-[11px] text-slate-500">
                  Tracked automatically whether launched from GameOS or externally
                </p>
              </div>
            </div>
            <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-indigo-300">
              Total: {formatPlaytime(game.playtime_seconds)}
            </span>
          </div>

          {recentSessions.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No play sessions recorded for {game.name} yet. Launch it to start tracking!
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {recentSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-800/25 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-200">
                      {formatSessionDayLabel(sess.ended_at)}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {formatClockTime(sess.started_at)} → {formatClockTime(sess.ended_at)}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-400/25 text-xs font-bold font-mono text-indigo-200 shrink-0">
                    {formatPlaytime(sess.duration_seconds)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </motion.div>

      <ConfirmDialog
        open={confirmDeleteGame}
        title={`Delete "${game.name}"?`}
        message="This removes the game from your GameOS library. Your original game files on disk will not be touched."
        confirmLabel="Delete Game"
        danger
        onCancel={() => setConfirmDeleteGame(false)}
        onConfirm={async () => {
          setConfirmDeleteGame(false);
          await onDeleteGame(game);
        }}
      />
    </div>
  );
}
