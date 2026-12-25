import { Check, Coffee, Lock, Trash2, Unlock, X } from 'lucide-react';
import { FormEvent, memo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  SIMPLE_DAYS,
  SIMPLE_SUBJECT_META,
  SIMPLE_SUBJECT_ORDER,
  SimpleDayOfWeek,
  SimpleSlot,
  SimpleSlotCategory,
  SimpleSubjectId,
} from './types';
import {
  computeDefaultIntervalWindow,
  formatDuration,
  getDayOfWeek,
  getDurationMinutes,
  getSimpleIntervalWindow,
  getTodayISO,
  minutesToHHMM,
  parseISODate,
  toMinutes,
  triggerHaptic,
} from './utils';

interface SimpleSlotModalProps {
  open: boolean;
  editingSlot: SimpleSlot | null;
  defaultDay?: SimpleDayOfWeek;
  defaultDateISO?: string;
  defaultStartTime?: string;
  isDoneForDate?: boolean;
  onSave: (slot: SimpleSlot) => void;
  onDelete?: (slotId: string) => void;
  onToggleDone?: (slotId: string, dateISO: string) => void;
  onClose: () => void;
}

const DURATION_PRESETS = [
  { label: '30m', mins: 30 },
  { label: '45m', mins: 45 },
  { label: '1h', mins: 60 },
  { label: '1h 30m', mins: 90 },
  { label: '2h', mins: 120 },
  { label: '3h', mins: 180 },
];

const BREAK_PRESETS = [10, 15, 20, 30, 45, 60];

