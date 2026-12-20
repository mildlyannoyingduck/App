import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
  Play,
  RotateCcw,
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

  // Re-center calendar when switching between different series
  useEffect(() => {
    const d = parseISODateLocal(initialDateISO);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDateISO(initialDateISO);
  }, [task.id]);

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, SeriesCalendarSessionItem[]>();
    for (const s of sessions) {
      if (s.isQueued || !s.dateISO) continue;
      const list = map.get(s.dateISO) ?? [];
      list.push(s);
      map.set(s.dateISO, list);
    }
    return map;
  }, [sessions]);

  const queuedSessions = useMemo(
    () => sessions.filter((s) => s.isQueued && !s.isDone),
    [sessions],
  );
  const nextQueued = queuedSessions[0] ?? null;

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = (firstOfMonth.getDay() + 6) % 7; // Mon=0..Sun=6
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
    <div className="animate-panel-in space-y-3">
      {/* Main Mini-Month Liquid Glass Card */}
      <div
        className="ios-glass relative overflow-hidden rounded-[26px] border p-3.5 sm:p-4"
        style={{
          borderColor: hexToRgba(accentHex, 0.34),
          backgroundImage: `radial-gradient(120% 80% at 10% 0%, ${hexToRgba(accentHex, 0.14)} 0%, transparent 56%)`,
        }}
      >
        {/* Header Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-brand text-sm font-bold tracking-tight text-[#07142B] dark:text-white">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </h3>
            <p className="text-[10.5px] text-[#0B234A]/62 dark:text-sky-200/70">
              {sessions.length - queuedSessions.length} dated · {queuedSessions.length} queued
              {task.deadlineISO ? ` · Due ${formatShortDateISO(task.deadlineISO)}` : ''}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={jumpToToday}
              className="ios-glass-control tactile-press min-h-[30px] rounded-full px-2.5 text-[10.5px] font-semibold text-[#07142B] dark:text-sky-100"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="ios-glass-control tactile-press inline-flex h-[30px] w-[30px] items-center justify-center rounded-full text-[#07142B] dark:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="ios-glass-control tactile-press inline-flex h-[30px] w-[30px] items-center justify-center rounded-full text-[#07142B] dark:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Weekday Header */}
        <div className="mt-3 grid grid-cols-7 gap-1 text-center">
          {WEEKDAY_LABELS.map((wd) => (
            <div
              key={wd}
              className="py-1 text-[10px] font-semibold uppercase tracking-wide text-[#0B234A]/52 dark:text-sky-200/55"
            >
              {wd}
            </div>
          ))}
        </div>

        {/* Days Grid */}
        <div className="mt-1 grid grid-cols-7 gap-1">
          {calendarCells.map((cell) => {
            const dayItems = sessionsByDate.get(cell.dateISO) ?? [];
            const hasItems = dayItems.length > 0;
            const isSelected = cell.dateISO === selectedDateISO;
            const isToday = cell.dateISO === todayISO;
            const isDeadline = Boolean(task.deadlineISO && cell.dateISO === task.deadlineISO);
            const allDone = hasItems && dayItems.every((x) => x.isDone);
            const anyOverdue = dayItems.some((x) => x.status === 'overdue');

            const cellBg = isSelected
              ? hexToRgba(accentHex, 0.24)
              : hasItems
                ? allDone
                  ? 'rgba(16, 185, 129, 0.16)'
                  : anyOverdue
                    ? 'rgba(244, 63, 94, 0.14)'
                    : hexToRgba(accentHex, 0.14)
                : undefined;

            const cellBorder = isSelected
              ? accentHex
              : isDeadline
                ? 'rgba(245, 158, 11, 0.72)'
                : isToday
                  ? 'rgba(14, 165, 233, 0.65)'
                  : hasItems
                    ? allDone
                      ? 'rgba(16, 185, 129, 0.45)'
                      : hexToRgba(accentHex, 0.36)
                    : 'transparent';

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
                className={`tactile-press relative flex min-h-[48px] flex-col items-center justify-start rounded-[14px] border p-1 transition-all duration-150 ${
                  cell.inCurrentMonth
                    ? 'text-[#07142B] dark:text-white'
                    : 'text-[#0B234A]/32 dark:text-sky-200/28'
                } ${isSelected ? 'shadow-sm' : 'hover:bg-white/30 dark:hover:bg-white/[0.06]'}`}
              >
                <span
                  className={`tabular-nums text-[11px] leading-none ${
                    isToday || isSelected ? 'font-bold' : 'font-semibold'
                  }`}
                >
                  {cell.dayNum}
                </span>

                {isDeadline && (
                  <span
                    aria-label="Deadline"
                    className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500"
                  />
                )}

                {hasItems && (
                  <div className="mt-1 flex w-full flex-col items-center gap-0.5">
                    {dayItems.slice(0, 2).map((item) => {
                      const badgeBg = item.isDone
                        ? '#10B981'
                        : item.status === 'overdue'
                          ? '#F43F5E'
                          : item.status === 'partial'
                            ? '#F59E0B'
                            : accentHex;
                      return (
                        <span
                          key={item.slot.id}
                          style={{ backgroundColor: badgeBg }}
                          className="inline-flex h-[13px] min-w-[20px] items-center justify-center rounded-full px-1 text-[8.5px] font-bold leading-none text-white shadow-xs"
                        >
                          S{item.orderNum}
                        </span>
                      );
                    })}
                    {dayItems.length > 2 && (
                      <span className="text-[8px] font-bold leading-none text-[#0B234A]/65 dark:text-sky-200/75">
                        +{dayItems.length - 2}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Tiny Legend */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[9.5px] font-medium text-[#0B234A]/60 dark:text-sky-200/65">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: accentHex }} />
            Booked
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Done
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            Overdue
          </span>
          {task.deadlineISO && (
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full border border-amber-500 bg-amber-500/35" />
              Deadline
            </span>
          )}
        </div>
      </div>

      {/* Selected Day Drawer */}
      <div
        key={selectedDateISO}
        className="animate-panel-in ios-glass rounded-[24px] border border-white/55 p-3.5 dark:border-sky-300/18"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <p className="text-xs font-bold text-[#07142B] dark:text-white">
              {formatShortDateISO(selectedDateISO)}
            </p>
            {isSelectedToday && (
              <span className="rounded-full bg-sky-500/16 px-2 py-0.5 text-[9.5px] font-bold text-sky-700 dark:text-cyan-300">
                Today
              </span>
            )}
            {isSelectedDeadline && (
              <span className="rounded-full bg-amber-500/18 px-2 py-0.5 text-[9.5px] font-bold text-amber-700 dark:text-amber-300">
                Deadline
              </span>
            )}
          </div>
          <span className="text-[10.5px] font-medium text-[#0B234A]/60 dark:text-sky-200/65">
            {selectedSessions.length === 0
              ? 'No session scheduled'
              : `${selectedSessions.length} session${selectedSessions.length > 1 ? 's' : ''}`}
          </span>
        </div>

        {selectedSessions.length > 0 ? (
          <div className="mt-2.5 space-y-2">
            {selectedSessions.map((item) => {
              const barColor =
                item.slot.accentColorOverride || accentHex;
              const pillStatus: UnifiedStatusKind = item.isDone
                ? 'completed'
                : item.status === 'partial'
                  ? 'partial'
                  : item.status === 'overdue'
                    ? 'overdue'
                    : 'upcoming';
              return (
                <div
                  key={item.slot.id}
                  className="ios-glass-tile relative overflow-hidden rounded-[18px] p-3 pl-4"
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-2 left-1.5 w-1 rounded-full"
                    style={{ backgroundColor: item.isDone ? '#10B981' : barColor }}
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="text-[10.5px] font-bold tabular-nums"
                          style={{ color: item.isDone ? '#10B981' : barColor }}
                        >
                          S{item.orderNum}
                        </span>
                        <StatusPill status={pillStatus} />
                      </div>
                      <p className="mt-0.5 truncate text-[13px] font-bold text-[#07142B] dark:text-white">
                        {item.slot.title}
                      </p>
                      <p className="mt-0.5 tabular-nums text-[11px] text-[#0B234A]/68 dark:text-sky-200/72">
                        {formatTime12h(item.slot.startTime)} – {formatTime12h(item.slot.endTime)} ·{' '}
                        {formatDuration(item.durationMins)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {!item.isDone && onStartFocusSession && (
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          onStartFocusSession(item.slot);
                        }}
                        className="tactile-press inline-flex min-h-[30px] items-center gap-1 rounded-full bg-blue-600 px-2.5 text-[10.5px] font-bold text-white shadow-xs dark:bg-cyan-400 dark:text-[#04143B]"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        <span>Focus</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        onSelectSessionInList(item.slot.id);
                      }}
                      className="ios-glass-control tactile-press inline-flex min-h-[30px] items-center gap-1 rounded-full px-2.5 text-[10.5px] font-semibold"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Open</span>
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
                        className="tactile-press inline-flex min-h-[30px] items-center gap-1 rounded-full bg-amber-500/15 px-2.5 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Partial</span>
                      </button>
                    )}
                    {!item.isDone && onUnscheduleSlot && (
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          onUnscheduleSlot(item.slot.id);
                        }}
                        className="ios-glass-control tactile-press inline-flex min-h-[30px] items-center rounded-full px-2.5 text-[10.5px] font-semibold"
                      >
                        Unschedule
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {/* Quick schedule CTA onto the selected date */}
        {task.status === 'active' && nextQueued && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {onManualSlot && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onManualSlot(task, nextQueued.orderNum, nextQueued.slot, selectedDateISO);
                }}
                style={{ backgroundColor: accentHex }}
                className="tactile-press inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-[11px] font-bold text-white shadow-sm"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>
                  Schedule S{nextQueued.orderNum} on {formatShortDateISO(selectedDateISO)}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onSuggestSlot(task, nextQueued.orderNum, nextQueued.slot);
              }}
              className="ios-glass-control tactile-press inline-flex min-h-[34px] items-center gap-1 rounded-full px-3 text-[11px] font-semibold text-blue-700 dark:text-cyan-300"
            >
              <Clock className="h-3 w-3" />
              <span>Auto S{nextQueued.orderNum}</span>
            </button>
          </div>
        )}
      </div>

      {/* Queued Sessions Strip */}
      {queuedSessions.length > 0 && (
        <div className="ios-glass rounded-[20px] border border-white/45 px-3 py-2.5 dark:border-sky-300/15">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#0B234A]/58 dark:text-sky-200/62">
            Queued (Tap to schedule)
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {queuedSessions.map((q) => (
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
                className="ios-glass-control tactile-press inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold text-[#07142B] dark:text-sky-100"
              >
                <span className="font-bold" style={{ color: accentHex }}>
                  S{q.orderNum}
                </span>
                <span className="max-w-[120px] truncate">{q.slot.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});
