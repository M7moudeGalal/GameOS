import { AnimatePresence, motion } from 'framer-motion';
import {
  Clock,
  Dices,
  ExternalLink,
  Play,
  RotateCw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Game } from '../types';
import { formatLastPlayed, formatPlaytime, getCoverGradient, toLocalMediaUrl } from '../utils/format';
import {
  computeRouletteWeights,
  pickWeightedGame,
  type RouletteMode,
  type WeightedGameCandidate,
} from '../utils/roulettePicker';

interface SurpriseMeModalProps {
  open: boolean;
  games: Game[];
  onClose: () => void;
  onPlayGame: (gameId: number) => void;
  onSelectGame: (gameId: number) => void;
}

const CARD_WIDTH = 176;
const CARD_GAP = 14;
const ITEM_STRIDE = CARD_WIDTH + CARD_GAP;
const REEL_LENGTH = 44;
const WINNER_INDEX = 36;

function playRouletteTick(audioCtxRef: React.MutableRefObject<AudioContext | null>, isWin = false) {
  try {
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) audioCtxRef.current = new Ctx();
    }
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (isWin) {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.setValueAtTime(659.25, now + 0.08); // E5
      osc.frequency.setValueAtTime(783.99, now + 0.16); // G5
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.start(now);
      osc.stop(now + 0.44);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.025);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      osc.start(now);
      osc.stop(now + 0.035);
    }
  } catch {
    // Ignore audio errors on muted profiles
  }
}

