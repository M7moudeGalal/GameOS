import os from 'node:os';
import type { LocalDatabase } from '../db/database';
import type { GamesRepo } from '../db/gamesRepo';
import type { SettingsRepo } from '../db/settingsRepo';
import type {
  AchievementItem,
  CollectorRankTier,
  GamerProfileSettings,
  PlayerClassificationItem,
  PlaytimeRankTier,
  ProfileCosmeticAsset,
  ProfileFrameItem,
  ProgressionData,
  ProgressionUnlockEvent,
} from '../types';

export const PLAYTIME_RANK_TIERS: PlaytimeRankTier[] = [
  {
    id: 'rookie',
    tier: 1,
    name: 'Rookie',
    minHours: 0,
    maxHours: 50,
    requirementLabel: '0–49 Hours',
    accent: '#94a3b8',
    glow: 'rgba(148, 163, 184, 0.35)',
    icon: './assets/ranks/playtime/rookie.png',
  },
  {
    id: 'pathfinder',
    tier: 2,
    name: 'Pathfinder',
    minHours: 50,
    maxHours: 150,
    requirementLabel: '50–149 Hours',
    accent: '#a78bfa',
    glow: 'rgba(167, 139, 250, 0.4)',
    icon: './assets/ranks/playtime/pathfinder.png',
  },
  {
    id: 'vanguard',
    tier: 3,
    name: 'Vanguard',
    minHours: 150,
    maxHours: 300,
    requirementLabel: '150–299 Hours',
    accent: '#22d3ee',
    glow: 'rgba(34, 211, 238, 0.42)',
    icon: './assets/ranks/playtime/vanguard.png',
  },
  {
    id: 'sentinel',
    tier: 4,
    name: 'Sentinel',
    minHours: 300,
    maxHours: 500,
    requirementLabel: '300–499 Hours',
    accent: '#f59e0b',
    glow: 'rgba(245, 158, 11, 0.45)',
    icon: './assets/ranks/playtime/sentinel.png',
  },
  {
    id: 'ace',
    tier: 5,
    name: 'Ace',
    minHours: 500,
    maxHours: 750,
    requirementLabel: '500–749 Hours',
    accent: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.45)',
    icon: './assets/ranks/playtime/ace.png',
  },
  {
    id: 'phantom',
    tier: 6,
    name: 'Phantom',
    minHours: 750,
    maxHours: 1000,
    requirementLabel: '750–999 Hours',
    accent: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.48)',
    icon: './assets/ranks/playtime/phantom.png',
  },
  {
    id: 'apex',
    tier: 7,
    name: 'Apex',
    minHours: 1000,
    maxHours: 1500,
    requirementLabel: '1,000–1,499 Hours',
    accent: '#60a5fa',
    glow: 'rgba(96, 165, 250, 0.5)',
    icon: './assets/ranks/playtime/apex.png',
  },
  {
    id: 'overlord',
    tier: 8,
    name: 'Overlord',
    minHours: 1500,
    maxHours: 2000,
    requirementLabel: '1,500–1,999 Hours',
    accent: '#ef4444',
    glow: 'rgba(239, 68, 68, 0.52)',
    icon: './assets/ranks/playtime/overlord.png',
  },
  {
    id: 'ascendant',
    tier: 9,
    name: 'Ascendant',
    minHours: 2000,
    maxHours: 3000,
    requirementLabel: '2,000–2,999 Hours',
    accent: '#c084fc',
    glow: 'rgba(192, 132, 252, 0.52)',
    icon: './assets/ranks/playtime/ascendant.png',
  },
  {
    id: 'paragon',
    tier: 10,
    name: 'Paragon',
    minHours: 3000,
    maxHours: 4000,
    requirementLabel: '3,000–3,999 Hours',
    accent: '#fbbf24',
    glow: 'rgba(251, 191, 36, 0.55)',
    icon: './assets/ranks/playtime/paragon.png',
  },
  {
    id: 'eternal',
    tier: 11,
    name: 'Eternal',
    minHours: 4000,
    maxHours: 5000,
    requirementLabel: '4,000–4,999 Hours',
    accent: '#818cf8',
    glow: 'rgba(129, 140, 248, 0.55)',
    icon: './assets/ranks/playtime/eternal.png',
  },
  {
    id: 'transcendent',
    tier: 12,
    name: 'Transcendent',
    minHours: 5000,
    maxHours: null,
    requirementLabel: '5,000+ Hours',
    accent: '#f43f5e',
    glow: 'rgba(244, 63, 94, 0.6)',
    icon: './assets/ranks/playtime/transcendent.png',
  },
];

