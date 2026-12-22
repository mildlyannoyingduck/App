import { memo, useState } from 'react';
import luxAviationImg from '../../assets/images/lux_aviation_studio_1797966099671.jpg';
import luxMarineImg from '../../assets/images/lux_marine_studio_1797966098825.jpg';
import luxMarineRunaboutImg from '../../assets/images/lux_marine_runabout_1797966505065.jpg';
import luxRealEstateImg from '../../assets/images/lux_realestate_studio_1797966098430.jpg';
import luxRealEstatePenthouseImg from '../../assets/images/lux_realestate_penthouse_1797966504754.jpg';
import luxTechImg from '../../assets/images/lux_tech_studio_1797966098061.jpg';
import luxWatchDressImg from '../../assets/images/lux_watch_dress_gold_1797966504173.jpg';
import luxWatchImg from '../../assets/images/lux_watch_studio_1797966097191.jpg';
import { LuxuryCategory } from '../../types';

interface LuxuryAssetArtProps {
  brand: string;
  name: string;
  category: LuxuryCategory;
  accentColor: string;
  compact?: boolean;
  className?: string;
}

function resolveLuxuryPhoto(category: LuxuryCategory, brand: string, name: string): string {
  const hay = `${brand} ${name}`.toLowerCase();

  if (category === 'Watches & Jewellery') {
    if (
      hay.includes('patek') ||
      hay.includes('audemars') ||
      hay.includes('royal oak') ||
      hay.includes('nautilus') ||
      hay.includes('cartier') ||
      hay.includes('santos') ||
      hay.includes('mille') ||
      hay.includes('rm ')
    ) {
      return luxWatchDressImg;
    }
    return luxWatchImg;
  }

  if (category === 'Real Estate') {
    if (
      hay.includes('penthouse') ||
      hay.includes('loft') ||
      hay.includes('studio') ||
      hay.includes('mayfair') ||
      hay.includes('london') ||
      hay.includes('pied') ||
      hay.includes('manhattan')
    ) {
      return luxRealEstatePenthouseImg;
    }
    return luxRealEstateImg;
  }

  if (category === 'Marine') {
    if (hay.includes('riva') || hay.includes('aquarama') || hay.includes('wally') || hay.includes('runabout')) {
      return luxMarineRunaboutImg;
    }
    return luxMarineImg;
  }

  if (category === 'Aviation') return luxAviationImg;
  return luxTechImg;
}

function isNeutralAccent(hex: string): boolean {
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

export const LuxuryAssetArt = memo(function LuxuryAssetArt({
  brand,
  name,
  category,
  accentColor,
  compact = false,
  className = '',
}: LuxuryAssetArtProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const photoSrc = resolveLuxuryPhoto(category, brand, name);
  const neutralAccent = isNeutralAccent(accentColor);
  const shouldTint =
    !neutralAccent &&
    (category === 'Aviation' ||
      (category === 'Watches & Jewellery' && photoSrc === luxWatchImg));

  return (
    <div
      className={`relative aspect-[16/9] overflow-hidden rounded-[22px] border border-white/40 bg-[#050C1C] text-white shadow-[inset_0_1.5px_0_rgba(255,255,255,0.2)] dark:border-sky-300/22 ${className}`}
    >
      {!imgFailed ? (
        <>
          <img
            src={photoSrc}
            alt={`${brand} ${name}`}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center contrast-[1.04] brightness-[0.98]"
          />

          {shouldTint && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 mix-blend-color"
              style={{
                background: `radial-gradient(ellipse 68% 52% at 50% 54%, ${accentColor} 0%, ${accentColor} 44%, transparent 88%)`,
                opacity: 0.36,
              }}
            />
          )}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 mix-blend-screen"
            style={{
              background: `radial-gradient(ellipse 72% 40% at 50% 88%, ${accentColor} 0%, transparent 72%)`,
              opacity: neutralAccent ? 0.12 : 0.18,
            }}
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#030A18]/85 via-[#030A18]/38 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#030A18]/60 to-transparent"
          />
        </>
      ) : (
        <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-br from-[#07193D] via-[#0B265C] to-[#04102B] p-3">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full opacity-30"
            style={{ background: `radial-gradient(circle, ${accentColor} 0%, transparent 70%)` }}
          />
        </div>
      )}

      <div
        className={`relative z-10 flex items-center justify-between gap-2 font-semibold uppercase tracking-[0.14em] text-sky-50/92 ${
          compact ? 'px-3 pt-2.5 text-[9.5px]' : 'px-4 pt-3 text-[10.5px]'
        }`}
      >
        <span className="truncate drop-shadow-sm">{brand}</span>
        <span className="truncate text-sky-100/85 drop-shadow-sm">{category}</span>
      </div>
    </div>
  );
});
