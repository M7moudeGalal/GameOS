export interface GameRecord {
  id: number;
  name: string;
  exe_path: string;
  launch_args: string;
  launch_uri: string;
  cover_path: string;
  playtime_seconds: number;
  last_played_at: string | null;
  is_favorite: number;
  created_at: string;
}

export interface Game extends Omit<GameRecord, 'is_favorite'> {
  is_favorite: boolean;
  has_anticheat?: boolean;
  anticheat_name?: string | null;
}

export interface CreateGameInput {
  name: string;
  exe_path: string;
  launch_args?: string;
  launch_uri?: string;
  cover_path?: string;
  is_favorite?: boolean;
}

export interface UpdateGameInput {
  name?: string;
  exe_path?: string;
  launch_args?: string;
  launch_uri?: string;
  cover_path?: string;
  is_favorite?: boolean;
}

export type GameRunPhase = 'launching' | 'running' | 'stopped';

export interface GameRunStateEvent {
  gameId: number;
  isRunning: boolean;
  phase: GameRunPhase;
  startedAt: number | null;
  elapsedSeconds?: number;
  detectedExternally?: boolean;
  error?: string;
}

export interface AutoTrackSettings {
  detectExternalGames: boolean;
  openLauncherOnDetect: boolean;
  minimizeToTrayOnClose: boolean;
  startWithWindows: boolean;
  voiceGameMode: boolean;
}

export interface RunningGameState {
  gameId: number;
  phase: 'launching' | 'running';
  startedAt: number | null;
  pid: number | undefined;
}

export type GameSource = 'steam' | 'epic' | 'gog' | 'folder' | 'custom';

export interface DiscoveredGame {
  name: string;
  exe_path: string;
  launch_uri: string;
  cover_path: string;
  source: GameSource;
  install_dir: string;
  alreadyAdded: boolean;
}

export interface AutoSyncResult {
  added: Game[];
  updated: Game[];
}

export type PluginId = 'ytmusic';

export interface PluginState {
  id: PluginId;
  name: string;
  description: string;
  url: string;
  partition: string;
  accent: string;
  enabled: boolean;
}

export type MediaCommand = 'playPause' | 'next' | 'previous';

export interface NowPlayingInfo {
  active: boolean;
  title: string;
  artist: string;
  isPlaying: boolean;
  sourceApp: string;
}

export interface DesktopAppStatus {
  installed: boolean;
  running: boolean;
  exePath: string | null;
}

export type SpotifyEngineStatus = DesktopAppStatus;
export type DiscordEngineStatus = DesktopAppStatus;

export type ActivityRange = 'today' | '7d' | 'all';

export interface PlaySessionItem {
  id: number;
  game_id: number;
  game_name: string;
  cover_path: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
}

export interface GameActivitySummary {
  game_id: number;
  game_name: string;
  cover_path: string;
  total_seconds: number;
  session_count: number;
  last_played_at: string | null;
}

export interface DailyActivityPoint {
  dateKey: string; // YYYY-MM-DD (local date)
  label: string;   // e.g. Mon, Tue, Today
  total_seconds: number;
  session_count: number;
}

export interface ActivityDashboardData {
  range: ActivityRange;
  total_seconds: number;
  total_sessions: number;
  average_session_seconds: number;
  most_played_game: GameActivitySummary | null;
  games_breakdown: GameActivitySummary[];
  recent_sessions: PlaySessionItem[];
  last_7_days: DailyActivityPoint[];
}

export type ReplayPeriod = 'week' | 'month' | 'year';

export interface ReplayChartBucket {
  key: string;
  label: string;
  total_seconds: number;
  session_count: number;
}

export interface ReplayGameEntry extends GameActivitySummary {
  share_pct: number;
}

export interface ReplayData {
  period: ReplayPeriod;
  title: string;
  date_range_label: string;
  total_seconds: number;
  previous_period_seconds: number;
  delta_pct: number | null;
  total_sessions: number;
  active_days: number;
  best_streak_days: number;
  longest_session_seconds: number;
  average_session_seconds: number;
  distinct_games_played: number;
  peak_time_label: string;
  top_game: ReplayGameEntry | null;
  top_games: ReplayGameEntry[];
  chart: ReplayChartBucket[];
}

export interface PlaytimeRankTier {
  id: string;
  tier: number;
  name: string;
  minHours: number;
  maxHours: number | null;
  requirementLabel: string;
  accent: string;
  glow: string;
  icon: string;
}

export interface CollectorRankTier {
  id: string;
  tier: number;
  name: string;
  minGames: number;
  maxGames: number | null;
  requirementLabel: string;
  accent: string;
  glow: string;
  icon: string;
}

export type AchievementCategory = 'first_time' | 'playtime' | 'collection' | 'challenges';

export interface AchievementItem {
  id: string;
  category: AchievementCategory;
  title: string;
  description: string;
  icon: string;
  xp: number;
  unlocked: boolean;
  currentValue: number;
  targetValue: number;
  progressPct: number;
  progressLabel: string;
}

export interface PlayerClassificationItem {
  id: string;
  name: string;
  description: string;
  icon: string;
  accent: string;
  matched: boolean;
  isPrimary: boolean;
  statLabel: string;
}

export interface ProfileFrameItem {
  id: string;
  name: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
  unlockRequirement: string;
  accent: string;
  secondaryAccent: string;
  image?: string;
  styleVariant:
    | 'steel'
    | 'frost_image'
    | 'cosmic_image'
    | 'gold_image'
    | 'overlord_ember'
    | 'apex_prism'
    | 'eternal_aurora'
    | 'transcendent_solar';
  unlocked: boolean;
}

export interface ProfileCosmeticAsset {
  id: string;
  name: string;
  icon: string;
  unlockRequirement: string;
  accent: string;
  unlocked: boolean;
}

export interface GamerProfileSettings {
  displayName: string;
  equippedFrameId: string;
  equippedCrownId: string;
  equippedBannerId: string;
}

export interface ProgressionUnlockEvent {
  kind: 'playtime_rank' | 'collector_rank' | 'achievement';
  title: string;
  subtitle: string;
  icon: string;
}

export interface ProgressionData {
  profile: GamerProfileSettings;
  stats: {
    totalPlaytimeSeconds: number;
    totalPlaytimeHours: number;
    totalGames: number;
    totalSessions: number;
    distinctGamesPlayed: number;
    longestSessionSeconds: number;
    bestSingleDaySeconds: number;
    maxDailyStreak: number;
    maxSingleGameSeconds: number;
    favoriteCount: number;
    gamerXp: number;
    gamerLevel: number;
    levelProgressPct: number;
    xpForNextLevel: number;
    unlockedAchievementsCount: number;
    totalAchievementsCount: number;
  };
  playtimeRank: {
    current: PlaytimeRankTier;
    next: PlaytimeRankTier | null;
    progressPct: number;
    remainingSeconds: number;
    tiers: PlaytimeRankTier[];
  };
  collectorRank: {
    current: CollectorRankTier;
    next: CollectorRankTier | null;
    progressPct: number;
    remainingGames: number;
    tiers: CollectorRankTier[];
  };
  achievements: AchievementItem[];
  classifications: PlayerClassificationItem[];
  primaryClassification: PlayerClassificationItem;
  frames: ProfileFrameItem[];
  crowns: ProfileCosmeticAsset[];
  banners: ProfileCosmeticAsset[];
}
