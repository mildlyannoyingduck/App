import { CheckCircle2, Crown, Lock, Shield, Trophy } from 'lucide-react';
import { useState } from 'react';
import { CurrencyDisplayMode, WealthState } from '../../types';
import { formatUsdCompact, formatUsdFull } from '../../utils/exchangeRate';
import { haptics } from '../../utils/haptics';
import {
  computeNetWorthUsd,
  getWealthTierForNetWorth,
  WEALTH_ACHIEVEMENTS,
  WEALTH_TIERS,
} from '../../utils/wealthEngine';
import { WealthAmount } from './WealthCharts';

interface WealthAchievementsSectionProps {
  wealth: WealthState;
  mode: CurrencyDisplayMode;
  usdToLkr: number | null;
  onTransferToReserve: (amountUsd: number) => void;
}

export function WealthAchievementsSection({
  wealth,
  mode,
  usdToLkr,
  onTransferToReserve,
}: WealthAchievementsSectionProps) {
  const netWorthUsd = computeNetWorthUsd(wealth);
  const currentTier = getWealthTierForNetWorth(netWorthUsd);
  const zenithUnlocked = netWorthUsd >= 25_000_000 || wealth.reservedEndowmentUsd > 0;
  const [transferUsd, setTransferUsd] = useState(500_000);

  return (
    <div className="min-w-0 w-full space-y-4 sm:space-y-5">
      {/* 7 Wealth Tiers */}
      <div className="wealth-card min-w-0 w-full overflow-hidden rounded-[30px] p-3.5 sm:p-5">
        <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Crown className="wealth-gold-text h-4 w-4 shrink-0" />
            <h3 className="font-brand min-w-0 truncate text-sm font-bold text-[#07142B] dark:text-white">
              Wealth Tiers
            </h3>
          </div>
          <span className="wealth-gold-text shrink-0 text-xs font-semibold">
            {currentTier.name}
          </span>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {WEALTH_TIERS.map((tier) => {
            const reached = netWorthUsd >= tier.minNetWorthUsd;
            const isCurrent = tier.id === currentTier.id;
            return (
              <div
                key={tier.id}
                className={`wealth-tile min-w-0 w-full overflow-hidden rounded-[22px] p-3.5 transition ${
                  isCurrent
                    ? '!border-amber-400/75 !bg-amber-500/10'
                    : reached
                      ? ''
                      : 'opacity-70'
                }`}
              >
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: tier.badgeColor }}
                    />
                    <span className="font-brand min-w-0 truncate text-sm font-bold text-[#07142B] dark:text-white">
                      {tier.name}
                    </span>
                  </div>
                  <span className="shrink-0 tabular-nums text-xs font-bold text-[#07142B] dark:text-sky-100">
                    {formatUsdCompact(tier.minNetWorthUsd)}+
                  </span>
                </div>
                <p className="mt-1 break-words text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                  {tier.privilege}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Zenith Sovereign Reserve & Dividend Monday — Liquid Glass Vault */}
      <div className="wealth-hero-surface min-w-0 w-full rounded-[38px] p-4 sm:p-6">
        <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#8F6507] dark:text-[#E8C76A]">
              <Shield className="h-4 w-4 shrink-0" />
              <span>Sovereign Reserve &amp; Dividend Monday</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#0B234A]/76 dark:text-sky-100/78">
              Unlocks at {formatUsdFull(25_000_000)} Net Worth (Zenith Billionaire). Allocate Liquid Cash into Reserved Endowment to earn weekly Monday dividends (+1.5% base, +3.0% on 7d+ study streak).
            </p>
          </div>
          <div className="wealth-tile min-w-0 shrink-0 overflow-hidden rounded-[24px] px-4 py-2.5 text-left sm:text-right">
            <div className="atelier-eyebrow truncate text-[#8F6507] dark:text-[#E8C76A]/80">
              Reserved Endowment
            </div>
            <WealthAmount
              amountUsd={wealth.reservedEndowmentUsd}
              mode={mode}
              usdToLkr={usdToLkr}
              primaryClassName="font-brand text-xl font-bold text-[#8F6507] dark:text-[#F5DF9A]"
              secondaryClassName="text-xs text-[#0B234A]/62 dark:text-sky-100/65"
            />
          </div>
        </div>

        <div className="relative z-10 mt-4 flex min-w-0 flex-wrap items-center gap-2 border-t border-[var(--wealth-hairline)] pt-4">
          {zenithUnlocked ? (
            <>
              {[250_000, 500_000, 1_000_000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setTransferUsd(amt);
                  }}
                  className={`tactile-press rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap ${
                    transferUsd === amt
                      ? 'wealth-nav-active'
                      : 'wealth-tile text-[#07142B] dark:text-white'
                  }`}
                >
                  {formatUsdCompact(amt)}
                </button>
              ))}
              <button
                type="button"
                disabled={wealth.liquidCashUsd < transferUsd}
                onClick={() => {
                  haptics.success();
                  onTransferToReserve(transferUsd);
                }}
                className="tactile-press ml-auto rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 px-4 py-2 text-xs font-bold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap dark:from-emerald-400 dark:to-teal-400 dark:text-[#041428]"
              >
                Allocate {formatUsdFull(transferUsd)} to Reserve
              </button>
            </>
          ) : (
            <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[#8F6507] dark:text-[#F5DF9A]">
              <Lock className="h-4 w-4 shrink-0" />
              <span>
                Grow Net Worth by {formatUsdCompact(Math.max(0, 25_000_000 - netWorthUsd))} to unlock Reserve Vault transfers.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Milestones & Achievements */}
      <div className="wealth-card min-w-0 w-full overflow-hidden rounded-[34px] p-3.5 sm:p-5">
        <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Trophy className="wealth-gold-text h-4 w-4 shrink-0" />
            <h3 className="font-brand min-w-0 truncate text-sm font-bold text-[#07142B] dark:text-white">
              Financial & Collection Milestones
            </h3>
          </div>
          <span className="shrink-0 tabular-nums text-xs font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
            {Object.keys(wealth.unlockedAchievements).length} / {WEALTH_ACHIEVEMENTS.length} unlocked
          </span>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
          {WEALTH_ACHIEVEMENTS.map((ach) => {
            const unlockedDate = wealth.unlockedAchievements[ach.id];
            return (
              <div
                key={ach.id}
                className={`wealth-tile flex min-w-0 w-full items-start justify-between gap-3 overflow-hidden rounded-[22px] p-3 sm:p-3.5 ${
                  unlockedDate ? '!border-emerald-500/50 !bg-emerald-500/10' : 'opacity-75'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <CheckCircle2
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      unlockedDate ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#0B234A]/40 dark:text-sky-200/40'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-brand min-w-0 truncate text-sm font-bold text-[#07142B] dark:text-white">
                      {ach.title}
                    </div>
                    <div className="break-words text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                      {ach.description}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="tabular-nums text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                    +{formatUsdCompact(ach.rewardUsd)}
                  </div>
                  <div className="text-[10px] font-medium text-[#0B234A]/65 dark:text-sky-200/65">
                    {unlockedDate ?? ach.category}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
