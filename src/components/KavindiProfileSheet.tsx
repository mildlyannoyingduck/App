import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Coins,
  Gift,
  Maximize2,
  MessageSquare,
  TrendingUp,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CurrencyDisplayMode, KavindiProfileState } from '../types';
import { formatCurrency, formatCurrencyByMode } from '../utils/exchangeRate';
import { haptics } from '../utils/haptics';
import { acquireOverlayActive } from '../utils/transparency';
import { LiquidSegmentedControl, LiquidSwitch, useBodyScrollLock } from './FluidControls';
import { WealthAmount } from './WealthCentre/WealthCharts';

interface KavindiProfileSheetProps {
  open: boolean;
  onClose: () => void;
  onFocusChat: () => void;
  avatarSrc: string;
  kavindi: KavindiProfileState;
  userLiquidCashUsd: number;
  userNetWorthUsd: number;
  currencyMode: CurrencyDisplayMode;
  usdToLkr: number | null;
  todayISO: string;
  onUpdateDailySalary: (usd: number) => void;
  onToggleAutoPay: () => void;
  onPaySalaryToday: () => { ok: boolean; message: string };
  onGiveBonus: (amountUsd: number) => { ok: boolean; message: string };
}

type DossierTabId = 'dossier' | 'compensation' | 'networth';

const SALARY_PRESETS = [50, 100, 250, 500, 1000, 2500];
const BONUS_PRESETS = [100, 500, 1000];

