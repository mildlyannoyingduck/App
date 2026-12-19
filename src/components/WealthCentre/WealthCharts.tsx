import { CurrencyDisplayMode, WealthSnapshotPoint, WealthTransaction } from '../../types';
import { formatCurrencyByMode, formatUsdCompact } from '../../utils/exchangeRate';

interface WealthAmountProps {
  amountUsd: number;
  mode: CurrencyDisplayMode;
  usdToLkr: number | null;
  compact?: boolean;
  signed?: boolean;
  primaryClassName?: string;
  secondaryClassName?: string;
  inline?: boolean;
}

export function WealthAmount({
  amountUsd,
  mode,
  usdToLkr,
  compact = false,
  signed = false,
  primaryClassName = '',
  secondaryClassName = '',
  inline = false,
}: WealthAmountProps) {
  const { primary, secondary } = formatCurrencyByMode(amountUsd, mode, usdToLkr, {
    compact,
    signed,
  });

  if (inline) {
    return (
      <span className="inline-flex flex-wrap items-baseline gap-x-2">
        <span className={`tabular-nums ${primaryClassName}`}>{primary}</span>
        {secondary && (
          <span className={`tabular-nums text-[0.78em] opacity-75 ${secondaryClassName}`}>
            {secondary}
          </span>
        )}
      </span>
    );
  }

  return (
    <span className="inline-flex flex-col">
      <span className={`tabular-nums ${primaryClassName}`}>{primary}</span>
      {secondary && (
        <span className={`tabular-nums text-xs opacity-75 ${secondaryClassName}`}>
          {secondary}
        </span>
      )}
    </span>
  );
}

interface WealthChartsProps {
  snapshots: WealthSnapshotPoint[];
  transactions: WealthTransaction[];
  liquidCashUsd: number;
  assetValueUsd: number;
  reservedEndowmentUsd: number;
  mode: CurrencyDisplayMode;
  usdToLkr: number | null;
}

