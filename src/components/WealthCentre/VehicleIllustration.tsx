import { memo, useId } from 'react';
import { VehicleCategory } from '../../types';
import { formatUsdCompact } from '../../utils/exchangeRate';

interface VehicleIllustrationProps {
  brand: string;
  model: string;
  year: number;
  category: VehicleCategory;
  accentColor: string;
  horsepower?: number;
  compact?: boolean;
  className?: string;
}

type BodySilhouette = 'hatch' | 'sedan' | 'coupe' | 'suv' | 'supercar' | 'hypercar' | 'classic';

function mapCategoryToSilhouette(category: VehicleCategory): BodySilhouette {
  switch (category) {
    case 'Hot Hatch':
    case 'Economy':
      return 'hatch';
    case 'Executive':
    case 'Luxury Sedan':
      return 'sedan';
    case 'JDM':
    case 'Sports':
      return 'coupe';
    case 'Luxury SUV':
      return 'suv';
    case 'Supercar':
      return 'supercar';
    case 'Hypercar':
    case 'Electric Performance':
      return 'hypercar';
    case 'Ultra-Luxury':
      return 'sedan';
    case 'Classic':
      return 'classic';
  }
}

function getBodyPath(shape: BodySilhouette): {
  body: string;
  cabin: string;
  wing?: string;
  wheelFrontX: number;
  wheelRearX: number;
  wheelY: number;
  wheelR: number;
} {
  switch (shape) {
    case 'hatch':
      return {
        body: 'M 22 72 L 26 57 L 42 54 L 68 35 L 146 35 L 168 56 L 176 62 L 176 74 L 154 74 A 15 15 0 0 0 124 74 L 74 74 A 15 15 0 0 0 44 74 L 22 74 Z',
        cabin: 'M 68 39 L 138 39 L 156 55 L 54 55 Z',
        wheelFrontX: 59,
        wheelRearX: 139,
        wheelY: 74,
        wheelR: 13,
      };
    case 'suv':
      return {
        body: 'M 18 73 L 22 51 L 48 48 L 68 30 L 162 30 L 176 50 L 180 73 L 156 73 A 16 16 0 0 0 124 73 L 72 73 A 16 16 0 0 0 40 73 Z',
        cabin: 'M 71 34 L 154 34 L 164 49 L 58 49 Z',
        wheelFrontX: 56,
        wheelRearX: 140,
        wheelY: 73,
        wheelR: 14,
      };
    case 'sedan':
      return {
        body: 'M 18 73 L 22 58 L 56 52 L 80 35 L 138 35 L 164 52 L 180 56 L 180 73 L 156 73 A 15 15 0 0 0 126 73 L 72 73 A 15 15 0 0 0 42 73 Z',
        cabin: 'M 80 39 L 134 39 L 153 52 L 66 52 Z',
        wheelFrontX: 57,
        wheelRearX: 141,
        wheelY: 73,
        wheelR: 13,
      };
    case 'coupe':
      return {
        body: 'M 16 74 L 22 60 L 60 54 L 86 38 L 134 38 L 165 55 L 182 59 L 182 74 L 157 74 A 14 14 0 0 0 129 74 L 70 74 A 14 14 0 0 0 42 74 Z',
        cabin: 'M 86 41 L 131 41 L 152 54 L 68 54 Z',
        wing: 'M 164 53 L 178 46 L 182 48 L 172 55 Z',
        wheelFrontX: 56,
        wheelRearX: 143,
        wheelY: 74,
        wheelR: 13,
      };
    case 'supercar':
      return {
        body: 'M 14 75 L 26 62 L 66 55 L 92 40 L 138 40 L 170 55 L 184 58 L 184 75 L 158 75 A 14 14 0 0 0 130 75 L 68 75 A 14 14 0 0 0 40 75 Z',
        cabin: 'M 92 43 L 134 43 L 153 54 L 74 54 Z',
        wing: 'M 165 52 L 183 45 L 185 48 L 171 55 Z',
        wheelFrontX: 54,
        wheelRearX: 144,
        wheelY: 75,
        wheelR: 13,
      };
    case 'hypercar':
      return {
        body: 'M 12 75 L 28 63 L 64 55 L 88 39 L 134 39 L 168 52 L 187 56 L 185 75 L 158 75 A 14 14 0 0 0 130 75 L 68 75 A 14 14 0 0 0 40 75 Z',
        cabin: 'M 88 42 L 128 42 L 146 53 L 72 53 Z',
        wing: 'M 160 50 L 186 41 L 189 44 L 169 53 Z',
        wheelFrontX: 54,
        wheelRearX: 144,
        wheelY: 75,
        wheelR: 13,
      };
    case 'classic':
      return {
        body: 'M 18 74 L 24 58 L 58 53 L 82 37 L 130 37 L 158 54 L 178 58 L 178 74 L 154 74 A 14 14 0 0 0 126 74 L 70 74 A 14 14 0 0 0 42 74 Z',
        cabin: 'M 83 40 L 126 40 L 145 53 L 68 53 Z',
        wheelFrontX: 56,
        wheelRearX: 140,
        wheelY: 74,
        wheelR: 13,
      };
  }
}

