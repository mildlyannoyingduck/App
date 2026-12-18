import { ArrowDownLeft, ArrowUpRight, Landmark, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CurrencyDisplayMode, WealthState, WealthTransaction, WealthTransactionCategory } from '../../types';
import { formatCurrencyByMode, formatUsdFull } from '../../utils/exchangeRate';
import { haptics } from '../../utils/haptics';
import { CrystalSheet, LiquidSegmentedControl } from '../FluidControls';
import { WealthAmount } from './WealthCharts';

interface WealthBankingSectionProps {
  wealth: WealthState;
  mode: CurrencyDisplayMode;
  usdToLkr: number | null;
}

const CATEGORY_LABELS: Record<WealthTransactionCategory | 'all', string> = {
  all: 'All Categories',
  study_earning: 'Study Work',
  academic_bonus: 'Grades & Milestones',
  salary_payroll: 'Payroll',
  dividend_yield: 'Dividends',
  sovereign_reserve: 'Sovereign Reserve',
  asset_purchase: 'Purchases',
  asset_sale: 'Asset Sales',
  ability_purchase: 'Capabilities & Gear',
  cosmetic_purchase: 'Studio Cosmetics',
  fine_penalty: 'Penalties',
  migration_conversion: 'V8 Migration',
};

const FLOW_OPTIONS: Array<{ id: 'all' | 'credit' | 'debit'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'credit', label: 'Credit' },
  { id: 'debit', label: 'Debit' },
];

