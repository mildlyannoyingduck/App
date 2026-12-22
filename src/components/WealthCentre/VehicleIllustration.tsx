import { memo, useId, useState } from 'react';
import carClassicImg from '../../assets/images/car_studio_classic_1797966096448.jpg';
import carCoupeImg from '../../assets/images/car_studio_coupe_1797965604683.jpg';
import carHatchImg from '../../assets/images/car_studio_hatch_1797965608062.jpg';
import carHypercarImg from '../../assets/images/car_studio_hypercar_1797965601330.jpg';
import carJdmBoxyImg from '../../assets/images/car_studio_jdm_boxy_1797966503114.jpg';
import carSedanImg from '../../assets/images/car_studio_sedan_1797965605871.jpg';
import carSupercarGtImg from '../../assets/images/car_studio_supercar_gt_1797966503301.jpg';
import carSupercarImg from '../../assets/images/car_studio_supercar_1797965602936.jpg';
import carSuvBoxyImg from '../../assets/images/car_studio_suv_boxy_1797966503402.jpg';
import carSuvImg from '../../assets/images/car_studio_suv_1797965605293.jpg';
import { VehicleCategory } from '../../types';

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

type BodySilhouette =
  | 'hatch'
  | 'sedan'
  | 'coupe'
  | 'jdm-boxy'
  | 'suv'
  | 'suv-boxy'
  | 'supercar'
  | 'supercar-wedge'
  | 'hypercar'
  | 'classic';

function resolveVehiclePhoto(
  category: VehicleCategory,
  brand: string,
  model: string,
): BodySilhouette {
  const hay = `${brand} ${model}`.toLowerCase();

  // Model-aware matching so vehicles within a category don't all share the same body
  if (category === 'Classic') return 'classic';

  if (category === 'Luxury SUV') {
    if (
      hay.includes('g 63') ||
      hay.includes('g63') ||
      hay.includes('range rover') ||
      hay.includes('escalade') ||
      hay.includes('lx 600') ||
      hay.includes('lx600')
    ) {
      return 'suv-boxy';
    }
    return 'suv';
  }

  if (category === 'JDM') {
    if (
      hay.includes('r34') ||
      hay.includes('r32') ||
      hay.includes('skyline') ||
      hay.includes('evo') ||
      hay.includes('22b') ||
      hay.includes('impreza') ||
      hay.includes('silvia') ||
      hay.includes('r35') ||
      hay.includes('gt-r')
    ) {
      return 'jdm-boxy';
    }
    return 'coupe';
  }

  if (category === 'Supercar') {
    if (
      hay.includes('lamborghini') ||
      hay.includes('revuelto') ||
      hay.includes('huracan') ||
      hay.includes('pagani') ||
      hay.includes('bugatti') ||
      hay.includes('mclaren') ||
      hay.includes('aventador')
    ) {
      return 'supercar-wedge';
    }
    return 'supercar';
  }

  if (category === 'Hypercar' || category === 'Electric Performance') {
    if (hay.includes('taycan') || hay.includes('e-tron') || hay.includes('lucid') || hay.includes('model s')) {
      return 'sedan';
    }
    return 'hypercar';
  }

  if (category === 'Hot Hatch' || category === 'Economy') {
    if (hay.includes('camry') || hay.includes('corolla se') || hay.includes('civic sport') || hay.includes('elantra') || hay.includes('k5') || hay.includes('prius')) {
      return 'sedan';
    }
    return 'hatch';
  }

  if (category === 'Sports') {
    if (hay.includes('4c') || hay.includes('emira') || hay.includes('corvette')) {
      return 'supercar';
    }
    if (hay.includes('challenger')) {
      return 'jdm-boxy';
    }
    return 'coupe';
  }

  return 'sedan';
}

const STUDIO_PHOTOS: Record<BodySilhouette, string> = {
  hatch: carHatchImg,
  sedan: carSedanImg,
  coupe: carCoupeImg,
  'jdm-boxy': carJdmBoxyImg,
  suv: carSuvImg,
  'suv-boxy': carSuvBoxyImg,
  supercar: carSupercarImg,
  'supercar-wedge': carSupercarGtImg,
  hypercar: carHypercarImg,
  classic: carClassicImg,
};

function isNeutralPaint(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return true;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const saturation = max === 0 ? 0 : (max - min) / max;
  return saturation < 0.22 || max < 64;
}

