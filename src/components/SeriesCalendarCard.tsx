import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { StudyTask, TimetableSlot } from '../types';
import {
  formatShortDateISO,
  parseISODateLocal,
  toISODate,
} from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import { formatDuration, formatTime12h } from '../utils/timeUtils';
import { InfoTip } from './FluidControls';
import { StatusPill, UnifiedStatusKind } from './SeriesSessionPrimitives';

export interface SeriesCalendarSessionItem {
  slot: TimetableSlot;
  orderNum: number;
  dateISO?: string;
  durationMins: number;
  loggedMins: number;
  isQueued: boolean;
  isDone: boolean;
  status: 'completed' | 'partial' | 'overdue' | 'upcoming' | 'queued';
  seasonId?: string;
  seasonNumber?: number;
  seasonTitle?: string;
  seasonSessionIndex?: number;
  seasonColor?: string;
}

interface SeriesCalendarCardProps {
  task: StudyTask;
  sessions: SeriesCalendarSessionItem[];
  todayISO: string;
  accentHex: string;
  onSelectSessionInList: (slotId: string) => void;
  onStartFocusSession?: (slot: TimetableSlot) => void;
  onOpenPartialModal: (slot: TimetableSlot, currentLoggedMins: number) => void;
  onUnscheduleSlot?: (slotId: string) => void;
  onSuggestSlot: (task: StudyTask, seriesOrder?: number, targetSession?: TimetableSlot) => void;
  onManualSlot?: (
    task: StudyTask,
    seriesOrder?: number,
    targetSession?: TimetableSlot,
    prefillDateISO?: string,
  ) => void;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(59, 130, 246, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return `rgba(59, 130, 246, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const SeriesCalendarCard = memo(function SeriesCalendarCard({
  task,
  sessions,
  todayISO,
  accentHex,
  onSelectSessionInList,
  onStartFocusSession,
  onOpenPartialModal,
  onUnscheduleSlot,
  onSuggestSlot,
  onManualSlot,
}: SeriesCalendarCardProps) {
  const initialDateISO = useMemo(() => {
    const firstUpcoming = sessions.find((s) => !s.isQueued && !s.isDone && s.dateISO);
    if (firstUpcoming?.dateISO) return firstUpcoming.dateISO;
    const firstScheduled = sessions.find((s) => !s.isQueued && s.dateISO);
    if (firstScheduled?.dateISO) return firstScheduled.dateISO;
    if (task.deadlineISO) return task.deadlineISO;
    return todayISO;
  }, [sessions, task.deadlineISO, todayISO]);

  const [viewYear, setViewYear] = useState<number>(() =>
    parseISODateLocal(initialDateISO).getFullYear(),
  );
  const [viewMonth, setViewMonth] = useState<number>(() =>
    parseISODateLocal(initialDateISO).getMonth(),
  );
  const [selectedDateISO, setSelectedDateISO] = useState<string>(initialDateISO);

  const [seasonFilterId, setSeasonFilterId] = useState<string>('all');

  useEffect(() => {
    const d = parseISODateLocal(initialDateISO);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDateISO(initialDateISO);
    setSeasonFilterId('all');
  }, [task.id]);

  const seasonOptions = useMemo(() => {
    const map = new Map<string, { id: string; num: number; title: string; color: string }>();
    for (const s of sessions) {
      if (!s.seasonId || !s.seasonNumber) continue;
      if (!map.has(s.seasonId)) {
        map.set(s.seasonId, {
          id: s.seasonId,
          num: s.seasonNumber,
          title: s.seasonTitle || `Season ${s.seasonNumber}`,
          color: s.seasonColor || accentHex,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.num - b.num);
  }, [sessions, accentHex]);

  const visibleSessions = useMemo(
    () =>
      seasonFilterId === 'all' || seasonOptions.length === 0
        ? sessions
        : sessions.filter((s) => s.seasonId === seasonFilterId),
    [sessions, seasonFilterId, seasonOptions.length],
  );

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, SeriesCalendarSessionItem[]>();
    for (const s of visibleSessions) {
      if (s.isQueued || !s.dateISO) continue;
      const list = map.get(s.dateISO) ?? [];
      list.push(s);
      map.set(s.dateISO, list);
    }
    return map;
  }, [visibleSessions]);

  const queuedSessions = useMemo(
    () => visibleSessions.filter((s) => s.isQueued && !s.isDone),
    [visibleSessions],
  );
  const nextQueued = queuedSessions[0] ?? null;

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ dateISO: string; dayNum: number; inCurrentMonth: boolean }> = [];

    for (let i = 0; i < startWeekday; i++) {
      const d = new Date(viewYear, viewMonth, 1 - (startWeekday - i));
      cells.push({
        dateISO: toISODate(d),
        dayNum: d.getDate(),
        inCurrentMonth: false,
      });
    }
    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const d = new Date(viewYear, viewMonth, dayNum);
      cells.push({
        dateISO: toISODate(d),
        dayNum,
        inCurrentMonth: true,
      });
    }
    const trailing = (7 - (cells.length % 7)) % 7;
    for (let i = 1; i <= trailing; i++) {
      const d = new Date(viewYear, viewMonth + 1, i);
      cells.push({
        dateISO: toISODate(d),
        dayNum: d.getDate(),
        inCurrentMonth: false,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    haptics.tick();
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const jumpToToday = () => {
    haptics.tick();
    const d = parseISODateLocal(todayISO);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDateISO(todayISO);
  };

  const selectedSessions = sessionsByDate.get(selectedDateISO) ?? [];
  const isSelectedDeadline = Boolean(task.deadlineISO && selectedDateISO === task.deadlineISO);
  const isSelectedToday = selectedDateISO === todayISO;

  return (
    <div className="animate-panel-in space-y-4">
      {/* Luxurious Glass Calendar Box with Ambient Glow */}
      <div
        className="ios-glass relative overflow-hidden rounded-[32px] border p-4 shadow-xl sm:p-5"
        style={{
          borderColor: hexToRgba(accentHex, 0.42),
          backgroundImage: `radial-gradient(130% 90% at 15% 0%, ${hexToRgba(accentHex, 0.22)} 0%, ${hexToRgba(accentHex, 0.05)} 48%, transparent 72%)`,
        }}
      >
        <span
          aria-hidden="true"
          className="absolute -right-12 -top-12 h-36 w-36 rounded-full blur-2xl opacity-40 pointer-events-none"
          style={{ backgroundColor: accentHex }}
        />

        {/* Header Navigation */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-brand text-base font-extrabold tracking-tight text-[#07142B] dark:text-white">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </h3>
            <p className="mt-0.5 text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
              {sessions.length - queuedSessions.length} of {sessions.length} sessions scheduled · {queuedSessions.length} queued
              {task.deadlineISO ? ` · Due ${formatShortDateISO(task.deadlineISO)}` : ''}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={jumpToToday}
              className="ios-glass-control tactile-press min-h-[32px] rounded-full px-3 text-[11px] font-bold text-[#07142B] dark:text-sky-100"
            >
              Today
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="ios-glass-control tactile-press inline-flex h-[32px] w-[32px] items-center justify-center rounded-full text-[#07142B] dark:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="ios-glass-control tactile-press inline-flex h-[32px] w-[32px] items-center justify-center rounded-full text-[#07142B] dark:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Optional Season Filter Strip */}
        {seasonOptions.length > 0 && (
          <div className="relative z-10 mt-3 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                setSeasonFilterId('all');
              }}
              className={`min-h-[28px] rounded-full px-3 text-[10.5px] font-bold transition-colors ${
                seasonFilterId === 'all'
                  ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                  : 'ios-glass-control text-[#0B234A]/75 dark:text-sky-200/80'
              }`}
            >
              All Seasons
            </button>
            {seasonOptions.map((opt) => {
              const active = seasonFilterId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setSeasonFilterId(opt.id);
                  }}
                  style={active ? { backgroundColor: opt.color } : undefined}
                  className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-full px-3 text-[10.5px] font-bold transition-colors ${
                    active
                      ? 'text-white shadow-sm'
                      : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100'
                  }`}
                >
                  {!active && (
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: opt.color }}
                    />
                  )}
                  <span className="max-w-[120px] truncate">{opt.title}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Weekday Labels */}
        <div className="relative z-10 mt-4 grid grid-cols-7 gap-1.5 text-center">
          {WEEKDAY_LABELS.map((wd) => (
            <div
              key={wd}
              className="py-1 text-[10px] font-bold uppercase tracking-wider text-[#0B234A]/55 dark:text-sky-200/60"
            >
              {wd}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="relative z-10 mt-1.5 grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell) => {
            const dayItems = sessionsByDate.get(cell.dateISO) ?? [];
            const hasItems = dayItems.length > 0;
            const isSelected = cell.dateISO === selectedDateISO;
            const isToday = cell.dateISO === todayISO;
            const isDeadline = Boolean(task.deadlineISO && cell.dateISO === task.deadlineISO);
            const allDone = hasItems && dayItems.every((x) => x.isDone);
            const anyOverdue = dayItems.some((x) => x.status === 'overdue');

            const cellBg = isSelected
              ? hexToRgba(accentHex, 0.32)
              : hasItems
                ? allDone
                  ? 'rgba(16, 185, 129, 0.18)'
                  : anyOverdue
                    ? 'rgba(244, 63, 94, 0.16)'
                    : hexToRgba(accentHex, 0.18)
                : undefined;

            const cellBorder = isSelected
              ? accentHex
              : isDeadline
                ? 'rgba(245, 158, 11, 0.85)'
                : isToday
                  ? 'rgba(14, 165, 233, 0.75)'
                  : hasItems
                    ? allDone
                      ? 'rgba(16, 185, 129, 0.55)'
                      : hexToRgba(accentHex, 0.45)
                    : 'rgba(255, 255, 255, 0.25)';

            return (
              <button
                key={cell.dateISO}
                type="button"
                onClick={() => {
                  haptics.tick();
                  setSelectedDateISO(cell.dateISO);
                  if (!cell.inCurrentMonth) {
                    const d = parseISODateLocal(cell.dateISO);
                    setViewYear(d.getFullYear());
                    setViewMonth(d.getMonth());
                  }
                }}
                style={{
                  backgroundColor: cellBg,
                  borderColor: cellBorder,
                }}
                className={`tactile-press relative flex min-h-[58px] flex-col items-center justify-start rounded-[18px] border p-1.5 transition-all duration-200 ${
                  cell.inCurrentMonth
                    ? 'text-[#07142B] dark:text-white'
                    : 'text-[#0B234A]/30 dark:text-sky-200/25'
                } ${isSelected ? 'shadow-md scale-[1.02]' : 'hover:bg-white/40 dark:hover:bg-white/[0.08]'}`}
              >
                <span
                  className={`tabular-nums text-xs leading-none ${
                    isToday || isSelected ? 'font-extrabold' : 'font-semibold'
                  }`}
                >
                  {cell.dayNum}
                </span>

                {isDeadline && (
                  <span
                    aria-label="Deadline"
                    className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500 shadow-xs"
                  />
                )}

                {hasItems && (
                  <div className="mt-1.5 flex w-full flex-col items-center gap-1">
                    {dayItems.slice(0, 2).map((item) => {
                      const badgeBg = item.isDone
                        ? '#10B981'
                        : item.status === 'overdue'
                          ? '#F43F5E'
                          : item.status === 'partial'
                            ? '#F59E0B'
                            : item.seasonColor || accentHex;
                      const pillText =
                        item.seasonNumber && item.seasonSessionIndex
                          ? `S${item.seasonNumber}·${item.seasonSessionIndex}`
                          : `S${item.orderNum}`;
                      return (
                        <span
                          key={item.slot.id}
                          style={{ backgroundColor: badgeBg }}
                          className="inline-flex h-[15px] min-w-[24px] items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none text-white shadow-xs"
                        >
                          {pillText}
                        </span>
                      );
                    })}
                    {dayItems.length > 2 && (
                      <span className="text-[8.5px] font-extrabold leading-none text-[#0B234A]/70 dark:text-sky-200/80">
                        +{dayItems.length - 2}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Aesthetic Status Legend */}
        <div className="relative z-10 mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[10px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70 border-t border-white/30 pt-3 dark:border-sky-300/12">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full shadow-xs" style={{ backgroundColor: accentHex }} />
            <span>Scheduled</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-xs" />
            <span>Completed</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500 shadow-xs" />
            <span>Overdue</span>
          </span>
          {task.deadlineISO && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-amber-500 bg-amber-500/40 shadow-xs" />
              <span>Deadline</span>
            </span>
          )}
        </div>
      </div>

      {/* Selected Day Expanded Drawer */}
      <div
        key={selectedDateISO}
        className="animate-panel-in ios-glass rounded-[28px] border border-white/65 p-4 shadow-lg dark:border-sky-300/22 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <h4 className="font-brand text-sm font-extrabold text-[#07142B] dark:text-white">
              {formatShortDateISO(selectedDateISO)}
            </h4>
            {isSelectedToday && (
              <span className="rounded-full bg-sky-500/18 px-2.5 py-0.5 text-[10px] font-bold text-sky-700 dark:text-cyan-300">
                Today
              </span>
            )}
            {isSelectedDeadline && (
              <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                Deadline Target
              </span>
            )}
          </div>
          <span className="text-[11px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
            {selectedSessions.length === 0
              ? 'No sessions on this date'
              : `${selectedSessions.length} session${selectedSessions.length > 1 ? 's' : ''} booked`}
          </span>
        </div>

        {selectedSessions.length > 0 ? (
          <div className="mt-3 space-y-2.5">
            {selectedSessions.map((item) => {
              const barColor = item.slot.accentColorOverride || item.seasonColor || accentHex;
              const pillStatus: UnifiedStatusKind = item.isDone
                ? 'completed'
                : item.status === 'partial'
                  ? 'partial'
                  : item.status === 'overdue'
                    ? 'overdue'
                    : 'upcoming';
              const sessionHeading =
                item.seasonTitle && item.seasonSessionIndex
                  ? `${item.seasonTitle} · Session ${item.seasonSessionIndex}`
                  : `Session ${item.orderNum}`;
              return (
                <div
                  key={item.slot.id}
                  className="ios-glass-tile relative overflow-hidden rounded-[22px] border border-white/60 p-3.5 pl-4 shadow-sm dark:border-sky-300/15"
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-2.5 left-2 w-1.5 rounded-full"
                    style={{ backgroundColor: item.isDone ? '#10B981' : barColor }}
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="text-xs font-extrabold tabular-nums"
                          style={{ color: item.isDone ? '#10B981' : barColor }}
                        >
                          {sessionHeading}
                        </span>
                        <StatusPill status={pillStatus} />
                      </div>
                      <p className="mt-1 truncate text-sm font-bold text-[#07142B] dark:text-white">
                        {item.slot.title}
                      </p>
                      <p className="mt-0.5 tabular-nums text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                        {formatTime12h(item.slot.startTime)} – {formatTime12h(item.slot.endTime)} ·{' '}
                        {formatDuration(item.durationMins)}
                        {item.loggedMins > 0 ? ` · Logged ${formatDuration(item.loggedMins)}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {!item.isDone && onStartFocusSession && (
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          onStartFocusSession(item.slot);
                        }}
                        className="tactile-press inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-blue-600 px-3 text-[11px] font-bold text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        <span>Focus Now</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        onSelectSessionInList(item.slot.id);
                      }}
                      className="ios-glass-control tactile-press inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold text-[#07142B] dark:text-white"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit &amp; Notes</span>
                    </button>
                    {!item.isDone && (
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          onOpenPartialModal(
                            item.slot,
                            item.loggedMins || Math.round(item.durationMins / 2),
                          );
                        }}
                        className="tactile-press inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-amber-500/18 px-3 text-[11px] font-semibold text-amber-800 dark:text-amber-200"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Log Partial</span>
                      </button>
                    )}
                    {!item.isDone && onUnscheduleSlot && (
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          onUnscheduleSlot(item.slot.id);
                        }}
                        className="ios-glass-control tactile-press inline-flex min-h-[32px] items-center rounded-full px-3 text-[11px] font-semibold text-sky-800 dark:text-sky-200"
                      >
                        Unschedule
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-3 rounded-[20px] border border-dashed border-white/60 bg-white/20 p-3.5 text-center text-xs text-[#0B234A]/70 dark:border-sky-300/20 dark:bg-sky-950/20 dark:text-sky-200/75">
            No sessions on this date.
          </div>
        )}

        {/* Quick Schedule CTA onto Selected Date */}
        {task.status === 'active' && nextQueued && (() => {
          const nextLbl =
            nextQueued.seasonNumber && nextQueued.seasonSessionIndex
              ? `S${nextQueued.seasonNumber} · Session ${nextQueued.seasonSessionIndex}`
              : `S${nextQueued.orderNum}`;
          const nextBtnColor = nextQueued.seasonColor || accentHex;
          return (
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            {onManualSlot && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onManualSlot(task, nextQueued.orderNum, nextQueued.slot, selectedDateISO);
                }}
                style={{ backgroundColor: nextBtnColor }}
                className="tactile-press inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-full px-4 text-xs font-bold text-white shadow-md"
              >
                <CalendarPlus className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  Schedule {nextLbl} ({formatDuration(nextQueued.durationMins)}) on {formatShortDateISO(selectedDateISO)}
                </span>
              </button>
            )}
            {onSuggestSlot && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onSuggestSlot(task, nextQueued.orderNum, nextQueued.slot);
                }}
                className="ios-glass-control tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-blue-700 dark:text-cyan-300"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Auto-Fit {nextLbl}</span>
              </button>
            )}
          </div>
          );
        })()}
      </div>

      {/* Queued Unscheduled Sessions Pill Strip */}
      {queuedSessions.length > 0 && (
        <div className="ios-glass rounded-[24px] border border-white/55 p-3.5 dark:border-sky-300/18">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#0B234A]/65 dark:text-sky-200/70">
              <span>Queued ({queuedSessions.length})</span>
              <InfoTip
                title="Queued Sessions"
                text={`Tap any queued session to schedule it on ${formatShortDateISO(selectedDateISO)}.`}
              />
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {queuedSessions.map((q) => {
              const qLbl =
                q.seasonNumber && q.seasonSessionIndex
                  ? `S${q.seasonNumber}·${q.seasonSessionIndex}`
                  : `S${q.orderNum}`;
              return (
              <button
                key={q.slot.id}
                type="button"
                onClick={() => {
                  haptics.tap();
                  if (onManualSlot) {
                    onManualSlot(task, q.orderNum, q.slot, selectedDateISO);
                  } else {
                    onSuggestSlot(task, q.orderNum, q.slot);
                  }
                }}
                className="ios-glass-control tactile-press inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#07142B] dark:text-sky-100"
              >
                <span className="font-extrabold" style={{ color: q.seasonColor || accentHex }}>
                  {qLbl}
                </span>
                <span className="max-w-[140px] truncate">{q.slot.title}</span>
                <span className="text-[10px] opacity-75">({formatDuration(q.durationMins)})</span>
              </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
