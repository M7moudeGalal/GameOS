import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Copy,
  Crown,
  Download,
  Flame,
  Gamepad2,
  Moon,
  Share2,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ProgressionData, ReplayData, ReplayPeriod } from '../types';
import { formatPlaytime, getCoverGradient, toLocalMediaUrl } from '../utils/format';
import { renderReplayShareCardPng } from '../utils/replayCardExporter';

interface ReplayPageProps {
  initialPeriod?: ReplayPeriod;
  progression: ProgressionData | null;
  refreshToken: number;
  onBack: () => void;
  onSelectGame: (gameId: number) => void;
  onOpenRanks: () => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => void;
}

const PERIOD_OPTIONS: Array<{ id: ReplayPeriod; label: string }> = [
  { id: 'week', label: 'Weekly' },
  { id: 'month', label: 'Monthly' },
  { id: 'year', label: 'Yearly' },
];

export function ReplayPage({
  initialPeriod = 'week',
  progression,
  refreshToken,
  onBack,
  onSelectGame,
  onOpenRanks,
  onNotify,
}: ReplayPageProps) {
  const [period, setPeriod] = useState<ReplayPeriod>(initialPeriod);
  const [replay, setReplay] = useState<ReplayData | null>(null);
  const [previewPng, setPreviewPng] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setPeriod(initialPeriod);
  }, [initialPeriod]);

  useEffect(() => {
    let active = true;
    window.api.replay
      .get(period)
      .then(async (data) => {
        if (!active) return;
        setReplay(data);
        try {
          const png = await renderReplayShareCardPng(data, progression);
          if (active) setPreviewPng(png);
        } catch {
          if (active) setPreviewPng(null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [period, progression, refreshToken]);

  const handleSavePng = async () => {
    if (!replay) return;
    setExporting(true);
    try {
      const png = previewPng ?? (await renderReplayShareCardPng(replay, progression));
      const filename = `GameOS-${replay.period}-replay-${new Date().toISOString().slice(0, 10)}.png`;
      const res = await window.api.replay.saveImage(png, filename);
      if (res.success && res.filePath) {
        onNotify('success', 'Replay Card Saved!', `Saved shareable PNG to ${res.filePath}`);
      } else if (!res.canceled) {
        onNotify('error', 'Save Failed', res.error || 'Could not save image.');
      }
    } finally {
      setExporting(false);
    }
  };

  const handleCopyPng = async () => {
    if (!replay) return;
    setExporting(true);
    try {
      const png = previewPng ?? (await renderReplayShareCardPng(replay, progression));
      const res = await window.api.replay.copyImage(png);
      if (res.success) {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2400);
        onNotify(
          'success',
          'Copied Replay Image!',
          'Press Ctrl+V in Discord or any chat to share your GameOS Replay.'
        );
      } else {
        onNotify('error', 'Copy Failed', res.error || 'Could not copy image to clipboard.');
      }
    } finally {
      setExporting(false);
    }
  };

  const maxBucketSeconds = Math.max(60, ...(replay?.chart.map((b) => b.total_seconds) ?? [60]));
  const topCoverUrl = replay?.top_game ? toLocalMediaUrl(replay.top_game.cover_path) : null;

  return (
    <div className="h-full flex flex-col overflow-hidden relative bg-[#070a10]">
      {/* Ambient Recap Aurora */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="animate-aurora absolute -top-28 -left-20 w-[520px] h-[520px] rounded-full bg-indigo-600/18 blur-[140px]" />
        <div className="animate-aurora-slow absolute bottom-0 right-0 w-[480px] h-[480px] rounded-full bg-cyan-500/15 blur-[140px]" />
      </div>

      {/* Header */}
      <header className="relative z-10 px-8 py-4 border-b border-slate-800/70 bg-[#0b0f18]/80 backdrop-blur-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-slate-900/90 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-colors cursor-pointer"
            title="Back to Home"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-500/25 via-violet-500/20 to-cyan-500/25 border border-indigo-400/35 text-cyan-300">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-black tracking-tight text-white">
              GameOS Replay {replay ? `• ${replay.title}` : ''}
            </h1>
            <p className="text-xs text-slate-400">
              {replay?.date_range_label ?? 'Weekly, Monthly & Yearly gaming recap ready to share'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Period Switcher */}
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#0e1422] border border-slate-800/90">
            {PERIOD_OPTIONS.map((opt) => {
              const active = period === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => setPeriod(opt.id)}
                  className={`relative px-4 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="replay-period-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-500 shadow-md"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            disabled={exporting || !replay}
            onClick={handleCopyPng}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#5865F2]/25 hover:bg-[#5865F2]/35 border border-[#5865F2]/50 text-indigo-100 transition-all cursor-pointer disabled:opacity-50"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied!' : 'Copy for Discord'}</span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            disabled={exporting || !replay}
            onClick={handleSavePng}
            className="btn-shine relative inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-lg shadow-indigo-600/30 transition-all cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save PNG</span>
          </motion.button>
        </div>
      </header>

      {/* Main Scrollable Recap Dashboard */}
      <div className="relative z-10 flex-1 overflow-y-auto px-8 py-6 max-w-7xl w-full mx-auto space-y-6">
        {/* Top Row: #1 Game Spotlight + 4 KPI Stat Tiles */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* #1 Most Played Spotlight */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={() => replay?.top_game && onSelectGame(replay.top_game.game_id)}
            className={`lg:col-span-6 relative rounded-3xl overflow-hidden border border-indigo-400/35 bg-[#101627] min-h-[240px] flex items-end shadow-2xl ${
              replay?.top_game ? 'cursor-pointer group' : ''
            }`}
          >
            {topCoverUrl ? (
              <img
                src={topCoverUrl}
                alt={replay?.top_game?.game_name}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
            ) : replay?.top_game ? (
              <div
                className={`absolute inset-0 bg-gradient-to-br ${getCoverGradient(
                  replay.top_game.game_name
                )}`}
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/60 via-slate-900 to-cyan-950/40" />
            )}

            <div className="absolute inset-0 bg-gradient-to-t from-[#070a14] via-[#070a14]/65 to-black/25" />

            <div className="relative z-10 p-6 w-full space-y-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/25 border border-amber-400/50 text-amber-200 backdrop-blur-md">
                <Crown className="w-3 h-3 text-amber-300" />
                <span>#1 Game of Your {period === 'week' ? 'Week' : period === 'month' ? 'Month' : 'Year'}</span>
              </span>

              {replay?.top_game ? (
                <>
                  <h2 className="text-3xl font-black text-white tracking-tight drop-shadow">
                    {replay.top_game.game_name}
                  </h2>
                  <p className="text-sm font-bold text-cyan-300 font-mono">
                    {formatPlaytime(replay.top_game.total_seconds)} •{' '}
                    {replay.top_game.session_count}{' '}
                    {replay.top_game.session_count === 1 ? 'session' : 'sessions'} •{' '}
                    {replay.top_game.share_pct}% of total time
                  </p>
                </>
              ) : (
                <>
                  <h2 className="text-2xl font-black text-slate-300">No sessions recorded yet</h2>
                  <p className="text-xs text-slate-400">
                    Launch any game and your Replay will automatically come alive!
                  </p>
                </>
              )}
            </div>
          </motion.div>

          {/* 4 Big Replay KPIs */}
          <div className="lg:col-span-6 grid grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-800/80 bg-[#101627]/95 p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Total Playtime</span>
                <Clock className="w-4 h-4 text-indigo-400" />
              </div>
              <p className="text-3xl font-black text-white mt-2">
                {replay && replay.total_seconds > 0 ? formatPlaytime(replay.total_seconds) : '0m'}
              </p>
              <div className="mt-2 text-[11px] flex items-center gap-1">
                {replay?.delta_pct !== null && replay?.delta_pct !== undefined ? (
                  <span
                    className={`inline-flex items-center gap-1 font-bold ${
                      replay.delta_pct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {replay.delta_pct >= 0 ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" />
                    )}
                    {replay.delta_pct >= 0 ? '+' : ''}
                    {replay.delta_pct}% vs prior {period}
                  </span>
                ) : (
                  <span className="text-slate-500">
                    {replay?.distinct_games_played ?? 0} distinct games played
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-[#101627]/95 p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Sessions &amp; Days</span>
                <Calendar className="w-4 h-4 text-cyan-400" />
              </div>
              <p className="text-3xl font-black text-cyan-300 mt-2">
                {replay?.total_sessions ?? 0}
              </p>
              <p className="text-[11px] text-slate-400 mt-2">
                Across <strong className="text-white">{replay?.active_days ?? 0}</strong> active{' '}
                {(replay?.active_days ?? 0) === 1 ? 'day' : 'days'} • Best streak{' '}
                <strong className="text-amber-300">{replay?.best_streak_days ?? 0}d</strong>
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-[#101627]/95 p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Longest Session</span>
                <Flame className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-3xl font-black text-emerald-300 mt-2">
                {replay && replay.longest_session_seconds > 0
                  ? formatPlaytime(replay.longest_session_seconds)
                  : '0m'}
              </p>
              <p className="text-[11px] text-slate-400 mt-2">
                Avg session:{' '}
                <strong className="text-white">
                  {replay && replay.average_session_seconds > 0
                    ? formatPlaytime(replay.average_session_seconds)
                    : '0m'}
                </strong>
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-[#101627]/95 p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Peak Gaming Time</span>
                <Moon className="w-4 h-4 text-purple-400" />
              </div>
              <p className="text-lg font-black text-purple-200 mt-2 leading-snug">
                {replay?.peak_time_label ?? 'No peak yet'}
              </p>
              <p className="text-[11px] text-slate-400 mt-2">
                {progression
                  ? `Identity: ${progression.primaryClassification.name}`
                  : 'Based on session timestamps'}
              </p>
            </div>
          </div>
        </div>

        {/* Middle Row: Period Timeline Chart + Top Games + Ranks Progress */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Activity Timeline Chart */}
          <section className="lg:col-span-5 rounded-2xl border border-slate-800/80 bg-[#101627]/90 p-5 flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-white">
                {period === 'week'
                  ? 'Daily Breakdown (7 Days)'
                  : period === 'month'
                  ? 'Weekly Breakdown (This Month)'
                  : 'Monthly Breakdown (12 Months)'}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                How your gaming hours evolved across this period
              </p>
            </div>

            <div className="h-44 flex items-end justify-between gap-2 pt-6">
              {(replay?.chart ?? []).map((b, i) => {
                const pct =
                  b.total_seconds > 0
                    ? Math.max(10, Math.round((b.total_seconds / maxBucketSeconds) * 100))
                    : 4;
                return (
                  <div
                    key={b.key}
                    title={`${b.label}: ${formatPlaytime(b.total_seconds)} (${b.session_count} sessions)`}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group"
                  >
                    <span className="text-[9px] font-mono text-slate-400 group-hover:text-white transition-colors truncate max-w-full">
                      {b.total_seconds > 0 ? formatPlaytime(b.total_seconds) : ''}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${pct}%` }}
                        transition={{ duration: 0.45, delay: i * 0.03 }}
                        className={`w-full rounded-t-lg ${
                          b.total_seconds > 0
                            ? 'bg-gradient-to-t from-indigo-600 via-violet-500 to-cyan-400 shadow-md shadow-indigo-500/20'
                            : 'bg-slate-800/70'
                        }`}
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-slate-500 truncate max-w-full">
                      {b.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Top Games List */}
          <section className="lg:col-span-4 rounded-2xl border border-slate-800/80 bg-[#101627]/90 p-5 space-y-3.5">
            <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Gamepad2 className="w-4 h-4 text-cyan-400" />
              <span>Top Games Played</span>
            </h2>

            {!replay || replay.top_games.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No played titles in this period yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {replay.top_games.slice(0, 5).map((g, idx) => {
                  const thumb = toLocalMediaUrl(g.cover_path);
                  return (
                    <div
                      key={g.game_id}
                      onClick={() => onSelectGame(g.game_id)}
                      className="flex items-center gap-3 p-2 rounded-xl bg-[#0b101d] border border-slate-800/70 hover:border-indigo-400/45 transition-colors cursor-pointer"
                    >
                      <span
                        className={`text-xs font-black w-5 text-center ${
                          idx === 0 ? 'text-amber-400' : 'text-slate-500'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div className="w-8 h-8 rounded-lg overflow-hidden shrink-0 bg-slate-900">
                        {thumb ? (
                          <img src={thumb} alt={g.game_name} className="w-full h-full object-cover" />
                        ) : (
                          <div className={`w-full h-full bg-gradient-to-br ${getCoverGradient(g.game_name)}`} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-100 truncate">{g.game_name}</p>
                        <p className="text-[10px] text-slate-400">
                          {g.session_count}s • {g.share_pct}%
                        </p>
                      </div>
                      <span className="text-xs font-mono font-bold text-cyan-300 shrink-0">
                        {formatPlaytime(g.total_seconds)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Progression Snapshot */}
          <section
            onClick={onOpenRanks}
            className="lg:col-span-3 rounded-2xl border border-amber-500/25 bg-gradient-to-b from-[#13192e] to-[#0c1120] p-5 flex flex-col justify-between gap-4 cursor-pointer hover:border-amber-400/50 transition-colors"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>Your Progress</span>
              </h2>
              {progression && (
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-400/35">
                  Lv.{progression.stats.gamerLevel}
                </span>
              )}
            </div>

            {progression && (
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-black/30 border border-white/5">
                  <img
                    src={progression.playtimeRank.current.icon}
                    alt={progression.playtimeRank.current.name}
                    className="w-10 h-10 object-contain shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] text-slate-400 uppercase font-bold">Playtime Rank</p>
                    <p
                      className="text-sm font-black truncate"
                      style={{ color: progression.playtimeRank.current.accent }}
                    >
                      {progression.playtimeRank.current.name}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-black/30 border border-white/5">
                  <img
                    src={progression.collectorRank.current.icon}
                    alt={progression.collectorRank.current.name}
                    className="w-10 h-10 object-contain shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] text-slate-400 uppercase font-bold">Collector Rank</p>
                    <p
                      className="text-sm font-black truncate"
                      style={{ color: progression.collectorRank.current.accent }}
                    >
                      {progression.collectorRank.current.name}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-1 border-t border-white/10">
                  <span className="text-slate-400">Achievements</span>
                  <span className="font-mono font-extrabold text-amber-300">
                    {progression.stats.unlockedAchievementsCount} /{' '}
                    {progression.stats.totalAchievementsCount}
                  </span>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Ready-to-Share Poster Card Preview */}
        <section className="rounded-3xl border border-indigo-400/30 bg-[#0e1425]/95 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-300">
                <Share2 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  Shareable Replay Poster (1200 × 675 HD)
                </h2>
                <p className="text-[11px] text-slate-400">
                  Ready to paste directly into Discord or save to your Desktop
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                disabled={exporting || !previewPng}
                onClick={handleCopyPng}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 transition-colors cursor-pointer disabled:opacity-50"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied to Clipboard!' : 'Copy Image'}</span>
              </button>
              <button
                disabled={exporting || !previewPng}
                onClick={handleSavePng}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save PNG File</span>
              </button>
            </div>
          </div>

          {previewPng ? (
            <div className="rounded-2xl overflow-hidden border border-white/10 shadow-2xl bg-[#070a14]">
              <img
                src={previewPng}
                alt="GameOS Replay Share Card Preview"
                className="w-full h-auto block"
              />
            </div>
          ) : (
            <div className="h-56 rounded-2xl border border-slate-800 bg-[#070a14] flex items-center justify-center text-xs text-slate-500">
              Generating your HD Replay poster...
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
