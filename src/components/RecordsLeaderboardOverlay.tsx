import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Flame,
  GraduationCap,
  Layers,
  Medal,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { SUBJECT_META } from '../data/previewData';
import {
  DayCompletionLog,
  FridayAnchor,
  FridayWeekOverrides,
  PaperEntry,
  SubjectId,
  TimetableSlot,
} from '../types';
import { haptics } from '../utils/haptics';
import {
  computeStudyRecords,
  DayRecordEntry,
  getMetricMinutesForBar,
  getMetricMinutesForDay,
  getMetricMinutesForWeek,
  LeaderboardFilter,
  rankDayRecords,
  rankWeekRecords,
  WeekRecordEntry,
} from '../utils/studyRecords';
import { formatDuration } from '../utils/timeUtils';
import { InfoTip, LiquidSegmentedControl } from './FluidControls';

interface RecordsLeaderboardOverlayProps {
  open: boolean;
  todayISO: string;
  slots: TimetableSlot[];
  dailyLogs: Record<string, DayCompletionLog>;
  papers: PaperEntry[];
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  onClose: () => void;
  onInspectDate?: (dateISO: string) => void;
}

const FILTER_OPTIONS: { id: LeaderboardFilter; label: string }[] = [
  { id: 'total', label: 'Total Hours' },
  { id: 'class', label: 'Class Hours' },
  { id: 'self-study', label: 'Self-Study' },
];

const SUBJECT_ORDER: SubjectId[] = ['biology', 'physics', 'chemistry', 'other'];

const FILTER_META: Record<
  LeaderboardFilter,
  {
    title: string;
    subtitle: string;
    accentText: string;
    barClass: string;
    pillClass: string;
  }
> = {
  total: {
    title: 'Total Study Hours',
    subtitle: 'Class + Self-Study + Past Papers (school excluded)',
    accentText: 'text-blue-700 dark:text-cyan-300',
    barClass: 'from-blue-600 to-cyan-400',
    pillClass: 'bg-blue-500/15 text-blue-700 dark:bg-cyan-400/18 dark:text-cyan-200',
  },
  class: {
    title: 'Class Hours',
    subtitle: 'Tuition & scheduled classes only (school excluded)',
    accentText: 'text-amber-700 dark:text-amber-300',
    barClass: 'from-amber-500 to-orange-400',
    pillClass: 'bg-amber-500/18 text-amber-800 dark:bg-amber-400/18 dark:text-amber-200',
  },
  'self-study': {
    title: 'Self-Study Hours',
    subtitle: 'Independent study sessions + logged past papers',
    accentText: 'text-emerald-700 dark:text-emerald-300',
    barClass: 'from-emerald-500 to-cyan-400',
    pillClass: 'bg-emerald-500/18 text-emerald-700 dark:bg-emerald-400/18 dark:text-emerald-200',
  },
};

function getRankBadgeStyle(rank: number): {
  ring: string;
  badge: string;
  Icon: typeof Crown;
} {
  if (rank === 1) {
    return {
      ring: 'border-amber-400/70 bg-gradient-to-br from-amber-400/18 via-yellow-300/10 to-transparent shadow-[0_10px_28px_-14px_rgba(245,158,11,0.55)]',
      badge: 'border-amber-400/80 bg-gradient-to-br from-amber-400 to-yellow-500 text-[#1F1200] shadow-sm',
      Icon: Crown,
    };
  }
  if (rank === 2) {
    return {
      ring: 'border-sky-400/55 bg-gradient-to-br from-sky-400/14 via-cyan-300/8 to-transparent',
      badge: 'border-sky-300/80 bg-gradient-to-br from-slate-200 to-sky-300 text-slate-900 shadow-sm',
      Icon: Medal,
    };
  }
  if (rank === 3) {
    return {
      ring: 'border-orange-400/50 bg-gradient-to-br from-orange-400/14 via-amber-500/8 to-transparent',
      badge: 'border-orange-400/75 bg-gradient-to-br from-orange-400 to-amber-600 text-white shadow-sm',
      Icon: Award,
    };
  }
  return {
    ring: 'border-white/40 dark:border-sky-300/15',
    badge: 'border-blue-950/15 bg-blue-500/10 text-[#07142B] dark:border-white/15 dark:bg-white/10 dark:text-sky-100',
    Icon: Trophy,
  };
}

