import type {
  ActivityDashboardData,
  ActivityRange,
  DailyActivityPoint,
  GameActivitySummary,
  PlaySessionItem,
  ReplayChartBucket,
  ReplayData,
  ReplayGameEntry,
  ReplayPeriod,
} from '../types';
import type { LocalDatabase } from './database';

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getStartOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

interface RawSessionRow {
  id: number;
  game_id: number;
  game_name: string;
  cover_path: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
}

export class SessionsRepo {
  constructor(private readonly db: LocalDatabase) {}

  recordSession(
    gameId: number,
    startedAtIso: string,
    endedAtIso: string,
    durationSeconds: number
  ): number {
    const safeDuration = Math.max(1, Math.round(durationSeconds));
    const { lastInsertRowid } = this.db.run(
      `INSERT INTO play_sessions (game_id, started_at, ended_at, duration_seconds)
       VALUES (?, ?, ?, ?)`,
      [gameId, startedAtIso, endedAtIso, safeDuration]
    );
    return lastInsertRowid;
  }

  getDashboard(range: ActivityRange = 'today', nowDate: Date = new Date()): ActivityDashboardData {
    const allRows = this.db.queryAll<RawSessionRow>(
      `SELECT
         s.id,
         s.game_id,
         g.name AS game_name,
         COALESCE(g.cover_path, '') AS cover_path,
         s.started_at,
         s.ended_at,
         s.duration_seconds
       FROM play_sessions s
       INNER JOIN games g ON g.id = s.game_id
       ORDER BY s.ended_at DESC, s.id DESC`
    );

    const sessions: PlaySessionItem[] = allRows.map((r) => ({
      id: Number(r.id),
      game_id: Number(r.game_id),
      game_name: String(r.game_name),
      cover_path: String(r.cover_path ?? ''),
      started_at: String(r.started_at),
      ended_at: String(r.ended_at),
      duration_seconds: Number(r.duration_seconds ?? 0),
    }));

    const todayStart = getStartOfLocalDay(nowDate);
    const todayKey = toLocalDateKey(nowDate);
    const sevenDaysStart = new Date(todayStart);
    sevenDaysStart.setDate(sevenDaysStart.getDate() - 6);

    // Filter sessions by requested range (using local calendar boundaries so "Today" matches the user's clock!)
    const filtered = sessions.filter((s) => {
      if (range === 'all') return true;
      const dt = new Date(s.ended_at);
      if (Number.isNaN(dt.getTime())) return false;
      if (range === 'today') {
        return toLocalDateKey(dt) === todayKey;
      }
      return dt.getTime() >= sevenDaysStart.getTime();
    });

    // Aggregate per-game breakdown for the selected range
    const perGameMap = new Map<number, GameActivitySummary>();
    let totalSeconds = 0;

    for (const s of filtered) {
      totalSeconds += s.duration_seconds;
      const existing = perGameMap.get(s.game_id);
      if (existing) {
        existing.total_seconds += s.duration_seconds;
        existing.session_count += 1;
        if (!existing.last_played_at || s.ended_at > existing.last_played_at) {
          existing.last_played_at = s.ended_at;
        }
      } else {
        perGameMap.set(s.game_id, {
          game_id: s.game_id,
          game_name: s.game_name,
          cover_path: s.cover_path,
          total_seconds: s.duration_seconds,
          session_count: 1,
          last_played_at: s.ended_at,
        });
      }
    }

    const gamesBreakdown = Array.from(perGameMap.values()).sort(
      (a, b) => b.total_seconds - a.total_seconds || b.session_count - a.session_count
    );

    // Build 7-day rolling chart buckets (oldest -> today)
    const dayBuckets = new Map<string, DailyActivityPoint>();
    const weekdayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
    for (let i = 6; i >= 0; i--) {
      const d = new Date(todayStart);
      d.setDate(d.getDate() - i);
      const key = toLocalDateKey(d);
      dayBuckets.set(key, {
        dateKey: key,
        label: i === 0 ? 'Today' : weekdayFmt.format(d),
        total_seconds: 0,
        session_count: 0,
      });
    }

    for (const s of sessions) {
      const dt = new Date(s.ended_at);
      if (Number.isNaN(dt.getTime())) continue;
      const key = toLocalDateKey(dt);
      const bucket = dayBuckets.get(key);
      if (bucket) {
        bucket.total_seconds += s.duration_seconds;
        bucket.session_count += 1;
      }
    }

    const totalSessions = filtered.length;
    const averageSessionSeconds =
      totalSessions > 0 ? Math.round(totalSeconds / totalSessions) : 0;

    return {
      range,
      total_seconds: totalSeconds,
      total_sessions: totalSessions,
      average_session_seconds: averageSessionSeconds,
      most_played_game: gamesBreakdown[0] ?? null,
      games_breakdown: gamesBreakdown,
      recent_sessions: filtered.slice(0, 60),
      last_7_days: Array.from(dayBuckets.values()),
    };
  }