export function KavindiProfileSheet({
  open,
  onClose,
  onFocusChat,
  avatarSrc,
  kavindi,
  userLiquidCashUsd,
  userNetWorthUsd,
  currencyMode,
  usdToLkr,
  todayISO,
  onUpdateDailySalary,
  onToggleAutoPay,
  onPaySalaryToday,
  onGiveBonus,
}: KavindiProfileSheetProps) {
  const [tab, setTab] = useState<DossierTabId>('dossier');
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [salaryDraft, setSalaryDraft] = useState<string>(String(kavindi.dailySalaryUsd));
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  useBodyScrollLock(open || photoViewerOpen);

  useEffect(() => {
    if (!open) return;
    return acquireOverlayActive();
  }, [open]);

  useEffect(() => {
    if (open) {
      setSalaryDraft(String(kavindi.dailySalaryUsd));
      setFeedback(null);
      setImgFailed(false);
    } else {
      setPhotoViewerOpen(false);
    }
  }, [open, kavindi.dailySalaryUsd, avatarSrc]);

  useEffect(() => {
    if (!open && !photoViewerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (photoViewerOpen) {
          setPhotoViewerOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, photoViewerOpen, onClose]);

  const paidToday = kavindi.lastPaidDateISO === todayISO;
  const startingCapitalUsd = 18_400;
  const wealthGrowthPct = Math.round(
    ((kavindi.netWorthUsd - startingCapitalUsd) / startingCapitalUsd) * 100,
  );
  const shareVsUserPct = useMemo(() => {
    if (userNetWorthUsd <= 0) return 100;
    return Math.min(999, Math.round((kavindi.netWorthUsd / userNetWorthUsd) * 1000) / 10);
  }, [kavindi.netWorthUsd, userNetWorthUsd]);

  const initials = useMemo(() => {
    return kavindi.fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('');
  }, [kavindi.fullName]);

  if (!open || typeof document === 'undefined') return null;

  const commitSalary = (rawVal: number) => {
    const clean = Math.max(25, Math.min(25_000, Math.round(rawVal || 25)));
    setSalaryDraft(String(clean));
    onUpdateDailySalary(clean);
    haptics.tick();
  };

  const handlePayDay = () => {
    const res = onPaySalaryToday();
    setFeedback(res);
    if (res.ok) haptics.success();
    else haptics.tick();
  };

  const handleBonus = (amountUsd: number) => {
    const res = onGiveBonus(amountUsd);
    setFeedback(res);
    if (res.ok) haptics.success();
    else haptics.tick();
  };

  const annualRunRateUsd = kavindi.dailySalaryUsd * 365;
  const monthlyRunRateUsd = kavindi.dailySalaryUsd * 30;
  const fmtCompact = (usd: number) =>
    formatCurrency(usd, { mode: currencyMode, rate: usdToLkr, compact: true });
  const fmtFull = (usd: number) =>
    formatCurrency(usd, { mode: currencyMode, rate: usdToLkr, compact: false });

  const progressPct = Math.min(
    100,
    Math.max(12, Math.round((kavindi.netWorthUsd / Math.max(50_000, kavindi.netWorthUsd * 1.4)) * 100)),
  );

  return (
    <>
      {createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${kavindi.fullName} Profile`}
          className="animate-overlay-in fixed inset-0 z-[82] flex flex-col overflow-hidden bg-[#EEF3FB] text-[#07142B] transition-colors duration-200 dark:bg-[#020716] dark:text-white"
        >
          {/* App-Native Arctic Grid & Liquid Blue/Cyan Ambient Glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden [transform:translateZ(0)]"
          >
            <div className="arctic-grid-bg absolute inset-0 opacity-65 dark:opacity-55" />
            <div
              className="absolute inset-0 opacity-95 dark:opacity-90"
              style={{
                background:
                  'radial-gradient(circle at 16% 10%, rgba(14,165,233,0.18) 0%, rgba(37,99,235,0.10) 36%, rgba(37,99,235,0) 64%), radial-gradient(circle at 86% 78%, rgba(56,189,248,0.14) 0%, rgba(212,175,55,0.06) 38%, rgba(14,165,233,0) 66%)',
              }}
            />
          </div>

          {/* Sticky Arctic Glass Top Bar */}
          <header className="ios-glass-topbar relative z-10 shrink-0 border-b border-white/45 px-4 py-2.5 dark:border-white/10 sm:px-8">
            <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  onClose();
                }}
                aria-label="Back to chat"
                className="ios-glass-control tactile-press inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-[#07142B] dark:text-white"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Chat</span>
              </button>

              <span className="text-xs font-semibold tracking-[0.04em] text-[#0B234A]/72 dark:text-sky-200/80">
                Profile
              </span>

              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  onClose();
                }}
                aria-label="Close profile"
                className="ios-glass-control tactile-press flex min-h-[42px] min-w-[42px] items-center justify-center rounded-full text-[#07142B] dark:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Full-Page Editorial Layout in App-Native Arctic Liquid Glass */}
          <div className="sheet-scroll relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <main className="mx-auto w-full max-w-5xl px-4 pb-[max(3rem,env(safe-area-inset-bottom))] pt-6 sm:px-8 sm:pt-9">
              {/* Asymmetric Hero Panel */}
              <section className="ios-glass-strong relative overflow-hidden rounded-[32px] border border-white/60 p-5 shadow-[0_18px_46px_rgba(7,20,43,0.10)] dark:border-sky-300/18 sm:p-8 lg:p-10">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-20 -top-20 h-60 w-60 rounded-full bg-gradient-to-br from-cyan-400/20 via-blue-500/10 to-transparent blur-3xl"
                />

                <div className="relative z-10 grid grid-cols-1 gap-7 lg:grid-cols-12 lg:items-center lg:gap-10">
                  {/* Left: Square Framed Portrait (matches uploaded 1:1 photo naturally) */}
                  <div className="mx-auto w-full max-w-[260px] sm:max-w-[300px] lg:col-span-5 lg:max-w-none">
                    <button
                      type="button"
                      onClick={() => {
                        if (imgFailed) return;
                        haptics.tap();
                        setPhotoViewerOpen(true);
                      }}
                      aria-label="Open full-screen portrait"
                      className="group relative block aspect-square w-full overflow-hidden rounded-[26px] bg-gradient-to-br from-blue-500/20 via-cyan-400/15 to-slate-900/20 ring-1 ring-white/70 shadow-[0_20px_50px_rgba(7,20,43,0.18)] transition-transform duration-300 hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:ring-sky-300/28 dark:shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
                    >
                      {imgFailed ? (
                        <div className="flex h-full w-full items-center justify-center">
                          <span className="font-brand text-5xl font-bold text-blue-700 dark:text-cyan-300">
                            {initials}
                          </span>
                        </div>
                      ) : (
                        <img
                          src={avatarSrc}
                          alt={`${kavindi.fullName} portrait`}
                          referrerPolicy="no-referrer"
                          onError={() => setImgFailed(true)}
                          className="h-full w-full object-cover object-[50%_20%] transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        />
                      )}
                      {!imgFailed && (
                        <>
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/45 via-black/15 to-transparent"
                          />
                          <span className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur-md transition group-hover:bg-black/65">
                            <Maximize2 className="h-3 w-3" />
                            <span>View photo</span>
                          </span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Right: Clean Identity, Unboxed Key Figures & Actions */}
                  <div className="flex flex-col lg:col-span-7">
                    <p className="text-xs font-semibold text-blue-700 dark:text-cyan-300">
                      {kavindi.role} · {kavindi.location}
                    </p>

                    <h1 className="font-brand mt-2 text-3xl font-bold leading-[1.06] tracking-[-0.025em] text-[#07142B] dark:text-white sm:text-5xl">
                      {kavindi.fullName}
                    </h1>

                    <p className="mt-4 max-w-[52ch] text-sm leading-relaxed text-[#0B234A]/78 dark:text-sky-100/80 sm:text-[15px]">
                      {kavindi.bio}
                    </p>

                    {/* Hairline Key-Facts Strip (zero pill clutter) */}
                    <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-[#07142B]/10 py-4 dark:border-white/12 sm:grid-cols-4">
                      <div>
                        <dt className="text-[11px] font-medium text-[#0B234A]/60 dark:text-sky-200/65">
                          Age
                        </dt>
                        <dd className="mt-1 text-base font-bold tabular-nums text-[#07142B] dark:text-white">
                          {kavindi.age} yrs
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-medium text-[#0B234A]/60 dark:text-sky-200/65">
                          Tenure
                        </dt>
                        <dd className="mt-1 text-base font-bold tabular-nums text-[#07142B] dark:text-white">
                          {kavindi.daysEmployed} {kavindi.daysEmployed === 1 ? 'day' : 'days'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-medium text-[#0B234A]/60 dark:text-sky-200/65">
                          Daily Rate
                        </dt>
                        <dd className="mt-1 text-base font-bold tabular-nums text-[#07142B] dark:text-white">
                          {fmtCompact(kavindi.dailySalaryUsd)}
                          <span className="text-xs font-normal opacity-65">/d</span>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-medium text-[#0B234A]/60 dark:text-sky-200/65">
                          Net Worth
                        </dt>
                        <dd className="mt-1 text-base font-bold tabular-nums text-amber-700 dark:text-amber-300">
                          {fmtCompact(kavindi.netWorthUsd)}
                        </dd>
                      </div>
                    </dl>

                    {/* App-Aligned Actions */}
                    <div className="mt-6 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          onClose();
                          onFocusChat();
                        }}
                        className="tactile-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-gradient-to-b from-cyan-400 via-blue-500 to-blue-700 px-6 text-xs font-bold text-white shadow-[0_10px_24px_rgba(37,99,235,0.3),inset_0_1.5px_0_rgba(255,255,255,0.65)]"
                      >
                        <MessageSquare className="h-4 w-4" />
                        <span>Open Chat</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTab('compensation');
                          handlePayDay();
                        }}
                        className="ios-glass-control tactile-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 text-xs font-semibold text-[#07142B] dark:text-white"
                      >
                        <Coins className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
                        <span>{paidToday ? 'Paid Today · Pay Again' : 'Pay Today'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTab('compensation');
                          handleBonus(500);
                        }}
                        className="ios-glass-control tactile-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold text-amber-800 dark:text-amber-300"
                      >
                        <Gift className="h-4 w-4" />
                        <span>+{fmtCompact(500)} Bonus</span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* App-Native Liquid Segmented Switch */}
              <div className="mt-6">
                <LiquidSegmentedControl<DossierTabId>
                  value={tab}
                  onChange={setTab}
                  size="md"
                  options={[
                    { id: 'dossier', label: 'Overview' },
                    { id: 'compensation', label: 'Salary' },
                    { id: 'networth', label: 'Net Worth' },
                  ]}
                />
              </div>

              {feedback && (
                <div
                  role="status"
                  className={`mt-4 flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs font-semibold ${
                    feedback.ok
                      ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-200'
                  }`}
                >
                  <span>{feedback.message}</span>
                  <button
                    type="button"
                    onClick={() => setFeedback(null)}
                    aria-label="Dismiss message"
                    className="flex min-h-[32px] min-w-[32px] items-center justify-center opacity-70 transition hover:opacity-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Tab 1: Overview */}
              {tab === 'dossier' && (
                <section className="ios-glass-tile mt-5 grid grid-cols-1 gap-8 rounded-[30px] p-5 sm:p-7 lg:grid-cols-12">
                  <div className="space-y-3 lg:col-span-5">
                    <h2 className="font-brand text-lg font-bold text-[#07142B] dark:text-white">
                      Role & Focus
                    </h2>
                    <p className="text-sm leading-relaxed text-[#0B234A]/78 dark:text-sky-100/80">
                      Dedicated offline aide overseeing your weekly study rhythm, timetable conflict
                      checks, multi-season series scheduling, past paper averages, and daily wealth
                      briefings — all calculated locally on your device.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        setTab('networth');
                      }}
                      className="group inline-flex min-h-[44px] items-center gap-1.5 pt-1 text-sm font-semibold text-blue-700 transition hover:text-blue-800 dark:text-cyan-300 dark:hover:text-cyan-200"
                    >
                      <span>View Net Worth & Forbes Standing</span>
                      <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </button>
                  </div>

                  <div className="lg:col-span-7">
                    <h2 className="font-brand mb-2 text-lg font-bold text-[#07142B] dark:text-white">
                      Record Summary
                    </h2>
                    <dl className="divide-y divide-[#07142B]/10 border-y border-[#07142B]/10 dark:divide-white/10 dark:border-white/10">
                      {[
                        { label: 'Full Name', value: kavindi.fullName },
                        { label: 'Role', value: kavindi.role },
                        { label: 'Location', value: kavindi.location },
                        { label: 'Age', value: `${kavindi.age} years` },
                        {
                          label: 'Daily Salary',
                          value: `${fmtFull(kavindi.dailySalaryUsd)} / day`,
                        },
                        {
                          label: 'Auto-Pay Daily Transfer',
                          value: kavindi.autoPayDaily ? 'Enabled' : 'Manual',
                        },
                        {
                          label: "Today's Settlement",
                          value: paidToday ? 'Settled' : 'Pending',
                        },
                        {
                          label: 'Cumulative Paid by You',
                          value: fmtFull(kavindi.totalSalaryPaidUsd),
                        },
                      ].map((row) => (
                        <div
                          key={row.label}
                          className="flex items-baseline justify-between gap-4 py-3 text-sm"
                        >
                          <dt className="text-[#0B234A]/65 dark:text-sky-200/70">{row.label}</dt>
                          <dd className="text-right font-semibold tabular-nums text-[#07142B] dark:text-white">
                            {row.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </section>
              )}

              {/* Tab 2: Salary & Payroll */}
              {tab === 'compensation' && (
                <section className="ios-glass-tile mt-5 grid grid-cols-1 gap-8 rounded-[30px] p-5 sm:p-7 lg:grid-cols-12">
                  {/* Left: Rate Configuration */}
                  <div className="space-y-5 lg:col-span-6">
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h2 className="font-brand text-lg font-bold text-[#07142B] dark:text-white">
                          Daily Salary
                        </h2>
                        <span className="text-xs font-medium tabular-nums text-[#0B234A]/65 dark:text-sky-200/72">
                          Cash available: {fmtCompact(userLiquidCashUsd)}
                        </span>
                      </div>

                      <WealthAmount
                        amountUsd={kavindi.dailySalaryUsd}
                        mode={currencyMode}
                        usdToLkr={usdToLkr}
                        primaryClassName="font-brand mt-1.5 text-3xl sm:text-4xl font-bold text-[#07142B] dark:text-white"
                        secondaryClassName="mt-0.5 text-xs text-[#0B234A]/65 dark:text-sky-200/72"
                      />
                    </div>

                    <div className="space-y-3">
                      <input
                        type="range"
                        min={25}
                        max={5000}
                        step={25}
                        value={Math.min(5000, Math.max(25, kavindi.dailySalaryUsd))}
                        onChange={(e) => commitSalary(Number(e.target.value))}
                        aria-label="Adjust Kavindi daily salary USD"
                        className="h-2 w-full cursor-pointer accent-blue-600 dark:accent-cyan-400"
                      />

                      <div className="ios-glass-input flex items-center gap-2 rounded-full px-4 py-2">
                        <span className="text-sm font-bold text-[#0B234A]/65 dark:text-sky-200/70">
                          $
                        </span>
                        <input
                          type="number"
                          min={25}
                          max={25000}
                          step={25}
                          value={salaryDraft}
                          onChange={(e) => setSalaryDraft(e.target.value)}
                          onBlur={() => commitSalary(Number(salaryDraft))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitSalary(Number(salaryDraft));
                          }}
                          className="min-w-0 flex-1 bg-transparent text-sm font-bold tabular-nums text-[#07142B] outline-none dark:text-white"
                          aria-label="Custom daily salary amount in USD"
                        />
                        <span className="text-xs text-[#0B234A]/55 dark:text-sky-200/60">
                          USD/day
                        </span>
                        <button
                          type="button"
                          onClick={() => commitSalary(Number(salaryDraft))}
                          className="tactile-press inline-flex min-h-[34px] items-center gap-1 rounded-full bg-blue-600 px-3.5 text-xs font-bold text-white dark:bg-cyan-400 dark:text-[#04143B]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Apply</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {SALARY_PRESETS.map((amt) => {
                          const active = kavindi.dailySalaryUsd === amt;
                          return (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => commitSalary(amt)}
                              className={`tactile-press min-h-[34px] rounded-full px-3.5 text-xs font-semibold tabular-nums transition ${
                                active
                                  ? 'bg-gradient-to-b from-blue-500 to-blue-700 text-white shadow-sm dark:from-cyan-400 dark:to-blue-600 dark:text-[#04143B]'
                                  : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100'
                              }`}
                            >
                              {fmtCompact(amt)}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4 border-y border-[#07142B]/10 py-3.5 dark:border-white/10">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#07142B] dark:text-white">
                          Auto-Pay Daily Salary
                        </p>
                        <p className="mt-0.5 text-xs text-[#0B234A]/65 dark:text-sky-200/72">
                          Settles automatically from Liquid Cash once per day
                        </p>
                      </div>
                      <LiquidSwitch
                        checked={kavindi.autoPayDaily}
                        onToggle={onToggleAutoPay}
                        ariaLabel="Auto pay Kavindi daily salary"
                      />
                    </div>

                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={handlePayDay}
                        className="tactile-press flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-cyan-400 via-blue-500 to-blue-700 px-5 text-xs font-bold text-white shadow-[0_10px_24px_rgba(37,99,235,0.3),inset_0_1.5px_0_rgba(255,255,255,0.65)]"
                      >
                        <Coins className="h-4 w-4" />
                        <span>
                          {paidToday
                            ? `Pay Another Day (${fmtFull(kavindi.dailySalaryUsd)})`
                            : `Pay Today's Salary (${fmtFull(kavindi.dailySalaryUsd)})`}
                        </span>
                      </button>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <span className="text-xs font-medium text-[#0B234A]/68 dark:text-sky-200/75">
                          Performance Bonus
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {BONUS_PRESETS.map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => handleBonus(b)}
                              className="ios-glass-control tactile-press min-h-[34px] rounded-full px-3 text-xs font-bold tabular-nums text-amber-800 dark:text-amber-300"
                            >
                              +{fmtCompact(b)}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Clean Hairline Payroll Ledger */}
                  <div className="lg:col-span-6">
                    <div className="mb-2 flex items-baseline justify-between gap-2">
                      <h2 className="font-brand text-lg font-bold text-[#07142B] dark:text-white">
                        Payroll Ledger
                      </h2>
                      <span className="text-xs tabular-nums text-[#0B234A]/65 dark:text-sky-200/72">
                        {kavindi.payrollHistory.length} entries
                      </span>
                    </div>

                    {kavindi.payrollHistory.length === 0 ? (
                      <p className="border-t border-[#07142B]/10 py-6 text-sm text-[#0B234A]/65 dark:border-white/10 dark:text-sky-200/72">
                        No payouts recorded yet. Use Pay Today&apos;s Salary or enable Auto-Pay to
                        start her ledger.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#07142B]/10 border-y border-[#07142B]/10 dark:divide-white/10 dark:border-white/10">
                        {kavindi.payrollHistory.slice(0, 12).map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between gap-3 py-3 text-sm"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#07142B] dark:text-white">
                                {entry.kind === 'bonus' ? 'Performance Bonus' : 'Daily Salary'}
                              </p>
                              <p className="text-xs tabular-nums text-[#0B234A]/60 dark:text-sky-200/68">
                                {entry.dateISO}
                              </p>
                            </div>
                            <span className="shrink-0 font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                              +
                              {
                                formatCurrencyByMode(entry.amountUsd, currencyMode, usdToLkr, {
                                  compact: true,
                                }).primary
                              }
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Tab 3: Net Worth & Forbes Standing */}
              {tab === 'networth' && (
                <section className="ios-glass-tile mt-5 space-y-7 rounded-[30px] p-5 sm:p-7">
                  <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#07142B]/10 pb-6 dark:border-white/10">
                    <div>
                      <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                        Personal Net Worth
                      </p>
                      <WealthAmount
                        amountUsd={kavindi.netWorthUsd}
                        mode={currencyMode}
                        usdToLkr={usdToLkr}
                        primaryClassName="font-brand mt-1.5 text-4xl sm:text-5xl font-bold tracking-[-0.02em] text-[#07142B] dark:text-white"
                        secondaryClassName="mt-1 text-xs text-[#0B234A]/68 dark:text-sky-200/72"
                      />
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                      <TrendingUp className="h-4 w-4" />
                      <span>+{wealthGrowthPct}% since start</span>
                    </span>
                  </div>

                  {/* Liquid Progress Track */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium text-[#0B234A]/68 dark:text-sky-200/75">
                      <span>Savings growth trajectory</span>
                      <span className="tabular-nums">
                        {fmtCompact(startingCapitalUsd)} → {fmtCompact(kavindi.netWorthUsd)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#07142B]/10 dark:bg-white/10">
                      <div
                        className="liquid-bar h-full rounded-full bg-gradient-to-r from-blue-600 via-cyan-400 to-emerald-400 transition-all duration-500"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* 4-Column Unboxed Metrics Strip */}
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-y border-[#07142B]/10 py-5 dark:border-white/10 sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-[#0B234A]/65 dark:text-sky-200/70">
                        Total Paid by You
                      </dt>
                      <dd className="mt-1.5">
                        <WealthAmount
                          amountUsd={kavindi.totalSalaryPaidUsd}
                          mode={currencyMode}
                          usdToLkr={usdToLkr}
                          compact
                          primaryClassName="text-lg font-bold text-[#07142B] dark:text-white"
                          secondaryClassName="text-[11px] text-[#0B234A]/65 dark:text-sky-200/70"
                        />
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs text-[#0B234A]/65 dark:text-sky-200/70">
                        vs. Your Net Worth
                      </dt>
                      <dd className="mt-1.5 text-lg font-bold tabular-nums text-[#07142B] dark:text-white">
                        {shareVsUserPct}%
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs text-[#0B234A]/65 dark:text-sky-200/70">
                        30-Day Run Rate
                      </dt>
                      <dd className="mt-1.5">
                        <WealthAmount
                          amountUsd={monthlyRunRateUsd}
                          mode={currencyMode}
                          usdToLkr={usdToLkr}
                          compact
                          primaryClassName="text-lg font-bold text-blue-700 dark:text-cyan-300"
                          secondaryClassName="text-[11px] text-[#0B234A]/65 dark:text-sky-200/70"
                        />
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs text-[#0B234A]/65 dark:text-sky-200/70">
                        Annualized Salary
                      </dt>
                      <dd className="mt-1.5">
                        <WealthAmount
                          amountUsd={annualRunRateUsd}
                          mode={currencyMode}
                          usdToLkr={usdToLkr}
                          compact
                          primaryClassName="text-lg font-bold text-amber-700 dark:text-amber-300"
                          secondaryClassName="text-[11px] text-[#0B234A]/65 dark:text-sky-200/70"
                        />
                      </dd>
                    </div>
                  </dl>

                  <p className="max-w-[60ch] text-sm leading-relaxed text-[#0B234A]/75 dark:text-sky-100/78">
                    Every salary settlement and bonus immediately lifts {kavindi.fullName}&apos;s
                    live rank alongside yours inside{' '}
                    <span className="font-semibold text-[#07142B] dark:text-white">
                      Wealth Centre → Forbes List
                    </span>
                    .
                  </p>
                </section>
              )}
            </main>
          </div>
        </div>,
        document.body,
      )}

      {/* Fullscreen Portrait Viewer Lightbox */}
      {photoViewerOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${kavindi.fullName} portrait viewer`}
            className="animate-scrim-in fixed inset-0 z-[95] flex flex-col bg-[#020716]/94 text-white backdrop-blur-2xl"
          >
            <header className="flex items-center justify-between gap-3 px-5 py-4 sm:px-8">
              <div className="min-w-0">
                <h3 className="font-brand truncate text-base font-bold text-white">
                  {kavindi.fullName}
                </h3>
                <p className="text-xs text-sky-200/75">
                  {kavindi.age} yrs · {kavindi.location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  setPhotoViewerOpen(false);
                }}
                aria-label="Close portrait viewer"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/22"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div
              onClick={() => setPhotoViewerOpen(false)}
              className="flex min-h-0 flex-1 items-center justify-center p-4 sm:p-8"
            >
              <img
                src={avatarSrc}
                alt={kavindi.fullName}
                referrerPolicy="no-referrer"
                onClick={(e) => e.stopPropagation()}
                className="max-h-[80dvh] max-w-full rounded-[24px] object-contain shadow-[0_30px_90px_rgba(0,0,0,0.75)] ring-1 ring-white/20"
              />
            </div>

            <footer className="pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center text-xs text-sky-200/65">
              Tap outside or press Esc to return to profile
            </footer>
          </div>,
          document.body,
        )}
    </>
  );
}
