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
import { formatCurrency, formatLkrCompact, formatUsdCompact } from '../utils/exchangeRate';
import { haptics } from '../utils/haptics';
import { getWealthTierById } from '../utils/wealthEngine';
import { CrystalPaletteIcon, CrystalShieldIcon } from './CrystalIcons';
import { RollingNumber } from './FluidControls';
import { LEAGUE_AURA_STYLE, LeagueCrest } from './LeagueCrest';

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
  const subjMeta = liveBannerSubject ? (SUBJECT_META[liveBannerSubject] ?? SUBJECT_META.other) : null;
  const aura = LEAGUE_AURA_STYLE[currentLeague] ?? LEAGUE_AURA_STYLE.bronze;
  const tier = getWealthTierById(wealthTierId);

  const formatCompactNetWorth = (valUsd: number) => {
    return formatCurrency(valUsd, {
      mode: currencyMode,
      rate: usdToLkr,
      compact: true,
    });
  };

  return (
    <header className="ios-glass-topbar ios-glass-prism-rim sticky top-0 z-40 transition-colors duration-200">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-1.5 px-2.5 sm:gap-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => {
              haptics.tick();
              onOpenWealthCentre();
            }}
            className="tactile-press flex items-center shrink-0"
            aria-label="This Week — Open Wealth Centre"
          >
            <span
              className="font-brand bg-clip-text text-[16px] font-bold tracking-tight text-transparent whitespace-nowrap sm:text-[18px]"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #10B981 0%, #22D3EE 52%, #F59E0B 100%)',
              }}
            >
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
              className="ios-glass-control tactile-press hidden min-w-0 items-center gap-1.5 rounded-full px-3 py-1 text-left text-[11px] font-semibold text-[#0B234A]/85 transition-opacity hover:opacity-100 dark:text-sky-100/90 md:inline-flex"
            >
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  subjMeta ? subjMeta.bar : 'bg-sky-500'
                }`}
              />
              <span className={`truncate max-w-[220px] ${subjMeta ? subjMeta.text : ''}`}>
                {liveBannerText}
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onOpenBlockerPreview();
            }}
            aria-label={blockerActive ? 'Focus lock active' : 'Open focus lock'}
            className={`ios-glass tactile-press relative inline-flex h-8 items-center gap-1 rounded-full px-2 text-xs font-semibold whitespace-nowrap shrink-0 sm:h-[38px] sm:gap-1.5 sm:px-3 ${
              blockerActive
                ? '!border-emerald-400/75 !bg-emerald-500/20 text-emerald-900 dark:text-emerald-200'
                : 'text-[#07142B] dark:text-sky-50'
            }`}
          >
            <CrystalShieldIcon
              active={blockerActive}
              className={`h-4 w-4 shrink-0 ${
                blockerActive
                  ? 'text-emerald-600 dark:text-emerald-300'
                  : 'text-sky-600 dark:text-cyan-300'
              }`}
            />
            <span className="hidden sm:inline">{blockerActive ? 'Lock' : 'Focus'}</span>
            {hasMissingPermissions && !blockerActive && (
              <span
                aria-label="Permissions needed"
                className="h-1.5 w-1.5 rounded-full bg-amber-500"
              />
            )}
          </button>

          {/* WEALTH CENTRE Button (Net Worth & Tier Crest) */}
          <button
            type="button"
            onClick={() => {
              haptics.tick();
              onOpenWealthCentre();
            }}
            aria-label={`Open Wealth Centre — ${tier.name}`}
            aria-pressed={wealthOpen}
            title={`WEALTH CENTRE · ${tier.name}`}
            className={`ios-glass tactile-press relative inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold whitespace-nowrap shrink-0 sm:h-[38px] sm:gap-1.5 sm:px-3 sm:text-xs ${
              wealthOpen
                ? '!border-amber-400/85 !bg-slate-900 text-white dark:!border-cyan-300/80 dark:!bg-cyan-400 dark:text-[#04143B]'
                : `${aura.ringBorder} text-[#07142B] dark:text-sky-50`
            }`}
          >
            <LeagueCrest league={currentLeague} frame={crestFrame} size="xs" />
            <span className="hidden items-center gap-1 md:inline-flex text-[10px] uppercase tracking-wider opacity-75">
              <Landmark className="h-3 w-3" />
              Wealth
            </span>
            <RollingNumber
              value={netWorthUsd}
              format={formatCompactNetWorth}
              durationMs={460}
              className="tabular-nums font-extrabold"
            />
            {overtimeActive && (
              <span
                aria-label="2x Overtime Active"
                className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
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
            className={`ios-glass tactile-press relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full sm:h-[38px] sm:w-[38px] ${
              appearanceOpen
                ? '!border-cyan-400/80 studio-accent-bg text-white'
                : 'studio-accent-text'
            }`}
          >
            <CrystalPaletteIcon className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              haptics.tick();
              onToggleTheme();
            }}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to night mode'}
            aria-pressed={!isDark}
            className="ios-glass tactile-press relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#07142B] dark:text-sky-50 sm:h-[38px] sm:w-[38px]"
          >
            <span className="relative flex h-4 w-4 items-center justify-center overflow-hidden">
              <Sun
                className={`absolute h-4 w-4 text-amber-300 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isDark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0'
                }`}
              />
              <Moon
                className={`absolute h-4 w-4 text-[#07142B] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isDark ? 'rotate-90 scale-50 opacity-0' : 'rotate-0 scale-100 opacity-100'
                }`}
              />
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Compact Live Class / Next Session Strip */}
      {liveBannerText && onOpenLiveBanner && (
        <div className="border-t border-white/25 px-4 py-1 dark:border-sky-300/12 md:hidden">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onOpenLiveBanner();
            }}
            className="flex min-h-[26px] w-full items-center justify-between gap-2 text-left text-[11px] font-semibold"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  subjMeta ? subjMeta.bar : 'bg-blue-500'
                }`}
              />
              <span className={`truncate ${subjMeta ? subjMeta.text : 'text-[#07142B] dark:text-white'}`}>
                {liveBannerText}
              </span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#0B234A]/55 dark:text-sky-200/60" />
          </button>
        </div>
      )}
    </header>
  );
});