export const SimpleSlotModal = memo(function SimpleSlotModal({
  open,
  editingSlot,
  defaultDay,
  defaultDateISO,
  defaultStartTime = '18:00',
  isDoneForDate = false,
  onSave,
  onDelete,
  onToggleDone,
  onClose,
}: SimpleSlotModalProps) {
  const todayISO = getTodayISO();
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState<SimpleSubjectId>('chemistry');
  const [category, setCategory] = useState<SimpleSlotCategory>('self-study');
  const [day, setDay] = useState<SimpleDayOfWeek>(defaultDay ?? getDayOfWeek());
  const [repeatWeekly, setRepeatWeekly] = useState(true);
  const [dateISO, setDateISO] = useState(defaultDateISO ?? todayISO);
  const [startTime, setStartTime] = useState(defaultStartTime);
  const [endTime, setEndTime] = useState(minutesToHHMM(toMinutes(defaultStartTime) + 60));
  const [hasInterval, setHasInterval] = useState(false);
  const [intervalStartTime, setIntervalStartTime] = useState(() =>
    computeDefaultIntervalWindow(defaultStartTime, minutesToHHMM(toMinutes(defaultStartTime) + 60)).intervalStartTime,
  );
  const [intervalEndTime, setIntervalEndTime] = useState(() =>
    computeDefaultIntervalWindow(defaultStartTime, minutesToHHMM(toMinutes(defaultStartTime) + 60)).intervalEndTime,
  );
  const [autoBlock, setAutoBlock] = useState(true);

  useEffect(() => {
    if (!open) return;
    if (editingSlot) {
      setTitle(editingSlot.title);
      setSubject(editingSlot.subject);
      setCategory(editingSlot.category);
      setDay(editingSlot.day);
      setRepeatWeekly(!editingSlot.specificDateISO);
      setDateISO(editingSlot.specificDateISO ?? defaultDateISO ?? todayISO);
      setStartTime(editingSlot.startTime);
      setEndTime(editingSlot.endTime);
      const existingIv = getSimpleIntervalWindow(editingSlot);
      if (existingIv) {
        setHasInterval(true);
        setIntervalStartTime(existingIv.startTime);
        setIntervalEndTime(existingIv.endTime);
      } else {
        const def = computeDefaultIntervalWindow(editingSlot.startTime, editingSlot.endTime);
        setHasInterval(false);
        setIntervalStartTime(def.intervalStartTime);
        setIntervalEndTime(def.intervalEndTime);
      }
      setAutoBlock(editingSlot.autoBlock);
    } else {
      const start = defaultStartTime || '18:00';
      const end = minutesToHHMM(toMinutes(start) + 60);
      const def = computeDefaultIntervalWindow(start, end);
      setTitle('');
      setSubject('chemistry');
      setCategory('self-study');
      setDay(defaultDay ?? getDayOfWeek());
      setRepeatWeekly(true);
      setDateISO(defaultDateISO ?? todayISO);
      setStartTime(start);
      setEndTime(end);
      setHasInterval(false);
      setIntervalStartTime(def.intervalStartTime);
      setIntervalEndTime(def.intervalEndTime);
      setAutoBlock(true);
    }
  }, [open, editingSlot, defaultDay, defaultDateISO, defaultStartTime, todayISO]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const durationMins = getDurationMinutes(startTime, endTime);
  const activeInterval = hasInterval
    ? getSimpleIntervalWindow({
        startTime,
        endTime,
        intervalStartTime,
        intervalEndTime,
      })
    : null;
  const intervalInvalid = hasInterval && !activeInterval;
  const intervalMins = activeInterval?.durationMins ?? 0;
  const netStudyMins = Math.max(0, durationMins - intervalMins);

  const syncDefaultIntervalIfClosed = (nextStart: string, nextEnd: string) => {
    if (!hasInterval) {
      const def = computeDefaultIntervalWindow(nextStart, nextEnd);
      setIntervalStartTime(def.intervalStartTime);
      setIntervalEndTime(def.intervalEndTime);
    }
  };

  const handleApplyDuration = (mins: number) => {
    triggerHaptic('tick');
    const nextEnd = minutesToHHMM(toMinutes(startTime) + mins);
    setEndTime(nextEnd);
    if (hasInterval) {
      const valid = getSimpleIntervalWindow({
        startTime,
        endTime: nextEnd,
        intervalStartTime,
        intervalEndTime,
      });
      if (!valid) {
        const def = computeDefaultIntervalWindow(startTime, nextEnd);
        setIntervalStartTime(def.intervalStartTime);
        setIntervalEndTime(def.intervalEndTime);
      }
    } else {
      const def = computeDefaultIntervalWindow(startTime, nextEnd);
      setIntervalStartTime(def.intervalStartTime);
      setIntervalEndTime(def.intervalEndTime);
    }
  };

  const handleToggleInterval = () => {
    triggerHaptic('tick');
    if (!hasInterval) {
      const currentValid = getSimpleIntervalWindow({
        startTime,
        endTime,
        intervalStartTime,
        intervalEndTime,
      });
      if (!currentValid) {
        const def = computeDefaultIntervalWindow(startTime, endTime);
        setIntervalStartTime(def.intervalStartTime);
        setIntervalEndTime(def.intervalEndTime);
      }
      setHasInterval(true);
    } else {
      setHasInterval(false);
    }
  };

  const handleApplyBreakPreset = (breakMins: number) => {
    triggerHaptic('tick');
    const s = toMinutes(startTime);
    const e = s + durationMins;
    if (breakMins >= durationMins) return;
    let ivStart = toMinutes(intervalStartTime);
    if (e > 1440 && ivStart < s) ivStart += 1440;
    if (ivStart < s || ivStart + breakMins > e) {
      ivStart = s + Math.floor((durationMins - breakMins) / 2);
      if (durationMins >= 60) {
        ivStart = Math.max(s + 15, Math.min(e - breakMins - 15, Math.round(ivStart / 15) * 15));
      }
    }
    setIntervalStartTime(minutesToHHMM(ivStart));
    setIntervalEndTime(minutesToHHMM(ivStart + breakMins));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (intervalInvalid) return;
    const cleanedTitle = title.trim() || SIMPLE_SUBJECT_META[subject].label;
    const resolvedDay = repeatWeekly ? day : getDayOfWeek(parseISODate(dateISO));

    const nextSlot: SimpleSlot = {
      id: editingSlot?.id ?? `slot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanedTitle,
      subject,
      category,
      day: resolvedDay,
      specificDateISO: repeatWeekly ? undefined : dateISO,
      startTime,
      endTime,
      ...(activeInterval
        ? {
            intervalStartTime: activeInterval.startTime,
            intervalEndTime: activeInterval.endTime,
          }
        : {
            intervalStartTime: undefined,
            intervalEndTime: undefined,
          }),
      autoBlock,
    };

    triggerHaptic('success');
    onSave(nextSlot);
    onClose();
  };

  const targetDoneDate = editingSlot?.specificDateISO ?? defaultDateISO ?? todayISO;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingSlot ? 'Edit Slot' : 'Add Slot'}
      className="fixed inset-0 z-[90] flex items-end justify-center bg-[#020817]/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="ios-glass-modal sheet-scroll max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[30px] p-5 text-[#07142B] shadow-2xl dark:text-white sm:rounded-[30px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-blue-700 dark:text-cyan-300">
              {editingSlot ? 'Update your slot' : 'New study slot'}
            </p>
            <h2 className="mt-0.5 text-lg font-bold tracking-tight">
              {editingSlot ? 'Edit Slot' : 'Add Slot'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="ios-glass-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mark Done shortcut when editing */}
        {editingSlot && onToggleDone && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tick');
              onToggleDone(editingSlot.id, targetDoneDate);
            }}
            className={`tactile-press mt-3.5 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full text-xs font-bold transition-colors ${
              isDoneForDate
                ? 'bg-emerald-500 text-white shadow-sm'
                : 'ios-glass-control text-[#07142B] dark:text-white'
            }`}
          >
            <Check className="h-4 w-4" />
            <span>{isDoneForDate ? 'Marked as Done' : 'Mark as Done'}</span>
          </button>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Name */}
          <div>
            <label
              htmlFor="simple-slot-name"
              className="mb-1.5 block text-xs font-semibold text-[#0B234A]/80 dark:text-sky-200/80"
            >
              Name
            </label>
            <input
              id="simple-slot-name"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Organic Chemistry Notes"
              maxLength={80}
              className="ios-glass-control h-11 w-full rounded-2xl px-3.5 text-sm font-medium text-[#07142B] outline-none placeholder:text-[#0B234A]/45 focus:ring-2 focus:ring-sky-400/70 dark:text-white dark:placeholder:text-sky-200/40"
            />
          </div>

          {/* Subject: only the 4 requested subjects */}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-[#0B234A]/80 dark:text-sky-200/80">
              Subject
            </p>
            <div className="grid grid-cols-2 gap-2">
              {SIMPLE_SUBJECT_ORDER.map((subjId) => {
                const meta = SIMPLE_SUBJECT_META[subjId];
                const active = subject === subjId;
                return (
                  <button
                    key={subjId}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tick');
                      setSubject(subjId);
                    }}
                    className={`tactile-press flex min-h-[42px] items-center gap-2 rounded-2xl border px-3 text-left text-xs font-bold transition-all ${
                      active
                        ? `${meta.chipActive} border-transparent`
                        : 'ios-glass-tile border-white/50 text-[#07142B] dark:border-sky-200/15 dark:text-sky-50'
                    }`}
                  >
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        active ? 'bg-white' : meta.dot
                      }`}
                    />
                    <span className="truncate">{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Type: Class vs Self-Study */}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-[#0B234A]/80 dark:text-sky-200/80">
              Type
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'self-study', label: 'Self-Study' },
                  { id: 'class', label: 'Class' },
                ] as const
              ).map((opt) => {
                const active = category === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tick');
                      setCategory(opt.id);
                    }}
                    className={`tactile-press min-h-[40px] rounded-full text-xs font-bold transition-all ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                        : 'ios-glass-control text-[#07142B] dark:text-sky-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Schedule: Repeats weekly vs One-time date */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0B234A]/80 dark:text-sky-200/80">
                When
              </p>
              <div className="inline-flex rounded-full bg-[#0B234A]/8 p-0.5 dark:bg-white/10">
                <button
                  type="button"
                  onClick={() => setRepeatWeekly(true)}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                    repeatWeekly
                      ? 'bg-white text-[#07142B] shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                      : 'text-[#0B234A]/70 dark:text-sky-200/75'
                  }`}
                >
                  Every week
                </button>
                <button
                  type="button"
                  onClick={() => setRepeatWeekly(false)}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                    !repeatWeekly
                      ? 'bg-white text-[#07142B] shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                      : 'text-[#0B234A]/70 dark:text-sky-200/75'
                  }`}
                >
                  One date
                </button>
              </div>
            </div>

            {repeatWeekly ? (
              <div className="grid grid-cols-7 gap-1">
                {SIMPLE_DAYS.map((d) => {
                  const active = day === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tick');
                        setDay(d);
                      }}
                      className={`tactile-press min-h-[38px] rounded-xl text-[11px] font-bold transition-all ${
                        active
                          ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                          : 'ios-glass-tile text-[#0B234A]/80 dark:text-sky-100/80'
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            ) : (
              <input
                type="date"
                value={dateISO}
                onChange={(e) => setDateISO(e.target.value)}
                className="ios-glass-control h-11 w-full rounded-2xl px-3.5 text-sm font-medium outline-none focus:ring-2 focus:ring-sky-400/70"
              />
            )}
          </div>

          {/* Start & End Time */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0B234A]/80 dark:text-sky-200/80">
                Time
              </p>
              <span className="tabular-nums text-[11px] font-bold text-blue-700 dark:text-cyan-300">
                {activeInterval
                  ? `${formatDuration(netStudyMins)} study · ${formatDuration(intervalMins)} break`
                  : formatDuration(durationMins)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="simple-start-time"
                  className="mb-1 block text-[10.5px] font-medium text-[#0B234A]/65 dark:text-sky-200/65"
                >
                  Start
                </label>
                <input
                  id="simple-start-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value);
                    syncDefaultIntervalIfClosed(e.target.value, endTime);
                  }}
                  className="ios-glass-control tabular-nums h-11 w-full rounded-2xl px-3 text-sm font-semibold outline-none focus:ring-2 focus:ring-sky-400/70"
                />
              </div>
              <div>
                <label
                  htmlFor="simple-end-time"
                  className="mb-1 block text-[10.5px] font-medium text-[#0B234A]/65 dark:text-sky-200/65"
                >
                  End
                </label>
                <input
                  id="simple-end-time"
                  type="time"
                  value={endTime}
                  onChange={(e) => {
                    setEndTime(e.target.value);
                    syncDefaultIntervalIfClosed(startTime, e.target.value);
                  }}
                  className="ios-glass-control tabular-nums h-11 w-full rounded-2xl px-3 text-sm font-semibold outline-none focus:ring-2 focus:ring-sky-400/70"
                />
              </div>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {DURATION_PRESETS.map((preset) => {
                const active = durationMins === preset.mins;
                return (
                  <button
                    key={preset.mins}
                    type="button"
                    onClick={() => handleApplyDuration(preset.mins)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                        : 'ios-glass-control text-[#0B234A]/78 dark:text-sky-100/80'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Break / Interval */}
          <div className="ios-glass-control rounded-2xl p-3">
            <button
              type="button"
              onClick={handleToggleInterval}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <span className="flex items-center gap-2.5">
                <Coffee
                  className={`h-4.5 w-4.5 shrink-0 ${
                    hasInterval
                      ? 'text-amber-600 dark:text-amber-300'
                      : 'text-[#0B234A]/55 dark:text-sky-200/55'
                  }`}
                />
                <span>
                  <span className="block text-xs font-bold">
                    Break / Interval
                  </span>
                  <span className="block text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/65">
                    {hasInterval
                      ? 'Excluded from hours & unlocks phone during break'
                      : 'Add a break inside this session'}
                  </span>
                </span>
              </span>
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  hasInterval ? 'bg-amber-500' : 'bg-[#0B234A]/20 dark:bg-white/20'
                }`}
              >
                <span
                  className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    hasInterval ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>

            {hasInterval && (
              <div className="mt-3 space-y-2.5 border-t border-white/40 pt-3 dark:border-sky-200/12">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="simple-break-start"
                      className="mb-1 block text-[10.5px] font-medium text-[#0B234A]/65 dark:text-sky-200/65"
                    >
                      Break start
                    </label>
                    <input
                      id="simple-break-start"
                      type="time"
                      value={intervalStartTime}
                      onChange={(e) => setIntervalStartTime(e.target.value)}
                      className="ios-glass-control tabular-nums h-10 w-full rounded-xl px-2.5 text-sm font-semibold outline-none focus:ring-2 focus:ring-amber-400/70"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="simple-break-end"
                      className="mb-1 block text-[10.5px] font-medium text-[#0B234A]/65 dark:text-sky-200/65"
                    >
                      Break end
                    </label>
                    <input
                      id="simple-break-end"
                      type="time"
                      value={intervalEndTime}
                      onChange={(e) => setIntervalEndTime(e.target.value)}
                      className="ios-glass-control tabular-nums h-10 w-full rounded-xl px-2.5 text-sm font-semibold outline-none focus:ring-2 focus:ring-amber-400/70"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {BREAK_PRESETS.filter((m) => m < durationMins).map((m) => {
                    const active = activeInterval?.durationMins === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handleApplyBreakPreset(m)}
                        className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                          active
                            ? 'bg-amber-500 text-white'
                            : 'bg-white/45 text-[#0B234A]/78 dark:bg-white/[0.08] dark:text-sky-100/80'
                        }`}
                      >
                        {m === 60 ? '1h' : `${m}m`}
                      </button>
                    );
                  })}
                </div>

                {intervalInvalid ? (
                  <p className="rounded-xl bg-rose-500/14 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    Break must fit inside the slot time and be shorter than the full session.
                  </p>
                ) : (
                  <p className="tabular-nums text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    Net study time: {formatDuration(netStudyMins)} ({formatDuration(intervalMins)} break)
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Phone Lock Toggle */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tick');
              setAutoBlock((v) => !v);
            }}
            className="ios-glass-control flex min-h-[50px] w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left"
          >
            <span className="flex items-center gap-2.5">
              {autoBlock ? (
                <Lock className="h-4.5 w-4.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Unlock className="h-4.5 w-4.5 shrink-0 text-[#0B234A]/55 dark:text-sky-200/55" />
              )}
              <span>
                <span className="block text-xs font-bold">
                  Lock phone during this slot
                </span>
                <span className="block text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/65">
                  {autoBlock
                    ? 'Distracting apps stay blocked automatically'
                    : 'Phone stays unlocked during this slot'}
                </span>
              </span>
            </span>
            <span
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                autoBlock ? 'bg-emerald-500' : 'bg-[#0B234A]/20 dark:bg-white/20'
              }`}
            >
              <span
                className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  autoBlock ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </span>
          </button>

          {/* Actions */}
          <div className="flex items-center gap-2 pt-1">
            {editingSlot && onDelete && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tick');
                  onDelete(editingSlot.id);
                  onClose();
                }}
                aria-label="Delete slot"
                className="tactile-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-rose-400/45 bg-rose-500/14 text-rose-600 dark:text-rose-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={intervalInvalid}
              className={`tactile-press flex h-11 flex-1 items-center justify-center rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 text-sm font-bold text-white shadow-lg shadow-blue-600/25 ${
                intervalInvalid ? 'cursor-not-allowed opacity-50' : ''
              }`}
            >
              {editingSlot ? 'Save Changes' : 'Add Slot'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
});