export const COLLECTOR_RANK_TIERS: CollectorRankTier[] = [
  {
    id: 'starter',
    tier: 1,
    name: 'Starter',
    minGames: 1,
    maxGames: 5,
    requirementLabel: '1–4 Games',
    accent: '#94a3b8',
    glow: 'rgba(148, 163, 184, 0.35)',
    icon: './assets/ranks/collector/starter.png',
  },
  {
    id: 'scout',
    tier: 2,
    name: 'Scout',
    minGames: 5,
    maxGames: 10,
    requirementLabel: '5–9 Games',
    accent: '#22c55e',
    glow: 'rgba(34, 197, 94, 0.42)',
    icon: './assets/ranks/collector/scout.png',
  },
  {
    id: 'curator',
    tier: 3,
    name: 'Curator',
    minGames: 10,
    maxGames: 20,
    requirementLabel: '10–19 Games',
    accent: '#3b82f6',
    glow: 'rgba(59, 130, 246, 0.45)',
    icon: './assets/ranks/collector/curator.png',
  },
  {
    id: 'collector',
    tier: 4,
    name: 'Collector',
    minGames: 20,
    maxGames: 35,
    requirementLabel: '20–34 Games',
    accent: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.45)',
    icon: './assets/ranks/collector/collector.png',
  },
  {
    id: 'vault_keeper',
    tier: 5,
    name: 'Vault Keeper',
    minGames: 35,
    maxGames: 50,
    requirementLabel: '35–49 Games',
    accent: '#f59e0b',
    glow: 'rgba(245, 158, 11, 0.48)',
    icon: './assets/ranks/collector/vault_keeper.png',
  },
  {
    id: 'elite_collector',
    tier: 6,
    name: 'Elite Collector',
    minGames: 50,
    maxGames: 75,
    requirementLabel: '50–74 Games',
    accent: '#06b6d4',
    glow: 'rgba(6, 182, 212, 0.5)',
    icon: './assets/ranks/collector/elite_collector.png',
  },
  {
    id: 'grand_collector',
    tier: 7,
    name: 'Grand Collector',
    minGames: 75,
    maxGames: 100,
    requirementLabel: '75–99 Games',
    accent: '#6366f1',
    glow: 'rgba(99, 102, 241, 0.5)',
    icon: './assets/ranks/collector/grand_collector.png',
  },
  {
    id: 'legendary_collector',
    tier: 8,
    name: 'Legendary Collector',
    minGames: 100,
    maxGames: 150,
    requirementLabel: '100–149 Games',
    accent: '#f97316',
    glow: 'rgba(249, 115, 22, 0.55)',
    icon: './assets/ranks/collector/legendary_collector.png',
  },
  {
    id: 'mythic_collector',
    tier: 9,
    name: 'Mythic Collector',
    minGames: 150,
    maxGames: 200,
    requirementLabel: '150–199 Games',
    accent: '#c084fc',
    glow: 'rgba(192, 132, 252, 0.55)',
    icon: './assets/ranks/collector/mythic_collector.png',
  },
  {
    id: 'infinite_collector',
    tier: 10,
    name: 'Infinite Collector',
    minGames: 200,
    maxGames: null,
    requirementLabel: '200+ Games',
    accent: '#ec4899',
    glow: 'rgba(236, 72, 153, 0.6)',
    icon: './assets/ranks/collector/infinite_collector.png',
  },
];

export function resolvePlaytimeRank(totalSeconds: number): {
  current: PlaytimeRankTier;
  next: PlaytimeRankTier | null;
  progressPct: number;
  remainingSeconds: number;
} {
  const hours = Math.max(0, totalSeconds) / 3600;
  let currentIdx = 0;
  for (let i = 0; i < PLAYTIME_RANK_TIERS.length; i++) {
    if (hours >= PLAYTIME_RANK_TIERS[i].minHours) {
      currentIdx = i;
    }
  }
  const current = PLAYTIME_RANK_TIERS[currentIdx];
  const next = PLAYTIME_RANK_TIERS[currentIdx + 1] ?? null;

  if (!next) {
    return { current, next: null, progressPct: 100, remainingSeconds: 0 };
  }

  const startSec = current.minHours * 3600;
  const targetSec = next.minHours * 3600;
  const span = Math.max(1, targetSec - startSec);
  const progressPct = Math.max(0, Math.min(100, Math.round(((totalSeconds - startSec) / span) * 100)));
  const remainingSeconds = Math.max(0, Math.ceil(targetSec - totalSeconds));

  return { current, next, progressPct, remainingSeconds };
}

