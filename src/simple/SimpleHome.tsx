import {
  CalendarDays,
  Check,
  Clock,
  Coffee,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import {
  SIMPLE_SUBJECT_META,
  SIMPLE_SUBJECT_ORDER,
  SimpleDayLog,
  SimpleLockInfo,
  SimpleSlot,
} from './types';
import {
  computeAllTimeHours,
  computeHoursForDate,
  computeWeekSummary,
  formatDuration,
  formatFullDate,
  formatTime12h,
  getEffectiveDurationMinutes,
  getSimpleIntervalWindow,
  getSlotsForDate,
  getTodayISO,
  isSlotDoneOnDate,
  toExtendedEndMinutes,
  toMinutes,
  triggerHaptic,
} from './utils';

interface SimpleHomeProps {
  now: Date;
  slots: SimpleSlot[];
  logs: Record<string, SimpleDayLog>;
  lockInfo: SimpleLockInfo;
  missingPermissionsCount: number;
  onToggleDone: (slotId: string, dateISO: string) => void;
  onToggleSlotLock: (slotId: string) => void;
  onAddSlot: () => void;
  onEditSlot: (slot: SimpleSlot, dateISO: string) => void;
  onOpenPhoneLock: () => void;
  onOpenPermissions: () => void;
  onGoToTimetable: () => void;
}

type HoursRange = 'today' | 'week' | 'all';

export const SimpleHome = memo(function SimpleHome({
  now,
  slots,
  logs,
  lockInfo,
  missingPermissionsCount,
  onToggleDone,
  onToggleSlotLock,
  onAddSlot,
  onEditSlot,
  onOpenPhoneLock,
  onOpenPermissions,
  onGoToTimetable,
}: SimpleHomeProps) {
  const [range, setRange] = useState<HoursRange>('today');
  const todayISO = getTodayISO(now);
  const fullDateLabel = formatFullDate(now);
  const currentMin = now.getHours() * 60 + now.getMinutes();

  const todayStats = useMemo(
    () => computeHoursForDate(slots, logs, todayISO),
    [slots, logs, todayISO],
  );
  const weekStats = useMemo(
    () => computeWeekSummary(slots, logs, now),
    [slots, logs, now],
  );
  const allStats = useMemo(
    () => computeAllTimeHours(slots, logs),
    [slots, logs],
  );

  const activeStats =
    range === 'week' ? weekStats : range === 'all' ? allStats : todayStats;

  const leftTodayMins = Math.max(0, todayStats.plannedMins - todayStats.totalMins);
  const todayPct =
    todayStats.plannedMins > 0
      ? Math.min(100, Math.round((todayStats.totalMins / todayStats.plannedMins) * 100))
      : todayStats.totalMins > 0
        ? 100
        : 0;

  const classPct =
    activeStats.totalMins > 0
      ? Math.round((activeStats.classMins / activeStats.totalMins) * 100)
      : 0;
  const selfPct = activeStats.totalMins > 0 ? Math.max(0, 100 - classPct) : 0;

  const todaySlots = useMemo(
    () => getSlotsForDate(slots, todayISO),
    [slots, todayISO],
  );

  const nextAutoLockSlot = useMemo(
    () =>
      todaySlots.find(
        (s) => s.autoBlock && toMinutes(s.startTime) > currentMin,
      ),
    [todaySlots, currentMin],
  );

  const maxBarMins = useMemo(
    () => Math.max(60, ...weekStats.days.map((d) => d.totalMins)),
    [weekStats.days],
  );

  const greeting =
    now.getHours() < 12
      ? 'Good morning'
      : now.getHours() < 17
        ? 'Good afternoon'
        : 'Good evening';

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-3.5 pb-28 pt-4 sm:space-y-5 sm:px-6 sm:pt-5">
      {/* Greeting + Add Slot */}
      <div className="flex flex-wrap items-end justify-between gap-3 px-0.5">
        <div>
          <p className="text-xs font-semibold text-blue-700 dark:text-cyan-300">
            {fullDateLabel}
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[#07142B] dark:text-white sm:text-[26px]">
            {greeting}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => {
            triggerHaptic('tick');
            onAddSlot();
          }}
          className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 px-4 text-xs font-bold text-white shadow-lg shadow-blue-600/25"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Slot</span>
        </button>
      </div>

      {/* Live Phone Lock Card */}
      <section
        className={`rounded-[26px] p-4 sm:p-5 ${
          lockInfo.active
            ? 'ios-glass-hero border-emerald-400/55 dark:border-emerald-400/40'
            : lockInfo.onBreak
              ? 'ios-glass-card border-amber-400/50 dark:border-amber-300/35'
              : 'ios-glass-card'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                lockInfo.active
                  ? 'bg-emerald-500 text-white shadow-[0_8px_20px_rgba(16,185,129,0.35)]'
                  : lockInfo.onBreak
                    ? 'bg-amber-500/20 text-amber-700 dark:bg-amber-400/20 dark:text-amber-200'
                    : 'bg-sky-500/15 text-sky-700 dark:bg-cyan-400/18 dark:text-cyan-200'
              }`}
            >
              {lockInfo.active ? (
                <ShieldCheck className="h-6 w-6" />
              ) : lockInfo.onBreak ? (
                <Coffee className="h-5 w-5" />
              ) : (
                <Lock className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#0B234A]/65 dark:text-sky-200/70">
                Phone Lock
              </p>
              <h2 className="truncate text-base font-bold text-[#07142B] dark:text-white">
                {lockInfo.active
                  ? `Locked until ${lockInfo.untilTimeLabel}`
                  : lockInfo.onBreak
                    ? `On break until ${lockInfo.onBreak.untilTimeLabel}`
                    : 'Unlocked right now'}
              </h2>
              <p className="truncate text-xs text-[#0B234A]/72 dark:text-sky-200/75">
                {lockInfo.active
                  ? lockInfo.title
                  : lockInfo.onBreak
                    ? `Break inside ${lockInfo.onBreak.title} · phone unlocked`
                    : nextAutoLockSlot
                      ? `Next auto-lock at ${formatTime12h(nextAutoLockSlot.startTime)} · ${nextAutoLockSlot.title}`
                      : 'Locks automatically during slots with Lock On'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('tick');
              onOpenPhoneLock();
            }}
            className={`tactile-press inline-flex min-h-[40px] shrink-0 items-center rounded-full px-4 text-xs font-bold ${
              lockInfo.active
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
                : 'ios-glass-control text-[#07142B] dark:text-white'
            }`}
          >
            {lockInfo.active ? 'Manage Lock' : 'Lock Phone'}
          </button>
        </div>

        {missingPermissionsCount > 0 && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tick');
              onOpenPermissions();
            }}
            className="mt-3 flex min-h-[40px] w-full items-center justify-between gap-2 rounded-[18px] border border-amber-400/70 bg-amber-500/18 px-3 py-2 text-left text-xs font-semibold text-amber-900 transition-transform active:scale-[0.98] dark:text-amber-100"
          >
            <span className="inline-flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
              <span>
                {missingPermissionsCount} Lock / Alarm {missingPermissionsCount === 1 ? 'Permission' : 'Permissions'} Needed
              </span>
            </span>
            <span className="shrink-0 rounded-full bg-amber-500 px-2.5 py-0.5 text-[10.5px] font-bold text-white">
              Grant →
            </span>
          </button>
        )}
      </section>

      {/* Hours Overview Hero Card */}
      <section className="ios-glass-card rounded-[28px] p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
              Today&apos;s Hours
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="tabular-nums text-3xl font-extrabold tracking-tight text-[#07142B] dark:text-white sm:text-4xl">
                {formatDuration(todayStats.totalMins)}
              </span>
              {todayStats.plannedMins > 0 && (
                <span className="tabular-nums text-sm font-semibold text-[#0B234A]/60 dark:text-sky-200/65">
                  of {formatDuration(todayStats.plannedMins)} planned
                </span>
              )}
            </div>
          </div>
          <span className="tabular-nums inline-flex h-9 items-center rounded-full bg-blue-500/14 px-3 text-xs font-bold text-blue-700 dark:bg-cyan-400/18 dark:text-cyan-200">
            {todayPct}%
          </span>
        </div>

        {/* Today Progress Bar */}
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#0B234A]/10 dark:bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-sky-500 to-blue-600 transition-[width] duration-500"
            style={{ width: `${todayPct}%` }}
          />
        </div>

        {/* 4 Key Stat Tiles */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="ios-glass-tile rounded-[20px] p-3">
            <p className="text-[11px] font-medium text-[#0B234A]/68 dark:text-sky-200/72">
              Today
            </p>
            <p className="tabular-nums mt-1 text-lg font-bold text-[#07142B] dark:text-white">
              {formatDuration(todayStats.totalMins)}
            </p>
          </div>
          <div className="ios-glass-tile rounded-[20px] p-3">
            <p className="text-[11px] font-medium text-[#0B234A]/68 dark:text-sky-200/72">
              This Week
            </p>
            <p className="tabular-nums mt-1 text-lg font-bold text-[#07142B] dark:text-white">
              {formatDuration(weekStats.totalMins)}
            </p>
          </div>
          <div className="ios-glass-tile rounded-[20px] p-3">
            <p className="text-[11px] font-medium text-[#0B234A]/68 dark:text-sky-200/72">
              Total Hours
            </p>
            <p className="tabular-nums mt-1 text-lg font-bold text-[#07142B] dark:text-white">
              {formatDuration(allStats.totalMins)}
            </p>
          </div>
          <div className="ios-glass-tile rounded-[20px] p-3">
            <p className="text-[11px] font-medium text-[#0B234A]/68 dark:text-sky-200/72">
              Left Today
            </p>
            <p className="tabular-nums mt-1 text-lg font-bold text-[#07142B] dark:text-white">
              {formatDuration(leftTodayMins)}
            </p>
          </div>
        </div>

        {/* Hours Breakdown: Class vs Self-Study + Subjects */}
        <div className="mt-4 rounded-[22px] border border-white/55 bg-white/35 p-3.5 dark:border-sky-200/15 dark:bg-white/[0.04]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#07142B] dark:text-white">
              Hours Breakdown
            </span>
            <div className="inline-flex rounded-full bg-[#0B234A]/8 p-0.5 dark:bg-white/10">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: 'week', label: 'Week' },
                  { id: 'all', label: 'All Time' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRange(opt.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    range === opt.id
                      ? 'bg-white text-[#07142B] shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                      : 'text-[#0B234A]/68 dark:text-sky-200/72'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-[#0B234A]/10 dark:bg-white/10">
            {activeStats.totalMins > 0 && (
              <>
                <div
                  className="h-full bg-sky-500 transition-[width] duration-500"
                  style={{ width: `${classPct}%` }}
                />
                <div
                  className="h-full bg-emerald-500 transition-[width] duration-500"
                  style={{ width: `${selfPct}%` }}
                />
              </>
            )}
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium text-[#0B234A]/80 dark:text-sky-100/85">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                <span>Class Hours</span>
              </span>
              <span className="tabular-nums font-bold text-[#07142B] dark:text-white">
                {formatDuration(activeStats.classMins)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium text-[#0B234A]/80 dark:text-sky-100/85">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <span>Self-Study Hours</span>
              </span>
              <span className="tabular-nums font-bold text-[#07142B] dark:text-white">
                {formatDuration(activeStats.selfMins)}
              </span>
            </div>
          </div>

          {/* 4-Subject Hours */}
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/40 pt-3 dark:border-sky-200/12">
            {SIMPLE_SUBJECT_ORDER.map((subjId) => {
              const meta = SIMPLE_SUBJECT_META[subjId];
              return (
                <div
                  key={subjId}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white/40 px-2.5 py-2 text-[11px] dark:bg-white/[0.05]"
                >
                  <span className="flex min-w-0 items-center gap-1.5 font-semibold text-[#0B234A]/82 dark:text-sky-100/88">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dot}`} />
                    <span className="truncate">{meta.label}</span>
                  </span>
                  <span className="tabular-nums shrink-0 font-bold text-[#07142B] dark:text-white">
                    {formatDuration(activeStats.bySubject[subjId])}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* This Week Bar Chart */}
      <section className="ios-glass-card rounded-[28px] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#07142B] dark:text-white">
              This Week
            </h2>
            <p className="text-[11px] text-[#0B234A]/65 dark:text-sky-200/70">
              {weekStats.rangeLabel} · {weekStats.activeDays}{' '}
              {weekStats.activeDays === 1 ? 'day' : 'days'} studied
            </p>
          </div>
          <span className="tabular-nums text-xs font-bold text-blue-700 dark:text-cyan-300">
            {formatDuration(weekStats.totalMins)}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2.5">
          {weekStats.days.map((d) => {
            const pct = Math.max(
              d.totalMins > 0 ? 12 : 4,
              Math.round((d.totalMins / maxBarMins) * 100),
            );
            return (
              <div key={d.dateISO} className="flex flex-col items-center gap-1.5">
                <span className="tabular-nums text-[10px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                  {d.totalMins > 0 ? formatDuration(d.totalMins) : '—'}
                </span>
                <div className="flex h-20 w-full max-w-[34px] items-end overflow-hidden rounded-full bg-[#0B234A]/8 p-0.5 dark:bg-white/[0.08]">
                  <div
                    className={`w-full rounded-full transition-[height] duration-500 ${
                      d.isToday
                        ? 'bg-gradient-to-t from-blue-600 to-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.45)]'
                        : d.totalMins > 0
                          ? 'bg-sky-500/75 dark:bg-cyan-400/65'
                          : 'bg-transparent'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span
                  className={`text-[10.5px] font-semibold ${
                    d.isToday
                      ? 'text-blue-700 dark:text-cyan-300'
                      : 'text-[#0B234A]/68 dark:text-sky-200/70'
                  }`}
                >
                  {d.day}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Today's Schedule */}
      <section className="ios-glass-card rounded-[28px] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#07142B] dark:text-white">
              Today&apos;s Schedule
            </h2>
            <p className="text-[11px] text-[#0B234A]/65 dark:text-sky-200/70">
              {todaySlots.length > 0
                ? `${todayStats.sessionsDone} of ${todaySlots.length} finished`
                : 'No slots added for today yet'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tick');
              onGoToTimetable();
            }}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-500/10 dark:text-cyan-300"
          >
            <CalendarDays className="h-3.5 w-3.5" />
            <span>Timetable</span>
          </button>
        </div>

        {todaySlots.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-[22px] border border-dashed border-[#0B234A]/18 px-4 py-8 text-center dark:border-sky-200/20">
            <Clock className="h-7 w-7 text-sky-600/75 dark:text-cyan-300/75" />
            <p className="mt-2 text-sm font-semibold text-[#07142B] dark:text-white">
              No study slots today
            </p>
            <p className="mt-1 max-w-xs text-xs text-[#0B234A]/68 dark:text-sky-200/72">
              Tap Add Slot to create your first Chemistry, Physics, Pure Mathematics, or Applied Mathematics session.
            </p>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tick');
                onAddSlot();
              }}
              className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-blue-600 px-4 text-xs font-bold text-white shadow-md dark:bg-blue-500"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Your First Slot</span>
            </button>
          </div>
        ) : (
          <div className="mt-3.5 space-y-2.5">
            {todaySlots.map((slot) => {
              const meta = SIMPLE_SUBJECT_META[slot.subject];
              const done = isSlotDoneOnDate(logs, todayISO, slot.id);
              const startMin = toMinutes(slot.startTime);
              const endMin = toExtendedEndMinutes(slot.startTime, slot.endTime);
              const isNow = currentMin >= startMin && currentMin < endMin;
              const iv = getSimpleIntervalWindow(slot);
              const inBreakNow = Boolean(isNow && iv && currentMin >= iv.startMin && currentMin < iv.endMin);
              const durMins = getEffectiveDurationMinutes(slot);

              return (
                <div
                  key={slot.id}
                  className={`ios-glass-tile flex flex-col gap-2.5 rounded-[22px] p-3.5 transition-all ${
                    isNow
                      ? inBreakNow
                        ? 'ring-2 ring-amber-400/75 dark:ring-amber-300/65'
                        : 'ring-2 ring-emerald-400/75 dark:ring-cyan-300/65'
                      : done
                        ? 'opacity-78'
                        : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tick');
                        onEditSlot(slot, todayISO);
                      }}
                      className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                    >
                      <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${meta.dot}`} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3
                            className={`truncate text-sm font-bold text-[#07142B] dark:text-white ${
                              done ? 'line-through opacity-75' : ''
                            }`}
                          >
                            {slot.title}
                          </h3>
                          {isNow && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold text-white ${
                                inBreakNow ? 'bg-amber-500' : 'bg-emerald-500'
                              }`}
                            >
                              {inBreakNow ? 'Break' : 'Now'}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs font-medium text-[#0B234A]/72 dark:text-sky-200/75">
                          <span className={`font-semibold ${meta.text}`}>{meta.label}</span>
                          {' · '}
                          <span className="tabular-nums">
                            {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                          </span>
                          {' · '}
                          {formatDuration(durMins)}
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
                        onToggleDone(slot.id, todayISO);
                      }}
                      className={`tactile-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-colors ${
                        done
                          ? 'bg-emerald-500 text-white shadow-sm'
                          : 'ios-glass-control text-[#07142B] dark:text-white'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{done ? 'Done' : 'Mark Done'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-white/40 pt-2 dark:border-sky-200/12">
                    <span className="text-[11px] font-medium text-[#0B234A]/68 dark:text-sky-200/70">
                      {slot.autoBlock
                        ? 'Phone locks automatically during this slot'
                        : 'Phone lock is off for this slot'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tick');
                        onToggleSlotLock(slot.id);
                      }}
                      className={`tactile-press inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold transition-colors ${
                        slot.autoBlock
                          ? 'bg-emerald-500/18 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-200'
                          : 'bg-[#0B234A]/8 text-[#0B234A]/68 dark:bg-white/10 dark:text-sky-100/70'
                      }`}
                    >
                      {slot.autoBlock ? (
                        <>
                          <Lock className="h-3 w-3" />
                          <span>Lock On</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3 w-3" />
                          <span>Lock Off</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
});