export const VehicleIllustration = memo(function VehicleIllustration({
  brand,
  model,
  year,
  category,
  accentColor,
  horsepower,
  compact = false,
  className = '',
}: VehicleIllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `car-body-${uid}`;
  const shape = mapCategoryToSilhouette(category);
  const spec = getBodyPath(shape);

  return (
    <div
      className={`relative overflow-hidden rounded-[22px] border border-white/50 bg-gradient-to-br from-[#07193D] via-[#0B265C] to-[#04102B] text-white shadow-[inset_0_1.5px_0_rgba(255,255,255,0.22)] dark:border-sky-300/22 ${
        compact ? 'p-3' : 'p-4'
      } ${className}`}
    >
      {/* GPU-free studio lighting glow */}
      <div
        className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full opacity-30"
        style={{ background: `radial-gradient(circle, ${accentColor} 0%, transparent 70%)` }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 opacity-20"
        style={{
          background: `radial-gradient(ellipse at center bottom, ${accentColor}, transparent 72%)`,
        }}
      />

      <div className="relative z-10 flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-sky-100/85">
        <span className="truncate">{brand}</span>
        <span className="tabular-nums text-sky-200/75">
          {year}
          {horsepower ? ` · ${Math.round(horsepower)} HP` : ''}
        </span>
      </div>

      <svg
        viewBox="0 0 200 96"
        className={`relative z-10 w-full ${compact ? 'h-20' : 'h-28 sm:h-32'}`}
        role="img"
        aria-label={`${year} ${brand} ${model} studio silhouette`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F8FAFC" stopOpacity="0.92" />
            <stop offset="55%" stopColor="#CBD5E1" stopOpacity="0.72" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.88" />
          </linearGradient>
        </defs>

        {/* Studio floor shadow */}
        <ellipse cx="100" cy="87" rx="82" ry="4.5" fill="#000000" opacity="0.55" />
        <line x1="16" y1="87" x2="184" y2="87" stroke={accentColor} strokeOpacity="0.35" strokeWidth="1" />

        {/* Rear spoiler / aero element */}
        {spec.wing && <path d={spec.wing} fill={accentColor} opacity="0.95" />}

        {/* Main sculpted body */}
        <path
          d={spec.body}
          fill={`url(#${gradId})`}
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />

        {/* Glass canopy */}
        <path d={spec.cabin} fill="#0F172A" opacity="0.88" stroke="rgba(255,255,255,0.28)" strokeWidth="0.9" />

        {/* Shoulder character crease */}
        <line
          x1="34"
          y1="61"
          x2="164"
          y2="58"
          stroke={accentColor}
          strokeOpacity="0.7"
          strokeWidth="1.4"
          strokeLinecap="round"
        />

        {/* Headlight & Taillight accents */}
        <path d="M 24 60 L 34 58 L 32 63 L 22 63 Z" fill="#E0F2FE" opacity="0.92" />
        <rect x="171" y="57" width="8" height="3.2" rx="1.2" fill="#FB7185" opacity="0.92" />

        {/* Wheels */}
        {[spec.wheelFrontX, spec.wheelRearX].map((cx, i) => (
          <g key={i}>
            <circle cx={cx} cy={spec.wheelY} r={spec.wheelR} fill="#020617" stroke="#334155" strokeWidth="2.4" />
            <circle cx={cx} cy={spec.wheelY} r={spec.wheelR - 4.2} fill="none" stroke="#94A3B8" strokeWidth="1.4" />
            <circle cx={cx} cy={spec.wheelY} r="2.6" fill={accentColor} />
          </g>
        ))}
      </svg>
    </div>
  );
});