export function resolveCollectorRank(totalGames: number): {
  current: CollectorRankTier;
  next: CollectorRankTier | null;
  progressPct: number;
  remainingGames: number;
} {
  const count = Math.max(0, Math.floor(totalGames));
  let currentIdx = 0;
  for (let i = 0; i < COLLECTOR_RANK_TIERS.length; i++) {
    if (count >= COLLECTOR_RANK_TIERS[i].minGames) {
      currentIdx = i;
    }
  }
  const current = COLLECTOR_RANK_TIERS[currentIdx];
  const next = COLLECTOR_RANK_TIERS[currentIdx + 1] ?? null;

  if (!next) {
    return { current, next: null, progressPct: 100, remainingGames: 0 };
  }

  const floorGames = count === 0 ? 0 : current.minGames;
  const span = Math.max(1, next.minGames - floorGames);
  const progressPct = Math.max(0, Math.min(100, Math.round(((count - floorGames) / span) * 100)));
  const remainingGames = Math.max(0, next.minGames - count);

  return { current, next, progressPct, remainingGames };
}

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeMaxDailyStreak(dateKeys: string[]): number {
  const unique = Array.from(new Set(dateKeys.filter(Boolean))).sort();
  if (unique.length === 0) return 0;

  let best = 1;
  let current = 1;
  for (let i = 1; i < unique.length; i++) {
    const prev = new Date(`${unique[i - 1]}T00:00:00`);
    const cur = new Date(`${unique[i]}T00:00:00`);
    const diffDays = Math.round((cur.getTime() - prev.getTime()) / 86_400_000);
    if (diffDays === 1) {
      current += 1;
      if (current > best) best = current;
    } else if (diffDays > 1) {
      current = 1;
    }
  }
  return best;
}

function formatCompactHours(seconds: number): string {
  const hrs = seconds / 3600;
  if (hrs >= 100) return `${Math.floor(hrs)}h`;
  if (hrs >= 1) return `${hrs.toFixed(1).replace(/\.0$/, '')}h`;
  return `${Math.floor(seconds / 60)}m`;
}

interface SessionRow {
  game_id: number;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
}

interface NotifiedSnapshot {
  playtimeRankId: string;
  collectorRankId: string;
  achievementIds: string[];
}

export class ProgressionService {
  constructor(
    private readonly db: LocalDatabase,
    private readonly gamesRepo: GamesRepo,
    private readonly settingsRepo: SettingsRepo
  ) {}

  private getDefaultProfile(): GamerProfileSettings {
    let defaultName = 'Player';
    try {
      const info = os.userInfo();
      if (info.username) defaultName = info.username;
    } catch {
      // Fallback to Player
    }
    return {
      displayName: defaultName,
      equippedFrameId: 'starter_steel',
      equippedCrownId: 'crown_gold',
      equippedBannerId: 'banner_amethyst',
    };
  }

  getProfile(): GamerProfileSettings {
    const defaults = this.getDefaultProfile();
    const saved = this.settingsRepo.getJson<Partial<GamerProfileSettings>>('gamer_profile', {});
    return {
      ...defaults,
      ...saved,
      displayName: (saved.displayName || defaults.displayName).trim().slice(0, 28) || 'Player',
    };
  }

  updateProfile(patch: Partial<GamerProfileSettings>): ProgressionData {
    const current = this.getProfile();
    const next: GamerProfileSettings = {
      ...current,
      ...patch,
      displayName:
        patch.displayName !== undefined
          ? patch.displayName.trim().slice(0, 28) || current.displayName
          : current.displayName,
    };
    this.settingsRepo.setJson('gamer_profile', next);
    return this.getProgression();
  }