function formatCompactHours(mins: number): string {
  if (mins <= 0) return '0m';
  return formatDuration(mins);
}

export const RecordsLeaderboardOverlay = memo(function RecordsLeaderboardOverlay({
  open,
  todayISO,
  slots,
  dailyLogs,
  papers,
  fridayAnchor,
  fridayOverrides,
  onClose,
  onInspectDate,
}: RecordsLeaderboardOverlayProps) {
  const [filter, setFilter] = useState<LeaderboardFilter>('total');
  const [boardTab, setBoardTab] = useState<'days' | 'weeks'>('days');
  const [expandedDayISO, setExpandedDayISO] = useState<string | null>(null);
  const [expandedWeekISO, setExpandedWeekISO] = useState<string | null>(null);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const records = useMemo(
    () =>
      computeStudyRecords(
        todayISO,
        slots,
        dailyLogs,
        papers,
        fridayAnchor,
        fridayOverrides,
      ),
    [todayISO, slots, dailyLogs, papers, fridayAnchor, fridayOverrides],
  );

  const rankedDays = useMemo(
    () => rankDayRecords(records.allDays, filter),
    [records.allDays, filter],
  );
  const rankedWeeks = useMemo(
    () => rankWeekRecords(records.allWeeks, filter),
    [records.allWeeks, filter],
  );

  const bestDay = rankedDays[0] ?? null;
  const bestWeek = rankedWeeks[0] ?? null;

  const todayMetricMins = getMetricMinutesForDay(records.todayEntry, filter);
  const todayRankIdx = rankedDays.findIndex((r) => r.item.dateISO === todayISO);
  const todayRank = todayRankIdx >= 0 ? todayRankIdx + 1 : null;

  const currentWeekMetricMins = getMetricMinutesForWeek(records.currentWeekEntry, filter);
  const currentWeekRankIdx = rankedWeeks.findIndex(
    (r) => r.item.weekStartISO === records.currentWeekEntry.weekStartISO,
  );
  const currentWeekRank = currentWeekRankIdx >= 0 ? currentWeekRankIdx + 1 : null;

  const fMeta = FILTER_META[filter];
  const activeFilterLabel =
    FILTER_OPTIONS.find((o) => o.id === filter)?.label ?? 'All';

  const allTimeStats = useMemo(() => {
    let filteredMins = 0;
    let totalSelfMins = 0;
    let totalClassMins = 0;
    let totalPaperMins = 0;
    let activeDays = 0;
    let sessionCount = 0;
    let earliestDay: DayRecordEntry | null = null;
    const subjectMins: Record<SubjectId, number> = {
      biology: 0,
      physics: 0,
      chemistry: 0,
      other: 0,
    };

    for (const d of records.allDays) {
      totalSelfMins += d.selfMins;
      totalClassMins += d.classMins;
      totalPaperMins += d.paperMins;

      const metric = getMetricMinutesForDay(d, filter);
      if (metric > 0) {
        filteredMins += metric;
        activeDays += 1;
        if (!earliestDay || d.dateISO < earliestDay.dateISO) {
          earliestDay = d;
        }
      }

      for (const ses of d.sessions) {
        const matches =
          filter === 'total' ||
          (filter === 'class' && ses.category === 'class') ||
          (filter === 'self-study' && ses.category !== 'class');
        if (!matches) continue;
        sessionCount += 1;
        const key: SubjectId = ses.subject in subjectMins ? ses.subject : 'other';
        subjectMins[key] += ses.minutes;
      }
    }

    const activeWeeks = records.allWeeks.filter(
      (w) => getMetricMinutesForWeek(w, filter) > 0,
    ).length;

    const avgPerActiveDay = activeDays > 0 ? Math.round(filteredMins / activeDays) : 0;
    const avgPerWeek = activeWeeks > 0 ? Math.round(filteredMins / activeWeeks) : 0;

    const subjectRows = SUBJECT_ORDER.map((id) => ({
      id,
      minutes: subjectMins[id],
      label: SUBJECT_META[id]?.short ?? id,
      bar: SUBJECT_META[id]?.bar ?? 'bg-violet-500',
    })).filter((row) => row.minutes > 0);
    subjectRows.sort((a, b) => b.minutes - a.minutes);

    const totalSubjectMins = subjectRows.reduce((sum, r) => sum + r.minutes, 0);

    return {
      filteredMins,
      totalSelfMins,
      totalClassMins,
      totalPaperMins,
      activeDays,
      activeWeeks,
      avgPerActiveDay,
      avgPerWeek,
      sessionCount,
      earliestLabel: earliestDay ? `Since ${earliestDay.shortDate}` : 'All History',
      subjectRows,
      totalSubjectMins,
      decimalHours: (filteredMins / 60).toFixed(filteredMins >= 600 ? 0 : 1),
    };
  }, [records.allDays, records.allWeeks, filter]);

  if (!open || typeof document === 'undefined') return null;

  const renderSplitBar = (selfMins: number, classMins: number) => {
    const sum = selfMins + classMins;
    const selfPct = sum > 0 ? Math.round((selfMins / sum) * 100) : 0;
    const classPct = sum > 0 ? 100 - selfPct : 0;
    return (
      <div className="mt-2.5">
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-blue-950/10 dark:bg-white/10">
          {selfPct > 0 && (
            <div
              style={{ width: `${selfPct}%` }}
              className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-[width] duration-300"
            />
          )}
          {classPct > 0 && (
            <div
              style={{ width: `${classPct}%` }}
              className="h-full bg-gradient-to-r from-amber-500 to-orange-400 transition-[width] duration-300"
            />
          )}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="tabular-nums">Self {formatCompactHours(selfMins)}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <span className="tabular-nums">Class {formatCompactHours(classMins)}</span>
          </span>
        </div>
      </div>
    );
  };

  const renderDayRow = (entry: { rank: number; item: DayRecordEntry; metricMins: number }) => {
    const { rank, item, metricMins } = entry;
    const rStyle = getRankBadgeStyle(rank);
    const RankIcon = rStyle.Icon;
    const expanded = expandedDayISO === item.dateISO;

    return (
      <div
        key={item.dateISO}
        className={`ios-glass-tile overflow-hidden rounded-[24px] border transition-colors ${rStyle.ring}`}
      >
        <button
          type="button"
          onClick={() => {
            haptics.tick();
            setExpandedDayISO((prev) => (prev === item.dateISO ? null : item.dateISO));
          }}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold tabular-nums ${rStyle.badge}`}
            >
              {rank <= 3 ? <RankIcon className="h-4 w-4" /> : `#${rank}`}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-sm font-bold text-[#07142B] dark:text-white">
                  {item.fullDate}
                </span>
                {item.isToday && (
                  <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-white dark:bg-cyan-400 dark:text-[#04143B]">
                    Today
                  </span>
                )}
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${item.grade.badgeClass}`}
                >
                  {item.grade.letter}
                </span>
              </div>

              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                <span className="tabular-nums">
                  Self {formatCompactHours(item.selfMins)} · Class {formatCompactHours(item.classMins)}
                </span>
                <span className="tabular-nums opacity-80">
                  {item.completionPct}% done
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="text-right">
              <p className={`tabular-nums text-base font-extrabold ${fMeta.accentText}`}>
                {formatCompactHours(metricMins)}
              </p>
              <p className="tabular-nums text-[10px] font-semibold text-[#0B234A]/60 dark:text-sky-200/65">
                #{rank}
              </p>
            </div>
            {expanded ? (
              <ChevronUp className="h-4 w-4 text-[#0B234A]/60 dark:text-sky-200/70" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#0B234A]/60 dark:text-sky-200/70" />
            )}
          </div>
        </button>

        {expanded && (
          <div className="border-t border-blue-950/10 px-4 pb-3.5 pt-2.5 dark:border-white/10">
            {item.sessions.length === 0 ? (
              <p className="text-xs text-[#0B234A]/70 dark:text-sky-200/75">
                Logged {formatCompactHours(item.totalMins)} from saved daily history.
              </p>
            ) : (
              <div className="space-y-1.5">
                {item.sessions.map((ses) => {
                  const sMeta = SUBJECT_META[ses.subject] ?? SUBJECT_META.other;
                  const dimmed =
                    (filter === 'class' && ses.category !== 'class') ||
                    (filter === 'self-study' && ses.category === 'class');
                  return (
                    <div
                      key={ses.id}
                      className={`ios-glass-control flex items-center justify-between gap-2 rounded-[16px] px-3 py-2 text-xs ${
                        dimmed ? 'opacity-50' : ''
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${sMeta.bar}`} />
                        <span className="truncate font-semibold text-[#07142B] dark:text-white">
                          {ses.title}
                        </span>
                        <span className="shrink-0 rounded-full bg-blue-950/8 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[#0B234A]/70 dark:bg-white/10 dark:text-sky-200/80">
                          {ses.category === 'class'
                            ? 'Class'
                            : ses.category === 'paper'
                              ? 'Paper'
                              : 'Self'}
                        </span>
                        {ses.isPartial && (
                          <span className="shrink-0 text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                            Partial
                          </span>
                        )}
                      </div>
                      <span className="tabular-nums shrink-0 font-bold text-[#07142B] dark:text-sky-100">
                        {formatCompactHours(ses.minutes)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {onInspectDate && (
              <div className="mt-2.5 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onInspectDate(item.dateISO);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-blue-600/12 px-3 py-1.5 text-[11px] font-bold text-blue-700 transition-transform active:scale-95 dark:bg-cyan-400/15 dark:text-cyan-200"
                >
                  <span>Open Day in Overview</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderWeekRow = (entry: { rank: number; item: WeekRecordEntry; metricMins: number }) => {
    const { rank, item, metricMins } = entry;
    const rStyle = getRankBadgeStyle(rank);
    const RankIcon = rStyle.Icon;
    const expanded = expandedWeekISO === item.weekStartISO;
    const maxDayMins = Math.max(
      60,
      ...item.days.map((d) => getMetricMinutesForBar(d, filter)),
    );

    return (
      <div
        key={item.weekStartISO}
        className={`ios-glass-tile overflow-hidden rounded-[24px] border transition-colors ${rStyle.ring}`}
      >
        <button
          type="button"
          onClick={() => {
            haptics.tick();
            setExpandedWeekISO((prev) =>
              prev === item.weekStartISO ? null : item.weekStartISO,
            );
          }}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold tabular-nums ${rStyle.badge}`}
            >
              {rank <= 3 ? <RankIcon className="h-4 w-4" /> : `#${rank}`}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-sm font-bold text-[#07142B] dark:text-white">
                  {item.rangeLabel}
                </span>
                {item.isCurrentWeek && (
                  <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-white dark:bg-cyan-400 dark:text-[#04143B]">
                    This Week
                  </span>
                )}
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${item.grade.badgeClass}`}
                >
                  {item.grade.letter}
                </span>
              </div>

              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                <span className="tabular-nums">
                  Self {formatCompactHours(item.selfMins)} · Class {formatCompactHours(item.classMins)}
                </span>
                <span className="tabular-nums opacity-80">
                  {item.activeDaysCount}/7 days · {formatCompactHours(item.avgActiveDayMins)}/day avg
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="text-right">
              <p className={`tabular-nums text-base font-extrabold ${fMeta.accentText}`}>
                {formatCompactHours(metricMins)}
              </p>
              <p className="tabular-nums text-[10px] font-semibold text-[#0B234A]/60 dark:text-sky-200/65">
                #{rank}
              </p>
            </div>
            {expanded ? (
              <ChevronUp className="h-4 w-4 text-[#0B234A]/60 dark:text-sky-200/70" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#0B234A]/60 dark:text-sky-200/70" />
            )}
          </div>
        </button>

        {expanded && (
          <div className="border-t border-blue-950/10 px-4 pb-4 pt-3 dark:border-white/10">
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {item.days.map((bar) => {
                const valMins = getMetricMinutesForBar(bar, filter);
                const barPct = valMins > 0 ? Math.max(10, Math.round((valMins / maxDayMins) * 100)) : 4;
                const hoursLabel =
                  valMins >= 60
                    ? `${(valMins / 60).toFixed(valMins % 60 === 0 ? 0 : 1)}h`
                    : valMins > 0
                      ? `${valMins}m`
                      : '–';

                const clickable = Boolean(onInspectDate);
                return (
                  <button
                    key={bar.dateISO}
                    type="button"
                    disabled={!clickable}
                    onClick={() => {
                      if (!onInspectDate) return;
                      haptics.tap();
                      onInspectDate(bar.dateISO);
                    }}
                    title={`${bar.day} ${bar.shortDate}: ${formatCompactHours(valMins)}`}
                    className={`flex flex-col items-center gap-1 rounded-[14px] p-1 transition-colors ${
                      clickable ? 'hover:bg-blue-500/10 active:scale-95' : ''
                    }`}
                  >
                    <span className="tabular-nums text-[10px] font-bold text-[#07142B] dark:text-sky-100">
                      {hoursLabel}
                    </span>
                    <div className="flex h-20 w-full items-end rounded-[12px] bg-blue-950/10 p-1 dark:bg-white/10">
                      <div
                        style={{ height: `${barPct}%` }}
                        className={`w-full rounded-[8px] transition-[height] duration-300 ${
                          valMins > 0
                            ? `bg-gradient-to-t ${fMeta.barClass}`
                            : 'bg-blue-950/10 dark:bg-white/10'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-bold ${
                        bar.isToday
                          ? 'text-blue-700 dark:text-cyan-300'
                          : 'text-[#0B234A]/70 dark:text-sky-200/75'
                      }`}
                    >
                      {bar.day}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-center text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
              {onInspectDate
                ? 'Tap any day bar above to open its breakdown in Overview.'
                : 'Daily distribution across Monday – Sunday (school hours excluded).'}
            </p>
          </div>
        )}
      </div>
    );
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Study Records and Leaderboard"
      className="animate-overlay-in sheet-scroll fixed inset-0 z-[73] overflow-y-auto overscroll-contain bg-[#EAF2FF]/[0.97] text-[#07142B] dark:bg-[#03091B]/[0.97] dark:text-white"
    >
      {/* Ambient Halo */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="arctic-grid-bg absolute inset-0 opacity-70" />
        <div
          className="absolute left-1/2 top-[-140px] h-[420px] w-[520px] -translate-x-1/2 rounded-full opacity-70"
          style={{
            background:
              filter === 'class'
                ? 'radial-gradient(circle, rgba(245,158,11,0.22) 0%, rgba(37,99,235,0) 70%)'
                : filter === 'self-study'
                  ? 'radial-gradient(circle, rgba(16,185,129,0.22) 0%, rgba(37,99,235,0) 70%)'
                  : 'radial-gradient(circle, rgba(56,189,248,0.26) 0%, rgba(37,99,235,0) 70%)',
          }}
        />
      </div>

      {/* Sticky TopBar */}
      <header className="ios-glass-topbar sticky top-0 z-20">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-2 px-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => {
              haptics.tick();
              onClose();
            }}
            className="ios-glass-control inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#07142B] transition-transform active:scale-95 dark:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <Trophy className="h-4 w-4 shrink-0 text-amber-500" />
            <span className="font-brand truncate text-sm font-bold tracking-tight text-[#07142B] dark:text-white sm:text-base">
              Records &amp; Leaderboard
            </span>
          </div>

          <span className="ios-glass-control hidden shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold text-[#0B234A]/75 dark:text-sky-200/80 sm:inline-flex">
            <GraduationCap className="h-3.5 w-3.5 opacity-75" />
            <span>School Excluded</span>
          </span>
          <div className="w-12 sm:hidden" aria-hidden="true" />
        </div>
      </header>

      <div className="relative z-10 mx-auto max-w-4xl space-y-4 px-3.5 pb-20 pt-4 sm:px-6">
        {/* Global Category Filter */}
        <section className="ios-glass rounded-[28px] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-bold text-[#07142B] dark:text-white sm:text-base">
                {fMeta.title}
              </h1>
              <InfoTip title={fMeta.title} text={fMeta.subtitle} />
            </div>
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold ${fMeta.pillClass}`}>
              {filter === 'class' ? (
                <BookOpen className="h-3 w-3" />
              ) : filter === 'self-study' ? (
                <Flame className="h-3 w-3" />
              ) : (
                <Layers className="h-3 w-3" />
              )}
              <span>{rankedDays.length} days · {rankedWeeks.length} weeks</span>
            </span>
          </div>

          <LiquidSegmentedControl
            options={FILTER_OPTIONS}
            value={filter}
            onChange={(val) => {
              haptics.tick();
              setFilter(val);
              setExpandedDayISO(null);
              setExpandedWeekISO(null);
            }}
            size="md"
            className="mt-3"
          />
        </section>

        {/* All-Time Stats Summary */}
        <section className="ios-glass-hero rounded-[28px] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <BarChart3 className={`h-4 w-4 ${fMeta.accentText}`} />
              <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#07142B] dark:text-white">
                All-Time Stats
              </h2>
              <InfoTip
                title="All-Time Stats"
                text="Cumulative totals across every logged day, paper, and session for the active filter (Total Hours, Class Hours, or Self-Study). School hours are excluded."
              />
            </div>
            <span className="ios-glass-control inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold text-[#0B234A]/75 dark:text-sky-200/80">
              <span>{allTimeStats.earliestLabel}</span>
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <p className={`tabular-nums text-3xl font-extrabold tracking-tight sm:text-4xl ${fMeta.accentText}`}>
                {formatCompactHours(allTimeStats.filteredMins)}
              </p>
              <span className="tabular-nums text-xs font-bold text-[#0B234A]/65 dark:text-sky-200/75">
                {allTimeStats.decimalHours}h total
              </span>
            </div>
            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${fMeta.pillClass}`}>
              {activeFilterLabel}
            </span>
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="ios-glass-control rounded-[18px] px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/65">
                Active Days
              </p>
              <p className="tabular-nums mt-0.5 text-base font-extrabold text-[#07142B] dark:text-white">
                {allTimeStats.activeDays}
              </p>
            </div>
            <div className="ios-glass-control rounded-[18px] px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/65">
                Daily Avg
              </p>
              <p className="tabular-nums mt-0.5 text-base font-extrabold text-[#07142B] dark:text-white">
                {formatCompactHours(allTimeStats.avgPerActiveDay)}
              </p>
            </div>
            <div className="ios-glass-control rounded-[18px] px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/65">
                Weekly Avg
              </p>
              <p className="tabular-nums mt-0.5 text-base font-extrabold text-[#07142B] dark:text-white">
                {formatCompactHours(allTimeStats.avgPerWeek)}
              </p>
            </div>
            <div className="ios-glass-control rounded-[18px] px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/65">
                Sessions
              </p>
              <p className="tabular-nums mt-0.5 text-base font-extrabold text-[#07142B] dark:text-white">
                {allTimeStats.sessionCount}
              </p>
            </div>
          </div>

          {filter === 'total' &&
            renderSplitBar(allTimeStats.totalSelfMins, allTimeStats.totalClassMins)}

          {filter === 'self-study' && allTimeStats.totalPaperMins > 0 && (
            <div className="mt-2.5 flex items-center justify-between rounded-[14px] bg-blue-950/[0.04] px-3 py-1.5 text-[11px] font-semibold text-[#0B234A]/75 dark:bg-white/[0.05] dark:text-sky-200/80">
              <span>Includes past papers</span>
              <span className="tabular-nums font-bold text-emerald-700 dark:text-emerald-300">
                {formatCompactHours(allTimeStats.totalPaperMins)}
              </span>
            </div>
          )}

          {allTimeStats.totalSubjectMins > 0 && (
            <div className="mt-3 border-t border-blue-950/10 pt-3 dark:border-white/10">
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-blue-950/10 dark:bg-white/10">
                {allTimeStats.subjectRows.map((row) => {
                  const pct = (row.minutes / allTimeStats.totalSubjectMins) * 100;
                  return (
                    <div
                      key={row.id}
                      style={{ width: `${pct}%` }}
                      className={`h-full transition-[width] duration-300 ${row.bar}`}
                    />
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[10.5px] font-semibold text-[#0B234A]/80 dark:text-sky-200/85">
                {allTimeStats.subjectRows.map((row) => {
                  const pct = Math.round((row.minutes / allTimeStats.totalSubjectMins) * 100);
                  return (
                    <span key={row.id} className="inline-flex items-center gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${row.bar}`} />
                      <span>{row.label}</span>
                      <span className="tabular-nums font-bold text-[#07142B] dark:text-white">
                        {formatCompactHours(row.minutes)}
                      </span>
                      <span className="tabular-nums opacity-65">{pct}%</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Dual Champion Spotlight: Best Day & Best Week */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Best Day Champion Card */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              haptics.tick();
              setBoardTab('days');
              if (bestDay) setExpandedDayISO(bestDay.item.dateISO);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setBoardTab('days');
                if (bestDay) setExpandedDayISO(bestDay.item.dateISO);
              }
            }}
            className="ios-glass-hero cursor-pointer rounded-[28px] border border-amber-400/55 p-4 text-left transition-transform duration-150 active:scale-[0.99] sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                <Crown className="h-4 w-4" />
                <span>Best Day</span>
              </span>
              {bestDay && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10.5px] font-extrabold ${bestDay.item.grade.badgeClass}`}
                >
                  Grade {bestDay.item.grade.letter}
                </span>
              )}
            </div>

            {bestDay ? (
              <>
                <div className="mt-2.5 flex items-baseline justify-between gap-2">
                  <p className="tabular-nums text-3xl font-extrabold tracking-tight text-[#07142B] dark:text-white">
                    {formatCompactHours(bestDay.metricMins)}
                  </p>
                  <span className="text-xs font-bold text-[#0B234A]/80 dark:text-sky-100">
                    {bestDay.item.fullDate}
                  </span>
                </div>

                {renderSplitBar(bestDay.item.selfMins, bestDay.item.classMins)}

                <div className="mt-3 flex items-center justify-between gap-2 rounded-[16px] bg-blue-950/[0.05] px-3 py-2 text-[11px] dark:bg-white/[0.06]">
                  {bestDay.item.isToday ? (
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Today holds your #1 all-time record!</span>
                    </span>
                  ) : (
                    <>
                      <span className="tabular-nums font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                        Today: {formatCompactHours(todayMetricMins)}
                        {todayRank ? ` (#${todayRank})` : ''}
                      </span>
                      <span className="tabular-nums font-bold text-blue-700 dark:text-cyan-300">
                        {formatCompactHours(Math.max(1, bestDay.metricMins + 1 - todayMetricMins))} to beat
                      </span>
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="mt-4 py-4 text-xs text-[#0B234A]/70 dark:text-sky-200/75">
                No {fMeta.title.toLowerCase()} logged yet.
              </div>
            )}
          </div>

          {/* Best Week Champion Card */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              haptics.tick();
              setBoardTab('weeks');
              if (bestWeek) setExpandedWeekISO(bestWeek.item.weekStartISO);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setBoardTab('weeks');
                if (bestWeek) setExpandedWeekISO(bestWeek.item.weekStartISO);
              }
            }}
            className="ios-glass-hero cursor-pointer rounded-[28px] border border-cyan-400/55 p-4 text-left transition-transform duration-150 active:scale-[0.99] sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-blue-700 dark:text-cyan-300">
                <Trophy className="h-4 w-4" />
                <span>Best Week</span>
              </span>
              {bestWeek && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10.5px] font-extrabold ${bestWeek.item.grade.badgeClass}`}
                >
                  Week {bestWeek.item.grade.letter}
                </span>
              )}
            </div>

            {bestWeek ? (
              <>
                <div className="mt-2.5 flex items-baseline justify-between gap-2">
                  <p className="tabular-nums text-3xl font-extrabold tracking-tight text-[#07142B] dark:text-white">
                    {formatCompactHours(bestWeek.metricMins)}
                  </p>
                  <span className="text-xs font-bold text-[#0B234A]/80 dark:text-sky-100">
                    {bestWeek.item.rangeLabel}
                  </span>
                </div>

                {renderSplitBar(bestWeek.item.selfMins, bestWeek.item.classMins)}

                <div className="mt-3 flex items-center justify-between gap-2 rounded-[16px] bg-blue-950/[0.05] px-3 py-2 text-[11px] dark:bg-white/[0.06]">
                  {bestWeek.item.isCurrentWeek ? (
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>This week holds your #1 all-time record!</span>
                    </span>
                  ) : (
                    <>
                      <span className="tabular-nums font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                        This Wk: {formatCompactHours(currentWeekMetricMins)}
                        {currentWeekRank ? ` (#${currentWeekRank})` : ''}
                      </span>
                      <span className="tabular-nums font-bold text-blue-700 dark:text-cyan-300">
                        {formatCompactHours(Math.max(1, bestWeek.metricMins + 1 - currentWeekMetricMins))} to beat
                      </span>
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="mt-4 py-4 text-xs text-[#0B234A]/70 dark:text-sky-200/75">
                No weekly {fMeta.title.toLowerCase()} logged yet.
              </div>
            )}
          </div>
        </section>

        {/* Ranked Leaderboard Lists */}
        <section className="ios-glass rounded-[30px] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
              <h2 className="text-sm font-bold text-[#07142B] dark:text-white">
                {boardTab === 'days' ? 'Top Days Leaderboard' : 'Top Weeks Leaderboard'}
              </h2>
            </div>

            <span className="ios-glass-control inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold text-[#0B234A]/80 dark:text-sky-200">
              <Clock className="h-3 w-3" />
              {boardTab === 'days' ? (
                <span className="tabular-nums">
                  {todayRank ? `Today is #${todayRank} (${formatCompactHours(todayMetricMins)})` : 'Today: unranked (0m)'}
                </span>
              ) : (
                <span className="tabular-nums">
                  {currentWeekRank
                    ? `This Week is #${currentWeekRank} (${formatCompactHours(currentWeekMetricMins)})`
                    : 'This Week: unranked (0m)'}
                </span>
              )}
            </span>
          </div>

          <LiquidSegmentedControl
            options={[
              { id: 'days', label: `Top Days (${rankedDays.length})` },
              { id: 'weeks', label: `Top Weeks (${rankedWeeks.length})` },
            ]}
            value={boardTab}
            onChange={(val) => {
              haptics.tick();
              setBoardTab(val);
            }}
            size="md"
            className="mt-3"
          />

          <div className="mt-3.5 space-y-2.5">
            {boardTab === 'days' ? (
              rankedDays.length === 0 ? (
                <div className="ios-glass-control rounded-[22px] px-5 py-10 text-center">
                  <Trophy className="mx-auto h-7 w-7 text-[#0B234A]/35 dark:text-sky-200/40" />
                  <p className="mt-2 text-xs font-bold text-[#07142B] dark:text-white">
                    No {fMeta.title.toLowerCase()} recorded yet
                  </p>
                  <p className="mt-1 text-[11px] text-[#0B234A]/68 dark:text-sky-200/75">
                    Log sessions on your timetable to rank top days.
                  </p>
                </div>
              ) : (
                rankedDays.map(renderDayRow)
              )
            ) : rankedWeeks.length === 0 ? (
              <div className="ios-glass-control rounded-[22px] px-5 py-10 text-center">
                <Trophy className="mx-auto h-7 w-7 text-[#0B234A]/35 dark:text-sky-200/40" />
                <p className="mt-2 text-xs font-bold text-[#07142B] dark:text-white">
                  No weekly {fMeta.title.toLowerCase()} recorded yet
                </p>
                <p className="mt-1 text-[11px] text-[#0B234A]/68 dark:text-sky-200/75">
                  Logged sessions group into Mon–Sun weeks automatically.
                </p>
              </div>
            ) : (
              rankedWeeks.map(renderWeekRow)
            )}
          </div>
        </section>
      </div>
    </div>,
    document.body,
  );
});