export function SurpriseMeModal({
  open,
  games,
  onClose,
  onPlayGame,
  onSelectGame,
}: SurpriseMeModalProps) {
  const [mode, setMode] = useState<RouletteMode>('neglected');
  const [soundOn, setSoundOn] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [reelItems, setReelItems] = useState<Game[]>([]);
  const [translateX, setTranslateX] = useState(0);
  const [winner, setWinner] = useState<WeightedGameCandidate | null>(null);
  const [spinCount, setSpinCount] = useState(0);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const lastWinnerIdRef = useRef<number | null>(null);

  const favoriteCount = useMemo(() => games.filter((g) => g.is_favorite).length, [games]);

  const startSpin = useCallback(
    (targetMode: RouletteMode = mode) => {
      if (games.length === 0) return;
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);

      const candidates = computeRouletteWeights(
        games,
        targetMode,
        Date.now(),
        lastWinnerIdRef.current
      );
      const picked = pickWeightedGame(candidates);
      if (!picked) return;

      lastWinnerIdRef.current = picked.game.id;

      // Build visual reel populated from weighted candidates with picked winner placed at WINNER_INDEX
      const nextReel: Game[] = [];
      for (let i = 0; i < REEL_LENGTH; i++) {
        if (i === WINNER_INDEX) {
          nextReel.push(picked.game);
        } else {
          const randItem = pickWeightedGame(candidates)?.game ?? games[i % games.length];
          nextReel.push(randItem);
        }
      }

      setReelItems(nextReel);
      setWinner(null);
      setSpinning(true);
      setSpinCount((c) => c + 1);

      const viewportWidth = viewportRef.current?.clientWidth || 720;
      const centerOffset = viewportWidth / 2 - CARD_WIDTH / 2;
      // Add subtle random sub-card jitter so it feels organic while still landing squarely on the winner
      const jitter = (Math.random() - 0.5) * (CARD_WIDTH * 0.42);
      const startX = centerOffset - ITEM_STRIDE * 2;
      const targetX = centerOffset - WINNER_INDEX * ITEM_STRIDE + jitter;

      setTranslateX(startX);

      const durationMs = 3900;
      const startTs = performance.now();
      let lastTickIndex = -1;

      const animate = (now: number) => {
        const elapsed = now - startTs;
        const t = Math.min(1, elapsed / durationMs);
        // Quartic ease-out for authentic roulette deceleration
        const eased = 1 - Math.pow(1 - t, 4.2);
        const curX = startX + (targetX - startX) * eased;
        setTranslateX(curX);

        const passedIndex = Math.floor((centerOffset - curX + CARD_WIDTH / 2) / ITEM_STRIDE);
        if (passedIndex !== lastTickIndex) {
          lastTickIndex = passedIndex;
          if (soundOn) playRouletteTick(audioCtxRef, false);
        }

        if (t < 1) {
          rafRef.current = window.requestAnimationFrame(animate);
        } else {
          setSpinning(false);
          setWinner(picked);
          if (soundOn) playRouletteTick(audioCtxRef, true);
        }
      };

      rafRef.current = window.requestAnimationFrame(animate);
    },
    [games, mode, soundOn]
  );

  // Auto-populate initial preview reel when opened and auto-spin once!
  useEffect(() => {
    if (!open) {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      setSpinning(false);
      return;
    }
    const timer = window.setTimeout(() => {
      startSpin(mode);
    }, 140);
    return () => {
      window.clearTimeout(timer);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [open]);

  const winnerCover = winner ? toLocalMediaUrl(winner.game.cover_path) : null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl rounded-3xl border border-indigo-500/35 bg-gradient-to-b from-[#15122b] via-[#0e1222] to-[#080c17] shadow-2xl shadow-indigo-950/60 overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-fuchsia-500/25 to-indigo-500/25 border border-fuchsia-400/35 flex items-center justify-center text-fuchsia-300">
                  <Dices className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
                    <span>Game Roulette</span>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-400/35">
                      Surprise Me
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400">
                    Smart picker that highlights unplayed &amp; dusty games in your library
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSoundOn((v) => !v)}
                  title={soundOn ? 'Mute roulette ticks' : 'Enable roulette ticks'}
                  className="p-2 rounded-xl bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  {soundOn ? <Volume2 className="w-4 h-4 text-cyan-300" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Mode Selector Pills */}
            <div className="px-6 pt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-black/40 border border-white/10">
                {(
                  [
                    { id: 'neglected', label: 'Unplayed & Dusty First' },
                    { id: 'all', label: 'All Library Random' },
                    ...(favoriteCount > 0 ? [{ id: 'favorites' as RouletteMode, label: 'Favorites Only' }] : []),
                  ] as Array<{ id: RouletteMode; label: string }>
                ).map((opt) => {
                  const active = mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      disabled={spinning}
                      onClick={() => setMode(opt.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-gradient-to-r from-fuchsia-600 to-indigo-600 text-white shadow'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <span className="text-xs text-slate-400 font-mono">
                {games.length} {games.length === 1 ? 'title' : 'titles'} in pool
              </span>
            </div>

            {/* Horizontal Roulette Track */}
            <div className="px-6 py-6">
              <div
                ref={viewportRef}
                className="relative h-44 rounded-2xl border border-indigo-400/30 bg-[#070a14] overflow-hidden shadow-inner"
              >
                {/* Left & Right edge fades */}
                <div className="pointer-events-none absolute inset-y-0 left-0 w-24 z-20 bg-gradient-to-r from-[#070a14] to-transparent" />
                <div className="pointer-events-none absolute inset-y-0 right-0 w-24 z-20 bg-gradient-to-l from-[#070a14] to-transparent" />

                {/* Glowing Center Selector Needle */}
                <div className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center justify-between">
                  <div className="w-0 h-0 border-l-[8px] border-r-[8px] border-t-[10px] border-l-transparent border-r-transparent border-t-cyan-300 drop-shadow-[0_0_8px_rgba(34,211,238,0.9)]" />
                  <div className="w-[2.5px] flex-1 bg-gradient-to-b from-cyan-300 via-fuchsia-400 to-cyan-300 shadow-[0_0_14px_rgba(232,121,249,0.9)]" />
                  <div className="w-0 h-0 border-l-[8px] border-r-[8px] border-b-[10px] border-l-transparent border-r-transparent border-b-cyan-300 drop-shadow-[0_0_8px_rgba(34,211,238,0.9)]" />
                </div>

                {/* Sliding Reel Strip */}
                <div
                  key={spinCount}
                  className="absolute top-1/2 -translate-y-1/2 left-0 flex items-center will-change-transform"
                  style={{
                    gap: `${CARD_GAP}px`,
                    transform: `translate3d(${translateX}px, 0, 0)`,
                  }}
                >
                  {reelItems.map((item, idx) => {
                    const cover = toLocalMediaUrl(item.cover_path);
                    const grad = getCoverGradient(item.name);
                    const isWinnerSlot = !spinning && winner && idx === WINNER_INDEX;
                    return (
                      <div
                        key={`${idx}-${item.id}`}
                        style={{ width: `${CARD_WIDTH}px` }}
                        className={`shrink-0 rounded-xl overflow-hidden border transition-all duration-300 ${
                          isWinnerSlot
                            ? 'border-cyan-300 ring-2 ring-cyan-400/60 scale-105 shadow-xl shadow-cyan-500/35'
                            : 'border-slate-700/70 bg-slate-900/90 opacity-85'
                        }`}
                      >
                        <div className="aspect-[16/9] w-full bg-slate-950 overflow-hidden relative">
                          {cover ? (
                            <img src={cover} alt={item.name} className="w-full h-full object-cover" />
                          ) : (
                            <div
                              className={`w-full h-full bg-gradient-to-br ${grad} flex items-center justify-center text-lg font-black text-white/40`}
                            >
                              {item.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                        </div>
                        <div className="px-2.5 py-2 bg-[#111626]">
                          <p className="text-xs font-bold text-white truncate">{item.name}</p>
                          <p className="text-[10px] text-slate-400 truncate mt-0.5">
                            {formatPlaytime(item.playtime_seconds)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Result Spotlight & Action Footer */}
            <div className="px-6 pb-6">
              {winner && !spinning ? (
                <motion.div
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className="rounded-2xl border border-cyan-400/40 bg-gradient-to-r from-indigo-950/70 via-[#12182d] to-fuchsia-950/50 p-4 flex flex-wrap items-center justify-between gap-4 shadow-xl"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-24 aspect-[16/10] rounded-xl overflow-hidden border border-white/20 shrink-0 bg-slate-900 shadow-lg">
                      {winnerCover ? (
                        <img
                          src={winnerCover}
                          alt={winner.game.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div
                          className={`w-full h-full bg-gradient-to-br ${getCoverGradient(
                            winner.game.name
                          )}`}
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                        <Sparkles className="w-3 h-3" />
                        <span>{winner.reason}</span>
                      </span>
                      <h3 className="text-xl font-black text-white truncate mt-0.5">
                        {winner.game.name}
                      </h3>
                      <p className="text-xs text-slate-400 flex items-center gap-3 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-indigo-400" />
                          {formatPlaytime(winner.game.playtime_seconds)}
                        </span>
                        <span>Last played: {formatLastPlayed(winner.game.last_played_at)}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <motion.button
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => {
                        onPlayGame(winner.game.id);
                        onClose();
                      }}
                      className="btn-shine relative inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-extrabold bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-500 text-white shadow-lg shadow-indigo-600/35 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Play Now</span>
                    </motion.button>

                    <button
                      onClick={() => {
                        onSelectGame(winner.game.id);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Details</span>
                    </button>

                    <motion.button
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => startSpin(mode)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-fuchsia-600/25 hover:bg-fuchsia-600/35 border border-fuchsia-400/40 text-fuchsia-200 transition-colors cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Spin Again</span>
                    </motion.button>
                  </div>
                </motion.div>
              ) : (
                <div className="flex items-center justify-center py-3">
                  <motion.button
                    whileHover={!spinning ? { scale: 1.04 } : undefined}
                    whileTap={!spinning ? { scale: 0.96 } : undefined}
                    disabled={spinning || games.length === 0}
                    onClick={() => startSpin(mode)}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-extrabold bg-gradient-to-r from-fuchsia-600 via-indigo-600 to-cyan-500 text-white shadow-xl shadow-fuchsia-900/40 disabled:opacity-60 cursor-pointer"
                  >
                    <Dices className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} />
                    <span>{spinning ? 'Picking your next game...' : 'Spin Roulette'}</span>
                  </motion.button>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
