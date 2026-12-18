import { Check, Heart, Search, ShoppingBag, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DEALERSHIP_VEHICLES } from '../../data/dealershipCatalog';
import {
  CurrencyDisplayMode,
  VehicleCatalogItem,
  VehicleCategory,
  WealthState,
} from '../../types';
import { formatUsdCompact, formatUsdFull } from '../../utils/exchangeRate';
import { haptics } from '../../utils/haptics';
import { CrystalSheet } from '../FluidControls';
import { VehicleIllustration } from './VehicleIllustration';
import { WealthAmount } from './WealthCharts';

interface WealthDealershipSectionProps {
  wealth: WealthState;
  mode: CurrencyDisplayMode;
  usdToLkr: number | null;
  onPurchaseVehicle: (vehicle: VehicleCatalogItem) => void;
  onToggleWishlist: (catalogId: string) => void;
}

const VEHICLE_CATEGORIES: Array<'All' | VehicleCategory> = [
  'All',
  'Economy',
  'Hot Hatch',
  'JDM',
  'Sports',
  'Executive',
  'Luxury Sedan',
  'Luxury SUV',
  'Supercar',
  'Hypercar',
  'Ultra-Luxury',
  'Electric Performance',
  'Classic',
];

type SortOption = 'price_asc' | 'price_desc' | 'hp_desc' | 'zero_sixty' | 'year_desc';