export function WealthCharts({
  snapshots,
  transactions,
  liquidCashUsd,
  assetValueUsd,
  reservedEndowmentUsd,
  mode,
  usdToLkr,
}: WealthChartsProps) {
  const points = snapshots.slice(-14);
  const maxVal = Math.max(10_000, ...points.map((p) => p.netWorthUsd));
  const minVal = Math.min(...points.map((p) => p.netWorthUsd), 0);
  const span = Math.max(1, maxVal - minVal);

  const w = 360;
  const h = 116;
  const padX = 8;
  const padY = 12;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2;

  const coords = points.map((p, idx) => {
    const x = points.length <= 1 ? padX + plotW : padX + (idx / (points.length - 1)) * plotW;
    const y = padY + plotH - ((p.netWorthUsd - minVal) / span) * plotH;
    return { x, y, point: p };
  });

  const linePath =
    coords.length > 0
      ? coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ')
      : `M ${padX} ${padY + plotH} L ${padX + plotW} ${padY + plotH}`;
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padY + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padY + plotH).toFixed(1)} Z`
      : '';

  let totalInflow = 0;
  let totalOutflow = 0;

  for (const tx of transactions) {
    if (tx.amountUsd > 0) {
      totalInflow += tx.amountUsd;
    } else if (tx.amountUsd < 0) {
      totalOutflow += Math.abs(tx.amountUsd);
    }
  }

  const totalMix = Math.max(1, liquidCashUsd + assetValueUsd + reservedEndowmentUsd);
  const cashPct = Math.round((liquidCashUsd / totalMix) * 100);
  const assetPct = Math.round((assetValueUsd / totalMix) * 100);
  const reservePct = Math.max(0, 100 - cashPct - assetPct);

  const flowMax = Math.max(1, totalInflow, totalOutflow);

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Net Worth Trajectory */}
      <div className="wealth-card min-w-0 w-full overflow-hidden rounded-[28px] p-4 sm:p-5">
        <div className="mb-2.5 flex min-w-0 items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-brand truncate text-sm font-bold text-[#07142B] dark:text-white">
              Net Worth Trajectory
            </h3>
            <p className="text-xs font-medium text-[#0B234A]/65 dark:text-sky-200/70">
              Last {points.length} {points.length === 1 ? 'snapshot' : 'recorded snapshots'}
            </p>
          </div>
          <span className="wealth-gold-text shrink-0 tabular-nums text-xs font-bold">
            Peak {formatCurrencyByMode(maxVal, mode, usdToLkr, { compact: true }).primary}
          </span>
        </div>

        <svg viewBox={`0 0 ${w} ${h}`} className="h-28 w-full overflow-visible">
          <defs>
            <linearGradient id="wealth-nw-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.28" />
              <stop offset="65%" stopColor="#D4AF37" stopOpacity="0.10" />
              <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id="wealth-nw-stroke" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="55%" stopColor="#0EA5E9" />
              <stop offset="100%" stopColor="#D4AF37" />
            </linearGradient>
          </defs>
          <line x1={padX} y1={padY + plotH} x2={padX + plotW} y2={padY + plotH} stroke="currentColor" className="text-blue-900/12 dark:text-amber-200/15" strokeWidth="1" />
          <line x1={padX} y1={padY + plotH / 2} x2={padX + plotW} y2={padY + plotH / 2} stroke="currentColor" strokeDasharray="3 4" className="text-blue-900/10 dark:text-sky-300/12" strokeWidth="1" />
          {areaPath && <path d={areaPath} fill="url(#wealth-nw-fill)" className="wealth-chart-area" />}
          <path
            d={linePath}
            pathLength="1"
            fill="none"
            stroke="url(#wealth-nw-stroke)"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="wealth-chart-line"
          />
          {coords.length > 0 && (
            <>
              <circle
                cx={coords[coords.length - 1].x}
                cy={coords[coords.length - 1].y}
                r="7.5"
                fill="#D4AF37"
                fillOpacity="0.22"
              />
              <circle
                cx={coords[coords.length - 1].x}
                cy={coords[coords.length - 1].y}
                r="4"
                fill="#D4AF37"
                stroke="#FFFFFF"
                strokeWidth="1.6"
              />
            </>
          )}
        </svg>

        <div className="mt-1 flex items-center justify-between text-[11px] font-medium text-[#0B234A]/60 dark:text-sky-200/65">
          <span>{points[0]?.dateISO ?? 'Start'}</span>
          <span>{points[points.length - 1]?.dateISO ?? 'Today'}</span>
        </div>
      </div>

      {/* Allocation & Cash Flow */}
      <div className="wealth-card min-w-0 w-full overflow-hidden rounded-[28px] p-4 sm:p-5">
        <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
          <h3 className="font-brand min-w-0 truncate text-sm font-bold text-[#07142B] dark:text-white">
            Capital Allocation & Ledger Flow
          </h3>
          <span className="shrink-0 tabular-nums text-[11px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
            {transactions.length} entries
          </span>
        </div>

        {/* Allocation stacked bar */}
        <div className="mb-3.5">
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#07142B]/10 dark:bg-white/10">
            <div style={{ width: `${cashPct}%` }} className="liquid-bar bg-emerald-500" />
            <div style={{ width: `${assetPct}%` }} className="liquid-bar bg-sky-500" />
            <div style={{ width: `${reservePct}%` }} className="liquid-bar bg-[#D4AF37]" />
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-2 text-[11px]">
            <div>
              <span className="mr-1.5 inline-block h-1.5 w-3.5 rounded-full bg-emerald-500 align-middle" />
              <span className="text-[#0B234A]/65 dark:text-sky-200/70">Cash</span>
              <div className="tabular-nums font-bold text-[#07142B] dark:text-white">{cashPct}%</div>
            </div>
            <div>
              <span className="mr-1.5 inline-block h-1.5 w-3.5 rounded-full bg-sky-500 align-middle" />
              <span className="text-[#0B234A]/65 dark:text-sky-200/70">Assets</span>
              <div className="tabular-nums font-bold text-[#07142B] dark:text-white">{assetPct}%</div>
            </div>
            <div>
              <span className="mr-1.5 inline-block h-1.5 w-3.5 rounded-full bg-[#D4AF37] align-middle" />
              <span className="text-[#0B234A]/65 dark:text-sky-200/70">Reserve</span>
              <div className="tabular-nums font-bold text-[#07142B] dark:text-white">{reservePct}%</div>
            </div>
          </div>
        </div>

        {/* Inflow vs Outflow bars */}
        <div className="wealth-hairline-divider space-y-2 border-t pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-emerald-700 dark:text-emerald-300">Ledger Inflows</span>
            <span className="tabular-nums font-bold text-[#07142B] dark:text-white">
              {formatUsdCompact(totalInflow)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#07142B]/10 dark:bg-white/10">
            <div
              className="liquid-bar h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
              style={{ width: `${Math.round((totalInflow / flowMax) * 100)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-amber-700 dark:text-amber-300">Purchases & Deductions</span>
            <span className="tabular-nums font-bold text-[#07142B] dark:text-white">
              {formatUsdCompact(totalOutflow)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#07142B]/10 dark:bg-white/10">
            <div
              className="liquid-bar h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-amber-500"
              style={{ width: `${Math.round((totalOutflow / flowMax) * 100)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
