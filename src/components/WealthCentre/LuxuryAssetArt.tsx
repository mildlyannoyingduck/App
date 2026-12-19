import { memo } from 'react';
import { LuxuryCategory } from '../../types';

interface LuxuryAssetArtProps {
  brand: string;
  name: string;
  category: LuxuryCategory;
  accentColor: string;
  compact?: boolean;
  className?: string;
}

export const LuxuryAssetArt = memo(function LuxuryAssetArt({
  brand,
  name,
  category,
  accentColor,
  compact = false,
  className = '',
}: LuxuryAssetArtProps) {
  return (
    <div
      className={`relative overflow-hidden rounded-[22px] border border-white/50 bg-gradient-to-br from-[#07193D] via-[#0B265C] to-[#04102B] text-white shadow-[inset_0_1.5px_0_rgba(255,255,255,0.22)] dark:border-sky-300/22 ${
        compact ? 'p-3' : 'p-4'
      } ${className}`}
    >
      <div
        className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full opacity-30"
        style={{ background: `radial-gradient(circle, ${accentColor} 0%, transparent 70%)` }}
      />

      <div className="relative z-10 flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-sky-100/85">
        <span className="truncate">{brand}</span>
        <span className="truncate text-sky-200/75">{category}</span>
      </div>

      <svg
        viewBox="0 0 180 92"
        className={`relative z-10 w-full ${compact ? 'h-20' : 'h-26 sm:h-28'}`}
        role="img"
        aria-label={`${brand} ${name}`}
      >
        {category === 'Watches & Jewellery' && (
          <g>
            {/* Bracelet lugs */}
            <rect x="76" y="8" width="28" height="76" rx="6" fill="#1E293B" stroke="#475569" strokeWidth="1.2" />
            {/* Watch bezel */}
            <circle cx="90" cy="46" r="24" fill="#0F172A" stroke={accentColor} strokeWidth="2.6" />
            <circle cx="90" cy="46" r="19" fill="#020617" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
            {/* Hour markers */}
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <line
                  key={deg}
                  x1={90 + Math.cos(rad) * 14.5}
                  y1={46 + Math.sin(rad) * 14.5}
                  x2={90 + Math.cos(rad) * 17}
                  y2={46 + Math.sin(rad) * 17}
                  stroke="#CBD5E1"
                  strokeWidth={deg % 90 === 0 ? '1.6' : '0.9'}
                />
              );
            })}
            {/* Hands */}
            <line x1="90" y1="46" x2="90" y2="33" stroke="#F8FAFC" strokeWidth="2" strokeLinecap="round" />
            <line x1="90" y1="46" x2="101" y2="41" stroke={accentColor} strokeWidth="1.7" strokeLinecap="round" />
            <circle cx="90" cy="46" r="2.2" fill={accentColor} />
          </g>
        )}

        {category === 'Real Estate' && (
          <g>
            {/* Modern villa architectural profile */}
            <line x1="20" y1="77" x2="160" y2="77" stroke={accentColor} strokeOpacity="0.45" strokeWidth="1.5" />
            <rect x="34" y="42" width="112" height="35" rx="2" fill="#0F172A" stroke="#64748B" strokeWidth="1.2" />
            <rect x="46" y="23" width="66" height="22" rx="2" fill="#1E293B" stroke={accentColor} strokeWidth="1.4" />
            {/* Glass curtain wall */}
            <rect x="52" y="27" width="54" height="14" fill="rgba(56,189,248,0.22)" />
            <rect x="42" y="48" width="44" height="22" fill="rgba(56,189,248,0.28)" />
            <rect x="96" y="48" width="42" height="22" fill="rgba(245,158,11,0.18)" />
            {/* Cantilever roof slab */}
            <rect x="40" y="20" width="80" height="4" rx="1.5" fill="#F8FAFC" opacity="0.88" />
            <rect x="28" y="40" width="124" height="3.5" rx="1.5" fill={accentColor} opacity="0.9" />
          </g>
        )}

        {category === 'Technology' && (
          <g>
            {/* Studio monitor + workstation */}
            <rect x="40" y="16" width="100" height="52" rx="4" fill="#020617" stroke={accentColor} strokeWidth="2" />
            <rect x="45" y="21" width="90" height="42" rx="2" fill="#0F172A" />
            {/* Minimal waveform / code bars */}
            <rect x="53" y="30" width="38" height="4" rx="2" fill={accentColor} opacity="0.85" />
            <rect x="53" y="39" width="62" height="3" rx="1.5" fill="#94A3B8" opacity="0.55" />
            <rect x="53" y="46" width="48" height="3" rx="1.5" fill="#64748B" opacity="0.5" />
            {/* Stand */}
            <rect x="84" y="68" width="12" height="9" fill="#94A3B8" />
            <rect x="66" y="77" width="48" height="3.5" rx="1.5" fill="#CBD5E1" />
          </g>
        )}

        {category === 'Aviation' && (
          <g>
            {/* Sleek private jet fuselage + swept wings */}
            <line x1="20" y1="76" x2="160" y2="76" stroke={accentColor} strokeOpacity="0.3" strokeWidth="1" />
            <path d="M 28 52 L 70 47 L 138 44 L 154 24 L 160 24 L 150 47 L 158 53 L 138 56 L 60 56 Z" fill="#E2E8F0" stroke={accentColor} strokeWidth="1.2" />
            <path d="M 68 52 L 106 69 L 118 69 L 94 52 Z" fill={accentColor} opacity="0.88" />
            {/* Cabin windows */}
            {[74, 83, 92, 101, 110, 119].map((x) => (
              <circle key={x} cx={x} cy="50" r="1.8" fill="#0F172A" />
            ))}
          </g>
        )}

        {category === 'Marine' && (
          <g>
            {/* Superyacht tri-deck hull & waterlines */}
            <path d="M 24 58 L 158 52 L 146 69 L 36 69 Z" fill="#F8FAFC" stroke={accentColor} strokeWidth="1.3" />
            <path d="M 48 45 L 132 45 L 142 54 L 40 57 Z" fill="#0F172A" stroke="#94A3B8" strokeWidth="1" />
            <path d="M 64 34 L 116 34 L 122 45 L 58 45 Z" fill="#1E293B" stroke={accentColor} strokeWidth="1.2" />
            <line x1="18" y1="74" x2="162" y2="74" stroke={accentColor} strokeWidth="1.6" strokeOpacity="0.7" />
            <line x1="30" y1="79" x2="148" y2="79" stroke="#38BDF8" strokeWidth="1" strokeOpacity="0.4" />
          </g>
        )}
      </svg>
    </div>
  );
});
