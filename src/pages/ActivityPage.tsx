import { motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  CalendarDays,
  Clock,
  Crown,
  Flame,
  Gamepad2,
  History,
  Radar,
  Timer,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ActivityDashboardData, ActivityRange } from '../types';
import {
  formatClockTime,
  formatPlaytime,
  formatSessionDayLabel,
  getCoverGradient,
  toLocalMediaUrl,
} from '../utils/format';

interface ActivityPageProps {
  refreshToken: number;
  autoTrackEnabled?: boolean;
  onSelectGame: (gameId: number) => void;
  onOpenSettings?: () => void;
}

const RANGE_OPTIONS: Array<{ id: ActivityRange; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 Days' },
  { id: 'all', label: 'All Time' },
];

export function ActivityPage({
  refreshToken,
  autoTrackEnabled = true,
  onSelectGame,
  onOpenSettings,
}: ActivityPageProps) {
  const [range, setRange] = useState<ActivityRange>('today');
  const [data, setData] = useState<ActivityDashboardData | null>(null);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    window.api.activity
      .getDashboard(range)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [range, refreshToken]);

  const maxDaySeconds = Math.max(
    60,
    ...(data?.last_7_days.map((d) => d.total_seconds) ?? [60])
  );
  const topGameSeconds = Math.max(
    1,
    data?.games_breakdown[0]?.total_seconds ?? 1
  );

  const rangeLabel =
    range === 'today' ? 'Today' : range === '7d' ? 'Last 7 Days' : 'All Time';

  return (
    <div className="h-full flex flex-col overflow-hidden relative bg-[#070a10]">
      {/* Ambient Aurora */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="animate-aurora absolute -top-24 -left-16 w-[480px] h-[480px] rounded-full bg-indigo-600/14 blur-[130px]" />
        <div className="animate-aurora-slow absolute bottom-0 right-0 w-[440px] h-[440px] rounded-full bg-cyan-500/12 blur-[130px]" />
      </div>

      {/* Header */}
      <header className="relative z-10 px-8 py-5 border-b border-slate-800/70 bg-[#0b0f18]/75 backdrop-blur-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-500/20 to-cyan-500/20 border border-indigo-400/30 text-cyan-300">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              Playtime &amp; Session Record
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Track how long you played each game, daily session counts, and your top played titles.
            </p>
          </div>
        </div>

        {/* Auto-Track Status + Range Switcher */}
        <div className="flex flex-wrap items-center gap-3">
          {onOpenSettings && (
            <button
              onClick={onOpenSettings}
              title="Configure External Game Auto-Tracking & System Tray Watcher"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                autoTrackEnabled
                  ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20'
                  : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Radar className="w-3.5 h-3.5" />
              <span>{autoTrackEnabled ? 'Auto-Track ON' : 'Auto-Track OFF'}</span>
            </button>
          )}

          <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#0e1422] border border-slate-800/90">
          {RANGE_OPTIONS.map((opt) => {
            const active = range === opt.id;
            return (
              <button
                key={opt.id}
                onClick={() => setRange(opt.id)}
                className={`relative px-4 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="activity-range-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600/85 to-cyan-600/80 shadow-md"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            );
          })}
          </div>
        </div>
      </header>

      {/* Main Scrollable Dashboard */}
      <div className="relative z-10 flex-1 overflow-y-auto px-8 py-7 max-w-6xl w-full mx-auto space-y-6">
        {/* KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.02 }}
            className="rounded-2xl border border-slate-800/80 bg-[#111622]/90 p-5 shadow-lg"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Playtime ({rangeLabel})</span>
              <Clock className="w-4 h-4 text-indigo-400" />
            </div>
            <p className="text-2xl font-black text-white mt-2">
              {data && data.total_seconds > 0 ? formatPlaytime(data.total_seconds) : '0m'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {data?.games_breakdown.length ?? 0}{' '}
              {(data?.games_breakdown.length ?? 0) === 1 ? 'game' : 'games'} played
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.06 }}
            className="rounded-2xl border border-slate-800/80 bg-[#111622]/90 p-5 shadow-lg"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Sessions ({rangeLabel})</span>
              <Flame className="w-4 h-4 text-cyan-400" />
            </div>
            <p className="text-2xl font-black text-white mt-2">{data?.total_sessions ?? 0}</p>
            <p className="text-[11px] text-slate-500 mt-1">
              Recorded launches &amp; sessions
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            onClick={() =>
              data?.most_played_game && onSelectGame(data.most_played_game.game_id)
            }
            className={`rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 via-[#111622] to-[#111622] p-5 shadow-lg ${
              data?.most_played_game ? 'cursor-pointer hover:border-amber-400/50 transition-colors' : ''
            }`}
          >
            <div className="flex items-center justify-between text-xs text-amber-300/90">
              <span>Most Played</span>
              <Crown className="w-4 h-4 text-amber-400" />
            </div>
            {data?.most_played_game ? (
              <>
                <p className="text-lg font-extrabold text-white mt-2 truncate">
                  {data.most_played_game.game_name}
                </p>
                <p className="text-[11px] text-amber-200/80 mt-1">
                  {formatPlaytime(data.most_played_game.total_seconds)} •{' '}
                  {data.most_played_game.session_count}{' '}
                  {data.most_played_game.session_count === 1 ? 'session' : 'sessions'}
                </p>
              </>
            ) : (
              <>
                <p className="text-lg font-bold text-slate-500 mt-2">No sessions yet</p>
                <p className="text-[11px] text-slate-500 mt-1">Launch a game to start tracking</p>
              </>
            )}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.14 }}
            className="rounded-2xl border border-slate-800/80 bg-[#111622]/90 p-5 shadow-lg"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Average Session</span>
              <Timer className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-2xl font-black text-white mt-2">
              {data && data.average_session_seconds > 0
                ? formatPlaytime(data.average_session_seconds)
                : '0m'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">Per session in {rangeLabel.toLowerCase()}</p>
          </motion.div>
        </div>

        {/* 7-Day Daily Bar Chart + Games Breakdown Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Last 7 Days Chart */}
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.16 }}
            className="lg:col-span-2 rounded-2xl border border-slate-800/80 bg-[#111622]/90 p-5 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-cyan-400" />
                  <span>Last 7 Days</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">Daily total gaming time</p>
              </div>
              {hoveredDay && data && (
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-800 text-cyan-300">
                  {(() => {
                    const pt = data.last_7_days.find((d) => d.dateKey === hoveredDay);
                    if (!pt) return '';
                    return `${pt.label}: ${
                      pt.total_seconds > 0 ? formatPlaytime(pt.total_seconds) : '0m'
                    } (${pt.session_count}s)`;
                  })()}
                </span>
              )}
            </div>

            <div className="h-44 flex items-end justify-between gap-2.5 pt-6">
              {(data?.last_7_days ?? []).map((day, i) => {
                const pct =
                  day.total_seconds > 0
                    ? Math.max(10, Math.round((day.total_seconds / maxDaySeconds) * 100))
                    : 4;
                const isToday = day.label === 'Today';
                return (
                  <div
                    key={day.dateKey}
                    onMouseEnter={() => setHoveredDay(day.dateKey)}
                    onMouseLeave={() => setHoveredDay(null)}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-2 group cursor-default"
                  >
                    <span className="text-[10px] font-mono text-slate-400 opacity-80 group-hover:text-white transition-colors">
                      {day.total_seconds > 0 ? formatPlaytime(day.total_seconds) : ''}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${pct}%` }}
                        transition={{ duration: 0.45, delay: i * 0.04, ease: [0.22, 1, 0.36, 1] }}
                        className={`w-full rounded-t-xl transition-all ${
                          day.total_seconds === 0
                            ? 'bg-slate-800/70'
                            : isToday
                            ? 'bg-gradient-to-t from-indigo-500 via-cyan-400 to-cyan-300 shadow-lg shadow-cyan-500/25'
                            : 'bg-gradient-to-t from-indigo-600/80 to-indigo-400/80 group-hover:from-indigo-500 group-hover:to-cyan-400'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[11px] font-semibold ${
                        isToday ? 'text-cyan-300' : 'text-slate-500'
                      }`}
                    >
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </motion.section>

          {/* Per-Game Breakdown (Ranked by Most Played) */}
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="lg:col-span-3 rounded-2xl border border-slate-800/80 bg-[#111622]/90 p-5 flex flex-col"
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-indigo-400" />
                  <span>Games Breakdown ({rangeLabel})</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Ranked by total time played &amp; session count
                </p>
              </div>
            </div>

            {!data || data.games_breakdown.length === 0 ? (
              <div className="flex-1 min-h-[160px] flex flex-col items-center justify-center text-center">
                <Gamepad2 className="w-8 h-8 text-slate-600 mb-2" />
                <p className="text-sm font-semibold text-slate-300">
                  No play activity for {rangeLabel.toLowerCase()}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Launch any game and your session duration will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {data.games_breakdown.map((item, idx) => {
                  const barPct = Math.max(
                    6,
                    Math.round((item.total_seconds / topGameSeconds) * 100)
                  );
                  const sharePct =
                    data.total_seconds > 0
                      ? Math.round((item.total_seconds / data.total_seconds) * 100)
                      : 0;
                  const thumb = toLocalMediaUrl(item.cover_path);
                  const grad = getCoverGradient(item.game_name);

                  return (
                    <div
                      key={item.game_id}
                      onClick={() => onSelectGame(item.game_id)}
                      className="group rounded-xl border border-slate-800/70 bg-[#0c101a] hover:border-indigo-500/40 p-3 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`text-xs font-black w-5 text-center shrink-0 ${
                              idx === 0
                                ? 'text-amber-400'
                                : idx === 1
                                ? 'text-slate-300'
                                : 'text-slate-500'
                            }`}
                          >
                            #{idx + 1}
                          </span>
                          <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 border border-white/10 bg-slate-900">
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={item.game_name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div
                                className={`w-full h-full bg-gradient-to-br ${grad} flex items-center justify-center text-[10px] font-bold text-white/60`}
                              >
                                {item.game_name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-100 group-hover:text-white truncate">
                              {item.game_name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {item.session_count}{' '}
                              {item.session_count === 1 ? 'session' : 'sessions'} • {sharePct}% of{' '}
                              {rangeLabel.toLowerCase()}
                            </p>
                          </div>
                        </div>

                        <span className="text-sm font-extrabold text-cyan-300 shrink-0 font-mono">
                          {formatPlaytime(item.total_seconds)}
                        </span>
                      </div>

                      <div className="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${barPct}%` }}
                          transition={{ duration: 0.5, delay: idx * 0.05 }}
                          className={`h-full rounded-full ${
                            idx === 0
                              ? 'bg-gradient-to-r from-amber-400 via-indigo-500 to-cyan-400'
                              : 'bg-gradient-to-r from-indigo-500 to-cyan-400'
                          }`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.section>
        </div>

        {/* Detailed Session Timetable / Log */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.24 }}
          className="rounded-2xl border border-slate-800/80 bg-[#111622]/90 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-400" />
                <span>Session Log ({rangeLabel})</span>
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Every individual play session with start time, end time, and exact duration
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300">
              {data?.recent_sessions.length ?? 0} entries
            </span>
          </div>

          {!data || data.recent_sessions.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No sessions recorded in this period yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {data.recent_sessions.map((sess) => {
                const thumb = toLocalMediaUrl(sess.cover_path);
                const grad = getCoverGradient(sess.game_name);
                return (
                  <div
                    key={sess.id}
                    onClick={() => onSelectGame(sess.game_id)}
                    className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-800/35 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg overflow-hidden shrink-0 border border-white/10 bg-slate-900">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={sess.game_name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div
                            className={`w-full h-full bg-gradient-to-br ${grad} flex items-center justify-center text-[9px] font-bold text-white/60`}
                          >
                            {sess.game_name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-100 truncate">
                          {sess.game_name}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {formatSessionDayLabel(sess.ended_at)} • {formatClockTime(sess.started_at)}{' '}
                          → {formatClockTime(sess.ended_at)}
                        </p>
                      </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-400/25 text-xs font-bold font-mono text-indigo-200 shrink-0">
                      {formatPlaytime(sess.duration_seconds)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </motion.section>
      </div>
    </div>
  );
}
