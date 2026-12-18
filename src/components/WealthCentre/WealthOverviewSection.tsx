import { ArrowRight, Briefcase, Car, Gem, Landmark, ShieldCheck, TrendingUp } from 'lucide-react';
import { CurrencyDisplayMode, WealthSectionId, WealthState } from '../../types';
import { formatCurrencyByMode, formatUsdCompact } from '../../utils/exchangeRate';
import { haptics } from '../../utils/haptics';
import {
  computeNetWorthUsd,
  computeTotalAssetValueUsd,
  getCareerRankById,
  getStreakYieldMultiplier,
  getWealthTierForNetWorth,
  WEALTH_TIERS,
} from '../../utils/wealthEngine';
import { RollingNumber } from '../FluidControls';
import { LuxuryAssetArt } from './LuxuryAssetArt';
import { VehicleIllustration } from './VehicleIllustration';
import { WealthAmount, WealthCharts } from './WealthCharts';

interface WealthOverviewSectionProps {
  wealth: WealthState;
  mode: CurrencyDisplayMode;
  usdToLkr: number | null;
  streakDays: number;
  overtimeActive: boolean;
  onNavigateSection: (sec: WealthSectionId) => void;
}

export function WealthOverviewSection({
  wealth,
  mode,
  usdToLkr,
  streakDays,
  overtimeActive,
  onNavigateSection,
}: WealthOverviewSectionProps) {
  const netWorthUsd = computeNetWorthUsd(wealth);
  const assetValueUsd = computeTotalAssetValueUsd(wealth.ownedAssets);
  const currentTier = getWealthTierForNetWorth(netWorthUsd);
  const nextTier = WEALTH_TIERS[currentTier.order + 1] ?? null;
  const career = getCareerRankById(wealth.employment.currentRankId);
  const streakMult = getStreakYieldMultiplier(streakDays);
  const streakPct = Math.round((streakMult - 1) * 100);

  const tierSpan = nextTier ? Math.max(1, nextTier.minNetWorthUsd - currentTier.minNetWorthUsd) : 1;
  const tierProgressPct = nextTier
    ? Math.min(100, Math.max(0, Math.round(((netWorthUsd - currentTier.minNetWorthUsd) / tierSpan) * 100)))
    : 100;

  const featuredAsset =
    wealth.ownedAssets.find((a) => a.instanceId === wealth.featuredAssetInstanceId) ??
    wealth.ownedAssets[0] ??
    null;

  const recentTxs = wealth.transactions.slice(0, 5);

  return (
    <div className="min-w-0 w-full space-y-5 sm:space-y-6">
      {/* Arctic Sapphire Liquid-Glass Net Worth Hero */}
      <section className="ios-glass-hero ios-glass-prism-rim relative w-full min-w-0 overflow-hidden rounded-[34px] p-5 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-14 h-56 w-56 rounded-full opacity-35 blur-2xl"
          style={{ background: currentTier.badgeColor }}
        />

        <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0B234A]/80 dark:text-sky-100/85">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full shadow-sm"
                style={{ backgroundColor: currentTier.badgeColor }}
              />
              <span className="font-bold text-[#07142B] dark:text-white">{currentTier.name}</span>
              <span className="opacity-40">·</span>
              <span>{career.title}</span>
              {overtimeActive && (
                <>
                  <span className="opacity-40">·</span>
                  <span className="font-bold text-amber-600 dark:text-amber-300">2× Overtime Active</span>
                </>
              )}
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0B234A]/65 dark:text-sky-200/75">
                Total Net Worth
              </p>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                {mode === 'lkr' && usdToLkr !== null ? (
                  <span className="font-brand tabular-nums bg-gradient-to-b from-[#07142B] via-blue-700 to-cyan-600 bg-clip-text text-3xl font-bold tracking-tight text-transparent dark:from-white dark:via-sky-200 dark:to-cyan-300 sm:text-4xl">
                    {formatCurrencyByMode(netWorthUsd, 'lkr', usdToLkr).primary}
                  </span>
                ) : (
                  <span className="font-brand tabular-nums bg-gradient-to-b from-[#07142B] via-blue-700 to-cyan-600 bg-clip-text text-3xl font-bold tracking-tight text-transparent dark:from-white dark:via-sky-200 dark:to-cyan-300 sm:text-4xl">
                    $<RollingNumber value={netWorthUsd} durationMs={460} />
                  </span>
                )}
                {mode === 'dual' && (
                  <span className="tabular-nums text-sm font-semibold text-blue-700 dark:text-cyan-300 sm:text-base">
                    {formatCurrencyByMode(netWorthUsd, 'lkr', usdToLkr).primary}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Streak Yield + Tier Progress */}
          <div className="ios-glass-tile w-full max-w-md space-y-2 rounded-[24px] p-3.5 sm:p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#07142B] dark:text-white">
                {nextTier ? `Next Tier: ${nextTier.name}` : 'Highest Tier Reached'}
              </span>
              <span className="tabular-nums font-bold text-blue-700 dark:text-cyan-300">
                {nextTier
                  ? formatUsdCompact(Math.max(0, nextTier.minNetWorthUsd - netWorthUsd)) + ' to go'
                  : 'Zenith Sovereign'}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-blue-950/12 dark:bg-sky-300/14">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-600 via-cyan-400 to-emerald-400 transition-all duration-500"
                style={{ width: `${tierProgressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-medium text-[#0B234A]/75 dark:text-sky-200/80">
              <span>Streak Earnings Yield: +{streakPct}% ({streakDays}d)</span>
              <span className="tabular-nums font-semibold">{tierProgressPct}%</span>
            </div>
          </div>
        </div>

        {/* 3 Balance Buckets */}
        <div className="relative z-10 mt-5 grid min-w-0 grid-cols-1 gap-2.5 border-t border-white/40 pt-4 dark:border-sky-300/15 sm:grid-cols-3">
          <div className="ios-glass-tile min-w-0 overflow-hidden rounded-[22px] p-3.5">
            <p className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
              Liquid Cash
            </p>
            <WealthAmount
              amountUsd={wealth.liquidCashUsd}
              mode={mode}
              usdToLkr={usdToLkr}
              primaryClassName="font-brand mt-0.5 text-lg font-bold text-emerald-700 dark:text-emerald-300"
              secondaryClassName="text-[#0B234A]/70 dark:text-sky-200/75"
            />
          </div>
          <div className="ios-glass-tile min-w-0 overflow-hidden rounded-[22px] p-3.5">
            <p className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
              Portfolio Value ({wealth.ownedAssets.length} assets)
            </p>
            <WealthAmount
              amountUsd={assetValueUsd}
              mode={mode}
              usdToLkr={usdToLkr}
              primaryClassName="font-brand mt-0.5 text-lg font-bold text-blue-700 dark:text-cyan-300"
              secondaryClassName="text-[#0B234A]/70 dark:text-sky-200/75"
            />
          </div>
          <div className="ios-glass-tile min-w-0 overflow-hidden rounded-[22px] p-3.5">
            <p className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
              Reserved Endowment
            </p>
            <WealthAmount
              amountUsd={wealth.reservedEndowmentUsd}
              mode={mode}
              usdToLkr={usdToLkr}
              primaryClassName="font-brand mt-0.5 text-lg font-bold text-amber-600 dark:text-amber-300"
              secondaryClassName="text-[#0B234A]/70 dark:text-sky-200/75"
            />
          </div>
        </div>
      </section>

      {/* Quick Action Directory */}
      <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            sec: 'dealership' as WealthSectionId,
            icon: Car,
            title: 'Dealership',
            sub: '105 Real Vehicles',
            accent: 'text-blue-600 dark:text-cyan-300',
          },
          {
            sec: 'marketplace' as WealthSectionId,
            icon: Gem,
            title: 'Marketplace',
            sub: 'Watches · Villas · Jets',
            accent: 'text-amber-600 dark:text-amber-300',
          },
          {
            sec: 'career' as WealthSectionId,
            icon: Briefcase,
            title: 'Academic Career',
            sub: `${career.title}`,
            accent: 'text-emerald-600 dark:text-emerald-300',
          },
          {
            sec: 'banking' as WealthSectionId,
            icon: Landmark,
            title: 'Banking Ledger',
            sub: `${wealth.transactions.length} transactions`,
            accent: 'text-indigo-600 dark:text-sky-300',
          },
        ].map(({ sec, icon: Icon, title, sub, accent }) => (
          <button
            key={sec}
            type="button"
            onClick={() => {
              haptics.tick();
              onNavigateSection(sec);
            }}
            className="ios-glass ios-glass-prism-rim tactile-press group flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-[26px] p-4 text-left transition hover:-translate-y-0.5"
          >
            <div className="min-w-0">
              <Icon className={`mb-2 h-4 w-4 ${accent}`} />
              <div className="font-brand truncate text-sm font-bold text-[#07142B] dark:text-white">
                {title}
              </div>
              <div className="truncate text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                {sub}
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[#0B234A]/45 transition-transform group-hover:translate-x-0.5 dark:text-sky-200/55" />
          </button>
        ))}
      </div>

      {/* Portfolio Charts */}
      <WealthCharts
        snapshots={wealth.historySnapshots}
        transactions={wealth.transactions}
        liquidCashUsd={wealth.liquidCashUsd}
        assetValueUsd={assetValueUsd}
        reservedEndowmentUsd={wealth.reservedEndowmentUsd}
        mode={mode}
        usdToLkr={usdToLkr}
      />

      {/* Featured Asset & Recent Ledger */}
      <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Featured Asset Card */}
        <div className="ios-glass ios-glass-prism-rim min-w-0 w-full overflow-hidden rounded-[28px] p-5 sm:p-6">
          <div className="mb-3 flex min-w-0 items-center justify-between gap-3">
            <h3 className="font-brand min-w-0 truncate text-sm font-bold text-[#07142B] dark:text-white">
              Featured Asset
            </h3>
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                onNavigateSection(featuredAsset ? 'portfolio' : 'dealership');
              }}
              className="shrink-0 text-xs font-semibold text-blue-600 hover:underline dark:text-cyan-300 whitespace-nowrap"
            >
              {featuredAsset ? 'Open Portfolio' : 'Browse Showroom'}
            </button>
          </div>

          {featuredAsset ? (
            <div className="min-w-0 w-full space-y-3">
              {featuredAsset.kind === 'vehicle' ? (
                <VehicleIllustration
                  brand={featuredAsset.brand}
                  model={featuredAsset.name}
                  year={Number(featuredAsset.name.slice(0, 4)) || 2024}
                  category={featuredAsset.category as never}
                  accentColor={featuredAsset.accentColor}
                  compact
                />
              ) : (
                <LuxuryAssetArt
                  brand={featuredAsset.brand}
                  name={featuredAsset.name}
                  category={featuredAsset.category as never}
                  accentColor={featuredAsset.accentColor}
                  compact
                />
              )}
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="font-brand truncate text-base font-bold text-[#07142B] dark:text-white">
                    {featuredAsset.name}
                  </div>
                  <div className="truncate text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    {featuredAsset.specsSummary}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <WealthAmount
                    amountUsd={featuredAsset.currentValueUsd}
                    mode={mode}
                    usdToLkr={usdToLkr}
                    primaryClassName="text-sm font-bold text-[#07142B] dark:text-white text-right"
                    secondaryClassName="text-right text-[#0B234A]/70 dark:text-sky-200/75"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="ios-glass-gap flex min-w-0 w-full flex-col items-start justify-between gap-3 rounded-[22px] p-5">
              <div className="min-w-0 w-full space-y-1">
                <p className="font-brand text-sm font-bold text-[#07142B] dark:text-white">
                  No Featured Asset Yet
                </p>
                <p className="break-words text-xs leading-relaxed text-[#0B234A]/75 dark:text-sky-200/75">
                  Acquire a vehicle from the 105-car Dealership or a timepiece/villa from the Luxury Marketplace to showcase it here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  onNavigateSection('dealership');
                }}
                className="tactile-press rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(37,99,235,0.28)] dark:bg-blue-500 whitespace-nowrap"
              >
                Explore Dealership
              </button>
            </div>
          )}
        </div>

        {/* Recent Ledger */}
        <div className="ios-glass ios-glass-prism-rim min-w-0 w-full overflow-hidden rounded-[28px] p-5 sm:p-6">
          <div className="mb-4 flex min-w-0 items-center justify-between gap-3">
            <h3 className="font-brand min-w-0 truncate text-sm font-bold text-[#07142B] dark:text-white">
              Recent Banking Activity
            </h3>
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                onNavigateSection('banking');
              }}
              className="shrink-0 text-xs font-semibold text-blue-600 hover:underline dark:text-cyan-300 whitespace-nowrap"
            >
              Full Ledger
            </button>
          </div>

          {recentTxs.length === 0 ? (
            <div className="ios-glass-gap rounded-[22px] p-6 text-xs leading-relaxed text-[#0B234A]/75 dark:text-sky-200/75">
              Complete any scheduled session, past paper, syllabus unit, or study task to earn your first virtual payout.
            </div>
          ) : (
            <div className="min-w-0 w-full divide-y divide-blue-900/10 dark:divide-sky-300/12">
              {recentTxs.map((tx) => {
                const isCredit = tx.amountUsd >= 0;
                return (
                  <div
                    key={tx.id}
                    className="flex min-w-0 items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="truncate text-[13px] font-semibold text-[#07142B] dark:text-white">
                        {tx.title}
                      </div>
                      <div className="truncate text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                        {tx.dateISO}
                        {tx.subtitle ? ` · ${tx.subtitle}` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <WealthAmount
                        amountUsd={tx.amountUsd}
                        mode={mode}
                        usdToLkr={usdToLkr}
                        signed
                        primaryClassName={`text-[13px] font-bold text-right ${
                          isCredit
                            ? 'text-emerald-600 dark:text-emerald-300'
                            : 'text-rose-600 dark:text-rose-300'
                        }`}
                        secondaryClassName="text-right text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/65"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Quick Study-to-Cash Summary Banner */}
      <div className="ios-glass ios-glass-prism-rim flex min-w-0 w-full flex-col gap-3 overflow-hidden rounded-[26px] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:px-6">
        <div className="flex min-w-0 flex-1 items-start gap-3 text-xs leading-relaxed text-[#0B234A]/85 dark:text-sky-100/90 sm:items-center sm:text-[13px]">
          <span className="ios-glass-tile mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full sm:mt-0">
            <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </span>
          <span className="min-w-0 break-words">
            Self-study pays cumulatively from <strong className="tabular-nums">$2,500</strong> to{' '}
            <strong className="tabular-nums">$8,500 / 30m</strong>, boosted by your{' '}
            <strong className="tabular-nums">+{streakPct}%</strong> streak multiplier.
          </span>
        </div>
        <div className="ios-glass-tile inline-flex shrink-0 items-center gap-2 self-start rounded-full px-3.5 py-2 text-xs font-semibold text-[#07142B] dark:text-white sm:self-auto">
          <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600 dark:text-cyan-300" />
          <span className="tabular-nums whitespace-nowrap">
            Lifetime Earned: {formatUsdCompact(wealth.lifetimeEarningsUsd)}
          </span>
        </div>
      </div>
    </div>
  );
}
