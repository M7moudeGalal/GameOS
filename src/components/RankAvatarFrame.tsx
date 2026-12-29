import type { ProfileFrameItem } from '../types';

interface RankAvatarFrameProps {
  frame: ProfileFrameItem;
  emblemSrc?: string;
  crownSrc?: string;
  size?: 'sm' | 'md' | 'lg';
  locked?: boolean;
}

const SIZE_MAP = {
  sm: { box: 64, inner: 42, crownW: 22, crownTop: -10 },
  md: { box: 92, inner: 60, crownW: 30, crownTop: -14 },
  lg: { box: 118, inner: 76, crownW: 36, crownTop: -16 },
};

/**
 * Renders a gamer's emblem inside either an extracted high-res artwork ring frame
 * or a custom animated rank-tier esports frame (Overlord Inferno, Apex Prism,
 * Eternal Aurora, Transcendent Solar, Rookie Steel).
 */
export function RankAvatarFrame({
  frame,
  emblemSrc = './assets/brand/logo-emblem.png',
  crownSrc,
  size = 'lg',
  locked = false,
}: RankAvatarFrameProps) {
  const dims = SIZE_MAP[size];

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        locked ? 'opacity-55 grayscale-[0.45]' : ''
      }`}
      style={{ width: dims.box, height: dims.box }}
    >
      {/* Ambient Radial Aura */}
      <div
        className={`absolute inset-1 rounded-full blur-md pointer-events-none ${
          locked ? 'opacity-20' : 'animate-rank-pulse'
        }`}
        style={{
          background: `radial-gradient(circle, ${frame.accent}70 0%, ${frame.secondaryAccent}35 55%, transparent 75%)`,
        }}
      />

      {/* Equipped Crown floating at top */}
      {crownSrc && (
        <img
          src={crownSrc}
          alt="Rank Crown"
          className="absolute z-30 pointer-events-none drop-shadow-[0_3px_8px_rgba(0,0,0,0.85)]"
          style={{
            width: dims.crownW,
            top: dims.crownTop,
            left: '50%',
            transform: 'translateX(-50%)',
          }}
        />
      )}

      {/* Inner Medallion Backdrop + Emblem */}
      <div
        className="relative z-10 rounded-full flex items-center justify-center overflow-hidden bg-gradient-to-b from-[#171f36] via-[#0e1424] to-[#080c16] border border-white/10 shadow-inner"
        style={{ width: dims.inner, height: dims.inner }}
      >
        <img
          src={emblemSrc}
          alt="Profile Emblem"
          className="w-[82%] h-[82%] object-contain drop-shadow-[0_2px_8px_rgba(99,102,241,0.45)]"
        />
      </div>

      {/* Frame Layer — Artwork PNG Rings vs Custom Animated Esports Rank Rings */}
      {frame.image ? (
        <>
          {/* Subtle rotating highlight shimmer beneath the extracted artwork ring */}
          {!locked && (
            <div
              className="absolute inset-[5px] rounded-full animate-rank-spin pointer-events-none opacity-45"
              style={{
                background: `conic-gradient(from 0deg, transparent 0deg, ${frame.accent} 60deg, transparent 130deg, ${frame.secondaryAccent} 240deg, transparent 310deg)`,
                WebkitMaskImage: 'radial-gradient(farthest-side, transparent 78%, black 80%)',
                maskImage: 'radial-gradient(farthest-side, transparent 78%, black 80%)',
              }}
            />
          )}
          <img
            src={frame.image}
            alt={frame.name}
            className="absolute inset-0 w-full h-full object-contain z-20 pointer-events-none drop-shadow-[0_4px_12px_rgba(0,0,0,0.75)]"
          />
        </>
      ) : frame.styleVariant === 'steel' ? (
        <svg viewBox="0 0 120 120" className="absolute inset-0 w-full h-full z-20 pointer-events-none">
          <defs>
            <linearGradient id="steelGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="45%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#cbd5e1" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r="46" fill="none" stroke="url(#steelGrad)" strokeWidth="5.5" />
          <circle cx="60" cy="60" r="41" fill="none" stroke="#1e293b" strokeWidth="2" />
          <polygon points="60,8 65,16 60,20 55,16" fill="#e2e8f0" />
          <polygon points="60,112 65,104 60,100 55,104" fill="#94a3b8" />
          <polygon points="8,60 16,55 20,60 16,65" fill="#94a3b8" />
          <polygon points="112,60 104,55 100,60 104,65" fill="#94a3b8" />
        </svg>
      ) : frame.styleVariant === 'overlord_ember' ? (
        <>
          <div
            className={`absolute inset-[6px] rounded-full pointer-events-none z-15 ${
              locked ? '' : 'animate-rank-spin-fast'
            }`}
            style={{
              background:
                'conic-gradient(from 0deg, #ef4444, #f97316, #fde047, #991b1b, #ef4444)',
              WebkitMaskImage: 'radial-gradient(farthest-side, transparent 78%, black 82%)',
              maskImage: 'radial-gradient(farthest-side, transparent 78%, black 82%)',
            }}
          />
          <svg viewBox="0 0 120 120" className="absolute inset-0 w-full h-full z-20 pointer-events-none drop-shadow-[0_0_8px_rgba(239,68,68,0.65)]">
            <defs>
              <linearGradient id="emberMetal" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fde047" />
                <stop offset="50%" stopColor="#ef4444" />
                <stop offset="100%" stopColor="#7f1d1d" />
              </linearGradient>
            </defs>
            <circle cx="60" cy="60" r="47" fill="none" stroke="url(#emberMetal)" strokeWidth="4" />
            {/* Forged flame horns */}
            <path d="M60 3 L67 16 L60 22 L53 16 Z" fill="#fbbf24" />
            <path d="M22 22 L34 28 L29 36 L16 34 Z" fill="#ef4444" />
            <path d="M98 22 L86 28 L91 36 L104 34 Z" fill="#ef4444" />
            <path d="M10 60 L21 53 L24 60 L21 67 Z" fill="#f97316" />
            <path d="M110 60 L99 53 L96 60 L99 67 Z" fill="#f97316" />
            <path d="M60 116 L66 105 L60 101 L54 105 Z" fill="#f97316" />
          </svg>
        </>
      ) : frame.styleVariant === 'apex_prism' ? (
        <>
          <div
            className={`absolute inset-[5px] rounded-full pointer-events-none z-15 ${
              locked ? '' : 'animate-rank-spin'
            }`}
            style={{
              background:
                'conic-gradient(from 0deg, #38bdf8, #818cf8, #e0f2fe, #2563eb, #38bdf8)',
              WebkitMaskImage: 'radial-gradient(farthest-side, transparent 76%, black 80%)',
              maskImage: 'radial-gradient(farthest-side, transparent 76%, black 80%)',
            }}
          />
          <svg viewBox="0 0 120 120" className="absolute inset-0 w-full h-full z-20 pointer-events-none drop-shadow-[0_0_10px_rgba(56,189,248,0.65)]">
            <polygon
              points="60,7 106,33 106,87 60,113 14,87 14,33"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="3.5"
            />
            <polygon
              points="60,13 100,36 100,84 60,107 20,84 20,36"
              fill="none"
              stroke="#e0f2fe"
              strokeOpacity="0.65"
              strokeWidth="1.5"
            />
            <polygon points="60,2 67,13 60,19 53,13" fill="#e0f2fe" />
            <polygon points="60,118 67,107 60,101 53,107" fill="#38bdf8" />
          </svg>
        </>
      ) : frame.styleVariant === 'eternal_aurora' ? (
        <>
          <div
            className={`absolute inset-[3px] rounded-full pointer-events-none z-15 ${
              locked ? '' : 'animate-rank-spin-fast'
            }`}
            style={{
              background:
                'conic-gradient(from 0deg, #818cf8, #c084fc, #38bdf8, #f472b6, #fbbf24, #818cf8)',
              WebkitMaskImage: 'radial-gradient(farthest-side, transparent 74%, black 79%)',
              maskImage: 'radial-gradient(farthest-side, transparent 74%, black 79%)',
            }}
          />
          <div
            className={`absolute inset-[10px] rounded-full pointer-events-none z-15 ${
              locked ? '' : 'animate-rank-spin-reverse'
            }`}
            style={{
              background:
                'conic-gradient(from 180deg, transparent, #e879f9, transparent, #38bdf8, transparent)',
              WebkitMaskImage: 'radial-gradient(farthest-side, transparent 84%, black 88%)',
              maskImage: 'radial-gradient(farthest-side, transparent 84%, black 88%)',
            }}
          />
          <svg viewBox="0 0 120 120" className="absolute inset-0 w-full h-full z-20 pointer-events-none drop-shadow-[0_0_10px_rgba(192,132,252,0.75)]">
            <path d="M60 2 L68 15 L60 22 L52 15 Z" fill="#f5d0fe" />
            <path d="M60 118 L66 106 L60 100 L54 106 Z" fill="#a5b4fc" />
            <path d="M4 60 L17 52 L22 60 L17 68 Z" fill="#38bdf8" />
            <path d="M116 60 L103 52 L98 60 L103 68 Z" fill="#e879f9" />
          </svg>
        </>
      ) : (
        /* transcendent_solar — Ultimate Mythic Solar Halo */
        <>
          <div
            className={`absolute inset-[2px] rounded-full pointer-events-none z-15 ${
              locked ? '' : 'animate-rank-spin-fast'
            }`}
            style={{
              background:
                'conic-gradient(from 0deg, #fbbf24, #f43f5e, #e879f9, #fde047, #fb7185, #fbbf24)',
              WebkitMaskImage: 'radial-gradient(farthest-side, transparent 72%, black 78%)',
              maskImage: 'radial-gradient(farthest-side, transparent 72%, black 78%)',
            }}
          />
          <svg viewBox="0 0 120 120" className="absolute inset-0 w-full h-full z-20 pointer-events-none drop-shadow-[0_0_14px_rgba(251,191,36,0.8)]">
            <defs>
              <linearGradient id="solarMythic" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="45%" stopColor="#fbbf24" />
                <stop offset="100%" stopColor="#f43f5e" />
              </linearGradient>
            </defs>
            <circle cx="60" cy="60" r="49" fill="none" stroke="url(#solarMythic)" strokeWidth="4.5" />
            <circle cx="60" cy="60" r="42" fill="none" stroke="#fef08a" strokeOpacity="0.65" strokeWidth="1.5" />
            {/* Radiant Crown Wings */}
            <path d="M60 1 L69 14 L60 22 L51 14 Z" fill="#fef08a" />
            <path d="M4 44 L19 42 L24 56 L10 62 Z" fill="url(#solarMythic)" />
            <path d="M116 44 L101 42 L96 56 L110 62 Z" fill="url(#solarMythic)" />
            <path d="M12 80 L25 74 L28 84 L18 92 Z" fill="#f43f5e" />
            <path d="M108 80 L95 74 L92 84 L102 92 Z" fill="#f43f5e" />
            <path d="M60 119 L68 106 L60 100 L52 106 Z" fill="#fbbf24" />
          </svg>
        </>
      )}
    </div>
  );
}
