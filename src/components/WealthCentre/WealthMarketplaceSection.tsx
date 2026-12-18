import { Check, Heart, Search, ShoppingBag, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LUXURY_MARKETPLACE_ITEMS } from '../../data/luxuryCatalog';
import {
  CurrencyDisplayMode,
  LuxuryCategory,
  LuxuryMarketplaceItem,
  WealthState,
} from '../../types';
import { formatUsdCompact, formatUsdFull } from '../../utils/exchangeRate';
import { haptics } from '../../utils/haptics';
import { CrystalSheet } from '../FluidControls';
import { LuxuryAssetArt } from './LuxuryAssetArt';
import { WealthAmount } from './WealthCharts';

interface WealthMarketplaceSectionProps {
  wealth: WealthState;
  mode: CurrencyDisplayMode;
  usdToLkr: number | null;
  onPurchaseLuxury: (item: LuxuryMarketplaceItem) => void;
  onToggleWishlist: (catalogId: string) => void;
}

const LUX_CATEGORIES: Array<'All' | LuxuryCategory> = [
  'All',
  'Watches & Jewellery',
  'Real Estate',
  'Technology',
  'Aviation',
  'Marine',
];

export function WealthMarketplaceSection({
  wealth,
  mode,
  usdToLkr,
  onPurchaseLuxury,
  onToggleWishlist,
}: WealthMarketplaceSectionProps) {
  const [category, setCategory] = useState<'All' | LuxuryCategory>('All');
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedItem, setSelectedItem] = useState<LuxuryMarketplaceItem | null>(null);

  const ownedSet = useMemo(
    () => new Set(wealth.ownedAssets.map((a) => a.catalogId)),
    [wealth.ownedAssets],
  );
  const wishlistSet = useMemo(() => new Set(wealth.wishlistIds), [wealth.wishlistIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = LUXURY_MARKETPLACE_ITEMS.filter((it) => {
      if (category !== 'All' && it.category !== category) return false;
      if (q) {
        const hay = `${it.brand} ${it.name} ${it.category} ${it.origin} ${it.subcategory}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => (sortAsc ? a.priceUsd - b.priceUsd : b.priceUsd - a.priceUsd));
  }, [category, search, sortAsc]);

  return (
    <div className="min-w-0 w-full space-y-4">
      <div className="ios-glass ios-glass-prism-rim min-w-0 space-y-3 rounded-[30px] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-brand text-lg font-bold text-[#07142B] dark:text-white">
              Luxury Goods & Lifestyle Marketplace
            </h2>
            <p className="text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
              Timepieces, real estate, studio tech, aviation & yachts · Available cash{' '}
              <strong className="text-emerald-700 dark:text-emerald-300">
                <WealthAmount amountUsd={wealth.liquidCashUsd} mode={mode} usdToLkr={usdToLkr} inline />
              </strong>
            </p>
          </div>
          <span className="tabular-nums text-xs font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
            {filtered.length} listings
          </span>
        </div>

        <div className="flex w-full min-w-0 gap-1.5 overflow-x-auto pb-1">
          {LUX_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                haptics.tick();
                setCategory(cat);
              }}
              className={`tactile-press shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                category === cat
                  ? 'bg-blue-600 text-white shadow-[0_6px_14px_rgba(37,99,235,0.28)] dark:bg-blue-500'
                  : 'ios-glass-tile text-[#0B234A]/85 dark:text-sky-100/90'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0B234A]/50 dark:text-sky-200/55" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Rolex, Patek, MacBook, Penthouse, Gulfstream..."
              className="ios-glass-control w-full min-w-0 rounded-full py-2 pl-9 pr-4 text-xs font-medium text-[#07142B] placeholder:text-[#0B234A]/45 focus:outline-none dark:text-white dark:placeholder:text-sky-200/45"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.tick();
              setSortAsc((v) => !v);
            }}
            className="ios-glass-tile tactile-press shrink-0 rounded-full px-4 py-2 text-xs font-semibold text-[#07142B] dark:text-white whitespace-nowrap"
          >
            Price: {sortAsc ? 'Low → High' : 'High → Low'}
          </button>
        </div>
      </div>

      <div className="grid min-w-0 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((item) => {
          const canAfford = wealth.liquidCashUsd >= item.priceUsd;
          const isOwned = ownedSet.has(item.id);
          const isWish = wishlistSet.has(item.id);

          return (
            <div
              key={item.id}
              className="ios-glass ios-glass-prism-rim flex min-w-0 flex-col justify-between overflow-hidden rounded-[28px] p-3.5 transition hover:-translate-y-0.5"
            >
              <div className="min-w-0">
                <div className="relative">
                  <LuxuryAssetArt
                    brand={item.brand}
                    name={item.name}
                    category={item.category}
                    accentColor={item.accentColor}
                    compact
                  />
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onToggleWishlist(item.id);
                    }}
                    aria-label={isWish ? 'Remove from wishlist' : 'Save to wishlist'}
                    className="absolute right-2.5 top-8 rounded-full bg-[#04102B]/70 p-1.5 text-white backdrop-blur-md transition hover:bg-[#04102B]"
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${isWish ? 'fill-rose-500 text-rose-500' : 'text-sky-100'}`}
                    />
                  </button>
                </div>

                <div className="mt-3 px-0.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#0B234A]/65 dark:text-sky-200/75">
                    <span className="truncate">{item.subcategory}</span>
                    <span className="shrink-0">{item.origin}</span>
                  </div>
                  <h3 className="font-brand mt-0.5 truncate text-base font-bold text-[#07142B] dark:text-white">
                    {item.brand} {item.name}
                  </h3>
                  <p className="mt-1 truncate text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    {item.specs.slice(0, 2).map((s) => `${s.label}: ${s.value}`).join(' · ')}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-end justify-between gap-2 border-t border-white/40 pt-3 dark:border-sky-300/15">
                <div className="min-w-0 flex-1">
                  <WealthAmount
                    amountUsd={item.priceUsd}
                    mode={mode}
                    usdToLkr={usdToLkr}
                    primaryClassName={`font-brand text-base font-bold ${
                      canAfford ? 'text-[#07142B] dark:text-white' : 'text-[#0B234A]/60 dark:text-sky-200/60'
                    }`}
                    secondaryClassName="text-[11px] text-[#0B234A]/65 dark:text-sky-200/65"
                  />
                  <div className="truncate text-[10px] font-semibold">
                    {isOwned ? (
                      <span className="text-emerald-600 dark:text-emerald-300">Owned in Vault</span>
                    ) : canAfford ? (
                      <span className="text-emerald-600 dark:text-emerald-300">Funds Available</span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-300">
                        Need {formatUsdCompact(item.priceUsd - wealth.liquidCashUsd)} more
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setSelectedItem(item);
                  }}
                  className="tactile-press shrink-0 rounded-full bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-[0_6px_14px_rgba(37,99,235,0.28)] dark:bg-blue-500 whitespace-nowrap"
                >
                  Inspect
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Item Detail CrystalSheet */}
      <CrystalSheet
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        zIndexClass="z-[130]"
        maxWidthClass="max-w-lg"
      >
        {selectedItem && (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-600 dark:text-amber-300">
                  {selectedItem.category} · {selectedItem.origin}
                </p>
                <h3 className="font-brand mt-0.5 text-xl font-bold text-[#07142B] dark:text-white">
                  {selectedItem.brand} {selectedItem.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                aria-label="Close item inspection"
                className="ios-glass-control tactile-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#07142B] dark:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <LuxuryAssetArt
              brand={selectedItem.brand}
              name={selectedItem.name}
              category={selectedItem.category}
              accentColor={selectedItem.accentColor}
              className="mt-3"
            />

            <p className="mt-3 text-sm leading-relaxed text-[#0B234A]/85 dark:text-sky-100/85">
              {selectedItem.description}
            </p>

            <div className="ios-glass-tile mt-4 space-y-2 rounded-[22px] p-3.5 text-xs">
              {selectedItem.specs.map((spec) => (
                <div key={spec.label} className="flex justify-between gap-2">
                  <span className="text-[#0B234A]/65 dark:text-sky-200/70">{spec.label}</span>
                  <span className="font-bold text-[#07142B] dark:text-white">{spec.value}</span>
                </div>
              ))}
              <div className="flex justify-between gap-2 border-t border-white/35 pt-2 dark:border-sky-300/15">
                <span className="text-[#0B234A]/65 dark:text-sky-200/70">Valuation Profile</span>
                <span className="font-semibold capitalize text-[#0B234A] dark:text-sky-100">
                  {selectedItem.appreciationBias}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-3 border-t border-white/40 pt-4 dark:border-sky-300/15 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[11px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                  Acquisition Price
                </div>
                <WealthAmount
                  amountUsd={selectedItem.priceUsd}
                  mode={mode}
                  usdToLkr={usdToLkr}
                  primaryClassName="font-brand text-xl font-bold text-[#07142B] dark:text-white"
                  secondaryClassName="text-xs text-[#0B234A]/65 dark:text-sky-200/70"
                />
              </div>

              <button
                type="button"
                disabled={wealth.liquidCashUsd < selectedItem.priceUsd}
                onClick={() => {
                  haptics.success();
                  onPurchaseLuxury(selectedItem);
                  setSelectedItem(null);
                }}
                className={`tactile-press inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold whitespace-nowrap transition ${
                  wealth.liquidCashUsd >= selectedItem.priceUsd
                    ? 'bg-emerald-600 text-white shadow-[0_8px_18px_rgba(16,185,129,0.3)] hover:bg-emerald-500'
                    : 'ios-glass-tile cursor-not-allowed opacity-50 text-[#0B234A]/70 dark:text-sky-200/60'
                }`}
              >
                {ownedSet.has(selectedItem.id) ? (
                  <>
                    <Check className="h-4 w-4" /> Acquire Another
                  </>
                ) : (
                  <>
                    <ShoppingBag className="h-4 w-4" />{' '}
                    {wealth.liquidCashUsd >= selectedItem.priceUsd
                      ? `Acquire (${formatUsdFull(selectedItem.priceUsd)})`
                      : 'Insufficient Cash'}
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </CrystalSheet>
    </div>
  );
}