export function WealthDealershipSection({
  wealth,
  mode,
  usdToLkr,
  onPurchaseVehicle,
  onToggleWishlist,
}: WealthDealershipSectionProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | VehicleCategory>('All');
  const [brand, setBrand] = useState<string>('All');
  const [condition, setCondition] = useState<'all' | 'new' | 'used'>('all');
  const [affordableOnly, setAffordableOnly] = useState(false);
  const [wishlistOnly, setWishlistOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('price_asc');
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleCatalogItem | null>(null);

  const ownedCatalogIds = useMemo(
    () => new Set(wealth.ownedAssets.map((a) => a.catalogId)),
    [wealth.ownedAssets],
  );
  const wishlistSet = useMemo(() => new Set(wealth.wishlistIds), [wealth.wishlistIds]);

  const brands = useMemo(() => {
    const uniq = Array.from(new Set(DEALERSHIP_VEHICLES.map((v) => v.brand))).sort();
    return ['All', ...uniq];
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = DEALERSHIP_VEHICLES.filter((v) => {
      if (category !== 'All' && v.category !== category) return false;
      if (brand !== 'All' && v.brand !== brand) return false;
      if (condition !== 'all' && v.condition !== condition) return false;
      if (affordableOnly && wealth.liquidCashUsd < v.priceUsd) return false;
      if (wishlistOnly && !wishlistSet.has(v.id)) return false;
      if (q) {
        const hay = `${v.year} ${v.brand} ${v.model} ${v.category} ${v.country} ${v.engine}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'price_asc':
          return a.priceUsd - b.priceUsd;
        case 'price_desc':
          return b.priceUsd - a.priceUsd;
        case 'hp_desc':
          return b.horsepower - a.horsepower;
        case 'zero_sixty':
          return a.zeroToSixtySec - b.zeroToSixtySec;
        case 'year_desc':
          return b.year - a.year;
      }
    });
  }, [search, category, brand, condition, affordableOnly, wishlistOnly, sortBy, wealth.liquidCashUsd, wishlistSet]);

  return (
    <div className="min-w-0 w-full space-y-4">
      {/* Showroom Filter Header */}
      <div className="ios-glass ios-glass-prism-rim min-w-0 space-y-3 rounded-[30px] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-brand text-lg font-bold text-[#07142B] dark:text-white">
              International Automotive Dealership
            </h2>
            <p className="text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
              {DEALERSHIP_VEHICLES.length} real marques across 12 categories · Available cash{' '}
              <strong className="text-emerald-700 dark:text-emerald-300">
                <WealthAmount amountUsd={wealth.liquidCashUsd} mode={mode} usdToLkr={usdToLkr} inline />
              </strong>
            </p>
          </div>
          <span className="tabular-nums text-xs font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
            Showing {filtered.length} vehicles
          </span>
        </div>

        {/* Category Strip */}
        <div className="flex w-full min-w-0 gap-1.5 overflow-x-auto pb-1">
          {VEHICLE_CATEGORIES.map((cat) => (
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

        {/* Controls Grid */}
        <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative min-w-0 lg:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0B234A]/50 dark:text-sky-200/55" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search GT-R, Porsche, Ferrari, Type R..."
              className="ios-glass-control w-full min-w-0 rounded-full py-2 pl-9 pr-4 text-xs font-medium text-[#07142B] placeholder:text-[#0B234A]/45 focus:outline-none dark:text-white dark:placeholder:text-sky-200/45"
            />
          </div>

          <select
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            className="ios-glass-control w-full min-w-0 rounded-full px-3.5 py-2 text-xs font-semibold text-[#07142B] outline-none dark:text-white [&>option]:bg-white [&>option]:text-[#07142B] dark:[&>option]:bg-[#07142B] dark:[&>option]:text-white"
          >
            {brands.map((b) => (
              <option key={b} value={b}>
                Brand: {b}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="ios-glass-control w-full min-w-0 rounded-full px-3.5 py-2 text-xs font-semibold text-[#07142B] outline-none dark:text-white [&>option]:bg-white [&>option]:text-[#07142B] dark:[&>option]:bg-[#07142B] dark:[&>option]:text-white"
          >
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="hp_desc">Power: Highest HP</option>
            <option value="zero_sixty">Fastest 0–60 mph</option>
            <option value="year_desc">Newest Year</option>
          </select>

          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:flex-nowrap">
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                setAffordableOnly((v) => !v);
              }}
              className={`tactile-press flex-1 rounded-full px-2.5 py-2 text-xs font-semibold transition whitespace-nowrap ${
                affordableOnly
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'ios-glass-tile text-[#0B234A]/85 dark:text-sky-100/90'
              }`}
            >
              Affordable
            </button>
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                setWishlistOnly((v) => !v);
              }}
              className={`tactile-press rounded-full px-3 py-2 text-xs font-semibold transition whitespace-nowrap ${
                wishlistOnly
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'ios-glass-tile text-[#0B234A]/85 dark:text-sky-100/90'
              }`}
              title="Saved Wishlist"
            >
              Saved
            </button>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as 'all' | 'new' | 'used')}
              className="ios-glass-control rounded-full px-2.5 py-2 text-xs font-semibold text-[#07142B] outline-none dark:text-white [&>option]:bg-white [&>option]:text-[#07142B] dark:[&>option]:bg-[#07142B] dark:[&>option]:text-white"
              aria-label="Vehicle condition filter"
            >
              <option value="all">All</option>
              <option value="new">New</option>
              <option value="used">Used</option>
            </select>
          </div>
        </div>
      </div>

      {/* Product Grid */}
      {filtered.length === 0 ? (
        <div className="ios-glass-gap rounded-[28px] p-8 text-center text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
          No vehicles match these filters. Try resetting your price or category filter.
        </div>
      ) : (
        <div className="grid min-w-0 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((vehicle) => {
            const canAfford = wealth.liquidCashUsd >= vehicle.priceUsd;
            const isOwned = ownedCatalogIds.has(vehicle.id);
            const isWish = wishlistSet.has(vehicle.id);

            return (
              <div
                key={vehicle.id}
                className="ios-glass ios-glass-prism-rim flex min-w-0 flex-col justify-between overflow-hidden rounded-[28px] p-3.5 transition hover:-translate-y-0.5"
              >
                <div className="min-w-0">
                  <div className="relative">
                    <VehicleIllustration
                      brand={vehicle.brand}
                      model={vehicle.model}
                      year={vehicle.year}
                      category={vehicle.category}
                      accentColor={vehicle.accentColor}
                      horsepower={vehicle.horsepower}
                      compact
                    />
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        onToggleWishlist(vehicle.id);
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
                      <span>{vehicle.category} · {vehicle.country}</span>
                      <span>{vehicle.condition === 'new' ? 'New' : 'Certified'}</span>
                    </div>
                    <h3 className="font-brand mt-0.5 truncate text-base font-bold text-[#07142B] dark:text-white">
                      {vehicle.brand} {vehicle.model}
                    </h3>
                    <p className="mt-1 text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                      {vehicle.horsepower} HP · {vehicle.zeroToSixtySec}s 0–60 · {vehicle.drivetrain}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-end justify-between gap-2 border-t border-white/40 pt-3 dark:border-sky-300/15">
                  <div className="min-w-0 flex-1">
                    <WealthAmount
                      amountUsd={vehicle.priceUsd}
                      mode={mode}
                      usdToLkr={usdToLkr}
                      primaryClassName={`font-brand text-base font-bold ${
                        canAfford ? 'text-[#07142B] dark:text-white' : 'text-[#0B234A]/60 dark:text-sky-200/60'
                      }`}
                      secondaryClassName="text-[11px] text-[#0B234A]/65 dark:text-sky-200/65"
                    />
                    <div className="truncate text-[10px] font-semibold">
                      {isOwned ? (
                        <span className="text-emerald-600 dark:text-emerald-300">Owned in Garage</span>
                      ) : canAfford ? (
                        <span className="text-emerald-600 dark:text-emerald-300">Funds Available</span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-300">
                          Need {formatUsdCompact(vehicle.priceUsd - wealth.liquidCashUsd)} more
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setSelectedVehicle(vehicle);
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
      )}

      {/* Vehicle Detail & Purchase CrystalSheet */}
      <CrystalSheet
        open={Boolean(selectedVehicle)}
        onClose={() => setSelectedVehicle(null)}
        zIndexClass="z-[130]"
        maxWidthClass="max-w-lg"
      >
        {selectedVehicle && (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600 dark:text-cyan-300">
                  {selectedVehicle.year} · {selectedVehicle.category} · {selectedVehicle.country}
                </p>
                <h3 className="font-brand mt-0.5 text-xl font-bold text-[#07142B] dark:text-white">
                  {selectedVehicle.brand} {selectedVehicle.model}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVehicle(null)}
                aria-label="Close vehicle inspection"
                className="ios-glass-control tactile-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#07142B] dark:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <VehicleIllustration
              brand={selectedVehicle.brand}
              model={selectedVehicle.model}
              year={selectedVehicle.year}
              category={selectedVehicle.category}
              accentColor={selectedVehicle.accentColor}
              horsepower={selectedVehicle.horsepower}
              className="mt-3"
            />

            <p className="mt-3 text-sm leading-relaxed text-[#0B234A]/85 dark:text-sky-100/85">
              {selectedVehicle.description}
            </p>

            {/* Spec Table */}
            <div className="ios-glass-tile mt-4 grid grid-cols-2 gap-2.5 rounded-[22px] p-3.5 text-xs">
              <div>
                <span className="text-[#0B234A]/65 dark:text-sky-200/70">Powertrain</span>
                <div className="font-bold text-[#07142B] dark:text-white">{selectedVehicle.engine}</div>
              </div>
              <div>
                <span className="text-[#0B234A]/65 dark:text-sky-200/70">Output</span>
                <div className="tabular-nums font-bold text-[#07142B] dark:text-white">
                  {selectedVehicle.horsepower} HP · {selectedVehicle.drivetrain}
                </div>
              </div>
              <div>
                <span className="text-[#0B234A]/65 dark:text-sky-200/70">0–60 mph</span>
                <div className="tabular-nums font-bold text-[#07142B] dark:text-white">
                  {selectedVehicle.zeroToSixtySec} seconds
                </div>
              </div>
              <div>
                <span className="text-[#0B234A]/65 dark:text-sky-200/70">Top Speed</span>
                <div className="tabular-nums font-bold text-[#07142B] dark:text-white">
                  {selectedVehicle.topSpeedMph} mph
                </div>
              </div>
            </div>

            {/* Pricing & Acquisition */}
            <div className="mt-4 flex flex-col gap-3 border-t border-white/40 pt-4 dark:border-sky-300/15 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[11px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                  Showroom Price
                </div>
                <WealthAmount
                  amountUsd={selectedVehicle.priceUsd}
                  mode={mode}
                  usdToLkr={usdToLkr}
                  primaryClassName="font-brand text-xl font-bold text-[#07142B] dark:text-white"
                  secondaryClassName="text-xs text-[#0B234A]/65 dark:text-sky-200/70"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onToggleWishlist(selectedVehicle.id);
                  }}
                  className="ios-glass-tile tactile-press rounded-full px-4 py-2.5 text-xs font-semibold text-[#07142B] dark:text-white whitespace-nowrap"
                >
                  {wishlistSet.has(selectedVehicle.id) ? 'Saved' : 'Save'}
                </button>
                <button
                  type="button"
                  disabled={wealth.liquidCashUsd < selectedVehicle.priceUsd}
                  onClick={() => {
                    haptics.success();
                    onPurchaseVehicle(selectedVehicle);
                    setSelectedVehicle(null);
                  }}
                  className={`tactile-press inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold whitespace-nowrap transition ${
                    wealth.liquidCashUsd >= selectedVehicle.priceUsd
                      ? 'bg-emerald-600 text-white shadow-[0_8px_18px_rgba(16,185,129,0.3)] hover:bg-emerald-500'
                      : 'ios-glass-tile cursor-not-allowed opacity-50 text-[#0B234A]/70 dark:text-sky-200/60'
                  }`}
                >
                  {ownedCatalogIds.has(selectedVehicle.id) ? (
                    <>
                      <Check className="h-4 w-4" /> Buy Another
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-4 w-4" />{' '}
                      {wealth.liquidCashUsd >= selectedVehicle.priceUsd
                        ? `Purchase (${formatUsdFull(selectedVehicle.priceUsd)})`
                        : 'Insufficient Cash'}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </CrystalSheet>
    </div>
  );
}
