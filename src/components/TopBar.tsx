import {
  ChevronRight,
  Landmark,
  Moon,
  Sun,
} from 'lucide-react';
import { memo } from 'react';
import { SUBJECT_META } from '../data/previewData';
import {
  CrestFrameId,
  CurrencyDisplayMode,
  LeagueId,
  SubjectId,
  WealthTierId,
} from '../types';
import { formatCurrency, useCurrencySync } from '../utils/exchangeRate';
import { haptics } from '../utils/haptics';
import { getWealthTierById } from '../utils/wealthEngine';
import { CrystalPaletteIcon, CrystalShieldIcon } from './CrystalIcons';
import { RollingNumber } from './FluidControls';
import { LeagueCrest } from './LeagueCrest';

interface TopBarProps {
  isDark: boolean;
  onToggleTheme: () => void;
  blockerActive: boolean;
  onOpenBlockerPreview: () => void;
  onOpenAppearance: () => void;
  appearanceOpen?: boolean;
  onOpenWealthCentre: () => void;
  wealthOpen?: boolean;
  currentLeague: LeagueId;
  wealthTierId: WealthTierId;
  crestFrame?: CrestFrameId;
  netWorthUsd: number;
  currencyMode: CurrencyDisplayMode;
  usdToLkr: number | null;
  overtimeActive?: boolean;
  hasMissingPermissions?: boolean;
  liveBannerText?: string | null;
  liveBannerSubject?: SubjectId | null;
  onOpenLiveBanner?: () => void;
}

