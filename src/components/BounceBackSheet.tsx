import { CalendarCheck2, Check, Flame, HeartHandshake, RotateCcw, X } from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { isSchoolSlot, SUBJECT_META } from '../data/previewData';
import {
  DayCompletionLog,
  FridayAnchor,
  FridayWeekOverrides,
  ProgressionState,
  TimetableSlot,
} from '../types';
import {
  addDaysISO,
  formatShortDateISO,
  getDayOfWeek,
  getTodayISO,
  parseISODateLocal,
} from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import { getActiveSlotsForSchedule } from '../utils/schedulerEngine';
import { CrystalSheet, InfoTip, LiquidSwitch } from './FluidControls';

export interface BounceBackApplyPayload {
  excusedDateISOs: string[];
  classSlotsToCatchUp: Array<{ slot: TimetableSlot; dateISO: string }>;
  shiftOverdueTasks: boolean;
}

interface BounceBackSheetProps {
  open: boolean;
  todayISO: string;
  slots: TimetableSlot[];
  dailyLogs: Record<string, DayCompletionLog>;
  fridayAnchor: FridayAnchor;
  fridayOverrides: FridayWeekOverrides;
  progression: ProgressionState;
  onApply: (payload: BounceBackApplyPayload) => void;
  onClose: () => void;
}

const PRESET_DAYS = [2, 3, 5, 7, 10];

