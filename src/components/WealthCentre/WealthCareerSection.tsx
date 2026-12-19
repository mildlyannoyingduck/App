import { Award, Briefcase, CheckCircle2, Clock, FileCheck2, Flame, Layers } from 'lucide-react';
import { CurrencyDisplayMode, WealthState } from '../../types';
import { CAREER_RANKS, getCareerRankById } from '../../utils/wealthEngine';
import { WealthAmount } from './WealthCharts';

interface WealthCareerSectionProps {
  wealth: WealthState;
  mode: CurrencyDisplayMode;
  usdToLkr: number | null;
  streakDays: number;
}

export function WealthCareerSection({
  wealth,
  mode,
  usdToLkr,
  streakDays,
}: WealthCareerSectionProps) {
  const emp = wealth.employment;
  const currentRank = getCareerRankById(emp.currentRankId);
  const nextRank = CAREER_RANKS[currentRank.order + 1] ?? null;

  const hoursPct = nextRank
    ? Math.min(100, Math.round((emp.verifiedStudyHours / Math.max(1, nextRank.minHours)) * 100))
    : 100;
  const papersPct = nextRank
    ? Math.min(100, Math.round((emp.verifiedPapersCount / Math.max(1, nextRank.minPapers)) * 100))
    : 100;
  const unitsPct = nextRank
    ? Math.min(100, Math.round((emp.verifiedUnitsCount / Math.max(1, nextRank.minUnits)) * 100))
    : 100;
  const streakPct = nextRank
    ? Math.min(100, Math.round((streakDays / Math.max(1, nextRank.minStreakDays)) * 100))
    : 100;

  return (
    <div className="min-w-0 w-full space-y-4 sm:space-y-5">
      {/* Executive Role Summary — Pearl-Champagne / Smoked-Sapphire Liquid Glass */}
      <div className="wealth-hero-surface min-w-0 w-full rounded-[38px] p-4 sm:p-6">
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#8F6507] dark:text-[#E8C76A]">
              <Briefcase className="h-4 w-4 shrink-0" />
              <span className="truncate">{currentRank.department}</span>
            </div>
            <h2 className="font-brand mt-1 truncate text-2xl font-bold tracking-tight text-[#07142B] dark:text-white">
              {currentRank.title}
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#0B234A]/70 dark:text-sky-100/72">
              Career ranks unlock strictly from verified study output — never purchased with cash.
            </p>
          </div>

          <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 sm:text-right">
            <div className="wealth-tile min-w-0 overflow-hidden rounded-[24px] px-3 py-2.5 sm:px-4">
              <div className="truncate text-[11px] font-semibold text-[#0B234A]/68 dark:text-sky-100/70">
                Weekly Salary
              </div>
              <WealthAmount
                amountUsd={currentRank.weeklySalaryUsd}
                mode={mode}
                usdToLkr={usdToLkr}
                primaryClassName="font-brand mt-0.5 text-sm sm:text-base font-bold text-emerald-700 dark:text-emerald-300"
                secondaryClassName="text-[10px] text-[#0B234A]/60 dark:text-sky-100/65"
              />
            </div>
            <div className="wealth-tile min-w-0 overflow-hidden rounded-[24px] px-3 py-2.5 sm:px-4">
              <div className="truncate text-[11px] font-semibold text-[#8F6507] dark:text-[#E8C76A]/80">
                Monthly Bonus
              </div>
              <WealthAmount
                amountUsd={currentRank.monthlyDividendUsd}
                mode={mode}
                usdToLkr={usdToLkr}
                primaryClassName="font-brand mt-0.5 text-sm sm:text-base font-bold text-[#8F6507] dark:text-[#F5DF9A]"
                secondaryClassName="text-[10px] text-[#0B234A]/60 dark:text-sky-100/65"
              />
            </div>
          </div>
        </div>

        {/* Next Promotion Requirements */}
        <div className="relative z-10 mt-5 border-t border-[var(--wealth-hairline)] pt-4">
          <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span className="font-brand min-w-0 truncate text-sm font-bold text-[#07142B] dark:text-white">
              {nextRank ? `Promotion Target · ${nextRank.title}` : 'Top Academic Rank Achieved'}
            </span>
            <span className="shrink-0 tabular-nums text-xs font-semibold text-[#0B234A]/72 dark:text-sky-100/75">
              Lifetime Payroll Paid:{' '}
              <strong className="text-[#8F6507] dark:text-[#F8E3A3]">
                <WealthAmount
                  amountUsd={emp.lifetimeSalaryPaidUsd}
                  mode={mode}
                  usdToLkr={usdToLkr}
                  inline
                />
              </strong>
            </span>
          </div>

          <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {[
              {
                icon: Clock,
                label: 'Verified Hours',
                cur: `${emp.verifiedStudyHours}h`,
                req: nextRank ? `${nextRank.minHours}h` : 'Max',
                pct: hoursPct,
              },
              {
                icon: FileCheck2,
                label: 'Past Papers',
                cur: `${emp.verifiedPapersCount}`,
                req: nextRank ? `${nextRank.minPapers}` : 'Max',
                pct: papersPct,
              },
              {
                icon: Layers,
                label: 'Syllabus Units',
                cur: `${emp.verifiedUnitsCount}`,
                req: nextRank ? `${nextRank.minUnits}` : 'Max',
                pct: unitsPct,
              },
              {
                icon: Flame,
                label: 'Active Streak',
                cur: `${streakDays}d`,
                req: nextRank ? `${nextRank.minStreakDays}d` : 'Max',
                pct: streakPct,
              },
            ].map(({ icon: Icon, label, cur, req, pct }) => (
              <div key={label} className="wealth-tile min-w-0 overflow-hidden rounded-[24px] p-3 sm:p-3.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#0B234A]/72 dark:text-sky-100/75">
                  <span className="flex min-w-0 items-center gap-1.5 truncate">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[#B0800F] dark:text-[#E8C76A]" />
                    <span className="truncate">{label}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-[#07142B] dark:text-white">{pct}%</span>
                </div>
                <div className="mt-1.5 truncate tabular-nums text-sm font-bold text-[#07142B] dark:text-white">
                  {cur}{' '}
                  <span className="text-xs font-normal text-[#0B234A]/58 dark:text-sky-100/60">
                    / {req}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#0B234A]/10 dark:bg-white/12">
                  <div
                    className="liquid-bar h-full rounded-full bg-gradient-to-r from-[#10B981] via-[#06B6D4] to-[#D4AF37] dark:from-[#34D399] dark:via-[#22D3EE] dark:to-[#E8C76A]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Complete 10-Rank Career Ladder */}
      <div className="wealth-card min-w-0 w-full overflow-hidden rounded-[34px] p-3.5 sm:p-5">
        <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
          <h3 className="font-brand min-w-0 truncate text-sm font-bold text-[#07142B] dark:text-white">
            Academic Compensation Ladder
          </h3>
          <span className="shrink-0 tabular-nums text-xs font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
            Rank {currentRank.order + 1} / {CAREER_RANKS.length}
          </span>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
          {CAREER_RANKS.map((rank) => {
            const unlocked = rank.order <= currentRank.order;
            const isCurrent = rank.id === currentRank.id;
            return (
              <div
                key={rank.id}
                className={`wealth-tile min-w-0 w-full overflow-hidden rounded-[22px] p-3 sm:p-3.5 transition ${
                  isCurrent
                    ? '!border-amber-400/65 !bg-amber-500/10'
                    : unlocked
                      ? ''
                      : 'opacity-70'
                }`}
              >
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {unlocked ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Award className="h-4 w-4 shrink-0 text-[#0B234A]/45 dark:text-sky-200/45" />
                      )}
                      <span className="font-brand min-w-0 truncate text-sm font-bold text-[#07142B] dark:text-white">
                        {rank.title}
                      </span>
                    </div>
                    <div className="mt-0.5 min-w-0 truncate text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                      {rank.department} · {rank.perk}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <WealthAmount
                      amountUsd={rank.weeklySalaryUsd}
                      mode={mode}
                      usdToLkr={usdToLkr}
                      compact
                      primaryClassName="text-xs font-extrabold text-emerald-700 dark:text-emerald-300"
                      secondaryClassName="text-[10px] text-[#0B234A]/65 dark:text-sky-200/65"
                    />
                    <div className="text-[10px] text-[#0B234A]/65 dark:text-sky-200/65">/ week</div>
                  </div>
                </div>

                <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] tabular-nums text-[#0B234A]/75 dark:text-sky-200/80 sm:text-[11px]">
                  <span className="whitespace-nowrap">{rank.minHours}h study</span>
                  <span className="opacity-40">·</span>
                  <span className="whitespace-nowrap">{rank.minPapers} papers</span>
                  <span className="opacity-40">·</span>
                  <span className="whitespace-nowrap">{rank.minUnits} units</span>
                  <span className="opacity-40">·</span>
                  <span className="whitespace-nowrap">{rank.minStreakDays}d streak</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