export const TopBar = memo(function TopBar({
  isDark,
  onToggleTheme,
  blockerActive,
  onOpenBlockerPreview,
  onOpenAppearance,
  appearanceOpen = false,
  onOpenWealthCentre,
  wealthOpen = false,
  currentLeague,
  wealthTierId,
  crestFrame = 'none',
  netWorthUsd,
  currencyMode,
  usdToLkr,
  overtimeActive = false,
  hasMissingPermissions = false,
  liveBannerText,
  liveBannerSubject,
  onOpenLiveBanner,
}: TopBarProps) {
  const currencyVer = useCurrencySync();
  const subjMeta = liveBannerSubject ? (SUBJECT_META[liveBannerSubject] ?? SUBJECT_META.other) : null;
  const tier = getWealthTierById(wealthTierId);

  const formatCompactNetWorth = (valUsd: number) => {
    return formatCurrency(valUsd, {
      mode: currencyMode,
      rate: usdToLkr,
      compact: true,
    });
  };

  return (
    <header className="ios-glass-topbar sticky top-0 z-40 w-full transition-[background-color,box-shadow,border-color] duration-300">
      {/* Subtle curved upper liquid meniscus reflection */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[52%] bg-gradient-to-b from-white/55 via-white/15 to-transparent dark:from-white/14 dark:via-white/[0.03]"
      />
      {/* Delicate prismatic bottom caustic hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-sky-400/55 to-transparent dark:via-cyan-300/40"
      />

      <div className="relative z-10 mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:h-[60px] sm:gap-3 sm:px-6">
        {/* Left: Brand + Desktop Live Chip */}
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              haptics.tick();
              onOpenWealthCentre();
            }}
            className="tactile-press flex min-w-0 items-center gap-2"
            aria-label="This Week — Open Wealth Centre"
          >
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-black text-white transition-transform duration-200 sm:h-9 sm:w-9"
              style={{
                background: 'linear-gradient(142deg, #10B981 0%, #0EA5E9 52%, #6366F1 100%)',
                boxShadow:
                  '0 6px 16px rgba(14, 165, 233, 0.30), inset 0 2px 0 rgba(255,255,255,0.72), inset 0 -1.5px 3px rgba(79,70,229,0.28)',
              }}
            >
              TW
            </span>
            <span className="font-brand hidden min-w-0 truncate text-[15px] font-bold tracking-tight text-[#07142B] dark:text-white min-[380px]:inline sm:text-[18px]">
              This Week
            </span>
          </button>

          {liveBannerText && onOpenLiveBanner && (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onOpenLiveBanner();
              }}
              className="tactile-press hidden min-w-0 items-center gap-2 rounded-full border border-white/75 bg-white/45 px-3 py-1.5 text-left text-[11.5px] font-semibold text-[#0B234A]/88 shadow-[0_4px_12px_rgba(14,48,118,0.06),inset_0_1.5px_0_rgba(255,255,255,0.92)] transition-all duration-200 hover:bg-white/62 dark:border-sky-200/24 dark:bg-white/[0.07] dark:text-sky-100/90 dark:hover:bg-white/[0.12] md:inline-flex"
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  subjMeta ? subjMeta.bar : 'bg-sky-500'
                }`}
              />
              <span className={`max-w-[230px] truncate ${subjMeta ? subjMeta.text : ''}`}>
                {liveBannerText}
              </span>
            </button>
          )}
        </div>

        {/* Right: Liquid Glass Control Cluster */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onOpenBlockerPreview();
            }}
            aria-label={blockerActive ? 'Focus lock active' : 'Open focus lock'}
            className={`tactile-press relative inline-flex h-8 min-w-[32px] shrink-0 items-center justify-center gap-1.5 rounded-full border px-2 text-xs font-semibold whitespace-nowrap transition-all duration-200 sm:h-9 sm:px-3 ${
              blockerActive
                ? 'border-emerald-200/85 bg-gradient-to-br from-emerald-400/95 via-emerald-500 to-teal-600 text-white shadow-[0_6px_18px_rgba(16,185,129,0.34),inset_0_1.5px_0_rgba(255,255,255,0.68),inset_0_-1.5px_3px_rgba(6,78,59,0.28)]'
                : 'border-white/80 bg-white/50 text-[#07142B] shadow-[0_4px_12px_rgba(14,48,118,0.08),inset_0_1.5px_0_rgba(255,255,255,0.96),inset_0_-1.5px_3px_rgba(14,165,233,0.10)] hover:bg-white/68 dark:border-sky-200/26 dark:bg-white/[0.09] dark:text-sky-50 dark:hover:bg-white/[0.15]'
            }`}
          >
            <CrystalShieldIcon
              active={blockerActive}
              className={`h-4 w-4 shrink-0 ${
                blockerActive ? 'text-white' : 'text-sky-600 dark:text-cyan-300'
              }`}
            />
            <span className="hidden sm:inline">{blockerActive ? 'Locked' : 'Focus'}</span>
            {hasMissingPermissions && !blockerActive && (
              <span
                aria-label="Permissions needed"
                className="h-1.5 w-1.5 rounded-full bg-amber-500"
              />
            )}
          </button>

          {/* Luminous Champagne Liquid Glass Wealth Pill */}
          <button
            type="button"
            onClick={() => {
              haptics.tick();
              onOpenWealthCentre();
            }}
            aria-label={`Open Wealth Centre — ${tier.name}`}
            aria-pressed={wealthOpen}
            title={`WEALTH CENTRE · ${tier.name}`}
            className={`tactile-press relative inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-2 text-[11px] font-bold whitespace-nowrap transition-all duration-200 sm:h-9 sm:gap-1.5 sm:px-3.5 sm:text-xs ${
              wealthOpen
                ? 'border-amber-100 bg-gradient-to-r from-[#D4AF37] via-[#E5C158] to-[#B8860B] text-white shadow-[0_8px_22px_rgba(212,175,55,0.36),inset_0_1.5px_0_rgba(255,255,255,0.72)]'
                : 'border-amber-200/85 bg-gradient-to-br from-[#FFFBEF]/88 via-white/62 to-[#FDEFC7]/78 text-[#7A5606] shadow-[0_6px_16px_rgba(184,134,11,0.14),inset_0_1.5px_0_rgba(255,255,255,0.98),inset_0_-1.5px_3px_rgba(212,175,55,0.16)] hover:brightness-[1.03] dark:border-[#E8C76A]/42 dark:from-[#E8C76A]/22 dark:via-white/[0.08] dark:to-[#0E224A]/60 dark:text-[#FBE6A4]'
            }`}
          >
            <LeagueCrest league={currentLeague} frame={crestFrame} size="xs" />
            <span className="hidden items-center gap-1 text-[9.5px] uppercase tracking-[0.14em] opacity-80 md:inline-flex">
              <Landmark className="h-3 w-3" />
              Wealth
            </span>
            <RollingNumber
              value={netWorthUsd}
              format={formatCompactNetWorth}
              formatKey={currencyVer || `${currencyMode}-${usdToLkr ?? 'offline'}`}
              durationMs={460}
              className="tabular-nums font-extrabold"
            />
            {overtimeActive && (
              <span
                aria-label="2x Overtime Active"
                className="h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] sm:h-2 sm:w-2"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              haptics.tick();
              onOpenAppearance();
            }}
            aria-label="Appearance studio, transparency and real backup"
            aria-pressed={appearanceOpen}
            className={`tactile-press relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all duration-200 sm:h-9 sm:w-9 ${
              appearanceOpen
                ? 'border-cyan-200 studio-accent-bg text-white shadow-[0_6px_18px_rgba(14,165,233,0.34),inset_0_1.5px_0_rgba(255,255,255,0.68)]'
                : 'border-white/80 bg-white/50 studio-accent-text shadow-[0_4px_12px_rgba(14,48,118,0.08),inset_0_1.5px_0_rgba(255,255,255,0.96),inset_0_-1.5px_3px_rgba(14,165,233,0.10)] hover:bg-white/68 dark:border-sky-200/26 dark:bg-white/[0.09] dark:hover:bg-white/[0.15]'
            }`}
          >
            <CrystalPaletteIcon className="h-4 w-4 sm:h-[17px] sm:w-[17px]" />
          </button>

          <button
            type="button"
            onClick={() => {
              haptics.tick();
              onToggleTheme();
            }}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to night mode'}
            aria-pressed={!isDark}
            className="tactile-press relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/80 bg-white/50 text-[#07142B] shadow-[0_4px_12px_rgba(14,48,118,0.08),inset_0_1.5px_0_rgba(255,255,255,0.96),inset_0_-1.5px_3px_rgba(14,165,233,0.10)] transition-all duration-200 hover:bg-white/68 dark:border-sky-200/26 dark:bg-white/[0.09] dark:text-sky-50 dark:hover:bg-white/[0.15] sm:h-9 sm:w-9"
          >
            <span className="relative flex h-4 w-4 items-center justify-center overflow-hidden">
              <Sun
                className={`absolute h-4 w-4 text-amber-300 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isDark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0'
                }`}
              />
              <Moon
                className={`absolute h-4 w-4 text-[#07142B] transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isDark ? 'rotate-90 scale-50 opacity-0' : 'rotate-0 scale-100 opacity-100'
                }`}
              />
            </span>
          </button>
        </div>
      </div>

      {/* Seamless Mobile Live Class / Next Session Strip */}
      {liveBannerText && onOpenLiveBanner && (
        <div className="relative z-10 border-t border-white/55 bg-white/18 px-3 py-1 transition-colors duration-200 dark:border-sky-300/16 dark:bg-white/[0.03] md:hidden">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onOpenLiveBanner();
            }}
            className="tactile-press flex min-h-[26px] w-full items-center justify-between gap-2 text-left text-[11px] font-semibold"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  subjMeta ? subjMeta.bar : 'bg-sky-500'
                }`}
              />
              <span className={`truncate ${subjMeta ? subjMeta.text : 'text-[#07142B] dark:text-white'}`}>
                {liveBannerText}
              </span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#0B234A]/50 dark:text-sky-200/60" />
          </button>
        </div>
      )}
    </header>
  );
});