  getReplay(period: ReplayPeriod = 'week', nowDate: Date = new Date()): ReplayData {
    const allRows = this.db.queryAll<RawSessionRow>(
      `SELECT
         s.id,
         s.game_id,
         g.name AS game_name,
         COALESCE(g.cover_path, '') AS cover_path,
         s.started_at,
         s.ended_at,
         s.duration_seconds
       FROM play_sessions s
       INNER JOIN games g ON g.id = s.game_id
       ORDER BY s.ended_at DESC, s.id DESC`
    );

    const sessions: PlaySessionItem[] = allRows.map((r) => ({
      id: Number(r.id),
      game_id: Number(r.game_id),
      game_name: String(r.game_name),
      cover_path: String(r.cover_path ?? ''),
      started_at: String(r.started_at),
      ended_at: String(r.ended_at),
      duration_seconds: Number(r.duration_seconds ?? 0),
    }));

    const todayStart = getStartOfLocalDay(nowDate);
    const todayEndMs = new Date(
      nowDate.getFullYear(),
      nowDate.getMonth(),
      nowDate.getDate(),
      23,
      59,
      59,
      999
    ).getTime();

    let periodStartMs: number;
    let periodEndMs: number = todayEndMs;
    let prevStartMs: number;
    let prevEndMs: number;
    let title: string;
    let dateRangeLabel: string;

    const shortDateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
    const monthYearFmt = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
    const monthShortFmt = new Intl.DateTimeFormat('en-US', { month: 'short' });
    const weekdayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short' });

    const chartBuckets: ReplayChartBucket[] = [];
    const bucketMap = new Map<string, ReplayChartBucket>();

    if (period === 'week') {
      const start = new Date(todayStart);
      start.setDate(start.getDate() - 6);
      periodStartMs = start.getTime();

      const prevEnd = new Date(start.getTime() - 1);
      const prevStart = new Date(start);
      prevStart.setDate(prevStart.getDate() - 7);
      prevStartMs = prevStart.getTime();
      prevEndMs = prevEnd.getTime();

      title = 'Weekly Replay';
      dateRangeLabel = `${shortDateFmt.format(start)} – ${shortDateFmt.format(nowDate)}, ${nowDate.getFullYear()}`;

      for (let i = 6; i >= 0; i--) {
        const d = new Date(todayStart);
        d.setDate(d.getDate() - i);
        const key = toLocalDateKey(d);
        const b: ReplayChartBucket = {
          key,
          label: i === 0 ? 'Today' : weekdayFmt.format(d),
          total_seconds: 0,
          session_count: 0,
        };
        chartBuckets.push(b);
        bucketMap.set(key, b);
      }
    } else if (period === 'month') {
      const start = new Date(nowDate.getFullYear(), nowDate.getMonth(), 1, 0, 0, 0, 0);
      const daysInMonth = new Date(nowDate.getFullYear(), nowDate.getMonth() + 1, 0).getDate();
      periodStartMs = start.getTime();

      const prevStart = new Date(nowDate.getFullYear(), nowDate.getMonth() - 1, 1, 0, 0, 0, 0);
      const prevEnd = new Date(start.getTime() - 1);
      prevStartMs = prevStart.getTime();
      prevEndMs = prevEnd.getTime();

      title = `${monthYearFmt.format(nowDate)} Replay`;
      dateRangeLabel = `${monthShortFmt.format(nowDate)} 1 – ${daysInMonth}, ${nowDate.getFullYear()}`;

      // Group month cleanly into 5 week blocks (Days 1-7, 8-14, 15-21, 22-28, 29-31)
      const ranges: Array<[number, number]> = [
        [1, 7],
        [8, 14],
        [15, 21],
        [22, 28],
      ];
      if (daysInMonth >= 29) ranges.push([29, daysInMonth]);
      ranges.forEach(([sDay, eDay], idx) => {
        const key = `w${idx}`;
        const b: ReplayChartBucket = {
          key,
          label: sDay === eDay ? `${sDay}` : `${sDay}–${eDay}`,
          total_seconds: 0,
          session_count: 0,
        };
        chartBuckets.push(b);
        bucketMap.set(key, b);
      });
    } else {
      const yr = nowDate.getFullYear();
      const start = new Date(yr, 0, 1, 0, 0, 0, 0);
      periodStartMs = start.getTime();
      periodEndMs = new Date(yr, 11, 31, 23, 59, 59, 999).getTime();

      prevStartMs = new Date(yr - 1, 0, 1, 0, 0, 0, 0).getTime();
      prevEndMs = new Date(yr - 1, 11, 31, 23, 59, 59, 999).getTime();

      title = `${yr} Yearly Replay`;
      dateRangeLabel = `January – December ${yr}`;

      for (let m = 0; m < 12; m++) {
        const d = new Date(yr, m, 1);
        const key = String(m);
        const b: ReplayChartBucket = {
          key,
          label: monthShortFmt.format(d),
          total_seconds: 0,
          session_count: 0,
        };
        chartBuckets.push(b);
        bucketMap.set(key, b);
      }
    }

    let totalSeconds = 0;
    let prevSeconds = 0;
    let longestSessionSeconds = 0;
    const perGameMap = new Map<number, GameActivitySummary>();
    const activeDaySet = new Set<string>();
    const timeBandSeconds = {
      night: 0,     // 22..4
      morning: 0,   // 5..11
      afternoon: 0, // 12..16
      evening: 0,   // 17..21
    };

    let totalSessions = 0;
    for (const s of sessions) {
      const endDt = new Date(s.ended_at);
      if (Number.isNaN(endDt.getTime())) continue;
      const endMs = endDt.getTime();

      if (endMs >= prevStartMs && endMs <= prevEndMs) {
        prevSeconds += s.duration_seconds;
      }

      if (endMs < periodStartMs || endMs > periodEndMs) continue;

      totalSessions += 1;
      totalSeconds += s.duration_seconds;
      if (s.duration_seconds > longestSessionSeconds) {
        longestSessionSeconds = s.duration_seconds;
      }

      const dayKey = toLocalDateKey(endDt);
      activeDaySet.add(dayKey);

      const startDt = new Date(s.started_at);
      const refHour = !Number.isNaN(startDt.getTime()) ? startDt.getHours() : endDt.getHours();
      if (refHour >= 22 || refHour < 5) timeBandSeconds.night += s.duration_seconds;
      else if (refHour < 12) timeBandSeconds.morning += s.duration_seconds;
      else if (refHour < 17) timeBandSeconds.afternoon += s.duration_seconds;
      else timeBandSeconds.evening += s.duration_seconds;

      // Chart bucketing
      let bucketKey = '';
      if (period === 'week') {
        bucketKey = dayKey;
      } else if (period === 'month') {
        const dom = endDt.getDate();
        const wIdx = Math.min(chartBuckets.length - 1, Math.floor((dom - 1) / 7));
        bucketKey = `w${wIdx}`;
      } else {
        bucketKey = String(endDt.getMonth());
      }
      const bucket = bucketMap.get(bucketKey);
      if (bucket) {
        bucket.total_seconds += s.duration_seconds;
        bucket.session_count += 1;
      }

      const existing = perGameMap.get(s.game_id);
      if (existing) {
        existing.total_seconds += s.duration_seconds;
        existing.session_count += 1;
        if (!existing.last_played_at || s.ended_at > existing.last_played_at) {
          existing.last_played_at = s.ended_at;
        }
      } else {
        perGameMap.set(s.game_id, {
          game_id: s.game_id,
          game_name: s.game_name,
          cover_path: s.cover_path,
          total_seconds: s.duration_seconds,
          session_count: 1,
          last_played_at: s.ended_at,
        });
      }
    }

    // Best consecutive active-day streak within this period
    const sortedDays = Array.from(activeDaySet).sort();
    let bestStreak = sortedDays.length > 0 ? 1 : 0;
    let curStreak = sortedDays.length > 0 ? 1 : 0;
    for (let i = 1; i < sortedDays.length; i++) {
      const prevD = new Date(`${sortedDays[i - 1]}T00:00:00`);
      const curD = new Date(`${sortedDays[i]}T00:00:00`);
      const diff = Math.round((curD.getTime() - prevD.getTime()) / 86_400_000);
      if (diff === 1) {
        curStreak += 1;
        if (curStreak > bestStreak) bestStreak = curStreak;
      } else if (diff > 1) {
        curStreak = 1;
      }
    }

    // Peak time of day
    const bands: Array<{ label: string; sec: number }> = [
      { label: 'Late Night (10 PM–5 AM)', sec: timeBandSeconds.night },
      { label: 'Evening (5 PM–10 PM)', sec: timeBandSeconds.evening },
      { label: 'Afternoon (12 PM–5 PM)', sec: timeBandSeconds.afternoon },
      { label: 'Morning (5 AM–12 PM)', sec: timeBandSeconds.morning },
    ];
    bands.sort((a, b) => b.sec - a.sec);
    const peakTimeLabel = bands[0].sec > 0 ? bands[0].label : 'No peak yet';

    const topGames: ReplayGameEntry[] = Array.from(perGameMap.values())
      .sort((a, b) => b.total_seconds - a.total_seconds || b.session_count - a.session_count)
      .map((g) => ({
        ...g,
        share_pct: totalSeconds > 0 ? Math.round((g.total_seconds / totalSeconds) * 100) : 0,
      }));

    const deltaPct =
      prevSeconds > 0 ? Math.round(((totalSeconds - prevSeconds) / prevSeconds) * 100) : null;

    return {
      period,
      title,
      date_range_label: dateRangeLabel,
      total_seconds: totalSeconds,
      previous_period_seconds: prevSeconds,
      delta_pct: deltaPct,
      total_sessions: totalSessions,
      active_days: activeDaySet.size,
      best_streak_days: bestStreak,
      longest_session_seconds: longestSessionSeconds,
      average_session_seconds: totalSessions > 0 ? Math.round(totalSeconds / totalSessions) : 0,
      distinct_games_played: topGames.length,
      peak_time_label: peakTimeLabel,
      top_game: topGames[0] ?? null,
      top_games: topGames.slice(0, 6),
      chart: chartBuckets,
    };
  }
}