function getFallbackBodyPath(shape: BodySilhouette): {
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
        body: 'M 18 73 C 19 63 23 56 32 54 L 54 50 C 66 37 78 33 102 33 L 146 33 C 160 33 171 45 178 58 L 182 65 C 183 70 180 74 176 74 L 157 74 A 15 15 0 0 0 127 74 L 72 74 A 15 15 0 0 0 42 74 L 22 74 C 19 74 18 73.5 18 73 Z',
        cabin: 'M 63 49 C 72 38 82 37 104 37 L 142 37 C 151 37 159 44 162 49 Z',
        wheelFrontX: 57,
        wheelRearX: 142,
        wheelY: 73,
        wheelR: 13.5,
      };
    case 'suv':
    case 'suv-boxy':
      return {
        body: 'M 16 72 C 16 58 20 50 28 48 L 56 45 C 66 31 76 28 96 28 L 156 28 C 168 28 176 38 180 51 L 183 68 C 183 71 181 73 177 73 L 158 73 A 16 16 0 0 0 126 73 L 71 73 A 16 16 0 0 0 39 73 L 20 73 C 17 73 16 72.5 16 72 Z',
        cabin: 'M 64 44 C 72 34 80 32 98 32 L 152 32 C 160 32 167 39 170 46 Z',
        wheelFrontX: 55,
        wheelRearX: 142,
        wheelY: 72,
        wheelR: 14.5,
      };
    case 'sedan':
      return {
        body: 'M 14 73 C 15 62 21 55 36 53 L 62 49 C 77 35 92 33 114 33 L 138 34 C 152 36 163 46 173 53 L 184 57 C 186 62 185 73 179 73 L 158 73 A 15 15 0 0 0 128 73 L 72 73 A 15 15 0 0 0 42 73 L 19 73 C 16 73 14 73 14 73 Z',
        cabin: 'M 71 49 C 82 39 95 37 115 37 L 136 37 C 146 38 155 44 160 49 Z',
        wheelFrontX: 57,
        wheelRearX: 143,
        wheelY: 73,
        wheelR: 13.5,
      };
    case 'coupe':
    case 'jdm-boxy':
    case 'classic':
      return {
        body: 'M 14 74 C 16 63 23 56 42 53 L 66 50 C 82 37 96 35 118 35 C 138 35 153 44 167 53 L 184 57 C 186 63 185 74 179 74 L 158 74 A 14.5 14.5 0 0 0 129 74 L 70 74 A 14.5 14.5 0 0 0 41 74 L 19 74 C 16 74 14 74 14 74 Z',
        cabin: 'M 74 50 C 86 40 99 39 118 39 C 133 39 144 44 152 50 Z',
        wing: shape === 'jdm-boxy' ? 'M 164 51 L 179 44 L 182 47 L 172 54 Z' : undefined,
        wheelFrontX: 55.5,
        wheelRearX: 143.5,
        wheelY: 73.5,
        wheelR: 13.5,
      };
    case 'supercar':
    case 'supercar-wedge':
      return {
        body: 'M 12 75 C 16 65 26 58 48 54 L 72 50 C 86 38 100 36 122 36 C 144 36 160 44 174 52 L 187 56 C 189 63 187 75 181 75 L 159 75 A 14.5 14.5 0 0 0 130 75 L 68 75 A 14.5 14.5 0 0 0 39 75 L 17 75 C 14 75 12 75 12 75 Z',
        cabin: 'M 78 50 C 90 40 103 39 121 39 C 134 39 144 43 151 49 Z',
        wing: 'M 166 50 L 185 43 L 188 46 L 173 53 Z',
        wheelFrontX: 53.5,
        wheelRearX: 144.5,
        wheelY: 74.5,
        wheelR: 13.5,
      };
    case 'hypercar':
      return {
        body: 'M 10 75 C 15 65 27 59 50 54 L 70 49 C 85 36 99 35 120 35 C 142 35 159 42 175 50 L 189 55 C 190 62 187 75 181 75 L 159 75 A 14.5 14.5 0 0 0 130 75 L 68 75 A 14.5 14.5 0 0 0 39 75 L 15 75 C 12 75 10 75 10 75 Z',
        cabin: 'M 76 49 C 88 39 101 38 119 38 C 132 38 142 42 149 48 Z',
        wing: 'M 160 49 L 187 39 L 190 42 L 170 52 Z',
        wheelFrontX: 53.5,
        wheelRearX: 144.5,
        wheelY: 74.5,
        wheelR: 13.5,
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
  const glassId = `car-glass-${uid}`;
  const [imgFailed, setImgFailed] = useState(false);

  const shape = resolveVehiclePhoto(category, brand, model);
  const photoSrc = STUDIO_PHOTOS[shape];
  const neutralPaint = isNeutralPaint(accentColor);
  const spec = getFallbackBodyPath(shape);

  return (
    <div
      className={`relative aspect-[16/9] overflow-hidden rounded-[22px] border border-white/40 bg-[#050C1C] text-white shadow-[inset_0_1.5px_0_rgba(255,255,255,0.2)] dark:border-sky-300/22 ${className}`}
    >
      {!imgFailed ? (
        <>
          <img
            src={photoSrc}
            alt={`${year} ${brand} ${model} studio showcase`}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center contrast-[1.04] brightness-[0.98] transition-transform duration-500 ease-out"
          />

          {!neutralPaint && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 mix-blend-color"
              style={{
                background: `radial-gradient(ellipse 76% 48% at 50% 56%, ${accentColor} 0%, ${accentColor} 52%, transparent 94%)`,
                opacity: shape === 'classic' ? 0.44 : 0.62,
              }}
            />
          )}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 mix-blend-screen"
            style={{
              background: `radial-gradient(ellipse 68% 36% at 50% 82%, ${accentColor} 0%, transparent 72%)`,
              opacity: neutralPaint ? 0.14 : 0.24,
            }}
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#030A18]/85 via-[#030A18]/38 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#030A18]/65 to-transparent"
          />
        </>
      ) : (
        <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-br from-[#07193D] via-[#091D46] to-[#040C20]">
          <svg
            viewBox="0 0 200 96"
            className="relative z-10 h-full w-full px-3 pt-6 pb-2"
            role="img"
            aria-label={`${year} ${brand} ${model} studio silhouette`}
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#F8FAFC" stopOpacity="0.96" />
                <stop offset="32%" stopColor="#CBD5E1" stopOpacity="0.9" />
                <stop offset="68%" stopColor={neutralPaint ? '#64748B' : accentColor} stopOpacity="0.94" />
                <stop offset="100%" stopColor="#0F172A" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id={glassId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#334155" stopOpacity="0.9" />
                <stop offset="50%" stopColor="#0F172A" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#020617" stopOpacity="0.98" />
              </linearGradient>
            </defs>
            <ellipse cx="100" cy="87.5" rx="84" ry="4" fill="#000000" opacity="0.62" />
            {spec.wing && <path d={spec.wing} fill="#0F172A" stroke={accentColor} strokeWidth="0.8" />}
            <path d={spec.body} fill={`url(#${gradId})`} stroke="rgba(255,255,255,0.42)" strokeWidth="0.9" />
            <path d={spec.cabin} fill={`url(#${glassId})`} stroke="rgba(255,255,255,0.32)" strokeWidth="0.7" />
            {[spec.wheelFrontX, spec.wheelRearX].map((cx, i) => (
              <g key={i}>
                <circle cx={cx} cy={spec.wheelY} r={spec.wheelR} fill="#020617" stroke="#1E293B" strokeWidth="2.2" />
                <circle cx={cx} cy={spec.wheelY} r={spec.wheelR - 3.6} fill="#0F172A" stroke="#94A3B8" strokeWidth="1.2" />
                <circle cx={cx} cy={spec.wheelY} r="2.1" fill={accentColor} />
              </g>
            ))}
          </svg>
        </div>
      )}

      <div
        className={`relative z-10 flex items-center justify-between gap-2 font-semibold uppercase tracking-[0.14em] text-sky-50/92 ${
          compact ? 'px-3 pt-2.5 text-[9.5px]' : 'px-4 pt-3 text-[10.5px]'
        }`}
      >
        <span className="truncate drop-shadow-sm">{brand}</span>
        <span className="tabular-nums shrink-0 text-sky-100/85 drop-shadow-sm">
          {year}
          {horsepower ? ` · ${Math.round(horsepower)} HP` : ''}
        </span>
      </div>
    </div>
  );
});
