import {
  Briefcase,
  Car,
  Crown,
  Gem,
  Landmark,
  LayoutDashboard,
  RefreshCw,
  Shield,
  Sliders,
  Wallet,
  X,
} from 'lucide-react';
import { ComponentType, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AbilityId,
  AppearanceStudioConfig,
  CrestFrameId,
  CurrencyDisplayMode,
  ExchangeRateState,
  LuxuryMarketplaceItem,
  ProgressionState,
  RingSkinId,
  VaultArtifactId,
  VehicleCatalogItem,
  WealthSectionId,
  WealthState,
} from '../../types';
import {
  formatFxTimestamp,
  isExchangeRateStale,
} from '../../utils/exchangeRate';
import { haptics } from '../../utils/haptics';
import { computeNetWorthUsd, getWealthTierForNetWorth } from '../../utils/wealthEngine';
import { LiquidSegmentedControl, useBodyScrollLock } from '../FluidControls';
import { LeagueCrest } from '../LeagueCrest';
import { WealthAchievementsSection } from './WealthAchievementsSection';
import { WealthBankingSection } from './WealthBankingSection';
import { WealthCareerSection } from './WealthCareerSection';
import { WealthAmount } from './WealthCharts';
import { WealthCosmeticsAbilitiesSection } from './WealthCosmeticsAbilitiesSection';
import { WealthDealershipSection } from './WealthDealershipSection';
import { WealthMarketplaceSection } from './WealthMarketplaceSection';
import { WealthOverviewSection } from './WealthOverviewSection';
import { WealthPortfolioSection } from './WealthPortfolioSection';

interface WealthCentreOverlayProps {
  open: boolean;
  onClose: () => void;
  wealth: WealthState;
  fxRate: ExchangeRateState;
  onRefreshFx: () => void;
  fxRefreshing: boolean;
  onChangeCurrencyMode: (mode: CurrencyDisplayMode) => void;
  progression: ProgressionState;
  studio: AppearanceStudioConfig;
  streakDays: number;
  onPurchaseVehicle: (vehicle: VehicleCatalogItem) => void;
  onPurchaseLuxury: (item: LuxuryMarketplaceItem) => void;
  onSellAsset: (instanceId: string) => void;
  onSetFeaturedAsset: (instanceId: string) => void;
  onToggleWishlist: (catalogId: string) => void;
  onTransferToReserve: (amountUsd: number) => void;
  onUnlockAbility: (abilityId: AbilityId) => void;
  onBuyCharge: (abilityId: 'streak_shield' | 'focus_rush') => void;
  onActivateOvertime: (mins: 60 | 90) => void;
  onBuyGear: (gearId: 'pardon_scroll' | 'scholar_hourglass') => void;
  onUseHourglass: () => void;
  onBuyArtifact: (artifactId: VaultArtifactId) => void;
  onEquipArtifact: (artifactId: VaultArtifactId | null) => void;
  onBuyRingSkin: (ringSkinId: RingSkinId) => void;
  onEquipRingSkin: (ringSkinId: RingSkinId) => void;
  onBuyCrestFrame: (frameId: CrestFrameId) => void;
  onEquipCrestFrame: (frameId: CrestFrameId) => void;
  onOpenAppearance: () => void;
  initialSection?: WealthSectionId;
}

const SECTIONS: Array<{
  id: WealthSectionId;
  label: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'career', label: 'Career', icon: Briefcase },
  { id: 'banking', label: 'Banking', icon: Landmark },
  { id: 'dealership', label: 'Dealership', icon: Car },
  { id: 'marketplace', label: 'Marketplace', icon: Gem },
  { id: 'portfolio', label: 'Portfolio', icon: Wallet },
  { id: 'achievements', label: 'Tiers & Vault', icon: Crown },
  { id: 'upgrades', label: 'Upgrades', icon: Sliders },
];

const CURRENCY_OPTIONS: Array<{ id: CurrencyDisplayMode; label: string }> = [
  { id: 'usd', label: 'USD' },
  { id: 'lkr', label: 'LKR' },
  { id: 'dual', label: 'DUAL' },
];

