import {
  Check,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Lock,
  Plus,
} from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import {
  SIMPLE_SUBJECT_META,
  SIMPLE_SUBJECT_ORDER,
  SimpleDayLog,
  SimpleDayOfWeek,
  SimpleSlot,
  SimpleSubjectId,
} from './types';
import {
  formatDuration,
  formatTime12h,
  formatWeekRangeLabel,
  getDayOfWeek,
  getEffectiveDurationMinutes,
  getSimpleIntervalWindow,
  getSlotsForDate,
  getWeekDatesForOffset,
  isSlotDoneOnDate,
  minutesToHHMM,
  toExtendedEndMinutes,
  toMinutes,
  triggerHaptic,
} from './utils';

interface SimpleTimetableProps {
  now: Date;
  slots: SimpleSlot[];
  logs: Record<string, SimpleDayLog>;
  onAddSlotAt: (day: SimpleDayOfWeek, dateISO: string, startTime: string) => void;
  onEditSlot: (slot: SimpleSlot, dateISO: string) => void;
  onToggleDone: (slotId: string, dateISO: string) => void;
}

const HOUR_HEIGHT = 48;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

export const SimpleTimetable = memo(function SimpleTimetable({
  now,
  slots,
  logs,
  onAddSlotAt,
  onEditSlot,
  onToggleDone,
}: SimpleTimetableProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'day'>('grid');
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState<SimpleDayOfWeek>(() => getDayOfWeek(now));
  const [subjectFilter, setSubjectFilter] = useState<'all' | SimpleSubjectId>('all');

  const weekDays = useMemo(
    () => getWeekDatesForOffset(weekOffset, now),
    [weekOffset, now],
  );
  const rangeLabel = useMemo(
    () => formatWeekRangeLabel(weekDays[0].dateISO, weekDays[6].dateISO),
    [weekDays],
  );

  const filteredSlots = useMemo(
    () =>
      subjectFilter === 'all'
        ? slots
        : slots.filter((s) => s.subject === subjectFilter),
    [slots, subjectFilter],
  );

  const currentMin = now.getHours() * 60 + now.getMinutes();

  const selectedDayInfo = weekDays.find((d) => d.day === selectedDay) ?? weekDays[0];
  const dayViewSlots = useMemo(
    () => getSlotsForDate(filteredSlots, selectedDayInfo.dateISO),
    [filteredSlots, selectedDayInfo.dateISO],
  );

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3.5 pb-28 pt-4 sm:px-6 sm:pt-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#07142B] dark:text-white">
            Timetable
          </h1>
          <p className="mt-0.5 text-xs text-[#0B234A]/70 dark:text-sky-200/75">
            Tap any empty hour to add a slot · tap any slot to edit or set Phone Lock
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-[#0B234A]/8 p-1 dark:bg-white/10">
            {(
              [
                { id: 'grid', label: 'Week' },
                { id: 'day', label: 'Day' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  triggerHaptic('tick');
                  setViewMode(opt.id);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  viewMode === opt.id
                    ? 'bg-white text-[#07142B] shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                    : 'text-[#0B234A]/70 dark:text-sky-200/75'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('tick');
              onAddSlotAt(selectedDayInfo.day, selectedDayInfo.dateISO, '18:00');
            }}
            className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 px-4 text-xs font-bold text-white shadow-lg shadow-blue-600/25"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Slot</span>
          </button>
        </div>
      </div>

      {/* Week Navigation Bar */}
      <div className="ios-glass-card flex items-center justify-between gap-2 rounded-full px-2.5 py-2">
        <button
          type="button"
          onClick={() => {
            triggerHaptic('tick');
            setWeekOffset((w) => w - 1);
          }}
          aria-label="Previous week"
          className="ios-glass-control tactile-press inline-flex h-9 items-center gap-1 rounded-full px-3 text-xs font-bold"
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Prev</span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('tick');
            setWeekOffset(0);
            setSelectedDay(getDayOfWeek(now));
          }}
          className="flex flex-col items-center rounded-full px-3 py-0.5 text-center transition-colors hover:bg-white/30 dark:hover:bg-white/[0.08]"
        >
          <span className="text-xs font-bold text-[#07142B] dark:text-white">
            {weekOffset === 0
              ? 'This Week'
              : weekOffset === 1
                ? 'Next Week'
                : weekOffset === -1
                  ? 'Last Week'
                  : rangeLabel}
          </span>
          <span className="text-[10.5px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
            {rangeLabel}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('tick');
            setWeekOffset((w) => w + 1);
          }}
          aria-label="Next week"
          className="ios-glass-control tactile-press inline-flex h-9 items-center gap-1 rounded-full px-3 text-xs font-bold"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Subject Filter Chips */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => setSubjectFilter('all')}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
            subjectFilter === 'all'
              ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
              : 'ios-glass-control text-[#0B234A]/78 dark:text-sky-100/80'
          }`}
        >
          All Subjects
        </button>
        {SIMPLE_SUBJECT_ORDER.map((subjId) => {
          const meta = SIMPLE_SUBJECT_META[subjId];
          const active = subjectFilter === subjId;
          return (
            <button
              key={subjId}
              type="button"
              onClick={() => setSubjectFilter(subjId)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                active
                  ? meta.chipActive
                  : 'ios-glass-control text-[#0B234A]/78 dark:text-sky-100/80'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${active ? 'bg-white' : meta.dot}`} />
              <span>{meta.label}</span>
            </button>
          );
        })}
      </div>

      {viewMode === 'grid' ? (
        <div className="ios-glass-card overflow-hidden rounded-[26px]">
          <div className="overflow-x-auto">
            <div className="min-w-[720px]">
              {/* Day Column Headers */}
              <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-white/45 bg-white/25 dark:border-sky-200/12 dark:bg-white/[0.03]">
                <div className="flex items-center justify-center py-2.5 text-[10px] font-bold text-[#0B234A]/55 dark:text-sky-200/55">
                  Time
                </div>
                {weekDays.map((d) => (
                  <button
                    key={d.dateISO}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tick');
                      setSelectedDay(d.day);
                      setViewMode('day');
                    }}
                    className={`flex flex-col items-center gap-0.5 py-2.5 transition-colors hover:bg-white/30 dark:hover:bg-white/[0.06] ${
                      d.isToday ? 'bg-sky-500/10 dark:bg-cyan-400/10' : ''
                    }`}
                  >
                    <span
                      className={`text-[11px] font-bold ${
                        d.isToday
                          ? 'text-blue-700 dark:text-cyan-300'
                          : 'text-[#0B234A]/72 dark:text-sky-100/75'
                      }`}
                    >
                      {d.day}
                    </span>
                    <span
                      className={`tabular-nums inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                        d.isToday
                          ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                          : 'text-[#07142B] dark:text-white'
                      }`}
                    >
                      {d.dateNum}
                    </span>
                  </button>
                ))}
              </div>

              {/* 24-Hour Grid Body */}
              <div className="relative grid grid-cols-[56px_repeat(7,1fr)]">
                {/* Time Labels */}
                <div className="relative border-r border-white/35 dark:border-sky-200/10">
                  {HOURS.map((h) => (
                    <div
                      key={h}
                      className="tabular-nums flex items-start justify-end pr-2 pt-0.5 text-[10px] font-medium text-[#0B234A]/55 dark:text-sky-200/55"
                      style={{ height: `${HOUR_HEIGHT}px` }}
                    >
                      {h === 0
                        ? '12 AM'
                        : h < 12
                          ? `${h} AM`
                          : h === 12
                            ? '12 PM'
                            : `${h - 12} PM`}
                    </div>
                  ))}
                </div>

                {/* Day Columns */}
                {weekDays.map((d) => {
                  const colSlots = getSlotsForDate(filteredSlots, d.dateISO);
                  return (
                    <div
                      key={d.dateISO}
                      className={`relative border-r border-white/25 last:border-r-0 dark:border-sky-200/8 ${
                        d.isToday ? 'bg-sky-500/[0.04] dark:bg-cyan-400/[0.04]' : ''
                      }`}
                      style={{ height: `${24 * HOUR_HEIGHT}px` }}
                    >
                      {/* Hour click targets */}
                      {HOURS.map((h) => (
                        <button
                          key={h}
                          type="button"
                          aria-label={`Add slot on ${d.day} at ${h}:00`}
                          onClick={() => {
                            triggerHaptic('tick');
                            onAddSlotAt(d.day, d.dateISO, minutesToHHMM(h * 60));
                          }}
                          className="block w-full border-b border-white/28 transition-colors hover:bg-sky-500/10 dark:border-sky-200/8 dark:hover:bg-cyan-400/10"
                          style={{ height: `${HOUR_HEIGHT}px` }}
                        />
                      ))}

                      {/* Current Time Line */}
                      {d.isToday && (
                        <div
                          className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                          style={{ top: `${(currentMin / 60) * HOUR_HEIGHT}px` }}
                        >
                          <span className="h-2 w-2 -ml-1 rounded-full bg-rose-500 shadow" />
                          <span className="h-[2px] flex-1 bg-rose-500/90" />
                        </div>
                      )}

                      {/* Slot Blocks */}
                      {colSlots.map((slot) => {
                        const startMin = toMinutes(slot.startTime);
                        const endMin = Math.min(1440, toExtendedEndMinutes(slot.startTime, slot.endTime));
                        const topPx = (startMin / 60) * HOUR_HEIGHT;
                        const heightPx = Math.max(26, ((endMin - startMin) / 60) * HOUR_HEIGHT);
                        const meta = SIMPLE_SUBJECT_META[slot.subject];
                        const done = isSlotDoneOnDate(logs, d.dateISO, slot.id);
                        const iv = getSimpleIntervalWindow(slot);
                        const spanMins = Math.max(1, endMin - startMin);
                        const ivTopPct =
                          iv && iv.startMin < endMin
                            ? Math.max(0, Math.min(100, ((Math.max(iv.startMin, startMin) - startMin) / spanMins) * 100))
                            : null;
                        const ivHeightPct =
                          iv && ivTopPct !== null
                            ? Math.max(0, Math.min(100 - ivTopPct, ((Math.min(iv.endMin, endMin) - Math.max(iv.startMin, startMin)) / spanMins) * 100))
                            : 0;

                        return (
                          <button
                            key={slot.id}
                            type="button"
                            onClick={() => {
                              triggerHaptic('tick');
                              onEditSlot(slot, d.dateISO);
                            }}
                            className={`absolute left-1 right-1 z-10 flex flex-col overflow-hidden rounded-xl border px-1.5 py-1 text-left backdrop-blur-md transition-transform active:scale-[0.98] ${
                              meta.softBg
                            } ${meta.border} ${done ? 'opacity-65' : ''}`}
                            style={{
                              top: `${topPx}px`,
                              height: `${heightPx}px`,
                            }}
                          >
                            {iv && ivTopPct !== null && ivHeightPct > 0 && (
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-x-0 border-y border-dashed border-amber-500/60 bg-amber-400/22 dark:border-amber-300/50 dark:bg-amber-300/18"
                                style={{
                                  top: `${ivTopPct}%`,
                                  height: `${ivHeightPct}%`,
                                }}
                              />
                            )}
                            <div className="relative z-10 flex items-start justify-between gap-1">
                              <span
                                className={`truncate text-[10.5px] font-bold leading-tight text-[#07142B] dark:text-white ${
                                  done ? 'line-through' : ''
                                }`}
                              >
                                {slot.title}
                              </span>
                              <span className="flex shrink-0 items-center gap-0.5 pt-0.5">
                                {done && <Check className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-300" />}
                                {slot.autoBlock && <Lock className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-300" />}
                              </span>
                            </div>
                            {heightPx >= 38 && (
                              <span className={`tabular-nums relative z-10 truncate text-[9.5px] font-semibold ${meta.text}`}>
                                {formatTime12h(slot.startTime)}
                              </span>
                            )}
                            {heightPx >= 54 && (
                              <span className="relative z-10 flex items-center gap-1 truncate text-[9px] font-medium text-[#0B234A]/68 dark:text-sky-200/72">
                                <span className="truncate">{meta.shortLabel}</span>
                                {iv && (
                                  <span className="shrink-0 font-bold text-amber-700 dark:text-amber-300">
                                    · Brk {formatDuration(iv.durationMins)}
                                  </span>
                                )}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Day Picker Strip */}
          <div className="grid grid-cols-7 gap-1.5">
            {weekDays.map((d) => {
              const active = d.day === selectedDay;
              return (
                <button
                  key={d.dateISO}
                  type="button"
                  onClick={() => {
                    triggerHaptic('tick');
                    setSelectedDay(d.day);
                  }}
                  className={`flex flex-col items-center gap-0.5 rounded-2xl py-2 transition-all ${
                    active
                      ? 'bg-gradient-to-b from-blue-600 to-cyan-500 text-white shadow-md'
                      : 'ios-glass-tile text-[#07142B] dark:text-white'
                  }`}
                >
                  <span className="text-[10.5px] font-bold">{d.day}</span>
                  <span className="tabular-nums text-xs font-extrabold">{d.dateNum}</span>
                </button>
              );
            })}
          </div>

          <div className="ios-glass-card rounded-[26px] p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#07142B] dark:text-white">
                {selectedDayInfo.day} Schedule
              </h2>
              <button
                type="button"
                onClick={() =>
                  onAddSlotAt(selectedDayInfo.day, selectedDayInfo.dateISO, '18:00')
                }
                className="ios-glass-control inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-blue-700 dark:text-cyan-300"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </div>

            {dayViewSlots.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#0B234A]/68 dark:text-sky-200/72">
                No slots on {selectedDayInfo.day}. Tap Add to create one.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {dayViewSlots.map((slot) => {
                  const meta = SIMPLE_SUBJECT_META[slot.subject];
                  const done = isSlotDoneOnDate(logs, selectedDayInfo.dateISO, slot.id);
                  const dur = getEffectiveDurationMinutes(slot);
                  const iv = getSimpleIntervalWindow(slot);

                  return (
                    <div
                      key={slot.id}
                      className="ios-glass-tile flex items-center justify-between gap-2.5 rounded-[20px] p-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => onEditSlot(slot, selectedDayInfo.dateISO)}
                        className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                      >
                        <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${meta.dot}`} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p
                              className={`truncate text-sm font-bold text-[#07142B] dark:text-white ${
                                done ? 'line-through opacity-75' : ''
                              }`}
                            >
                              {slot.title}
                            </p>
                            {slot.autoBlock && (
                              <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-300" />
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[#0B234A]/72 dark:text-sky-200/75">
                            <span className={`font-semibold ${meta.text}`}>{meta.label}</span>
                            {' · '}
                            <span className="tabular-nums">
                              {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                            </span>
                            {' · '}
                            {formatDuration(dur)}
                            {' · '}
                            {slot.category === 'class' ? 'Class' : 'Self-Study'}
                          </p>
                          {iv && (
                            <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                              <Coffee className="h-3 w-3 shrink-0" />
                              <span className="tabular-nums">
                                Break {formatTime12h(iv.startTime)} – {formatTime12h(iv.endTime)} ({formatDuration(iv.durationMins)})
                              </span>
                            </p>
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('tick');
                          onToggleDone(slot.id, selectedDayInfo.dateISO);
                        }}
                        className={`tactile-press inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-bold ${
                          done
                            ? 'bg-emerald-500 text-white'
                            : 'ios-glass-control text-[#07142B] dark:text-white'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{done ? 'Done' : 'Done?'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