export function WealthBankingSection({ wealth, mode, usdToLkr }: WealthBankingSectionProps) {
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<WealthTransactionCategory | 'all'>('all');
  const [flowFilter, setFlowFilter] = useState<'all' | 'credit' | 'debit'>('all');
  const [selectedTx, setSelectedTx] = useState<WealthTransaction | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return wealth.transactions.filter((tx) => {
      if (catFilter !== 'all' && tx.category !== catFilter) return false;
      if (flowFilter === 'credit' && tx.amountUsd < 0) return false;
      if (flowFilter === 'debit' && tx.amountUsd >= 0) return false;
      if (q) {
        const hay = `${tx.title} ${tx.subtitle ?? ''} ${tx.dateISO}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [wealth.transactions, query, catFilter, flowFilter]);

  return (
    <div className="space-y-4">
      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="ios-glass ios-glass-prism-rim rounded-[24px] p-3.5 sm:p-4">
          <div className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
            Liquid Checking
          </div>
          <WealthAmount
            amountUsd={wealth.liquidCashUsd}
            mode={mode}
            usdToLkr={usdToLkr}
            primaryClassName="font-brand mt-1 text-base font-bold text-emerald-700 dark:text-emerald-300"
            secondaryClassName="text-[10px] text-[#0B234A]/65 dark:text-sky-200/65"
          />
        </div>
        <div className="ios-glass ios-glass-prism-rim rounded-[24px] p-3.5 sm:p-4">
          <div className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
            Lifetime Earned
          </div>
          <WealthAmount
            amountUsd={wealth.lifetimeEarningsUsd}
            mode={mode}
            usdToLkr={usdToLkr}
            primaryClassName="font-brand mt-1 text-base font-bold text-[#07142B] dark:text-white"
            secondaryClassName="text-[10px] text-[#0B234A]/65 dark:text-sky-200/65"
          />
        </div>
        <div className="ios-glass ios-glass-prism-rim rounded-[24px] p-3.5 sm:p-4">
          <div className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
            Acquisitions & Gear
          </div>
          <WealthAmount
            amountUsd={wealth.lifetimeSpentUsd}
            mode={mode}
            usdToLkr={usdToLkr}
            primaryClassName="font-brand mt-1 text-base font-bold text-blue-700 dark:text-cyan-300"
            secondaryClassName="text-[10px] text-[#0B234A]/65 dark:text-sky-200/65"
          />
        </div>
        <div className="ios-glass ios-glass-prism-rim rounded-[24px] p-3.5 sm:p-4">
          <div className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
            Missed Penalties
          </div>
          <WealthAmount
            amountUsd={wealth.lifetimeFinesUsd}
            mode={mode}
            usdToLkr={usdToLkr}
            primaryClassName="font-brand mt-1 text-base font-bold text-rose-600 dark:text-rose-300"
            secondaryClassName="text-[10px] text-[#0B234A]/65 dark:text-sky-200/65"
          />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="ios-glass ios-glass-prism-rim flex flex-col gap-3 rounded-[26px] p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0B234A]/50 dark:text-sky-200/55" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search statement descriptions or dates..."
            className="ios-glass-control w-full rounded-full py-2 pl-9 pr-4 text-xs font-medium text-[#07142B] placeholder:text-[#0B234A]/45 focus:outline-none dark:text-white dark:placeholder:text-sky-200/45"
          />
        </div>

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as WealthTransactionCategory | 'all')}
          className="ios-glass-control rounded-full px-3.5 py-2 text-xs font-semibold text-[#07142B] outline-none dark:text-white [&>option]:bg-white [&>option]:text-[#07142B] dark:[&>option]:bg-[#07142B] dark:[&>option]:text-white"
        >
          {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>

        <LiquidSegmentedControl
          options={FLOW_OPTIONS}
          value={flowFilter}
          onChange={setFlowFilter}
          size="sm"
          className="sm:w-[228px]"
        />
      </div>

      {/* Ledger Table / Rows */}
      <div className="ios-glass ios-glass-prism-rim overflow-hidden rounded-[30px]">
        <div className="flex items-center justify-between border-b border-white/40 px-4 py-3 text-xs dark:border-sky-300/15">
          <span className="font-brand flex items-center gap-1.5 font-bold text-[#07142B] dark:text-white">
            <Landmark className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
            Private Account Ledger
          </span>
          <span className="tabular-nums font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
            {filtered.length} records
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
            No transactions match the current filters.
          </div>
        ) : (
          <div className="divide-y divide-blue-900/10 dark:divide-sky-300/10">
            {filtered.map((tx) => {
              const isCredit = tx.amountUsd >= 0;
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setSelectedTx(tx);
                  }}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-white/35 dark:hover:bg-white/6"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`ios-glass-tile flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        isCredit
                          ? 'text-emerald-600 dark:text-emerald-300'
                          : 'text-rose-600 dark:text-rose-300'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#07142B] dark:text-white">
                        {tx.title}
                      </div>
                      <div className="truncate text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                        {tx.dateISO} · {CATEGORY_LABELS[tx.category]}
                        {tx.subtitle ? ` · ${tx.subtitle}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <WealthAmount
                      amountUsd={tx.amountUsd}
                      mode={mode}
                      usdToLkr={usdToLkr}
                      signed
                      primaryClassName={`text-sm font-bold ${
                        isCredit
                          ? 'text-emerald-600 dark:text-emerald-300'
                          : 'text-rose-600 dark:text-rose-300'
                      }`}
                      secondaryClassName="text-[11px] text-[#0B234A]/65 dark:text-sky-200/65"
                    />
                    <div className="tabular-nums text-[10px] font-medium text-[#0B234A]/55 dark:text-sky-200/55">
                      Bal {formatCurrencyByMode(tx.balanceAfterUsd, mode, usdToLkr, { compact: true }).primary}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Transaction Inspector Modal (CrystalSheet) */}
      <CrystalSheet
        open={Boolean(selectedTx)}
        onClose={() => setSelectedTx(null)}
        zIndexClass="z-[130]"
        maxWidthClass="max-w-md"
      >
        {selectedTx && (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600 dark:text-cyan-300">
                  {CATEGORY_LABELS[selectedTx.category]}
                </p>
                <h4 className="font-brand mt-1 text-lg font-bold text-[#07142B] dark:text-white">
                  {selectedTx.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                aria-label="Close transaction details"
                className="ios-glass-control tactile-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#07142B] dark:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="ios-glass-tile mt-4 space-y-2.5 rounded-[22px] p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-[#0B234A]/70 dark:text-sky-200/75">USD Amount</span>
                <span className="tabular-nums font-bold text-[#07142B] dark:text-white">
                  {formatUsdFull(selectedTx.amountUsd, true)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#0B234A]/70 dark:text-sky-200/75">LKR Snapshot</span>
                <span className="tabular-nums text-right font-semibold text-[#0B234A] dark:text-sky-100">
                  {selectedTx.exchangeRateSnapshot
                    ? formatCurrencyByMode(
                        selectedTx.amountUsd,
                        'lkr',
                        selectedTx.exchangeRateSnapshot,
                        { signed: true },
                      ).primary + ` (1 USD = ${selectedTx.exchangeRateSnapshot})`
                    : 'Not cached at transaction time'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#0B234A]/70 dark:text-sky-200/75">Balance After</span>
                <span className="tabular-nums font-semibold text-[#07142B] dark:text-white">
                  {formatUsdFull(selectedTx.balanceAfterUsd)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#0B234A]/70 dark:text-sky-200/75">Timestamp</span>
                <span className="tabular-nums text-[#0B234A] dark:text-sky-100">
                  {new Date(selectedTx.timestampMs).toLocaleString()}
                </span>
              </div>
              {selectedTx.subtitle && (
                <div className="border-t border-white/35 pt-2.5 text-[#0B234A]/80 dark:border-sky-300/15 dark:text-sky-100/85">
                  {selectedTx.subtitle}
                </div>
              )}
            </div>
          </div>
        )}
      </CrystalSheet>
    </div>
  );
}