export function WealthCentreOverlay({
  open,
  onClose,
  wealth,
  fxRate,
  onRefreshFx,
  fxRefreshing,
  onChangeCurrencyMode,
  progression,
  studio,
  streakDays,
  onPurchaseVehicle,
  onPurchaseLuxury,
  onSellAsset,
  onSetFeaturedAsset,
  onToggleWishlist,
  onTransferToReserve,
  onUnlockAbility,
  onBuyCharge,
  onActivateOvertime,
  onBuyGear,
  onUseHourglass,
  onBuyArtifact,
  onEquipArtifact,
  onBuyRingSkin,
  onEquipRingSkin,
  onBuyCrestFrame,
  onEquipCrestFrame,
  onOpenAppearance,
  initialSection = 'overview',
}: WealthCentreOverlayProps) {
  const [section, setSection] = useState<WealthSectionId>(initialSection);

  useEffect(() => {
    if (open) setSection(initialSection);
  }, [open, initialSection]);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const netWorthUsd = computeNetWorthUsd(wealth);
  const currentTier = getWealthTierForNetWorth(netWorthUsd);
  const fxStale = isExchangeRateStale(fxRate);
  const overtimeActive = (progression.focusRushUntilMs ?? 0) > Date.now();

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex flex-col overflow-hidden bg-[#EAF2FF] text-[#07142B] transition-colors duration-200 dark:bg-[#03091B] dark:text-white animate-overlay-enter"
      role="dialog"
      aria-modal="true"
      aria-label="Wealth Centre"
    >
      {/* Matching App Arctic Sapphire Liquid Glass Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden [transform:translateZ(0)]"
      >
        <div className="arctic-grid-bg absolute inset-0 opacity-90" />
        <div
          className="absolute inset-0 opacity-90 dark:opacity-85"
          style={{
            background:
              'radial-gradient(ellipse 80% 56% at 50% 30%, rgba(14,165,233,0.22) 0%, rgba(16,185,129,0.14) 48%, rgba(245,158,11,0) 78%)',
          }}
        />
        <div
          className="absolute -left-24 -top-24 h-[460px] w-[460px] rounded-full opacity-90"
          style={{
            background:
              'radial-gradient(circle, rgba(16,185,129,0.22) 0%, rgba(34,211,238,0.18) 46%, rgba(37,99,235,0) 74%)',
          }}
        />
        <div
          className="absolute right-[-80px] top-[18%] h-[420px] w-[420px] rounded-full opacity-85"
          style={{
            background:
              'radial-gradient(circle, rgba(2,132,199,0.24) 0%, rgba(245,158,11,0.14) 46%, rgba(16,185,129,0) 74%)',
          }}
        />
      </div>

      {/* Top Arctic Sapphire Navigation Bar */}
      <header className="ios-glass-topbar ios-glass-prism-rim relative z-10 shrink-0 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-2.5 md:flex-row md:items-center md:justify-between md:gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <LeagueCrest
                league={progression.currentLeague}
                frame={studio.crestFrame}
                size="sm"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1
                    className="font-brand bg-clip-text text-base font-bold tracking-tight text-transparent sm:text-lg"
                    style={{
                      backgroundImage:
                        'linear-gradient(90deg, #10B981 0%, #22D3EE 52%, #F59E0B 100%)',
                    }}
                  >
                    Wealth Centre
                  </h1>
                  <span className="hidden truncate text-xs font-semibold text-[#0B234A]/70 dark:text-sky-200/75 sm:inline">
                    · {currentTier.name}
                  </span>
                </div>
                <div className="hidden items-center gap-1.5 text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75 md:flex">
                  <span className="tabular-nums">
                    {fxRate.usdToLkr !== null
                      ? `1 USD = Rs. ${fxRate.usdToLkr.toFixed(2)}`
                      : 'LKR rate offline'}
                  </span>
                  <span>·</span>
                  <span className={fxStale ? 'font-semibold text-amber-600 dark:text-amber-300' : ''}>
                    {fxRate.status === 'live'
                      ? 'Live FX'
                      : fxRate.status === 'cached'
                        ? fxStale
                          ? 'Cached (>24h)'
                          : 'Cached FX'
                        : 'Offline'}
                    {fxRate.fetchedAtMs ? ` · ${formatFxTimestamp(fxRate.fetchedAtMs)}` : ''}
                  </span>
                </div>
              </div>
            </div>

            {/* Mobile right quick actions (Refresh + Close) */}
            <div className="flex items-center gap-2 md:hidden">
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onRefreshFx();
                }}
                disabled={fxRefreshing}
                title="Refresh USD/LKR Exchange Rate"
                aria-label="Refresh USD/LKR Exchange Rate"
                className="ios-glass tactile-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#07142B] disabled:opacity-50 dark:text-sky-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${fxRefreshing ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  onClose();
                }}
                aria-label="Close Wealth Centre"
                className="ios-glass tactile-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#07142B] dark:text-white whitespace-nowrap"
              >
                <X className="h-4 w-4" />
                <span className="hidden sm:inline">Back</span>
              </button>
            </div>
          </div>

          {/* Mobile FX status + Currency Mode row / Desktop right controls */}
          <div className="flex items-center justify-between gap-3 md:justify-end">
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75 md:hidden">
              <span className="tabular-nums">
                {fxRate.usdToLkr !== null
                  ? `1 USD = Rs. ${fxRate.usdToLkr.toFixed(2)}`
                  : 'LKR offline'}
              </span>
              <span>·</span>
              <span className={fxStale ? 'font-semibold text-amber-600 dark:text-amber-300' : ''}>
                {fxRate.status === 'live'
                  ? 'Live FX'
                  : fxRate.status === 'cached'
                    ? fxStale
                      ? 'Stale'
                      : 'Cached'
                    : 'Offline'}
              </span>
            </div>

            <LiquidSegmentedControl
              options={CURRENCY_OPTIONS}
              value={wealth.currencyMode}
              onChange={onChangeCurrencyMode}
              size="sm"
              className="w-[196px] shrink-0 sm:w-[222px]"
            />

            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onRefreshFx();
              }}
              disabled={fxRefreshing}
              title="Refresh USD/LKR Exchange Rate"
              aria-label="Refresh USD/LKR Exchange Rate"
              className="ios-glass tactile-press hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#07142B] disabled:opacity-50 dark:text-sky-50 md:inline-flex"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${fxRefreshing ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                haptics.tick();
                onClose();
              }}
              className="ios-glass tactile-press hidden h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-[#07142B] dark:text-white md:inline-flex whitespace-nowrap"
            >
              <X className="h-4 w-4" />
              <span>Back to Study</span>
            </button>
          </div>
        </div>

        {/* Mobile Section Pills */}
        <div className="mx-auto mt-3 flex w-full min-w-0 max-w-6xl gap-2 overflow-x-auto pb-0.5 lg:hidden">
          {SECTIONS.map(({ id, label, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  haptics.tick();
                  setSection(id);
                }}
                className={`tactile-press inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white shadow-[0_6px_16px_rgba(37,99,235,0.28)] dark:bg-blue-500'
                    : 'ios-glass-tile text-[#0B234A]/85 dark:text-sky-100/90'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content Shell */}
      <div className="relative z-10 mx-auto flex min-h-0 min-w-0 w-full max-w-6xl flex-1 gap-5 overflow-hidden px-4 py-5 sm:px-6">
        {/* Desktop Navigation Rail */}
        <aside className="ios-glass ios-glass-prism-rim hidden w-60 shrink-0 flex-col justify-between rounded-[30px] p-3 lg:flex">
          <div className="space-y-1">
            {SECTIONS.map(({ id, label, icon: Icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setSection(id);
                  }}
                  className={`tactile-press flex w-full items-center gap-2.5 rounded-full px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                    active
                      ? 'bg-blue-600 text-white shadow-[0_8px_20px_rgba(37,99,235,0.30)] dark:bg-blue-500'
                      : 'text-[#0B234A]/80 hover:bg-white/40 dark:text-sky-100/85 dark:hover:bg-white/8'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="ios-glass-tile space-y-1.5 rounded-[22px] p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
              <Shield className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Private Net Worth</span>
            </div>
            <WealthAmount
              amountUsd={netWorthUsd}
              mode={wealth.currencyMode}
              usdToLkr={fxRate.usdToLkr}
              compact
              primaryClassName="font-brand text-xl font-bold text-[#07142B] dark:text-white"
              secondaryClassName="text-xs text-[#0B234A]/70 dark:text-sky-200/75"
            />
            <div className="text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
              {wealth.ownedAssets.length} owned assets · {currentTier.name}
            </div>
          </div>
        </aside>

        {/* Scrollable Active Section Canvas */}
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden pb-8">
          <div key={section} className="animate-panel-switch min-w-0 w-full">
            {section === 'overview' && (
              <WealthOverviewSection
                wealth={wealth}
                mode={wealth.currencyMode}
                usdToLkr={fxRate.usdToLkr}
                streakDays={streakDays}
                overtimeActive={overtimeActive}
                onNavigateSection={setSection}
              />
            )}
            {section === 'career' && (
              <WealthCareerSection
                wealth={wealth}
                mode={wealth.currencyMode}
                usdToLkr={fxRate.usdToLkr}
                streakDays={streakDays}
              />
            )}
            {section === 'banking' && (
              <WealthBankingSection
                wealth={wealth}
                mode={wealth.currencyMode}
                usdToLkr={fxRate.usdToLkr}
              />
            )}
            {section === 'dealership' && (
              <WealthDealershipSection
                wealth={wealth}
                mode={wealth.currencyMode}
                usdToLkr={fxRate.usdToLkr}
                onPurchaseVehicle={onPurchaseVehicle}
                onToggleWishlist={onToggleWishlist}
              />
            )}
            {section === 'marketplace' && (
              <WealthMarketplaceSection
                wealth={wealth}
                mode={wealth.currencyMode}
                usdToLkr={fxRate.usdToLkr}
                onPurchaseLuxury={onPurchaseLuxury}
                onToggleWishlist={onToggleWishlist}
              />
            )}
            {section === 'portfolio' && (
              <WealthPortfolioSection
                wealth={wealth}
                mode={wealth.currencyMode}
                usdToLkr={fxRate.usdToLkr}
                onSellAsset={onSellAsset}
                onSetFeaturedAsset={onSetFeaturedAsset}
                onNavigateSection={setSection}
              />
            )}
            {section === 'achievements' && (
              <WealthAchievementsSection
                wealth={wealth}
                mode={wealth.currencyMode}
                usdToLkr={fxRate.usdToLkr}
                onTransferToReserve={onTransferToReserve}
              />
            )}
            {section === 'upgrades' && (
              <WealthCosmeticsAbilitiesSection
                wealth={wealth}
                progression={progression}
                studio={studio}
                mode={wealth.currencyMode}
                usdToLkr={fxRate.usdToLkr}
                onUnlockAbility={onUnlockAbility}
                onBuyCharge={onBuyCharge}
                onActivateOvertime={onActivateOvertime}
                onBuyGear={onBuyGear}
                onUseHourglass={onUseHourglass}
                onBuyArtifact={onBuyArtifact}
                onEquipArtifact={onEquipArtifact}
                onBuyRingSkin={onBuyRingSkin}
                onEquipRingSkin={onEquipRingSkin}
                onBuyCrestFrame={onBuyCrestFrame}
                onEquipCrestFrame={onEquipCrestFrame}
                onOpenAppearance={() => {
                  onClose();
                  onOpenAppearance();
                }}
              />
            )}
          </div>
        </main>
      </div>
    </div>,
    document.body,
  );
}
