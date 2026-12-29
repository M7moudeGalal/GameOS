import type { ProgressionData, ReplayData } from '../types';
import { formatPlaytime, toLocalMediaUrl } from './format';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCoverCropped(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.clip();
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;
  let dx = x;
  let dy = y;
  if (imgRatio > boxRatio) {
    drawH = h;
    drawW = h * imgRatio;
    dx = x - (drawW - w) / 2;
  } else {
    drawW = w;
    drawH = w / imgRatio;
    dy = y - (drawH - h) / 2;
  }
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) {
    t = t.slice(0, -1);
  }
  return `${t}…`;
}

/**
 * Renders a crisp 1200x675 (16:9 HD) shareable GameOS Replay poster directly onto an
 * offscreen HTML5 Canvas so the user can save it as a PNG or paste straight into Discord.
 */
export async function renderReplayShareCardPng(
  replay: ReplayData,
  progression: ProgressionData | null
): Promise<string> {
  const W = 1200;
  const H = 675;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  // Load images in parallel
  const topCoverUrl = replay.top_game ? toLocalMediaUrl(replay.top_game.cover_path) : null;
  const [logoImg, topCoverImg, playtimeBadgeImg, collectorBadgeImg, personalityImg] =
    await Promise.all([
      loadImage('./assets/brand/logo-emblem.png'),
      topCoverUrl ? loadImage(topCoverUrl) : Promise.resolve(null),
      progression ? loadImage(progression.playtimeRank.current.icon) : Promise.resolve(null),
      progression ? loadImage(progression.collectorRank.current.icon) : Promise.resolve(null),
      progression ? loadImage(progression.primaryClassification.icon) : Promise.resolve(null),
    ]);

  // 1. Deep Cosmic Background Gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#070a14');
  bg.addColorStop(0.5, '#0c1124');
  bg.addColorStop(1, '#090b18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Ambient neon glows
  const glow1 = ctx.createRadialGradient(180, 120, 10, 180, 120, 420);
  glow1.addColorStop(0, 'rgba(99, 102, 241, 0.28)');
  glow1.addColorStop(1, 'rgba(99, 102, 241, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(1040, 560, 10, 1040, 560, 440);
  glow2.addColorStop(0, 'rgba(34, 211, 238, 0.22)');
  glow2.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Subtle top neon accent bar
  const topBar = ctx.createLinearGradient(0, 0, W, 0);
  topBar.addColorStop(0, '#6366f1');
  topBar.addColorStop(0.5, '#c084fc');
  topBar.addColorStop(1, '#22d3ee');
  ctx.fillStyle = topBar;
  ctx.fillRect(0, 0, W, 5);

  // Outer card frame border
  drawRoundedRect(ctx, 22, 22, W - 44, H - 44, 26);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 2. Header Row: Brand Logo + Replay Title + Gamer Tag
  if (logoImg) {
    ctx.drawImage(logoImg, 48, 42, 56, 56);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 28px "Segoe UI", Inter, sans-serif';
  ctx.fillText(`GameOS ${replay.title}`, 118, 69);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 15px "Segoe UI", Inter, sans-serif';
  ctx.fillText(replay.date_range_label.toUpperCase(), 118, 93);

  // Gamer Tag Pill on top right
  const gamerName = progression?.profile.displayName || 'Player';
  const gamerLevel = progression?.stats.gamerLevel ?? 1;
  const tagText = `${gamerName}  •  LV.${gamerLevel}`;
  ctx.font = '700 16px "Segoe UI", Inter, sans-serif';
  const tagW = Math.min(340, ctx.measureText(tagText).width + 44);
  drawRoundedRect(ctx, W - 48 - tagW, 48, tagW, 42, 21);
  ctx.fillStyle = 'rgba(99, 102, 241, 0.18)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(129, 140, 248, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#e0e7ff';
  ctx.textAlign = 'center';
  ctx.fillText(truncateText(ctx, tagText, tagW - 24), W - 48 - tagW / 2, 75);
  ctx.textAlign = 'left';

  // 3. LEFT COLUMN: #1 Top Game Hero Card + Top Games List
  const leftX = 48;
  const leftW = 560;

  // Top Game Hero Card
  drawRoundedRect(ctx, leftX, 122, leftW, 250, 22);
  ctx.fillStyle = '#111629';
  ctx.fill();
  if (topCoverImg) {
    drawCoverCropped(ctx, topCoverImg, leftX, 122, leftW, 250, 22);
    const scrim = ctx.createLinearGradient(leftX, 122, leftX, 372);
    scrim.addColorStop(0, 'rgba(7, 10, 20, 0.25)');
    scrim.addColorStop(0.55, 'rgba(7, 10, 20, 0.72)');
    scrim.addColorStop(1, 'rgba(7, 10, 20, 0.96)');
    drawRoundedRect(ctx, leftX, 122, leftW, 250, 22);
    ctx.fillStyle = scrim;
    ctx.fill();
  }
  drawRoundedRect(ctx, leftX, 122, leftW, 250, 22);
  ctx.strokeStyle = 'rgba(99, 102, 241, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // #1 Badge Pill
  drawRoundedRect(ctx, leftX + 20, 142, 164, 28, 14);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#fde68a';
  ctx.font = '800 12px "Segoe UI", Inter, sans-serif';
  ctx.fillText('★  #1 MOST PLAYED', leftX + 34, 160);

  if (replay.top_game) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px "Segoe UI", Inter, sans-serif';
    ctx.fillText(truncateText(ctx, replay.top_game.game_name, leftW - 44), leftX + 22, 310);

    ctx.fillStyle = '#67e8f9';
    ctx.font = '800 20px "Segoe UI", Inter, sans-serif';
    const topLine = `${formatPlaytime(replay.top_game.total_seconds)}  •  ${replay.top_game.session_count} ${
      replay.top_game.session_count === 1 ? 'session' : 'sessions'
    }  •  ${replay.top_game.share_pct}% of playtime`;
    ctx.fillText(topLine, leftX + 22, 344);
  } else {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '800 26px "Segoe UI", Inter, sans-serif';
    ctx.fillText('No sessions in this period yet', leftX + 22, 315);
  }

  // Top Games Leaderboard Card
  drawRoundedRect(ctx, leftX, 392, leftW, 215, 22);
  ctx.fillStyle = 'rgba(15, 22, 40, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '800 14px "Segoe UI", Inter, sans-serif';
  ctx.fillText('TOP PLAYED GAMES', leftX + 22, 422);

  const listGames = replay.top_games.slice(0, 4);
  const maxGameSec = Math.max(1, listGames[0]?.total_seconds ?? 1);
  if (listGames.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '600 15px "Segoe UI", Inter, sans-serif';
    ctx.fillText('Launch any game to populate your Replay leaderboard.', leftX + 22, 470);
  } else {
    listGames.forEach((g, idx) => {
      const rowY = 448 + idx * 38;
      ctx.fillStyle = idx === 0 ? '#fbbf24' : '#94a3b8';
      ctx.font = '800 14px "Segoe UI", Inter, sans-serif';
      ctx.fillText(`#${idx + 1}`, leftX + 22, rowY);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 15px "Segoe UI", Inter, sans-serif';
      ctx.fillText(truncateText(ctx, g.game_name, 260), leftX + 54, rowY);

      ctx.fillStyle = '#67e8f9';
      ctx.font = '700 14px Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(formatPlaytime(g.total_seconds), leftX + leftW - 22, rowY);
      ctx.textAlign = 'left';

      // Progress bar
      const barX = leftX + 54;
      const barW = leftW - 76;
      const barY = rowY + 9;
      drawRoundedRect(ctx, barX, barY, barW, 6, 3);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
      ctx.fill();

      const fillW = Math.max(12, Math.round((g.total_seconds / maxGameSec) * barW));
      drawRoundedRect(ctx, barX, barY, fillW, 6, 3);
      const barGrad = ctx.createLinearGradient(barX, 0, barX + fillW, 0);
      barGrad.addColorStop(0, idx === 0 ? '#f59e0b' : '#6366f1');
      barGrad.addColorStop(1, '#22d3ee');
      ctx.fillStyle = barGrad;
      ctx.fill();
    });
  }

  // 4. RIGHT COLUMN: 4 Big KPI Stat Tiles + Ranks/Achievements Showcase
  const rightX = 632;
  const rightW = W - 48 - rightX; // 520px
  const tileGap = 16;
  const tileW = (rightW - tileGap) / 2;
  const tileH = 117;

  const kpis = [
    {
      label: 'TOTAL PLAYTIME',
      value: replay.total_seconds > 0 ? formatPlaytime(replay.total_seconds) : '0m',
      sub:
        replay.delta_pct !== null
          ? `${replay.delta_pct >= 0 ? '+' : ''}${replay.delta_pct}% vs prior period`
          : `${replay.distinct_games_played} games played`,
      accent: '#818cf8',
    },
    {
      label: 'PLAY SESSIONS',
      value: String(replay.total_sessions),
      sub: `${replay.active_days} active ${replay.active_days === 1 ? 'day' : 'days'}`,
      accent: '#22d3ee',
    },
    {
      label: 'LONGEST RUN',
      value: replay.longest_session_seconds > 0 ? formatPlaytime(replay.longest_session_seconds) : '0m',
      sub: `Best streak: ${replay.best_streak_days}d`,
      accent: '#34d399',
    },
    {
      label: 'ACHIEVEMENTS',
      value: progression
        ? `${progression.stats.unlockedAchievementsCount} / ${progression.stats.totalAchievementsCount}`
        : '0 / 16',
      sub: progression ? `${progression.stats.gamerXp.toLocaleString()} Total XP` : '',
      accent: '#fbbf24',
    },
  ];

  kpis.forEach((kpi, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const tx = rightX + col * (tileW + tileGap);
    const ty = 122 + row * (tileH + tileGap);

    drawRoundedRect(ctx, tx, ty, tileW, tileH, 20);
    ctx.fillStyle = 'rgba(15, 22, 40, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 11px "Segoe UI", Inter, sans-serif';
    ctx.fillText(kpi.label, tx + 20, ty + 30);

    ctx.fillStyle = kpi.accent;
    ctx.font = '900 32px "Segoe UI", Inter, sans-serif';
    ctx.fillText(kpi.value, tx + 20, ty + 72);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 12px "Segoe UI", Inter, sans-serif';
    ctx.fillText(truncateText(ctx, kpi.sub, tileW - 36), tx + 20, ty + 98);
  });

  // Ranks & Personality Showcase Card
  drawRoundedRect(ctx, rightX, 392, rightW, 215, 22);
  ctx.fillStyle = 'rgba(15, 22, 40, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(129, 140, 248, 0.28)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '800 14px "Segoe UI", Inter, sans-serif';
  ctx.fillText('RANKS & GAMING IDENTITY', rightX + 22, 422);

  const badgeCols = [
    {
      img: playtimeBadgeImg,
      title: progression?.playtimeRank.current.name ?? 'Rookie',
      sub: 'Playtime Rank',
      color: progression?.playtimeRank.current.accent ?? '#94a3b8',
    },
    {
      img: collectorBadgeImg,
      title: progression?.collectorRank.current.name ?? 'Starter',
      sub: 'Collector Rank',
      color: progression?.collectorRank.current.accent ?? '#22d3ee',
    },
    {
      img: personalityImg,
      title: progression?.primaryClassification.name ?? 'Casual Gamer',
      sub: 'Personality',
      color: progression?.primaryClassification.accent ?? '#c084fc',
    },
  ];

  const colW = (rightW - 44) / 3;
  badgeCols.forEach((b, idx) => {
    const cx = rightX + 22 + colW * idx + colW / 2;
    if (b.img) {
      ctx.drawImage(b.img, cx - 42, 444, 84, 84);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = b.color;
    ctx.font = '800 15px "Segoe UI", Inter, sans-serif';
    ctx.fillText(truncateText(ctx, b.title, colW - 8), cx, 554);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 12px "Segoe UI", Inter, sans-serif';
    ctx.fillText(b.sub, cx, 575);
  });
  ctx.textAlign = 'left';

  // 5. Footer Watermark
  ctx.fillStyle = '#64748b';
  ctx.font = '700 13px "Segoe UI", Inter, sans-serif';
  ctx.fillText('GAMEOS  •  PLAY  •  TRACK  •  ACHIEVE', 48, H - 36);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 13px "Segoe UI", Inter, sans-serif';
  ctx.fillText(`Peak Time: ${replay.peak_time_label}`, W - 48, H - 36);
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}
