import { motion } from 'framer-motion';
import {
  Award,
  Check,
  Clock,
  Crown,
  Edit3,
  Flame,
  Gamepad2,
  Lock,
  Sparkles,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import { RankAvatarFrame } from '../components/RankAvatarFrame';
import type {
  AchievementCategory,
  GamerProfileSettings,
  ProgressionData,
} from '../types';
import { formatPlaytime } from '../utils/format';

interface RanksPageProps {
  progression: ProgressionData | null;
  onUpdateProfile: (patch: Partial<GamerProfileSettings>) => Promise<void>;
}

type RanksTab = 'ranks' | 'achievements' | 'personalities' | 'locker';

const CATEGORY_META: Record<
  AchievementCategory,
  { label: string; border: string; headerBg: string; accent: string; pill: string }
> = {
  first_time: {
    label: 'First-Time',
    border: 'border-sky-500/30',
    headerBg: 'from-sky-500/20 to-blue-600/5',
    accent: 'text-sky-300',
    pill: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  playtime: {
    label: 'Playtime',
    border: 'border-violet-500/30',
    headerBg: 'from-violet-500/20 to-purple-600/5',
    accent: 'text-violet-300',
    pill: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  },
  collection: {
    label: 'Collection',
    border: 'border-amber-500/30',
    headerBg: 'from-amber-500/20 to-orange-600/5',
    accent: 'text-amber-300',
    pill: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  challenges: {
    label: 'Challenges',
    border: 'border-emerald-500/30',
    headerBg: 'from-emerald-500/20 to-teal-600/5',
    accent: 'text-emerald-300',
    pill: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
};

const RARITY_BADGE: Record<string, string> = {
  common: 'bg-slate-700/80 text-slate-200 border-slate-600',
  rare: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
  epic: 'bg-purple-500/20 text-purple-200 border-purple-400/40',
  legendary: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
  mythic: 'bg-rose-500/20 text-rose-200 border-rose-400/45',
};

export function RanksPage({ progression, onUpdateProfile }: RanksPageProps) {
  const [activeTab, setActiveTab] = useState<RanksTab>('ranks');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [saving, setSaving] = useState(false);

  if (!progression) {
    return (
      <div className="h-full flex items-center justify-center bg-[#070a10] text-slate-400 text-sm">
        Loading Competitive Ranks &amp; Achievements...
      </div>
    );
  }

  const {
    profile,
    stats,
    playtimeRank,
    collectorRank,
    achievements,
    classifications,
    primaryClassification,
    frames,
    crowns,
    banners,
  } = progression;

  const equippedFrame = frames.find((f) => f.id === profile.equippedFrameId) ?? frames[0];
  const equippedCrown = crowns.find((c) => c.id === profile.equippedCrownId) ?? crowns[0];
  const equippedBanner = banners.find((b) => b.id === profile.equippedBannerId) ?? banners[0];

  const handleSaveName = async () => {
    const trimmed = nameDraft.trim();
    setEditingName(false);
    if (!trimmed || trimmed === profile.displayName) return;
    setSaving(true);
    try {
      await onUpdateProfile({ displayName: trimmed });
    } finally {
      setSaving(false);
    }
  };

  const handleEquip = async (patch: Partial<GamerProfileSettings>) => {
    setSaving(true);
    try {
      await onUpdateProfile(patch);
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ id: RanksTab; label: string; badge?: string }> = [
    { id: 'ranks', label: 'Ranks Ladder' },
    {
      id: 'achievements',
      label: 'Achievements',
      badge: `${stats.unlockedAchievementsCount}/${stats.totalAchievementsCount}`,
    },
    { id: 'personalities', label: 'Player Type' },
    { id: 'locker', label: 'Frames & Locker' },
  ];

  return (
    <div className="h-full flex flex-col overflow-hidden relative bg-[#070a10]">
      {/* Ambient Competitive Aurora */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="animate-aurora absolute -top-24 -left-16 w-[520px] h-[520px] rounded-full blur-[135px]"
          style={{ backgroundColor: `${playtimeRank.current.accent}24` }}
        />
        <div
          className="animate-aurora-slow absolute bottom-0 right-0 w-[480px] h-[480px] rounded-full blur-[135px]"
          style={{ backgroundColor: `${collectorRank.current.accent}20` }}
        />
      </div>

      {/* Top Sticky Arena Header */}
      <header className="relative z-10 px-8 py-4 border-b border-slate-800/70 bg-[#0b0f18]/80 backdrop-blur-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <img
            src="./assets/brand/logo-emblem.png"
            alt="GameOS"
            className="w-10 h-10 object-contain drop-shadow-[0_0_12px_rgba(139,92,246,0.55)]"
          />
          <div>
            <h1 className="text-xl font-black tracking-tight text-white flex items-center gap-2">
              <span>Ranks &amp; Achievements</span>
              <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-400/35">
                LV.{stats.gamerLevel}
              </span>
            </h1>
            <p className="text-xs text-slate-400">
              PLAY • TRACK • ACHIEVE — Climb all 12 Playtime Tiers, 10 Collector Tiers &amp; unlock
              exclusive frames.
            </p>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#0e1422] border border-slate-800/90">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="ranks-section-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600/90 via-violet-600/85 to-cyan-600/85 shadow-md"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`relative z-10 text-[10px] px-1.5 py-0.5 rounded-md font-mono ${
                      active ? 'bg-black/25 text-white' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Scrollable Content */}
      <div className="relative z-10 flex-1 overflow-y-auto px-8 py-6 max-w-7xl w-full mx-auto space-y-6">
        {/* HERO COMPETITIVE GAMER PROFILE CARD */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative rounded-3xl border border-slate-700/70 bg-gradient-to-br from-[#13192c]/95 via-[#0e1322]/95 to-[#0b0f1b]/95 p-6 shadow-2xl overflow-hidden"
        >
          {/* Decorative top rank beam */}
          <div
            className="absolute top-0 left-0 right-0 h-[2px] opacity-85"
            style={{
              background: `linear-gradient(90deg, transparent, ${equippedFrame.accent}, ${playtimeRank.current.accent}, ${collectorRank.current.accent}, transparent)`,
            }}
          />

          {/* Subtle equipped banner ribbon hanging on right */}
          <img
            src={equippedBanner.icon}
            alt={equippedBanner.name}
            className="hidden xl:block absolute top-0 right-8 w-11 opacity-90 drop-shadow-[0_6px_14px_rgba(0,0,0,0.75)] pointer-events-none"
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Left: Framed Avatar + Gamer Identity + XP Level Bar */}
            <div className="lg:col-span-5 flex items-center gap-5">
              <RankAvatarFrame
                frame={equippedFrame}
                emblemSrc="./assets/brand/logo-emblem.png"
                crownSrc={equippedCrown.icon}
                size="lg"
              />

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  {editingName ? (
                    <input
                      autoFocus
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onBlur={handleSaveName}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleSaveName();
                        if (e.key === 'Escape') setEditingName(false);
                      }}
                      maxLength={28}
                      className="bg-slate-900 border border-indigo-400/60 rounded-lg px-2.5 py-1 text-base font-extrabold text-white outline-none w-44"
                    />
                  ) : (
                    <button
                      onClick={() => {
                        setNameDraft(profile.displayName);
                        setEditingName(true);
                      }}
                      title="Click to edit your Gamer Tag"
                      className="group flex items-center gap-1.5 text-left cursor-pointer"
                    >
                      <h2 className="text-xl font-black text-white truncate max-w-[190px]">
                        {profile.displayName}
                      </h2>
                      <Edit3 className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-300 transition-colors" />
                    </button>
                  )}
                </div>

                {/* Primary Classification Pill */}
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border"
                    style={{
                      backgroundColor: `${primaryClassification.accent}1a`,
                      borderColor: `${primaryClassification.accent}50`,
                      color: '#f8fafc',
                    }}
                  >
                    <img
                      src={primaryClassification.icon}
                      alt={primaryClassification.name}
                      className="w-4 h-4 object-contain"
                    />
                    <span>{primaryClassification.name}</span>
                  </span>
                  <span className="text-[11px] font-mono text-indigo-300 font-bold">
                    {stats.gamerXp.toLocaleString()} XP
                  </span>
                </div>

                {/* Gamer Level Bar */}
                <div className="space-y-1 pt-0.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-200">Level {stats.gamerLevel}</span>
                    <span className="text-slate-400 font-mono">
                      {stats.xpForNextLevel} XP to Lv.{stats.gamerLevel + 1}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800/95 overflow-hidden border border-slate-700/60">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(4, stats.levelProgressPct)}%` }}
                      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-400 to-cyan-400"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Live Playtime Rank & Collector Rank Active Progress Cards */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 xl:pr-12">
              {/* Active Playtime Rank */}
              <div
                className="rounded-2xl border p-4 bg-[#0b101d]/90 flex flex-col justify-between gap-3"
                style={{ borderColor: `${playtimeRank.current.accent}45` }}
              >
                <div className="flex items-center gap-3.5">
                  <img
                    src={playtimeRank.current.icon}
                    alt={playtimeRank.current.name}
                    className="w-14 h-14 object-contain shrink-0"
                    style={{
                      filter: `drop-shadow(0 0 12px ${playtimeRank.current.glow})`,
                    }}
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-indigo-400" />
                      <span>Playtime Rank</span>
                    </p>
                    <p
                      className="text-lg font-black leading-tight mt-0.5"
                      style={{ color: playtimeRank.current.accent }}
                    >
                      {playtimeRank.current.name}
                    </p>
                    <p className="text-[11px] text-slate-300 font-mono mt-0.5">
                      {formatPlaytime(stats.totalPlaytimeSeconds)} played
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">
                      {playtimeRank.next ? `Next: ${playtimeRank.next.name}` : 'Max Rank Reached!'}
                    </span>
                    <span className="font-mono font-bold text-slate-200">
                      {playtimeRank.next
                        ? `${formatPlaytime(playtimeRank.remainingSeconds)} left`
                        : '100%'}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800/90 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(3, playtimeRank.progressPct)}%` }}
                      transition={{ duration: 0.65 }}
                      className="h-full rounded-full"
                      style={{
                        background: `linear-gradient(90deg, ${playtimeRank.current.accent}, ${
                          playtimeRank.next?.accent ?? '#fbbf24'
                        })`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Active Collector Rank */}
              <div
                className="rounded-2xl border p-4 bg-[#0b101d]/90 flex flex-col justify-between gap-3"
                style={{ borderColor: `${collectorRank.current.accent}45` }}
              >
                <div className="flex items-center gap-3.5">
                  <img
                    src={collectorRank.current.icon}
                    alt={collectorRank.current.name}
                    className="w-14 h-14 object-contain shrink-0"
                    style={{
                      filter: `drop-shadow(0 0 12px ${collectorRank.current.glow})`,
                    }}
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Gamepad2 className="w-3 h-3 text-cyan-400" />
                      <span>Collector Rank</span>
                    </p>
                    <p
                      className="text-lg font-black leading-tight mt-0.5"
                      style={{ color: collectorRank.current.accent }}
                    >
                      {collectorRank.current.name}
                    </p>
                    <p className="text-[11px] text-slate-300 font-mono mt-0.5">
                      {stats.totalGames} {stats.totalGames === 1 ? 'game' : 'games'} owned
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">
                      {collectorRank.next
                        ? `Next: ${collectorRank.next.name}`
                        : 'Max Collector Tier!'}
                    </span>
                    <span className="font-mono font-bold text-slate-200">
                      {collectorRank.next
                        ? `${collectorRank.remainingGames} more ${
                            collectorRank.remainingGames === 1 ? 'game' : 'games'
                          }`
                        : '100%'}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800/90 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(4, collectorRank.progressPct)}%` }}
                      transition={{ duration: 0.65 }}
                      className="h-full rounded-full"
                      style={{
                        background: `linear-gradient(90deg, ${collectorRank.current.accent}, ${
                          collectorRank.next?.accent ?? '#ec4899'
                        })`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* TAB 1: RANKS LADDER (Playtime 12 Tiers + Collector 10 Tiers) */}
        {activeTab === 'ranks' && (
          <div className="space-y-6">
            {/* Playtime Ranks — 12 Tiers */}
            <section className="rounded-3xl border border-slate-800/80 bg-[#0d1220]/90 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-white">Playtime Ranks</h2>
                    <p className="text-xs text-slate-400">
                      Reach new heights with your total tracked playtime across all games
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold px-3 py-1 rounded-xl bg-slate-900 border border-slate-700/80 text-indigo-200">
                  Tier {playtimeRank.current.tier} / {playtimeRank.tiers.length} •{' '}
                  {playtimeRank.current.name}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
                {playtimeRank.tiers.map((tier, idx) => {
                  const isCurrent = tier.id === playtimeRank.current.id;
                  const unlocked = tier.tier <= playtimeRank.current.tier;
                  return (
                    <motion.div
                      key={tier.id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.025 }}
                      whileHover={{ y: -4, scale: 1.02 }}
                      className={`relative rounded-2xl border p-3.5 flex flex-col items-center text-center transition-all ${
                        isCurrent
                          ? 'bg-gradient-to-b from-indigo-950/60 via-[#12182b] to-[#0b0f1b] shadow-xl'
                          : unlocked
                          ? 'bg-[#111728]/90 border-slate-700/80'
                          : 'bg-[#0a0e19]/80 border-slate-800/60 opacity-65 hover:opacity-95'
                      }`}
                      style={
                        isCurrent
                          ? {
                              borderColor: `${tier.accent}aa`,
                              boxShadow: `0 0 24px ${tier.glow}`,
                            }
                          : undefined
                      }
                    >
                      {isCurrent && (
                        <span
                          className="absolute -top-2.5 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider text-slate-950 shadow"
                          style={{ backgroundColor: tier.accent }}
                        >
                          Current
                        </span>
                      )}
                      {!unlocked && (
                        <Lock className="w-3.5 h-3.5 text-slate-500 absolute top-2.5 right-2.5" />
                      )}

                      <img
                        src={tier.icon}
                        alt={tier.name}
                        className={`w-16 h-16 object-contain mt-1 transition-transform ${
                          unlocked ? '' : 'grayscale-[0.6] brightness-75'
                        }`}
                        style={
                          unlocked
                            ? { filter: `drop-shadow(0 4px 12px ${tier.glow})` }
                            : undefined
                        }
                      />

                      <p
                        className="text-xs font-extrabold mt-2"
                        style={{ color: unlocked ? tier.accent : '#94a3b8' }}
                      >
                        {tier.name}
                      </p>
                      <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                        {tier.requirementLabel}
                      </p>
                    </motion.div>
                  );
                })}
              </div>
            </section>

            {/* Collector Ranks — 10 Tiers */}
            <section className="rounded-3xl border border-slate-800/80 bg-[#0d1220]/90 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-white">Collector Ranks</h2>
                    <p className="text-xs text-slate-400">
                      Expand your GameOS library to ascend from Starter to Infinite Collector
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold px-3 py-1 rounded-xl bg-slate-900 border border-slate-700/80 text-cyan-200">
                  Tier {collectorRank.current.tier} / {collectorRank.tiers.length} •{' '}
                  {collectorRank.current.name}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
                {collectorRank.tiers.map((tier, idx) => {
                  const isCurrent = tier.id === collectorRank.current.id;
                  const unlocked =
                    stats.totalGames >= tier.minGames || (stats.totalGames === 0 && tier.tier === 1);
                  return (
                    <motion.div
                      key={tier.id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.03 }}
                      whileHover={{ y: -4, scale: 1.02 }}
                      className={`relative rounded-2xl border p-3.5 flex flex-col items-center text-center transition-all ${
                        isCurrent
                          ? 'bg-gradient-to-b from-cyan-950/50 via-[#12182b] to-[#0b0f1b] shadow-xl'
                          : unlocked
                          ? 'bg-[#111728]/90 border-slate-700/80'
                          : 'bg-[#0a0e19]/80 border-slate-800/60 opacity-65 hover:opacity-95'
                      }`}
                      style={
                        isCurrent
                          ? {
                              borderColor: `${tier.accent}aa`,
                              boxShadow: `0 0 24px ${tier.glow}`,
                            }
                          : undefined
                      }
                    >
                      {isCurrent && (
                        <span
                          className="absolute -top-2.5 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider text-slate-950 shadow"
                          style={{ backgroundColor: tier.accent }}
                        >
                          Current
                        </span>
                      )}
                      {!unlocked && (
                        <Lock className="w-3.5 h-3.5 text-slate-500 absolute top-2.5 right-2.5" />
                      )}

                      <img
                        src={tier.icon}
                        alt={tier.name}
                        className={`w-16 h-16 object-contain mt-1 ${
                          unlocked ? '' : 'grayscale-[0.6] brightness-75'
                        }`}
                        style={
                          unlocked
                            ? { filter: `drop-shadow(0 4px 12px ${tier.glow})` }
                            : undefined
                        }
                      />

                      <p
                        className="text-xs font-extrabold mt-2"
                        style={{ color: unlocked ? tier.accent : '#94a3b8' }}
                      >
                        {tier.name}
                      </p>
                      <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                        {tier.requirementLabel}
                      </p>
                    </motion.div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: ACHIEVEMENTS (16 Badges across 4 Exact Categories) */}
        {activeTab === 'achievements' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {(['first_time', 'playtime', 'collection', 'challenges'] as AchievementCategory[]).map(
              (cat) => {
                const meta = CATEGORY_META[cat];
                const items = achievements.filter((a) => a.category === cat);
                const doneCount = items.filter((a) => a.unlocked).length;

                return (
                  <section
                    key={cat}
                    className={`rounded-3xl border ${meta.border} bg-[#0d1220]/95 overflow-hidden flex flex-col`}
                  >
                    <div
                      className={`px-5 py-3.5 bg-gradient-to-r ${meta.headerBg} border-b border-slate-800/80 flex items-center justify-between`}
                    >
                      <h2 className={`text-sm font-black tracking-wide ${meta.accent}`}>
                        {meta.label}
                      </h2>
                      <span
                        className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg border ${meta.pill}`}
                      >
                        {doneCount} / {items.length}
                      </span>
                    </div>

                    <div className="p-4 space-y-3">
                      {items.map((ach) => (
                        <div
                          key={ach.id}
                          className={`rounded-2xl border p-3.5 flex items-center gap-3.5 transition-all ${
                            ach.unlocked
                              ? 'bg-[#12192c]/95 border-amber-400/30 shadow-lg shadow-black/25'
                              : 'bg-[#0a0e19]/85 border-slate-800/75 opacity-80'
                          }`}
                        >
                          <div
                            className={`relative w-13 h-13 rounded-xl flex items-center justify-center shrink-0 border ${
                              ach.unlocked
                                ? 'bg-slate-900/90 border-amber-400/40'
                                : 'bg-slate-950/90 border-slate-800'
                            }`}
                          >
                            <img
                              src={ach.icon}
                              alt={ach.title}
                              className={`w-10 h-10 object-contain ${
                                ach.unlocked ? '' : 'grayscale opacity-50'
                              }`}
                            />
                            {ach.unlocked && (
                              <span className="absolute -bottom-1 -right-1 w-4.5 h-4.5 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shadow">
                                <Check className="w-3 h-3 stroke-[3]" />
                              </span>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <p
                                className={`text-sm font-extrabold truncate ${
                                  ach.unlocked ? 'text-white' : 'text-slate-300'
                                }`}
                              >
                                {ach.title}
                              </p>
                              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 border border-indigo-400/25 shrink-0">
                                +{ach.xp} XP
                              </span>
                            </div>

                            <p className="text-[11px] text-slate-400 leading-snug">
                              {ach.description}
                            </p>

                            <div className="flex items-center gap-2.5 pt-0.5">
                              <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    ach.unlocked
                                      ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                                      : 'bg-gradient-to-r from-indigo-500 to-violet-400'
                                  }`}
                                  style={{ width: `${ach.progressPct}%` }}
                                />
                              </div>
                              <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                {ach.progressLabel}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              }
            )}
          </div>
        )}

        {/* TAB 3: PLAYER CLASSIFICATIONS (7 Gaming Personalities) */}
        {activeTab === 'personalities' && (
          <section className="rounded-3xl border border-slate-800/80 bg-[#0d1220]/90 p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-300">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-white">Player Classifications</h2>
                <p className="text-xs text-slate-400">
                  Your gaming personality computed automatically from your real sessions, play hours
                  &amp; game variety
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {classifications.map((cls, idx) => (
                <motion.div
                  key={cls.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.04 }}
                  className={`relative rounded-2xl border p-5 flex flex-col items-center text-center gap-3 transition-all ${
                    cls.isPrimary
                      ? 'bg-gradient-to-b from-purple-950/50 via-[#12182b] to-[#0b0f1b] shadow-xl'
                      : cls.matched
                      ? 'bg-[#111728]/90 border-slate-700/80'
                      : 'bg-[#0a0e19]/80 border-slate-800/65 opacity-60'
                  }`}
                  style={
                    cls.isPrimary
                      ? {
                          borderColor: `${cls.accent}aa`,
                          boxShadow: `0 0 26px ${cls.accent}35`,
                        }
                      : undefined
                  }
                >
                  {cls.isPrimary && (
                    <span
                      className="absolute -top-2.5 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider text-slate-950 flex items-center gap-1"
                      style={{ backgroundColor: cls.accent }}
                    >
                      <Crown className="w-3 h-3" />
                      <span>Your Primary Type</span>
                    </span>
                  )}

                  {!cls.isPrimary && cls.matched && (
                    <span className="absolute top-3 right-3 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
                      Earned
                    </span>
                  )}

                  <img
                    src={cls.icon}
                    alt={cls.name}
                    className={`w-20 h-20 object-contain mt-1 ${
                      cls.matched ? '' : 'grayscale-[0.65] brightness-75'
                    }`}
                  />

                  <div>
                    <h3
                      className="text-sm font-black"
                      style={{ color: cls.matched ? cls.accent : '#cbd5e1' }}
                    >
                      {cls.name}
                    </h3>
                    <p className="text-[11px] font-mono text-slate-300 mt-1">{cls.statLabel}</p>
                    <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                      {cls.description}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 4: FRAMES, CROWNS & BANNERS LOCKER */}
        {activeTab === 'locker' && (
          <div className="space-y-6">
            {/* Avatar Frames Grid (8 Rank-Matched Frames) */}
            <section className="rounded-3xl border border-slate-800/80 bg-[#0d1220]/90 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-white">
                      Competitive Rank Frames
                    </h2>
                    <p className="text-xs text-slate-400">
                      Unlock animated esports frames as you level up your Playtime, Collector Rank
                      &amp; Achievements
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono text-amber-200 px-3 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30">
                  {frames.filter((f) => f.unlocked).length} / {frames.length} Unlocked
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {frames.map((frame) => {
                  const equipped = frame.id === profile.equippedFrameId;
                  return (
                    <div
                      key={frame.id}
                      className={`rounded-2xl border p-4 flex flex-col items-center text-center gap-3 transition-all ${
                        equipped
                          ? 'bg-gradient-to-b from-indigo-950/60 via-[#12192d] to-[#0b0f1b] border-cyan-400/70 shadow-lg shadow-cyan-500/15'
                          : frame.unlocked
                          ? 'bg-[#111728]/90 border-slate-700/80 hover:border-slate-500'
                          : 'bg-[#0a0e19]/85 border-slate-800/70'
                      }`}
                    >
                      <div className="w-full flex items-center justify-between">
                        <span
                          className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                            RARITY_BADGE[frame.rarity]
                          }`}
                        >
                          {frame.rarity}
                        </span>
                        {!frame.unlocked && <Lock className="w-3.5 h-3.5 text-slate-500" />}
                        {equipped && (
                          <span className="text-[10px] font-bold text-cyan-300 flex items-center gap-1">
                            <Check className="w-3 h-3" /> Equipped
                          </span>
                        )}
                      </div>

                      <RankAvatarFrame
                        frame={frame}
                        size="md"
                        locked={!frame.unlocked}
                      />

                      <div className="space-y-0.5">
                        <p className="text-sm font-extrabold text-white">{frame.name}</p>
                        <p className="text-[11px] text-slate-400">{frame.unlockRequirement}</p>
                      </div>

                      <button
                        disabled={!frame.unlocked || equipped || saving}
                        onClick={() => handleEquip({ equippedFrameId: frame.id })}
                        className={`w-full py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:cursor-not-allowed ${
                          equipped
                            ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                            : frame.unlocked
                            ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow'
                            : 'bg-slate-800/80 text-slate-500 border border-slate-700/50'
                        }`}
                      >
                        {equipped ? 'Equipped' : frame.unlocked ? 'Equip Frame' : 'Locked'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Crowns & Banners Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Crowns */}
              <section className="rounded-3xl border border-slate-800/80 bg-[#0d1220]/90 p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Crown className="w-5 h-5 text-amber-400" />
                  <h2 className="text-sm font-extrabold text-white">Rank Crowns</h2>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {crowns.map((crown) => {
                    const equipped = crown.id === profile.equippedCrownId;
                    return (
                      <button
                        key={crown.id}
                        disabled={!crown.unlocked || saving}
                        onClick={() => handleEquip({ equippedCrownId: crown.id })}
                        className={`rounded-2xl border p-3.5 flex flex-col items-center text-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed ${
                          equipped
                            ? 'bg-amber-500/15 border-amber-400/60'
                            : crown.unlocked
                            ? 'bg-[#111728]/90 border-slate-700/75 hover:border-amber-400/40'
                            : 'bg-[#0a0e19]/80 border-slate-800/70 opacity-55'
                        }`}
                      >
                        <img
                          src={crown.icon}
                          alt={crown.name}
                          className={`w-10 h-10 object-contain ${crown.unlocked ? '' : 'grayscale'}`}
                        />
                        <p className="text-xs font-bold text-white">{crown.name}</p>
                        <p className="text-[10px] text-slate-400">{crown.unlockRequirement}</p>
                        {equipped && (
                          <span className="text-[10px] font-bold text-amber-300">Equipped</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Profile Banners */}
              <section className="rounded-3xl border border-slate-800/80 bg-[#0d1220]/90 p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Award className="w-5 h-5 text-violet-400" />
                  <h2 className="text-sm font-extrabold text-white">Profile Banners</h2>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {banners.map((banner) => {
                    const equipped = banner.id === profile.equippedBannerId;
                    return (
                      <button
                        key={banner.id}
                        disabled={!banner.unlocked || saving}
                        onClick={() => handleEquip({ equippedBannerId: banner.id })}
                        className={`rounded-2xl border p-3.5 flex flex-col items-center text-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed ${
                          equipped
                            ? 'bg-violet-500/15 border-violet-400/60'
                            : banner.unlocked
                            ? 'bg-[#111728]/90 border-slate-700/75 hover:border-violet-400/40'
                            : 'bg-[#0a0e19]/80 border-slate-800/70 opacity-55'
                        }`}
                      >
                        <img
                          src={banner.icon}
                          alt={banner.name}
                          className={`h-12 object-contain ${banner.unlocked ? '' : 'grayscale'}`}
                        />
                        <p className="text-xs font-bold text-white">{banner.name}</p>
                        <p className="text-[10px] text-slate-400">{banner.unlockRequirement}</p>
                        {equipped && (
                          <span className="text-[10px] font-bold text-violet-300">Equipped</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* Competitive Motivation Footer */}
        <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500 px-1 pb-2">
          <span className="flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-400" />
            <span>
              Every tracked session — launched inside GameOS or externally — automatically earns XP,
              advances your Rank &amp; unlocks Achievements.
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
