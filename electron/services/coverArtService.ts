import fs from 'node:fs';
import path from 'node:path';
import type { GamesRepo } from '../db/gamesRepo';
import type { Game } from '../types';

const REQUEST_HEADERS = {
  'User-Agent': 'GameOSLauncher/1.0 (+https://github.com/gameos-launcher)',
  Accept: 'application/json, image/*;q=0.9',
};

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’®™:]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractSteamAppIdFromUri(launchUri: string): string | null {
  const match = launchUri.match(/steam:\/\/rungameid\/(\d+)/i);
  return match ? match[1] : null;
}

function extensionFromUrlOrContentType(url: string, contentType: string | null): string {
  if (contentType) {
    if (contentType.includes('webp')) return '.webp';
    if (contentType.includes('png')) return '.png';
    if (contentType.includes('jpeg') || contentType.includes('jpg')) return '.jpg';
  }
  const cleanUrl = url.split('?')[0].toLowerCase();
  if (cleanUrl.endsWith('.png')) return '.png';
  if (cleanUrl.endsWith('.webp')) return '.webp';
  return '.jpg';
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: REQUEST_HEADERS, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveSteamImageUrl(appid: string): Promise<string | null> {
  // Prefer official Steam appdetails header_image (always up-to-date signed CDN path)
  const details = await fetchJsonWithTimeout<
    Record<string, { success?: boolean; data?: { header_image?: string; background?: string } }>
  >(`https://store.steampowered.com/api/appdetails?appids=${encodeURIComponent(appid)}`);

  const data = details?.[appid]?.data;
  if (data?.header_image) {
    return data.header_image;
  }

  // Fallback to standard Steam CDN paths
  const fallbacks = [
    `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appid}/header.jpg`,
    `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg`,
  ];
  for (const url of fallbacks) {
    try {
      const head = await fetch(url, { method: 'HEAD', headers: REQUEST_HEADERS });
      if (head.ok) return url;
    } catch {
      // Try next
    }
  }
  return null;
}

async function searchSteamImageByName(gameName: string): Promise<string | null> {
  const search = await fetchJsonWithTimeout<{
    items?: Array<{ id?: number; name?: string; tiny_image?: string }>;
  }>(
    `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
      gameName
    )}&l=english&cc=US`
  );

  const items = search?.items ?? [];
  if (items.length === 0) return null;

  const targetNorm = gameName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const best =
    items.find((it) => {
      const norm = (it.name ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
      return norm === targetNorm || norm.includes(targetNorm) || targetNorm.includes(norm);
    }) ?? items[0];

  if (best?.id) {
    const hd = await resolveSteamImageUrl(String(best.id));
    if (hd) return hd;
  }
  return best?.tiny_image ?? null;
}

async function resolveEpicStoreImageUrl(gameName: string): Promise<string | null> {
  const slug = toSlug(gameName);
  if (!slug) return null;

  const data = await fetchJsonWithTimeout<{
    pages?: Array<{
      data?: {
        hero?: { backgroundImageUrl?: string; portraitBackgroundImageUrl?: string };
        about?: { image?: { src?: string } };
        carousel?: { items?: Array<{ image?: { src?: string } }> };
      };
    }>;
  }>(`https://store-content.ak.epicgames.com/api/en-US/content/products/${encodeURIComponent(slug)}`);

  const pageData = data?.pages?.[0]?.data;
  if (!pageData) return null;

  return (
    pageData.hero?.backgroundImageUrl ||
    pageData.carousel?.items?.[0]?.image?.src ||
    pageData.about?.image?.src ||
    pageData.hero?.portraitBackgroundImageUrl ||
    null
  );
}

async function searchItunesImageUrl(gameName: string): Promise<string | null> {
  const data = await fetchJsonWithTimeout<{
    results?: Array<{ trackName?: string; artworkUrl512?: string; artworkUrl100?: string }>;
  }>(
    `https://itunes.apple.com/search?term=${encodeURIComponent(gameName)}&entity=software&limit=3`
  );
  const first = data?.results?.[0];
  if (!first) return null;
  if (first.artworkUrl512) return first.artworkUrl512;
  if (first.artworkUrl100) return first.artworkUrl100.replace('100x100bb', '512x512bb');
  return null;
}

export class CoverArtService {
  private readonly coversDir: string;

  constructor(
    private readonly gamesRepo: GamesRepo,
    userDataDir: string
  ) {
    this.coversDir = path.join(userDataDir, 'covers');
    fs.mkdirSync(this.coversDir, { recursive: true });
  }

  getCoversDir(): string {
    return this.coversDir;
  }

  async resolveRemoteArtworkUrl(game: Pick<Game, 'name' | 'launch_uri'>): Promise<string | null> {
    const uri = game.launch_uri || '';

    // 1. Direct Steam AppID lookup
    const steamAppId = extractSteamAppIdFromUri(uri);
    if (steamAppId) {
      const url = await resolveSteamImageUrl(steamAppId);
      if (url) return url;
    }

    // 2. Epic Games Store official high-res product hero/blade artwork
    if (uri.startsWith('com.epicgames.launcher://')) {
      const epicUrl = await resolveEpicStoreImageUrl(game.name);
      if (epicUrl) return epicUrl;
    }

    // 3. Steam Store search by title (works great for standalone/folder games like R.E.P.O)
    const steamSearchUrl = await searchSteamImageByName(game.name);
    if (steamSearchUrl) return steamSearchUrl;

    // 4. Epic Games Store fallback for non-Steam PC games (e.g. Fortnite, Alan Wake 2)
    const epicFallback = await resolveEpicStoreImageUrl(game.name);
    if (epicFallback) return epicFallback;

    // 5. iTunes 512x512 fallback
    return searchItunesImageUrl(game.name);
  }

  async fetchAndCacheCoverForGame(gameId: number, force = false): Promise<Game | null> {
    const game = this.gamesRepo.getById(gameId);
    if (!game) return null;

    if (!force && game.cover_path && fs.existsSync(game.cover_path)) {
      return game;
    }

    const imageUrl = await this.resolveRemoteArtworkUrl(game);
    if (!imageUrl) return game;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(imageUrl, { headers: REQUEST_HEADERS, signal: controller.signal });
      if (!res.ok) return game;

      const arrayBuf = await res.arrayBuffer();
      if (arrayBuf.byteLength < 1024) return game;

      const ext = extensionFromUrlOrContentType(imageUrl, res.headers.get('content-type'));
      const destPath = path.join(this.coversDir, `game_${game.id}${ext}`);
      fs.mkdirSync(this.coversDir, { recursive: true });
      fs.writeFileSync(destPath, Buffer.from(arrayBuf));

      return this.gamesRepo.update(game.id, { cover_path: destPath });
    } catch {
      return game;
    } finally {
      clearTimeout(timer);
    }
  }

  async fetchMissingCovers(onGameUpdated?: (game: Game) => void): Promise<Game[]> {
    const games = this.gamesRepo.getAll();
    const missing = games.filter((g) => !g.cover_path || !fs.existsSync(g.cover_path));
    const updated: Game[] = [];

    await Promise.all(
      missing.map(async (game) => {
        const refreshed = await this.fetchAndCacheCoverForGame(game.id, false);
        if (refreshed && refreshed.cover_path && refreshed.cover_path !== game.cover_path) {
          updated.push(refreshed);
          onGameUpdated?.(refreshed);
        }
      })
    );

    return updated;
  }
}