  getProgression(): ProgressionData {
    const games = this.gamesRepo.getAll();
    const sessions = this.db.queryAll<SessionRow>(
      `SELECT game_id, started_at, ended_at, duration_seconds FROM play_sessions ORDER BY ended_at ASC`
    );

    const totalGames = games.length;
    const totalPlaytimeSeconds = games.reduce((sum, g) => sum + Number(g.playtime_seconds || 0), 0);
    const totalPlaytimeHours = totalPlaytimeSeconds / 3600;
    const favoriteCount = games.filter((g) => g.is_favorite).length;
    const distinctGamesPlayed = games.filter((g) => g.playtime_seconds > 0).length;
    const maxSingleGameSeconds = games.reduce((m, g) => Math.max(m, g.playtime_seconds || 0), 0);
    const topGame = games.reduce<(typeof games)[number] | null>(
      (best, g) => (!best || g.playtime_seconds > best.playtime_seconds ? g : best),
      null
    );

    const totalSessions = sessions.length;
    let longestSessionSeconds = 0;
    const perDaySeconds = new Map<string, number>();
    const sessionDayKeys: string[] = [];

    let nightSessions = 0;
    let morningSessions = 0;
    let weekendSeconds = 0;
    let sessionTotalSeconds = 0;

    for (const s of sessions) {
      const dur = Math.max(0, Number(s.duration_seconds || 0));
      sessionTotalSeconds += dur;
      if (dur > longestSessionSeconds) longestSessionSeconds = dur;

      const dayKey = toLocalDateKey(s.ended_at);
      if (dayKey) {
        sessionDayKeys.push(dayKey);
        perDaySeconds.set(dayKey, (perDaySeconds.get(dayKey) ?? 0) + dur);
      }

      const startDate = new Date(s.started_at);
      if (!Number.isNaN(startDate.getTime())) {
        const hour = startDate.getHours();
        if (hour >= 22 || hour < 5) nightSessions += 1;
        if (hour >= 5 && hour < 12) morningSessions += 1;
        const dow = startDate.getDay(); // 0=Sun, 5=Fri, 6=Sat
        if (dow === 5 || dow === 6 || dow === 0) {
          weekendSeconds += dur;
        }
      }
    }

    let bestSingleDaySeconds = 0;
    for (const sec of perDaySeconds.values()) {
      if (sec > bestSingleDaySeconds) bestSingleDaySeconds = sec;
    }
    const maxDailyStreak = computeMaxDailyStreak(sessionDayKeys);

    const playtimeRankRes = resolvePlaytimeRank(totalPlaytimeSeconds);
    const collectorRankRes = resolveCollectorRank(totalGames);

    const makeAch = (
      id: string,
      category: AchievementItem['category'],
      title: string,
      description: string,
      icon: string,
      xp: number,
      currentValue: number,
      targetValue: number,
      progressLabel: string
    ): AchievementItem => {
      const unlocked = currentValue >= targetValue;
      const progressPct = Math.max(
        0,
        Math.min(100, Math.round((Math.min(currentValue, targetValue) / Math.max(1, targetValue)) * 100))
      );
      return {
        id,
        category,
        title,
        description,
        icon,
        xp,
        unlocked,
        currentValue,
        targetValue,
        progressPct,
        progressLabel,
      };
    };

    const achievements: AchievementItem[] = [
      // First-Time (4)
      makeAch(
        'first_session',
        'first_time',
        'First Strike',
        'Complete your very first tracked gaming session.',
        './assets/achievements/first_sword.png',
        100,
        totalSessions,
        1,
        `${Math.min(totalSessions, 1)} / 1 session`
      ),
      makeAch(
        'first_hour',
        'first_time',
        'First Milestone',
        'Reach 1 full hour of tracked playtime.',
        './assets/achievements/first_cup.png',
        125,
        totalPlaytimeSeconds,
        3600,
        `${formatCompactHours(Math.min(totalPlaytimeSeconds, 3600))} / 1h`
      ),
      makeAch(
        'quick_launcher',
        'first_time',
        'Liftoff Trio',
        'Play at least 3 different titles in your library.',
        './assets/achievements/first_rocket.png',
        150,
        distinctGamesPlayed,
        3,
        `${Math.min(distinctGamesPlayed, 3)} / 3 games`
      ),
      makeAch(
        'vault_opener',
        'first_time',
        'Pinned Favorite',
        'Star your first favorite game for quick access.',
        './assets/achievements/first_portal.png',
        100,
        favoriteCount,
        1,
        favoriteCount >= 1 ? 'Completed' : '0 / 1 favorite'
      ),

      // Playtime (4)
      makeAch(
        'playtime_10h',
        'playtime',
        'Time Seeker',
        'Log 10 total hours of tracked gameplay.',
        './assets/achievements/playtime_hourglass.png',
        200,
        totalPlaytimeSeconds,
        10 * 3600,
        `${formatCompactHours(Math.min(totalPlaytimeSeconds, 10 * 3600))} / 10h`
      ),
      makeAch(
        'marathon_2h',
        'playtime',
        'Deep Focus',
        'Complete a single uninterrupted session lasting 2+ hours.',
        './assets/achievements/playtime_stopwatch.png',
        225,
        longestSessionSeconds,
        2 * 3600,
        `${formatCompactHours(Math.min(longestSessionSeconds, 2 * 3600))} / 2h`
      ),
      makeAch(
        'streak_7d',
        'playtime',
        '7-Day Streak',
        'Play games for 7 consecutive days in a row.',
        './assets/achievements/playtime_calendar7.png',
        350,
        maxDailyStreak,
        7,
        `${Math.min(maxDailyStreak, 7)} / 7 days`
      ),
      makeAch(
        'playtime_1000h',
        'playtime',
        '1,000-Hour Legend',
        'Cross 1,000 total hours and enter Apex territory.',
        './assets/achievements/playtime_1000.png',
        1000,
        totalPlaytimeSeconds,
        1000 * 3600,
        `${formatCompactHours(Math.min(totalPlaytimeSeconds, 1000 * 3600))} / 1,000h`
      ),

      // Collection (4)
      makeAch(
        'collect_5',
        'collection',
        'Treasure Starter',
        'Build a GameOS library with 5+ titles.',
        './assets/achievements/collection_chest.png',
        150,
        totalGames,
        5,
        `${Math.min(totalGames, 5)} / 5 games`
      ),
      makeAch(
        'collect_20',
        'collection',
        'Master Archivist',
        'Grow your library to 20+ collected games.',
        './assets/achievements/collection_books.png',
        300,
        totalGames,
        20,
        `${Math.min(totalGames, 20)} / 20 games`
      ),
      makeAch(
        'play_5_games',
        'collection',
        'Controller Master',
        'Play at least 5 distinct titles from your library.',
        './assets/achievements/collection_controller.png',
        250,
        distinctGamesPlayed,
        5,
        `${Math.min(distinctGamesPlayed, 5)} / 5 played`
      ),
      makeAch(
        'collect_50',
        'collection',
        'Golden Vault',
        'Reach Elite Collector status with 50+ games.',
        './assets/achievements/collection_disc.png',
        500,
        totalGames,
        50,
        `${Math.min(totalGames, 50)} / 50 games`
      ),

      // Challenges (4)
      makeAch(
        'sessions_10',
        'challenges',
        'Consistent Runner',
        'Complete 10 tracked play sessions.',
        './assets/achievements/challenge_flag.png',
        200,
        totalSessions,
        10,
        `${Math.min(totalSessions, 10)} / 10 sessions`
      ),
      makeAch(
        'daily_5h',
        'challenges',
        'On Fire',
        'Log 5+ hours of gaming in a single day.',
        './assets/achievements/challenge_flame.png',
        300,
        bestSingleDaySeconds,
        5 * 3600,
        `${formatCompactHours(Math.min(bestSingleDaySeconds, 5 * 3600))} / 5h`
      ),
      makeAch(
        'main_100h',
        'challenges',
        'Crowned Main',
        'Dedicate 100+ hours to a single signature title.',
        './assets/achievements/challenge_crown.png',
        600,
        maxSingleGameSeconds,
        100 * 3600,
        `${formatCompactHours(Math.min(maxSingleGameSeconds, 100 * 3600))} / 100h`
      ),
      makeAch(
        'grand_champion',
        'challenges',
        'Grand Champion',
        'Complete 50 tracked gaming sessions overall.',
        './assets/achievements/challenge_trophy.png',
        500,
        totalSessions,
        50,
        `${Math.min(totalSessions, 50)} / 50 sessions`
      ),
    ];

    const unlockedAchievementsCount = achievements.filter((a) => a.unlocked).length;
    const achievementXp = achievements
      .filter((a) => a.unlocked)
      .reduce((sum, a) => sum + a.xp, 0);

    // Competitive Gamer XP & Level formula
    const gamerXp = Math.round(totalPlaytimeHours * 20 + totalGames * 35 + achievementXp);
    const xpPerLevel = 350;
    const gamerLevel = Math.floor(gamerXp / xpPerLevel) + 1;
    const levelXpInto = gamerXp % xpPerLevel;
    const levelProgressPct = Math.round((levelXpInto / xpPerLevel) * 100);
    const xpForNextLevel = xpPerLevel - levelXpInto;

    // 7 Player Classifications (Gaming Personalities)
    const nightRatio = totalSessions > 0 ? nightSessions / totalSessions : 0;
    const morningRatio = totalSessions > 0 ? morningSessions / totalSessions : 0;
    const weekendRatio = sessionTotalSeconds > 0 ? weekendSeconds / sessionTotalSeconds : 0;
    const avgSessionSeconds = totalSessions > 0 ? sessionTotalSeconds / totalSessions : 0;
    const topGameShare =
      totalPlaytimeSeconds > 0 ? maxSingleGameSeconds / totalPlaytimeSeconds : 0;

    const rawClassifications: Array<PlayerClassificationItem & { score: number }> = [
      {
        id: 'night_owl',
        name: 'Night Owl',
        description: 'Thrives after dark — 35%+ of your sessions start between 10 PM and 5 AM.',
        icon: './assets/classifications/night_owl.png',
        accent: '#a855f7',
        matched: totalSessions >= 2 && nightRatio >= 0.35,
        isPrimary: false,
        statLabel: `${Math.round(nightRatio * 100)}% late-night sessions`,
        score: totalSessions >= 2 && nightRatio >= 0.35 ? 60 + nightRatio * 40 : 0,
      },
      {
        id: 'early_bird',
        name: 'Early Bird',
        description: 'Starts strong — 35%+ of your sessions kick off between 5 AM and noon.',
        icon: './assets/classifications/early_bird.png',
        accent: '#f59e0b',
        matched: totalSessions >= 2 && morningRatio >= 0.35,
        isPrimary: false,
        statLabel: `${Math.round(morningRatio * 100)}% morning sessions`,
        score: totalSessions >= 2 && morningRatio >= 0.35 ? 60 + morningRatio * 40 : 0,
      },
      {
        id: 'weekend_warrior',
        name: 'Weekend Warrior',
        description: 'Saves the big grind for weekends (50%+ playtime on Fri–Sun).',
        icon: './assets/classifications/weekend_warrior.png',
        accent: '#3b82f6',
        matched: totalSessions >= 2 && weekendRatio >= 0.5,
        isPrimary: false,
        statLabel: `${Math.round(weekendRatio * 100)}% weekend playtime`,
        score: totalSessions >= 2 && weekendRatio >= 0.5 ? 55 + weekendRatio * 35 : 0,
      },
      {
        id: 'marathon_gamer',
        name: 'Marathon Gamer',
        description: 'Built for long raids — 90m+ average sessions or a 3h+ marathon run.',
        icon: './assets/classifications/marathon_gamer.png',
        accent: '#22c55e',
        matched: avgSessionSeconds >= 5400 || longestSessionSeconds >= 10800,
        isPrimary: false,
        statLabel: `Longest: ${formatCompactHours(longestSessionSeconds)}`,
        score:
          avgSessionSeconds >= 5400 || longestSessionSeconds >= 10800
            ? 75 + Math.min(25, longestSessionSeconds / 720)
            : 0,
      },
      {
        id: 'variety_gamer',
        name: 'Variety Gamer',
        description: 'Jumps across worlds — 4+ played titles with no single game above 55%.',
        icon: './assets/classifications/variety_gamer.png',
        accent: '#c084fc',
        matched: distinctGamesPlayed >= 4 && topGameShare <= 0.55,
        isPrimary: false,
        statLabel: `${distinctGamesPlayed} games played`,
        score: distinctGamesPlayed >= 4 && topGameShare <= 0.55 ? 78 : 0,
      },
      {
        id: 'main_game_player',
        name: 'Main Game Player',
        description: 'Laser-focused — 60%+ of your total playtime goes to one signature game.',
        icon: './assets/classifications/main_game_player.png',
        accent: '#06b6d4',
        matched: totalPlaytimeSeconds >= 3600 && topGameShare >= 0.6,
        isPrimary: false,
        statLabel: topGame
          ? `${Math.round(topGameShare * 100)}% in ${topGame.name}`
          : 'No main yet',
        score:
          totalPlaytimeSeconds >= 3600 && topGameShare >= 0.6
            ? 70 + topGameShare * 30
            : 0,
      },
      {
        id: 'casual_gamer',
        name: 'Casual Gamer',
        description: 'Relaxed, balanced sessions under an hour on average — pure fun, zero stress.',
        icon: './assets/classifications/casual_gamer.png',
        accent: '#fb923c',
        matched: totalSessions === 0 || avgSessionSeconds < 3600,
        isPrimary: false,
        statLabel:
          totalSessions > 0 ? `Avg: ${formatCompactHours(avgSessionSeconds)}/session` : 'Ready to play',
        score: 20,
      },
    ];

    let primaryIdx = rawClassifications.length - 1;
    let bestScore = -1;
    rawClassifications.forEach((c, idx) => {
      if (c.matched && c.score > bestScore) {
        bestScore = c.score;
        primaryIdx = idx;
      }
    });

    const classifications: PlayerClassificationItem[] = rawClassifications.map((c, idx) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      icon: c.icon,
      accent: c.accent,
      matched: c.matched,
      isPrimary: idx === primaryIdx,
      statLabel: c.statLabel,
    }));

    // Rank-Matched Avatar Frames (3 artwork rings + 5 custom animated competitive rank frames)
    const frames: ProfileFrameItem[] = [
      {
        id: 'starter_steel',
        name: 'Rookie Steel',
        rarity: 'common',
        unlockRequirement: 'Unlocked by default',
        accent: '#94a3b8',
        secondaryAccent: '#475569',
        styleVariant: 'steel',
        unlocked: true,
      },
      {
        id: 'frost_crystal',
        name: 'Vanguard Frost',
        rarity: 'rare',
        unlockRequirement: '1h Playtime or Scout Rank (5+ Games)',
        accent: '#22d3ee',
        secondaryAccent: '#3b82f6',
        image: './assets/cosmetics/frame_frost.png',
        styleVariant: 'frost_image',
        unlocked: totalPlaytimeHours >= 1 || totalGames >= 5,
      },
      {
        id: 'cosmic_neon',
        name: 'Phantom Nebula',
        rarity: 'epic',
        unlockRequirement: '4+ Achievements or Pathfinder Rank (50h)',
        accent: '#a855f7',
        secondaryAccent: '#22d3ee',
        image: './assets/cosmetics/frame_cosmic.png',
        styleVariant: 'cosmic_image',
        unlocked: unlockedAchievementsCount >= 4 || totalPlaytimeHours >= 50,
      },
      {
        id: 'royal_gold',
        name: 'Sentinel Sovereign',
        rarity: 'epic',
        unlockRequirement: '10+ Sessions or Sentinel Rank (300h)',
        accent: '#f59e0b',
        secondaryAccent: '#fde68a',
        image: './assets/cosmetics/frame_gold.png',
        styleVariant: 'gold_image',
        unlocked: totalSessions >= 10 || totalPlaytimeHours >= 300,
      },
      {
        id: 'overlord_ember',
        name: 'Overlord Inferno',
        rarity: 'legendary',
        unlockRequirement: '50h Playtime or Curator Rank (10+ Games)',
        accent: '#ef4444',
        secondaryAccent: '#f97316',
        styleVariant: 'overlord_ember',
        unlocked: totalPlaytimeHours >= 50 || totalGames >= 10,
      },
      {
        id: 'apex_prism',
        name: 'Apex Prism',
        rarity: 'legendary',
        unlockRequirement: '150h Playtime or Collector Rank (20+ Games)',
        accent: '#38bdf8',
        secondaryAccent: '#6366f1',
        styleVariant: 'apex_prism',
        unlocked: totalPlaytimeHours >= 150 || totalGames >= 20,
      },
      {
        id: 'eternal_aurora',
        name: 'Eternal Aurora',
        rarity: 'mythic',
        unlockRequirement: '500h Playtime or 12+ Achievements',
        accent: '#818cf8',
        secondaryAccent: '#e879f9',
        styleVariant: 'eternal_aurora',
        unlocked: totalPlaytimeHours >= 500 || unlockedAchievementsCount >= 12,
      },
      {
        id: 'transcendent_solar',
        name: 'Transcendent Solar',
        rarity: 'mythic',
        unlockRequirement: '1,000h+ Playtime or All 16 Achievements',
        accent: '#f43f5e',
        secondaryAccent: '#fbbf24',
        styleVariant: 'transcendent_solar',
        unlocked: totalPlaytimeHours >= 1000 || unlockedAchievementsCount >= achievements.length,
      },
    ];

    const crowns: ProfileCosmeticAsset[] = [
      {
        id: 'crown_gold',
        name: 'Golden Crest',
        icon: './assets/cosmetics/crown_gold.png',
        unlockRequirement: 'Unlocked by default',
        accent: '#fbbf24',
        unlocked: true,
      },
      {
        id: 'crown_amethyst',
        name: 'Phantom Crown',
        icon: './assets/cosmetics/crown_amethyst.png',
        unlockRequirement: 'Unlock 3+ Achievements',
        accent: '#a855f7',
        unlocked: unlockedAchievementsCount >= 3,
      },
      {
        id: 'crown_diamond',
        name: 'Apex Diadem',
        icon: './assets/cosmetics/crown_diamond.png',
        unlockRequirement: 'Unlock 6+ Achievements or 50h Playtime',
        accent: '#38bdf8',
        unlocked: unlockedAchievementsCount >= 6 || totalPlaytimeHours >= 50,
      },
      {
        id: 'crown_solar',
        name: 'Overlord Regalia',
        icon: './assets/cosmetics/crown_solar.png',
        unlockRequirement: 'Unlock 10+ Achievements or 300h Playtime',
        accent: '#f97316',
        unlocked: unlockedAchievementsCount >= 10 || totalPlaytimeHours >= 300,
      },
    ];

    const banners: ProfileCosmeticAsset[] = [
      {
        id: 'banner_amethyst',
        name: 'Dusk Standard',
        icon: './assets/cosmetics/banner_amethyst.png',
        unlockRequirement: 'Unlocked by default',
        accent: '#a855f7',
        unlocked: true,
      },
      {
        id: 'banner_violet',
        name: 'Arcane Pennant',
        icon: './assets/cosmetics/banner_violet.png',
        unlockRequirement: 'Play 3+ Sessions or 2+ Hours',
        accent: '#8b5cf6',
        unlocked: totalSessions >= 3 || totalPlaytimeHours >= 2,
      },
      {
        id: 'banner_sapphire',
        name: 'Vanguard Ribbon',
        icon: './assets/cosmetics/banner_sapphire.png',
        unlockRequirement: 'Unlock 5+ Achievements or Scout Rank',
        accent: '#3b82f6',
        unlocked: unlockedAchievementsCount >= 5 || totalGames >= 5,
      },
      {
        id: 'banner_gold',
        name: 'Paragon Standard',
        icon: './assets/cosmetics/banner_gold.png',
        unlockRequirement: 'Unlock 8+ Achievements or 150h Playtime',
        accent: '#f59e0b',
        unlocked: unlockedAchievementsCount >= 8 || totalPlaytimeHours >= 150,
      },
    ];

    // Ensure equipped cosmetics are actually unlocked (fallback cleanly if locked)
    const rawProfile = this.getProfile();
    const profile: GamerProfileSettings = {
      ...rawProfile,
      equippedFrameId: frames.some((f) => f.id === rawProfile.equippedFrameId && f.unlocked)
        ? rawProfile.equippedFrameId
        : 'starter_steel',
      equippedCrownId: crowns.some((c) => c.id === rawProfile.equippedCrownId && c.unlocked)
        ? rawProfile.equippedCrownId
        : 'crown_gold',
      equippedBannerId: banners.some((b) => b.id === rawProfile.equippedBannerId && b.unlocked)
        ? rawProfile.equippedBannerId
        : 'banner_amethyst',
    };

    return {
      profile,
      stats: {
        totalPlaytimeSeconds,
        totalPlaytimeHours,
        totalGames,
        totalSessions,
        distinctGamesPlayed,
        longestSessionSeconds,
        bestSingleDaySeconds,
        maxDailyStreak,
        maxSingleGameSeconds,
        favoriteCount,
        gamerXp,
        gamerLevel,
        levelProgressPct,
        xpForNextLevel,
        unlockedAchievementsCount,
        totalAchievementsCount: achievements.length,
      },
      playtimeRank: {
        ...playtimeRankRes,
        tiers: PLAYTIME_RANK_TIERS,
      },
      collectorRank: {
        ...collectorRankRes,
        tiers: COLLECTOR_RANK_TIERS,
      },
      achievements,
      classifications,
      primaryClassification: classifications[primaryIdx],
      frames,
      crowns,
      banners,
    };
  }

  /**
   * Compares current unlocked ranks & achievements against the persisted snapshot in SQLite
   * and returns only newly earned unlocks so the UI can fire celebratory notifications.
   */
  detectNewUnlocks(): ProgressionUnlockEvent[] {
    const data = this.getProgression();
    const currentSnapshot: NotifiedSnapshot = {
      playtimeRankId: data.playtimeRank.current.id,
      collectorRankId: data.collectorRank.current.id,
      achievementIds: data.achievements.filter((a) => a.unlocked).map((a) => a.id),
    };

    const previous = this.settingsRepo.getJson<NotifiedSnapshot | null>(
      'progression_notified_snapshot',
      null
    );

    // Seed baseline silently on first run so existing history doesn't spam toasts on boot
    if (!previous) {
      this.settingsRepo.setJson('progression_notified_snapshot', currentSnapshot);
      return [];
    }

    const events: ProgressionUnlockEvent[] = [];

    const prevPlayIdx = PLAYTIME_RANK_TIERS.findIndex((t) => t.id === previous.playtimeRankId);
    const curPlayIdx = PLAYTIME_RANK_TIERS.findIndex((t) => t.id === currentSnapshot.playtimeRankId);
    if (curPlayIdx > prevPlayIdx) {
      events.push({
        kind: 'playtime_rank',
        title: `Playtime Rank Up: ${data.playtimeRank.current.name}!`,
        subtitle: `Reached ${data.playtimeRank.current.requirementLabel}`,
        icon: data.playtimeRank.current.icon,
      });
    }

    const prevColIdx = COLLECTOR_RANK_TIERS.findIndex((t) => t.id === previous.collectorRankId);
    const curColIdx = COLLECTOR_RANK_TIERS.findIndex((t) => t.id === currentSnapshot.collectorRankId);
    if (curColIdx > prevColIdx) {
      events.push({
        kind: 'collector_rank',
        title: `Collector Rank Up: ${data.collectorRank.current.name}!`,
        subtitle: `Library reached ${data.collectorRank.current.requirementLabel}`,
        icon: data.collectorRank.current.icon,
      });
    }

    const prevAchSet = new Set(previous.achievementIds);
    for (const ach of data.achievements) {
      if (ach.unlocked && !prevAchSet.has(ach.id)) {
        events.push({
          kind: 'achievement',
          title: `Achievement Unlocked: ${ach.title}`,
          subtitle: `${ach.description} (+${ach.xp} XP)`,
          icon: ach.icon,
        });
      }
    }

    if (
      events.length > 0 ||
      currentSnapshot.achievementIds.length !== previous.achievementIds.length ||
      currentSnapshot.playtimeRankId !== previous.playtimeRankId ||
      currentSnapshot.collectorRankId !== previous.collectorRankId
    ) {
      this.settingsRepo.setJson('progression_notified_snapshot', currentSnapshot);
    }

    return events;
  }
}
