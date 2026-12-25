import { ArrowRight, Briefcase, Car, Gem, Landmark, ShieldCheck, TrendingUp } from 'lucide-react';
import { CurrencyDisplayMode, WealthSectionId, WealthState } from '../../types';
import { formatCurrency, formatCurrencyByMode, formatUsdCompact } from '../../utils/exchangeRate';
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
      {/* Pearl-Champagne / Smoked-Sapphire Liquid Glass Net Worth Hero */}
      <section className="wealth-hero-surface relative w-full min-w-0 rounded-[38px] p-5 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-16 h-64 w-64 rounded-full opacity-22 dark:opacity-26"
          style={{ background: `radial-gradient(circle, ${currentTier.badgeColor} 0%, transparent 68%)` }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-16 bottom-0 h-44 w-44 rounded-full opacity-24"
          style={{ background: 'radial-gradient(circle, rgba(232,199,106,0.55) 0%, transparent 70%)' }}
        />

        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0B234A]/78 dark:text-sky-100/80">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full ring-2 ring-[#B8860B]/40 dark:ring-[#E8C76A]/45"
                style={{ backgroundColor: currentTier.badgeColor }}
              />
              <span className="font-bold text-[#8F6507] dark:text-[#F8E3A3]">{currentTier.name}</span>
              <span className="opacity-35">·</span>
              <span>{career.title}</span>
              {overtimeActive && (
                <>
                  <span className="opacity-35">·</span>
                  <span className="font-bold text-amber-700 dark:text-amber-300">2× Overtime Active</span>
                </>
              )}
            </div>

            <div>
              <p className="atelier-eyebrow text-[#8F6507] dark:text-[#E8C76A]/85">
                Total Net Worth
              </p>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                {mode === 'lkr' && usdToLkr !== null ? (
                  <span className="font-brand tabular-nums bg-gradient-to-b from-[#07142B] via-[#0E3168] to-[#B0800F] bg-clip-text text-3xl font-bold tracking-tight text-transparent sm:text-[44px] sm:leading-[1.06] dark:from-white dark:via-[#FBF0CC] dark:to-[#E2BE5B]">
                    {formatCurrencyByMode(netWorthUsd, 'lkr', usdToLkr).primary}
                  </span>
                ) : (
                  <span className="font-brand tabular-nums bg-gradient-to-b from-[#07142B] via-[#0E3168] to-[#B0800F] bg-clip-text text-3xl font-bold tracking-tight text-transparent sm:text-[44px] sm:leading-[1.06] dark:from-white dark:via-[#FBF0CC] dark:to-[#E2BE5B]">
                    $<RollingNumber value={netWorthUsd} durationMs={480} />
                  </span>
                )}
                {mode === 'dual' && (
                  <span className="tabular-nums text-sm font-semibold text-[#8F6507] sm:text-base dark:text-[#F8E3A3]/85">
                    {formatCurrencyByMode(netWorthUsd, 'lkr', usdToLkr).primary}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Streak Yield + Tier Progress */}
          <div className="wealth-tile w-full max-w-md space-y-2.5 rounded-[26px] p-4">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#07142B] dark:text-white">
                {nextTier ? `Next Tier: ${nextTier.name}` : 'Highest Tier Reached'}
              </span>
              <span className="tabular-nums font-bold text-[#8F6507] dark:text-[#F5DF9A]">
                {nextTier
                  ? formatUsdCompact(Math.max(0, nextTier.minNetWorthUsd - netWorthUsd)) + ' to go'
                  : 'Zenith Sovereign'}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#0B234A]/10 dark:bg-white/12">
              <div
                className="liquid-bar h-full rounded-full bg-gradient-to-r from-[#10B981] via-[#06B6D4] to-[#D4AF37] dark:from-[#34D399] dark:via-[#22D3EE] dark:to-[#E8C76A]"
                style={{ width: `${tierProgressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-100/72">
              <span>Streak Earnings Yield: +{streakPct}% ({streakDays}d)</span>
              <span className="tabular-nums font-semibold text-[#07142B] dark:text-white">{tierProgressPct}%</span>
            </div>
          </div>
        </div>

        {/* 3 Balance Buckets — Luminous Hairline Strip */}
        <div className="relative z-10 mt-6 grid min-w-0 grid-cols-1 gap-3 border-t border-[var(--wealth-hairline)] pt-5 sm:grid-cols-3 sm:divide-x sm:divide-[var(--wealth-hairline)]">
          <div className="min-w-0 sm:pr-4">
            <p className="atelier-eyebrow text-[#0B234A]/60 dark:text-sky-100/60">
              Liquid Cash
            </p>
            <WealthAmount
              amountUsd={wealth.liquidCashUsd}
              mode={mode}
              usdToLkr={usdToLkr}
              primaryClassName="font-brand mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-300"
              secondaryClassName="text-[#0B234A]/62 dark:text-sky-100/65"
            />
          </div>
          <div className="min-w-0 sm:px-4">
            <p className="atelier-eyebrow text-[#0B234A]/60 dark:text-sky-100/60">
              Portfolio Value ({wealth.ownedAssets.length} assets)
            </p>
            <WealthAmount
              amountUsd={assetValueUsd}
              mode={mode}
              usdToLkr={usdToLkr}
              primaryClassName="font-brand mt-1 text-xl font-bold text-sky-700 dark:text-cyan-200"
              secondaryClassName="text-[#0B234A]/62 dark:text-sky-100/65"
            />
          </div>
          <div className="min-w-0 sm:pl-4">
            <p className="atelier-eyebrow text-[#8F6507] dark:text-[#E8C76A]/75">
              Reserved Endowment
            </p>
            <WealthAmount
              amountUsd={wealth.reservedEndowmentUsd}
              mode={mode}
              usdToLkr={usdToLkr}
              primaryClassName="font-brand mt-1 text-xl font-bold text-[#8F6507] dark:text-[#F5DF9A]"
              secondaryClassName="text-[#0B234A]/62 dark:text-sky-100/65"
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
            accent: 'text-sky-700 dark:text-cyan-300',
            iconBg: 'bg-sky-500/12 dark:bg-cyan-400/12',
          },
          {
            sec: 'marketplace' as WealthSectionId,
            icon: Gem,
            title: 'Marketplace',
            sub: 'Watches · Villas · Jets',
            accent: 'text-[#B8860B] dark:text-[#E5C158]',
            iconBg: 'bg-amber-500/12 dark:bg-amber-400/12',
          },
          {
            sec: 'career' as WealthSectionId,
            icon: Briefcase,
            title: 'Academic Career',
            sub: `${career.title}`,
            accent: 'text-emerald-700 dark:text-emerald-300',
            iconBg: 'bg-emerald-500/12 dark:bg-emerald-400/12',
          },
          {
            sec: 'banking' as WealthSectionId,
            icon: Landmark,
            title: 'Banking Ledger',
            sub: `${wealth.transactions.length} transactions`,
            accent: 'text-indigo-700 dark:text-sky-300',
            iconBg: 'bg-indigo-500/12 dark:bg-sky-400/12',
          },
        ].map(({ sec, icon: Icon, title, sub, accent, iconBg }) => (
          <button
            key={sec}
            type="button"
            onClick={() => {
              haptics.tick();
              onNavigateSection(sec);
            }}
            className="wealth-card tactile-press group flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-[26px] p-4 text-left"
          >
            <div className="min-w-0">
              <div className={`mb-2.5 flex h-8 w-8 items-center justify-center rounded-xl ${iconBg}`}>
                <Icon className={`h-4 w-4 ${accent}`} />
              </div>
              <div className="font-brand truncate text-sm font-bold text-[#07142B] dark:text-white">
                {title}
              </div>
              <div className="truncate text-[11px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                {sub}
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[#0B234A]/40 transition-transform duration-200 group-hover:translate-x-1 dark:text-amber-200/50" />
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
        <div className="wealth-card min-w-0 w-full overflow-hidden rounded-[28px] p-5 sm:p-6">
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
              className="wealth-gold-text shrink-0 text-xs font-semibold hover:underline whitespace-nowrap"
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
                  <div className="truncate text-xs font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                    {featuredAsset.specsSummary}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <WealthAmount
                    amountUsd={featuredAsset.currentValueUsd}
                    mode={mode}
                    usdToLkr={usdToLkr}
                    primaryClassName="text-sm font-bold text-[#07142B] dark:text-white text-right"
                    secondaryClassName="text-right text-[#0B234A]/65 dark:text-sky-200/70"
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
                <p className="break-words text-xs leading-relaxed text-[#0B234A]/70 dark:text-sky-200/75">
                  Acquire a vehicle from the 105-car Dealership or a timepiece/villa from the Luxury Marketplace to showcase it here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  onNavigateSection('dealership');
                }}
                className="wealth-cta-primary tactile-press rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap"
              >
                Explore Dealership
              </button>
            </div>
          )}
        </div>

        {/* Recent Ledger */}
        <div className="wealth-card min-w-0 w-full overflow-hidden rounded-[28px] p-5 sm:p-6">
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
              className="wealth-gold-text shrink-0 text-xs font-semibold hover:underline whitespace-nowrap"
            >
              Full Ledger
            </button>
          </div>

          {recentTxs.length === 0 ? (
            <div className="ios-glass-gap rounded-[22px] p-6 text-xs leading-relaxed text-[#0B234A]/70 dark:text-sky-200/75">
              Complete any scheduled session, past paper, syllabus unit, or study task to earn your first virtual payout.
            </div>
          ) : (
            <div className="min-w-0 w-full divide-y divide-blue-900/10 dark:divide-amber-200/10">
              {recentTxs.map((tx) => {
                const isCredit = tx.amountUsd >= 0;
                return (
                  <div
                    key={tx.id}
                    className="interactive-row flex min-w-0 items-center justify-between gap-3 rounded-xl px-1.5 py-3.5 first:pt-1.5 last:pb-1.5"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="truncate text-[13px] font-semibold text-[#07142B] dark:text-white">
                        {tx.title}
                      </div>
                      <div className="truncate text-[11px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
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
      <div className="wealth-card flex min-w-0 w-full flex-col gap-3 overflow-hidden rounded-[26px] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:px-6">
        <div className="flex min-w-0 flex-1 items-start gap-3 text-xs leading-relaxed text-[#0B234A]/85 dark:text-sky-100/90 sm:items-center sm:text-[13px]">
          <span className="wealth-tile mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full sm:mt-0">
            <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </span>
          <span className="min-w-0 break-words">
            Self-study pays cumulatively from{' '}
            <strong className="tabular-nums">
              {formatCurrency(2_500, { mode, rate: usdToLkr, compact: true })}
            </strong>{' '}
            to{' '}
            <strong className="tabular-nums">
              {formatCurrency(8_500, { mode, rate: usdToLkr, compact: true })} / 30m
            </strong>
            , boosted by your{' '}
            <strong className="tabular-nums">+{streakPct}%</strong> streak multiplier.
          </span>
        </div>
        <div className="wealth-tile inline-flex shrink-0 items-center gap-2 self-start rounded-full px-3.5 py-2 text-xs font-semibold text-[#07142B] dark:text-white sm:self-auto">
          <ShieldCheck className="wealth-gold-text h-4 w-4 shrink-0" />
          <span className="tabular-nums whitespace-nowrap">
            Lifetime Earned: {formatUsdCompact(wealth.lifetimeEarningsUsd)}
          </span>
        </div>
      </div>
    </div>
  );
}
