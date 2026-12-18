import { ArrowUpRight, DollarSign, Star, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CurrencyDisplayMode, OwnedAsset, WealthSectionId, WealthState } from '../../types';
import { formatUsdFull } from '../../utils/exchangeRate';
import { haptics } from '../../utils/haptics';
import { computeTotalAssetValueUsd, PORTFOLIO_COLLECTIONS } from '../../utils/wealthEngine';
import { CrystalSheet } from '../FluidControls';
import { LuxuryAssetArt } from './LuxuryAssetArt';
import { VehicleIllustration } from './VehicleIllustration';
import { WealthAmount } from './WealthCharts';

interface WealthPortfolioSectionProps {
  wealth: WealthState;
  mode: CurrencyDisplayMode;
  usdToLkr: number | null;
  onSellAsset: (instanceId: string) => void;
  onSetFeaturedAsset: (instanceId: string) => void;
  onNavigateSection: (sec: WealthSectionId) => void;
}

export function WealthPortfolioSection({
  wealth,
  mode,
  usdToLkr,
  onSellAsset,
  onSetFeaturedAsset,
  onNavigateSection,
}: WealthPortfolioSectionProps) {
  const [selectedAsset, setSelectedAsset] = useState<OwnedAsset | null>(null);
  const [confirmSellId, setConfirmSellId] = useState<string | null>(null);

  const totalValue = computeTotalAssetValueUsd(wealth.ownedAssets);
  const costBasis = useMemo(
    () => wealth.ownedAssets.reduce((sum, a) => sum + a.purchasePriceUsd, 0),
    [wealth.ownedAssets],
  );
  const netGain = totalValue - costBasis;

  return (
    <div className="min-w-0 w-full space-y-4 sm:space-y-5">
      {/* Portfolio Valuation Banner */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="ios-glass ios-glass-prism-rim rounded-[26px] p-4">
          <div className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
            Total Appraised Value
          </div>
          <WealthAmount
            amountUsd={totalValue}
            mode={mode}
            usdToLkr={usdToLkr}
            primaryClassName="font-brand mt-1 text-xl font-bold text-[#07142B] dark:text-white"
            secondaryClassName="text-xs text-[#0B234A]/65 dark:text-sky-200/70"
          />
        </div>
        <div className="ios-glass ios-glass-prism-rim rounded-[26px] p-4">
          <div className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
            Acquisition Cost Basis
          </div>
          <WealthAmount
            amountUsd={costBasis}
            mode={mode}
            usdToLkr={usdToLkr}
            primaryClassName="font-brand mt-1 text-xl font-bold text-[#07142B] dark:text-white"
            secondaryClassName="text-xs text-[#0B234A]/65 dark:text-sky-200/70"
          />
        </div>
        <div className="ios-glass ios-glass-prism-rim rounded-[26px] p-4">
          <div className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
            Unrealized Valuation Delta
          </div>
          <WealthAmount
            amountUsd={netGain}
            mode={mode}
            usdToLkr={usdToLkr}
            signed
            primaryClassName={`font-brand mt-1 text-xl font-bold ${
              netGain >= 0
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-amber-600 dark:text-amber-300'
            }`}
            secondaryClassName="text-xs text-[#0B234A]/65 dark:text-sky-200/70"
          />
        </div>
      </div>

      {/* Curated Collections */}
      <div className="ios-glass ios-glass-prism-rim rounded-[30px] p-4 sm:p-5">
        <h3 className="font-brand mb-3 text-sm font-bold text-[#07142B] dark:text-white">
          Curated Collections (7 Sets)
        </h3>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {PORTFOLIO_COLLECTIONS.map((col) => {
            const count = wealth.ownedAssets.filter((a) => a.collectionId === col.id).length;
            const pct = Math.min(100, Math.round((count / col.targetCount) * 100));
            return (
              <div key={col.id} className="ios-glass-tile rounded-[22px] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-bold text-[#07142B] dark:text-white">
                    {col.name}
                  </span>
                  <span className="tabular-nums text-[11px] font-bold text-blue-600 dark:text-cyan-300">
                    {count}/{col.targetCount}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                  {col.description}
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-blue-950/12 dark:bg-sky-300/14">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-600 via-cyan-400 to-amber-400 transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Owned Garage & Asset Vault */}
      {wealth.ownedAssets.length === 0 ? (
        <div className="ios-glass-gap flex flex-col items-center justify-center rounded-[30px] p-8 text-center">
          <p className="font-brand text-base font-bold text-[#07142B] dark:text-white">
            Your Private Garage & Vault Is Empty
          </p>
          <p className="mt-1 max-w-md text-xs font-medium text-[#0B234A]/75 dark:text-sky-200/75">
            Every study block, past paper, and weekly payroll grows your Liquid Cash. Visit the Dealership or Luxury Marketplace to acquire real-world vehicles and residences.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                onNavigateSection('dealership');
              }}
              className="tactile-press rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-[0_6px_14px_rgba(37,99,235,0.28)] dark:bg-blue-500 whitespace-nowrap"
            >
              Visit Dealership
            </button>
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                onNavigateSection('marketplace');
              }}
              className="ios-glass-tile tactile-press rounded-full px-4 py-2 text-xs font-semibold text-[#07142B] dark:text-white whitespace-nowrap"
            >
              Explore Marketplace
            </button>
          </div>
        </div>
      ) : (
        <div className="grid min-w-0 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {wealth.ownedAssets.map((asset) => {
            const isFeatured = wealth.featuredAssetInstanceId === asset.instanceId;
            const diff = asset.currentValueUsd - asset.purchasePriceUsd;
            return (
              <div
                key={asset.instanceId}
                className="ios-glass ios-glass-prism-rim flex min-w-0 flex-col justify-between overflow-hidden rounded-[28px] p-3.5"
              >
                <div className="min-w-0">
                  {asset.kind === 'vehicle' ? (
                    <VehicleIllustration
                      brand={asset.brand}
                      model={asset.name}
                      year={Number(asset.name.slice(0, 4)) || 2024}
                      category={asset.category as never}
                      accentColor={asset.accentColor}
                      compact
                    />
                  ) : (
                    <LuxuryAssetArt
                      brand={asset.brand}
                      name={asset.name}
                      category={asset.category as never}
                      accentColor={asset.accentColor}
                      compact
                    />
                  )}
                  <div className="mt-3">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#0B234A]/65 dark:text-sky-200/75">
                      <span>{asset.category}</span>
                      {isFeatured && (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300">
                          <Star className="h-3 w-3 fill-current" /> Featured
                        </span>
                      )}
                    </div>
                    <h4 className="font-brand mt-0.5 truncate text-base font-bold text-[#07142B] dark:text-white">
                      {asset.name}
                    </h4>
                    <p className="mt-0.5 truncate text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                      {asset.specsSummary}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-end justify-between gap-2 border-t border-white/40 pt-3 dark:border-sky-300/15">
                  <div className="min-w-0 flex-1">
                    <WealthAmount
                      amountUsd={asset.currentValueUsd}
                      mode={mode}
                      usdToLkr={usdToLkr}
                      primaryClassName="font-brand text-base font-bold text-[#07142B] dark:text-white"
                      secondaryClassName="text-[11px] text-[#0B234A]/65 dark:text-sky-200/65"
                    />
                    <div
                      className={`truncate tabular-nums text-[10px] font-semibold ${
                        diff >= 0
                          ? 'text-emerald-600 dark:text-emerald-300'
                          : 'text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {formatUsdFull(diff, true)} vs purchase
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setSelectedAsset(asset);
                    }}
                    className="tactile-press inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-[0_6px_14px_rgba(37,99,235,0.28)] dark:bg-blue-500 whitespace-nowrap"
                  >
                    Manage <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Asset Detail & Sell CrystalSheet */}
      <CrystalSheet
        open={Boolean(selectedAsset)}
        onClose={() => {
          setSelectedAsset(null);
          setConfirmSellId(null);
        }}
        zIndexClass="z-[130]"
        maxWidthClass="max-w-md"
      >
        {selectedAsset && (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600 dark:text-cyan-300">
                  Acquired {selectedAsset.purchaseDateISO} · {selectedAsset.category}
                </p>
                <h4 className="font-brand mt-0.5 text-lg font-bold text-[#07142B] dark:text-white">
                  {selectedAsset.name}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedAsset(null);
                  setConfirmSellId(null);
                }}
                aria-label="Close asset manager"
                className="ios-glass-control tactile-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#07142B] dark:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="ios-glass-tile mt-4 space-y-2 rounded-[22px] p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-[#0B234A]/65 dark:text-sky-200/70">Appraised Value</span>
                <span className="tabular-nums font-bold text-[#07142B] dark:text-white">
                  {formatUsdFull(selectedAsset.currentValueUsd)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#0B234A]/65 dark:text-sky-200/70">Purchase Price</span>
                <span className="tabular-nums text-[#0B234A] dark:text-sky-100">
                  {formatUsdFull(selectedAsset.purchasePriceUsd)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#0B234A]/65 dark:text-sky-200/70">Brokerage Fee on Sale</span>
                <span className="tabular-nums text-[#0B234A] dark:text-sky-100">
                  {Math.round(selectedAsset.resaleFeeRate * 100)}%
                </span>
              </div>
              <div className="flex justify-between border-t border-white/35 pt-2 dark:border-sky-300/15">
                <span className="font-semibold text-[#07142B] dark:text-white">
                  Net Sale Proceeds
                </span>
                <span className="tabular-nums font-extrabold text-emerald-600 dark:text-emerald-300">
                  {formatUsdFull(
                    Math.max(
                      100,
                      Math.round(selectedAsset.currentValueUsd * (1 - selectedAsset.resaleFeeRate)),
                    ),
                  )}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  onSetFeaturedAsset(selectedAsset.instanceId);
                  setSelectedAsset(null);
                }}
                className="ios-glass-tile tactile-press rounded-full px-4 py-2 text-xs font-semibold text-[#07142B] dark:text-white whitespace-nowrap"
              >
                {wealth.featuredAssetInstanceId === selectedAsset.instanceId
                  ? 'Currently Featured'
                  : 'Set as Featured'}
              </button>

              {confirmSellId === selectedAsset.instanceId ? (
                <button
                  type="button"
                  onClick={() => {
                    haptics.success();
                    onSellAsset(selectedAsset.instanceId);
                    setConfirmSellId(null);
                    setSelectedAsset(null);
                  }}
                  className="tactile-press inline-flex items-center gap-1 rounded-full bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-rose-500 whitespace-nowrap"
                >
                  <DollarSign className="h-3.5 w-3.5" /> Confirm Liquidation
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setConfirmSellId(selectedAsset.instanceId);
                  }}
                  className="rounded-full border border-rose-500/45 bg-rose-500/12 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-300 whitespace-nowrap"
                >
                  Sell Asset
                </button>
              )}
            </div>
          </div>
        )}
      </CrystalSheet>
    </div>
  );
}