export const BounceBackSheet = memo(function BounceBackSheet({
  open,
  todayISO,
  slots,
  dailyLogs,
  fridayAnchor,
  fridayOverrides,
  progression,
  onApply,
  onClose,
}: BounceBackSheetProps) {
  const [daysCount, setDaysCount] = useState<number>(5);
  const [shiftOverdueTasks, setShiftOverdueTasks] = useState<boolean>(true);
  const [selectedClassKeys, setSelectedClassKeys] = useState<Set<string>>(() => new Set());

  const dateRange = useMemo(() => {
    const dates: string[] = [];
    for (let i = daysCount; i >= 1; i -= 1) {
      dates.push(addDaysISO(todayISO, -i));
    }
    return dates;
  }, [daysCount, todayISO]);

  const scan = useMemo(() => {
    const classOccurrences: Array<{ key: string; dateISO: string; slot: TimetableSlot }> = [];
    let unloggedCount = 0;

    for (const dateISO of dateRange) {
      const dow = getDayOfWeek(parseISODateLocal(dateISO));
      const daySlots = getActiveSlotsForSchedule(
        slots,
        { anchor: fridayAnchor, overrides: fridayOverrides },
        dateISO,
      ).filter((s) => s.day === dow);
      const completed = new Set(dailyLogs[dateISO]?.completedSlotIds ?? []);

      for (const s of daySlots) {
        if (completed.has(s.id) || progression.checkIns[`${dateISO}::${s.id}`]) continue;
        unloggedCount += 1;
        if (s.category === 'class' && !isSchoolSlot(s)) {
          classOccurrences.push({
            key: `${dateISO}::${s.id}`,
            dateISO,
            slot: s,
          });
        }
      }
    }

    return { classOccurrences, unloggedCount };
  }, [dateRange, slots, fridayAnchor, fridayOverrides, dailyLogs, progression.checkIns]);

  useEffect(() => {
    if (!open) return;
    setSelectedClassKeys(new Set(scan.classOccurrences.map((c) => c.key)));
  }, [open, daysCount]);

  const toggleClassKey = (key: string) => {
    haptics.tick();
    setSelectedClassKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleConfirm = () => {
    haptics.success();
    onApply({
      excusedDateISOs: dateRange,
      classSlotsToCatchUp: scan.classOccurrences
        .filter((c) => selectedClassKeys.has(c.key))
        .map(({ slot, dateISO }) => ({ slot, dateISO })),
      shiftOverdueTasks,
    });
  };

  const startLabel = formatShortDateISO(dateRange[0] ?? todayISO);
  const endLabel = formatShortDateISO(dateRange[dateRange.length - 1] ?? addDaysISO(todayISO, -1));

  return (
    <CrystalSheet
      open={open}
      onClose={onClose}
      zIndexClass="z-[78]"
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="ios-glass-control tactile-press min-h-[46px] rounded-full px-5 text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="tactile-press inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-emerald-600 text-sm font-semibold text-white shadow-lg shadow-emerald-600/25 dark:bg-emerald-500"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Apply Bounce-Back</span>
          </button>
        </div>
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <HeartHandshake className="h-3.5 w-3.5" />
            <span>Zero-Penalty Amnesty · {startLabel} – {endLabel}</span>
          </p>
          <div className="mt-0.5 flex items-center gap-1.5">
            <h2 className="text-lg font-semibold text-[#07142B] dark:text-white">
              Bounce-Back Reset
            </h2>
            <InfoTip
              title="Bounce-Back Reset"
              text="Step back without breaking your streak or piling up missed check-in penalties."
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Bounce-Back"
          className="ios-glass-control tactile-press inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#07142B] dark:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Days Away Selector */}
      <div className="mt-4">
        <p className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
          Days Away (Before {formatShortDateISO(getTodayISO())})
        </p>
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {PRESET_DAYS.map((d) => {
            const active = daysCount === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => {
                  haptics.tick();
                  setDaysCount(d);
                }}
                className={`tactile-press tabular-nums min-h-[42px] rounded-full text-xs font-semibold ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm dark:bg-emerald-500'
                    : 'ios-glass-control text-[#07142B] dark:text-sky-100'
                }`}
              >
                {d}d
              </button>
            );
          })}
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="ios-glass-tile mt-4 grid grid-cols-3 gap-2 rounded-[22px] p-3.5 text-center">
        <div>
          <p className="tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-300">
            {progression.streakDays}d
          </p>
          <p className="inline-flex items-center justify-center gap-1 text-[10.5px] text-[#0B234A]/70 dark:text-sky-200/75">
            <Flame className="h-3 w-3 text-orange-500" />
            <span>Streak Kept</span>
          </p>
        </div>
        <div>
          <p className="tabular-nums text-lg font-bold text-[#07142B] dark:text-white">
            {scan.unloggedCount}
          </p>
          <p className="text-[10.5px] text-[#0B234A]/70 dark:text-sky-200/75">
            Sessions Waived
          </p>
        </div>
        <div>
          <p className="tabular-nums text-lg font-bold text-blue-700 dark:text-cyan-300">
            {selectedClassKeys.size}
          </p>
          <p className="text-[10.5px] text-[#0B234A]/70 dark:text-sky-200/75">
            To Missed Queue
          </p>
        </div>
      </div>

      {/* Missed Classes Triage */}
      {scan.classOccurrences.length > 0 && (
        <div className="mt-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
              Classes from those days to catch up in Missed Work:
            </p>
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                if (selectedClassKeys.size === scan.classOccurrences.length) {
                  setSelectedClassKeys(new Set());
                } else {
                  setSelectedClassKeys(new Set(scan.classOccurrences.map((c) => c.key)));
                }
              }}
              className="text-[11px] font-semibold text-blue-700 dark:text-cyan-300"
            >
              {selectedClassKeys.size === scan.classOccurrences.length ? 'Clear all' : 'Select all'}
            </button>
          </div>
          <div className="mt-2 space-y-1.5">
            {scan.classOccurrences.map(({ key, dateISO, slot }) => {
              const checked = selectedClassKeys.has(key);
              const meta = SUBJECT_META[slot.subject];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleClassKey(key)}
                  className="ios-glass-tile tactile-press flex min-h-[46px] w-full items-center justify-between gap-3 rounded-[18px] px-3.5 py-2 text-left"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        checked
                          ? 'border-blue-500 bg-blue-600 text-white'
                          : 'border-blue-400/50 bg-transparent'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#07142B] dark:text-white">
                        {slot.title}
                      </p>
                      <p className="text-[10.5px] text-[#0B234A]/68 dark:text-sky-200/72">
                        <span className={`font-bold ${meta.text}`}>{meta.short}</span> ·{' '}
                        {formatShortDateISO(dateISO)} ({slot.day})
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Shift Deadlines Toggle */}
      <div className="ios-glass-control mt-4 flex items-center justify-between gap-3 rounded-full px-4 py-2.5">
        <div className="flex items-center gap-2">
          <CalendarCheck2 className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
          <span className="text-xs font-medium text-[#07142B] dark:text-white">
            Shift overdue Series deadlines from Today
          </span>
        </div>
        <LiquidSwitch
          checked={shiftOverdueTasks}
          onToggle={() => setShiftOverdueTasks((v) => !v)}
          ariaLabel="Shift overdue Series deadlines from Today"
        />
      </div>
    </CrystalSheet>
  );
});
