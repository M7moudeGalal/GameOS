import type { Game } from '../types';

export type RouletteMode = 'neglected' | 'all' | 'favorites';

export interface WeightedGameCandidate {
  game: Game;
  weight: number;
  reason: string;
}

/**
 * Computes smart selection weights for Surprise Me / Game Roulette:
 * - 'neglected': strongly favors never-played games (5x), under-15m games (3.5x),
 *   and titles not played recently (up to 4x), while gently deprioritizing your most recent game.
 * - 'all': equal weight across the whole library.
 * - 'favorites': equal weight across starred favorites (falls back to all if < 1 favorite).
 */
export function computeRouletteWeights(
  games: Game[],
  mode: RouletteMode = 'neglected',
  nowMs: number = Date.now(),
  excludeGameId?: number | null
): WeightedGameCandidate[] {
  if (games.length === 0) return [];

  let pool = games;
  if (mode === 'favorites') {
    const favs = games.filter((g) => g.is_favorite);
    if (favs.length > 0) pool = favs;
  }

  // Avoid picking the exact same game twice in a row when 2+ games are in pool
  if (excludeGameId && pool.length > 1) {
    pool = pool.filter((g) => g.id !== excludeGameId);
  }

  if (mode === 'all' || mode === 'favorites') {
    return pool.map((game) => ({
      game,
      weight: 1,
      reason: mode === 'favorites' ? 'Pinned favorite' : 'Random library pick',
    }));
  }

  return pool.map((game) => {
    // Never played -> top priority!
    if (!game.last_played_at || game.playtime_seconds === 0) {
      return {
        game,
        weight: 5.5,
        reason: 'Never played yet — fresh adventure!',
      };
    }

    const lastMs = new Date(game.last_played_at).getTime();
    const hoursSincePlayed = Number.isNaN(lastMs)
      ? 999
      : Math.max(0, (nowMs - lastMs) / 3_600_000);
    const daysSincePlayed = hoursSincePlayed / 24;

    let weight = 1.0;
    let reason = 'Ready for a comeback';

    if (game.playtime_seconds < 900) {
      // Barely tried (< 15 min)
      weight += 3.0;
      reason = 'Barely tried — give it a real shot!';
    } else if (game.playtime_seconds < 3600) {
      weight += 1.5;
      reason = 'Under 1 hour played';
    }

    if (daysSincePlayed >= 14) {
      weight += 3.2;
      reason = `Not played in ${Math.floor(daysSincePlayed)} days`;
    } else if (daysSincePlayed >= 3) {
      weight += 2.0;
      reason = `Last played ${Math.floor(daysSincePlayed)} days ago`;
    } else if (hoursSincePlayed >= 12) {
      weight += 1.2;
      reason = `Haven't played in ${Math.floor(hoursSincePlayed)}h`;
    } else {
      // Played very recently -> lower weight so neglected titles shine
      weight = Math.max(0.45, weight * 0.45);
      reason = 'Recently played';
    }

    return { game, weight, reason };
  });
}

export function pickWeightedGame(
  candidates: WeightedGameCandidate[],
  rng: () => number = Math.random
): WeightedGameCandidate | null {
  if (candidates.length === 0) return null;
  const totalWeight = candidates.reduce((sum, c) => sum + Math.max(0.01, c.weight), 0);
  let r = rng() * totalWeight;
  for (const c of candidates) {
    r -= Math.max(0.01, c.weight);
    if (r <= 0) return c;
  }
  return candidates[candidates.length - 1];
}
