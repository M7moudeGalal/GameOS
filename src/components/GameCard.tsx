import { motion } from 'framer-motion';
import { Clock, Play, ShieldCheck, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Game } from '../types';
import { formatLastPlayed, formatPlaytime, getCoverGradient, toLocalMediaUrl } from '../utils/format';

interface GameCardProps {
  game: Game;
  index?: number;
  isRunning: boolean;
  onOpen: (gameId: number) => void;
  onPlay: (gameId: number) => void;
  onToggleFavorite: (gameId: number) => void;
}

export function GameCard({
  game,
  index = 0,
  isRunning,
  onOpen,
  onPlay,
  onToggleFavorite,
}: GameCardProps) {
  const [imgError, setImgError] = useState(false);
  const [mousePos, setMousePos] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  useEffect(() => {
    setImgError(false);
  }, [game.cover_path]);

  const coverUrl = !imgError ? toLocalMediaUrl(game.cover_path) : null;
  const gradient = getCoverGradient(game.name);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMousePos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  };

  const storeLabel = game.launch_uri?.startsWith('com.epicgames.launcher://')
    ? 'EPIC'
    : game.launch_uri?.startsWith('steam://')
    ? 'STEAM'
    : null;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94 }}
      transition={{
        duration: 0.35,
        delay: Math.min(index * 0.045, 0.3),
        ease: [0.22, 1, 0.36, 1],
      }}
      whileHover={{ y: -6 }}
      whileTap={{ scale: 0.985 }}
      onClick={() => onOpen(game.id)}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setMousePos((prev) => ({ ...prev, active: false }))}
      data-game-card="true"
      data-game-id={game.id}
      className="group relative rounded-2xl border border-slate-800/80 bg-[#111622]/90 backdrop-blur-sm overflow-hidden cursor-pointer flex flex-col shadow-lg shadow-black/30 hover:border-indigo-400/50 hover:shadow-2xl hover:shadow-indigo-950/50 transition-colors duration-300"
    >
      {/* Dynamic Cursor Spotlight Glow */}
      <div
        className="pointer-events-none absolute -inset-px rounded-2xl transition-opacity duration-300 z-20"
        style={{
          opacity: mousePos.active ? 1 : 0,
          background: `radial-gradient(280px circle at ${mousePos.x}px ${mousePos.y}px, rgba(99, 102, 241, 0.22), rgba(34, 211, 238, 0.08) 45%, transparent 75%)`,
        }}
      />

      {/* Cover Artwork */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-950">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={game.name}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"
          />
        ) : (
          <div
            className={`w-full h-full bg-gradient-to-br ${gradient} flex items-center justify-center relative overflow-hidden`}
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.12),transparent_55%)]" />
            <span className="text-4xl font-black tracking-tight text-white/30 select-none transition-transform duration-500 group-hover:scale-110">
              {game.name.slice(0, 2).toUpperCase()}
            </span>
          </div>
        )}

        {/* Cinematic Gradient Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#111622] via-[#111622]/20 to-black/35" />

        {/* Top Row: Status & Store Badges + Favorite */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between z-10">
          <div className="flex items-center gap-1.5">
            {isRunning ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/40">
                <span className="flex items-end gap-[2px] h-2.5">
                  <span className="w-[2px] h-full bg-slate-950 rounded-full eq-bar-1 origin-bottom" />
                  <span className="w-[2px] h-full bg-slate-950 rounded-full eq-bar-2 origin-bottom" />
                  <span className="w-[2px] h-full bg-slate-950 rounded-full eq-bar-3 origin-bottom" />
                </span>
                Running
              </span>
            ) : (
              storeLabel && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider bg-black/55 backdrop-blur-md text-slate-200 border border-white/10">
                  {storeLabel}
                </span>
              )
            )}
            {game.has_anticheat && !isRunning && (
              <span
                title={`Protected (${game.anticheat_name ?? 'Anti-Cheat'})`}
                className="p-1 rounded-md bg-emerald-500/20 backdrop-blur-md text-emerald-300 border border-emerald-400/30"
              >
                <ShieldCheck className="w-3 h-3" />
              </span>
            )}
          </div>

          <motion.button
            whileHover={{ scale: 1.12 }}
            whileTap={{ scale: 0.9 }}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(game.id);
            }}
            className={`p-1.5 rounded-lg backdrop-blur-md transition-all cursor-pointer ${
              game.is_favorite
                ? 'bg-amber-500/25 text-amber-300 border border-amber-400/40 shadow-md shadow-amber-500/20'
                : 'bg-black/45 text-slate-300 opacity-0 group-hover:opacity-100 hover:bg-black/70 hover:text-amber-300 border border-white/10'
            }`}
            title={game.is_favorite ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Star className={`w-3.5 h-3.5 ${game.is_favorite ? 'fill-amber-400' : ''}`} />
          </motion.button>
        </div>

        {/* Hover Quick Play Button */}
        <motion.button
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.94 }}
          onClick={(e) => {
            e.stopPropagation();
            if (!isRunning) onPlay(game.id);
          }}
          disabled={isRunning}
          className={`btn-shine absolute bottom-3 right-3 z-20 flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-xl transition-all duration-250 cursor-pointer ${
            isRunning
              ? 'bg-emerald-500/95 text-slate-950 cursor-default shadow-emerald-500/30'
              : 'bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-white shadow-indigo-600/40 opacity-90 sm:opacity-0 sm:translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0'
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{isRunning ? 'Active' : 'Play'}</span>
        </motion.button>
      </div>

      {/* Metadata */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-2.5 relative z-10">
        <h3 className="text-[15px] font-bold text-slate-100 truncate group-hover:text-white transition-colors">
          {game.name}
        </h3>

        <div className="flex items-center justify-between text-xs text-slate-400 pt-2.5 border-t border-slate-800/70">
          <span className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-indigo-400/80" />
            <span className="font-medium text-slate-300">
              {formatPlaytime(game.playtime_seconds)}
            </span>
          </span>

          {game.has_anticheat ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/12 text-emerald-300 border border-emerald-500/20">
              <ShieldCheck className="w-3 h-3" />
              Safe
            </span>
          ) : (
            <span className="text-[11px] text-slate-500 truncate max-w-[110px]">
              {formatLastPlayed(game.last_played_at)}
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}
