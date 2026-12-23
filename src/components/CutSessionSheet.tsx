import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  Inbox,
  Scissors,
  Sparkles,
  X,
} from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { getSlotVisualMeta } from '../data/previewData';
import {
  FridayAnchor,
  FridayWeekOverrides,
  SlotSuggestion,
  TimetableSlot,
} from '../types';
import {
  addDaysISO,
  formatShortDateISO,
} from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import {
  getActiveSlotsForExactDate,
  minutesToHHMM,
  resolveFridayModeForWeek,
  suggestSlotsForTask,
} from '../utils/schedulerEngine';
import {
  ChecklistSplitMode,
  computePart1RemainingMinutes,
  CutPlacementMode,
  CutSessionPayload,
  getSuggestedSecondHalfDates,
} from '../utils/sessionCutUtils';
import {
  formatDuration,
  formatTime12h,
  getDurationMinutes,
  toExtendedEndMinutes,
  toMinutes,
} from '../utils/timeUtils';
import { CrystalSheet, LiquidSegmentedControl, LiquidSwitch } from './FluidControls';
import { GlassTimePicker } from './GlassTimePicker';

interface CutSessionSheetProps {
  open: boolean;
  slot: TimetableSlot | null;
  originDateISO: string;
  allSlots: TimetableSlot[];
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  initialCutTimeHHMM?: string;
  onClose: () => void;
  onConfirmCut: (payload: CutSessionPayload) => void;
}

export const CutSessionSheet = memo(function CutSessionSheet({
  open,
  slot,
  originDateISO,
  allSlots,
  fridayAnchor,
  fridayOverrides,
  initialCutTimeHHMM,
  onClose,
  onConfirmCut,
}: CutSessionSheetProps) {
  const [cutTime, setCutTime] = useState('10:00');
  const [recurringScope, setRecurringScope] = useState<'this-only' | 'all-recurring'>('this-only');
  const [markPart1Done, setMarkPart1Done] = useState(true);
  const [part2Mode, setPart2Mode] = useState<CutPlacementMode>('schedule');
  const [part2DateISO, setPart2DateISO] = useState(originDateISO);
  const [part2StartTime, setPart2StartTime] = useState('14:00');
  const [part2EndTime, setPart2EndTime] = useState('15:00');
  const [checklistSplitMode, setChecklistSplitMode] =
    useState<ChecklistSplitMode>('unchecked-to-part2');
  const [clockTarget, setClockTarget] = useState<
    'cut' | 'part2Start' | 'part2End' | null
  >(null);

  useEffect(() => {
    if (!open || !slot) return;
    const sMin = toMinutes(slot.startTime);
    const eMin = toExtendedEndMinutes(slot.startTime, slot.endTime);
    const total = Math.max(30, eMin - sMin);
    const halfwayMin = sMin + Math.max(15, Math.round((total / 2) / 15) * 15);
    let defaultCutMin = halfwayMin;

    if (initialCutTimeHHMM) {
      let initMin = toMinutes(initialCutTimeHHMM);
      if (eMin > 1440 && initMin <= sMin) initMin += 1440;
      if (initMin >= sMin + 15 && initMin <= eMin - 15) {
        defaultCutMin = Math.round(initMin / 15) * 15;
      }
    }

    const clampedCut = Math.max(sMin + 15, Math.min(eMin - 15, defaultCutMin));
    const remMins = Math.max(15, eMin - clampedCut);

    // Suggest a sensible free slot for Part 2 — roll to tomorrow morning when cutting late at night
    const crossesOrLate = clampedCut >= 22 * 60 + 30 || clampedCut >= 1440;
    const defaultPart2Date = crossesOrLate ? addDaysISO(originDateISO, 1) : originDateISO;
    const sugStartMin = crossesOrLate
      ? 9 * 60
      : Math.min(22 * 60 + 30, Math.ceil(clampedCut / 30) * 30 + 30);
    const sugStartHHMM = minutesToHHMM(sugStartMin);
    const sugEndHHMM = minutesToHHMM(sugStartMin + remMins);

    setCutTime(minutesToHHMM(clampedCut));
    setRecurringScope('this-only');
    setMarkPart1Done(Boolean(initialCutTimeHHMM));
    setPart2Mode('schedule');
    setPart2DateISO(defaultPart2Date);
    setPart2StartTime(sugStartHHMM);
    setPart2EndTime(sugEndHHMM);
    setChecklistSplitMode('unchecked-to-part2');
    setClockTarget(null);
  }, [open, slot?.id, originDateISO, initialCutTimeHHMM]);

  const cutMetrics = useMemo(() => {
    if (!slot) {
      return {
        part1SpanMins: 60,
        remainingMins: 60,
        part1ExtCutMin: 60,
        invalidCut: false,
      };
    }
    const sMin = toMinutes(slot.startTime);
    const eMin = toExtendedEndMinutes(slot.startTime, slot.endTime);
    let rawCut = toMinutes(cutTime);
    if (eMin > 1440 && rawCut <= sMin) rawCut += 1440;
    const invalidCut = rawCut < sMin + 15 || rawCut > eMin - 15;
    const computed = computePart1RemainingMinutes(slot, cutTime);
    return { ...computed, invalidCut };
  }, [slot, cutTime]);

  const freeGaps = useMemo<SlotSuggestion[]>(() => {
    if (!open || !slot) return [];
    const fridayMode = fridayAnchor
      ? resolveFridayModeForWeek(originDateISO, fridayAnchor, fridayOverrides)
      : 'bio-week';
    return suggestSlotsForTask({
      slots: allSlots.filter((s) => s.id !== slot.id),
      subject: slot.subject,
      durationMins: Math.max(30, cutMetrics.remainingMins),
      timePreference: 'any',
      autoBlockDefault: slot.autoBlock,
      fridayWeekMode: fridayMode,
      fridayAnchor,
      fridayOverrides,
      scanWeekOffset: 0,
      scanDays: 4,
      allowOvernight: true,
    })
      .filter((sug) => {
        if (!sug.dateISO || sug.dateISO < originDateISO) return false;
        if (sug.dateISO === originDateISO) {
          return toMinutes(sug.startTime) >= cutMetrics.part1ExtCutMin;
        }
        return true;
      })
      .slice(0, 4);
  }, [
    open,
    slot,
    allSlots,
    originDateISO,
    fridayAnchor,
    fridayOverrides,
    cutMetrics.remainingMins,
    cutMetrics.part1ExtCutMin,
  ]);

  const part2Conflicts = useMemo(() => {
    if (!slot || part2Mode !== 'schedule') return [];
    const p2Start = toMinutes(part2StartTime);
    const p2ExtEnd = toExtendedEndMinutes(part2StartTime, part2EndTime);
    if (p2ExtEnd <= p2Start) return [];

    const resolver = fridayAnchor
      ? { anchor: fridayAnchor, overrides: fridayOverrides }
      : ('bio-week' as const);
    const activeDaySlots = getActiveSlotsForExactDate(
      allSlots.filter((s) => s.id !== slot.id),
      part2DateISO,
      resolver,
    );
    const hits = activeDaySlots
      .filter((s) => {
        const sStart = toMinutes(s.startTime);
        const sEnd = toExtendedEndMinutes(s.startTime, s.endTime);
        return p2Start < sEnd && p2ExtEnd > sStart;
      })
      .map((s) => s.title);

    // Also warn if Part 2 overlaps Part 1 on the same origin date
    if (part2DateISO === originDateISO) {
      const p1Start = toMinutes(slot.startTime);
      const p1End = cutMetrics.part1ExtCutMin;
      if (p2Start < p1End && p2ExtEnd > p1Start) {
        hits.unshift('Part 1');
      }
    }
    return hits;
  }, [
    slot,
    allSlots,
    part2Mode,
    part2DateISO,
    part2StartTime,
    part2EndTime,
    fridayAnchor,
    fridayOverrides,
    originDateISO,
    cutMetrics.part1ExtCutMin,
  ]);

  if (!open || !slot) return null;

  const visual = getSlotVisualMeta(slot);
  const totalSpanMins = Math.max(30, getDurationMinutes(slot.startTime, slot.endTime));
  const isRecurring = !slot.specificDateISO;
  const part2DurationMins = getDurationMinutes(part2StartTime, part2EndTime);
  const invalidPart2Time = part2Mode === 'schedule' && part2DurationMins < 15;
  const part2IsOvernight = toExtendedEndMinutes(part2StartTime, part2EndTime) > 1440;
  const hasChecklist = (slot.checklist?.length ?? 0) > 0;

  const quickCutPresets = (() => {
    const sMin = toMinutes(slot.startTime);
    const eMin = toExtendedEndMinutes(slot.startTime, slot.endTime);
    const candidates = [
      { label: '1h in', min: sMin + 60 },
      { label: 'Halfway', min: sMin + Math.round(((eMin - sMin) / 2) / 15) * 15 },
      { label: '2h in', min: sMin + 120 },
    ].filter((c, i, arr) => {
      if (c.min < sMin + 15 || c.min > eMin - 15) return false;
      return arr.findIndex((x) => x.min === c.min) === i;
    });
    return candidates;
  })();

  const handleApplyCutTime = (nextCutHHMM: string) => {
    setCutTime(nextCutHHMM);
    const nextCalc = computePart1RemainingMinutes(slot, nextCutHHMM);
    const p2StartMin = toMinutes(part2StartTime);
    // If Part 2 is scheduled on the same day and would now overlap Part 1, nudge it after the cut
    if (part2DateISO === originDateISO && nextCalc.part1ExtCutMin < 1440 && p2StartMin < nextCalc.part1ExtCutMin) {
      const nudgedStart = Math.min(1440 - 15, nextCalc.part1ExtCutMin);
      setPart2StartTime(minutesToHHMM(nudgedStart));
      setPart2EndTime(minutesToHHMM(nudgedStart + nextCalc.remainingMins));
      return;
    }
    setPart2EndTime(minutesToHHMM(p2StartMin + nextCalc.remainingMins));
  };

  const handleSave = () => {
    if (cutMetrics.invalidCut || invalidPart2Time) return;
    haptics.success();
    onConfirmCut({
      sourceSlot: slot,
      originDateISO,
      recurringScope: isRecurring ? recurringScope : 'all-recurring',
      cutTimeHHMM: minutesToHHMM(cutMetrics.part1ExtCutMin),
      markPart1Done,
      part2Mode,
      part2DateISO,
      part2StartTime,
      part2EndTime,
      checklistSplitMode,
    });
  };

  return (
    <>
      <CrystalSheet
        open={open}
        onClose={onClose}
        zIndexClass="z-[96]"
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="ios-glass-control min-h-[46px] flex-1 rounded-full text-xs font-semibold text-[#07142B] dark:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={cutMetrics.invalidCut || invalidPart2Time}
              onClick={handleSave}
              className="inline-flex min-h-[46px] flex-[1.5] items-center justify-center gap-1.5 rounded-full bg-blue-600 px-5 text-xs font-bold text-white shadow-lg shadow-blue-600/25 transition-transform active:scale-95 disabled:opacity-45 dark:bg-cyan-400 dark:text-[#04143B]"
            >
              <Scissors className="h-3.5 w-3.5" />
              <span>Cut Into 2 Parts</span>
            </button>
          </div>
        }
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Scissors className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
              <span className={visual.text}>{visual.name}</span>
              <span className="opacity-45">·</span>
              <span className="tabular-nums text-[#0B234A]/75 dark:text-sky-200/80">
                {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)} ({formatDuration(totalSpanMins)})
              </span>
            </div>
            <h2 className="mt-1 truncate text-lg font-bold text-[#07142B] dark:text-white">
              Cut Session · {slot.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cut session sheet"
            className="ios-glass-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Recurring Occurrence Safety Switch */}
        {isRecurring && (
          <div className="mt-3.5 space-y-1.5">
            <p className="text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
              Weekly Recurring Slot
            </p>
            <LiquidSegmentedControl
              options={[
                { id: 'this-only', label: `Only ${formatShortDateISO(originDateISO)}` },
                { id: 'all-recurring', label: 'Every Week' },
              ]}
              value={recurringScope}
              onChange={(v) => setRecurringScope(v)}
              size="sm"
            />
          </div>
        )}

        {/* Step 1: Part 1 & Cut Time */}
        <div className="ios-glass-tile mt-4 rounded-[24px] p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-blue-700 dark:bg-cyan-400/18 dark:text-cyan-200">
                Part 1
              </span>
              <p className="tabular-nums mt-1 text-sm font-bold text-[#07142B] dark:text-white">
                {formatTime12h(slot.startTime)} – {formatTime12h(cutTime)} ·{' '}
                <span className="text-blue-700 dark:text-cyan-300">
                  {formatDuration(cutMetrics.part1SpanMins)}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setClockTarget('cut')}
              className="ios-glass-control tabular-nums inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-[#07142B] active:scale-95 dark:text-white"
            >
              <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
              <span>Cut at {formatTime12h(cutTime)}</span>
            </button>
          </div>

          {/* Interactive Cut-Time Slider */}
          {(() => {
            const sMin = toMinutes(slot.startTime);
            const eMin = toExtendedEndMinutes(slot.startTime, slot.endTime);
            const minCut = sMin + 15;
            const maxCut = eMin - 15;
            if (maxCut <= minCut) return null;
            return (
              <div className="mt-3 space-y-1">
                <input
                  type="range"
                  min={minCut}
                  max={maxCut}
                  step={5}
                  value={Math.max(minCut, Math.min(maxCut, cutMetrics.part1ExtCutMin))}
                  aria-label="Adjust cut time"
                  onChange={(e) => {
                    haptics.tick();
                    handleApplyCutTime(minutesToHHMM(Number(e.target.value)));
                  }}
                  className="h-2 w-full cursor-pointer accent-blue-600 dark:accent-cyan-400"
                />
                <div className="tabular-nums flex items-center justify-between text-[10px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
                  <span>{formatTime12h(slot.startTime)}</span>
                  <span className="text-blue-700 dark:text-cyan-300">
                    Drag to cut · {formatDuration(cutMetrics.part1SpanMins)} / {formatDuration(cutMetrics.remainingMins)}
                  </span>
                  <span>{formatTime12h(slot.endTime)}</span>
                </div>
              </div>
            );
          })()}

          {quickCutPresets.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {quickCutPresets.map((p) => {
                const hhmm = minutesToHHMM(p.min);
                const active = hhmm === minutesToHHMM(cutMetrics.part1ExtCutMin);
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      handleApplyCutTime(hhmm);
                    }}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                        : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100'
                    }`}
                  >
                    {p.label} ({formatTime12h(hhmm)})
                  </button>
                );
              })}
            </div>
          )}

          {cutMetrics.invalidCut && (
            <p className="mt-2 text-[11px] font-semibold text-orange-600 dark:text-orange-300">
              Cut time must be at least 15m after start and 15m before end.
            </p>
          )}

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/25 pt-2.5 dark:border-sky-300/15">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#07142B] dark:text-white">
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" />
              <span>Mark Part 1 Complete now ({formatShortDateISO(originDateISO)})</span>
            </span>
            <LiquidSwitch
              checked={markPart1Done}
              onToggle={() => setMarkPart1Done((v) => !v)}
              ariaLabel="Mark Part 1 complete immediately"
              activeColorClass="bg-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.45)]"
            />
          </div>
        </div>

        {/* Step 2: Part 2 Placement & Custom Time */}
        <div className="ios-glass-tile mt-3 rounded-[24px] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="rounded-full bg-emerald-500/18 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:bg-emerald-400/18 dark:text-emerald-300">
                Part 2 · Remainder {formatDuration(cutMetrics.remainingMins)}
              </span>
            </div>
          </div>

          <LiquidSegmentedControl
            options={[
              { id: 'schedule', label: 'Pick Time' },
              { id: 'free-gap', label: 'Free Gaps' },
              { id: 'queue', label: 'Queue Later' },
            ]}
            value={part2Mode}
            onChange={(val) => {
              haptics.tick();
              setPart2Mode(val);
            }}
            size="sm"
            className="mt-2.5"
          />

          {part2Mode === 'schedule' && (
            <div className="mt-3 space-y-2.5">
              {/* Target Date Selector */}
              <div className="flex flex-wrap items-center gap-1.5">
                {getSuggestedSecondHalfDates(originDateISO).map((d) => {
                  const active = part2DateISO === d.dateISO;
                  return (
                    <button
                      key={d.dateISO}
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        setPart2DateISO(d.dateISO);
                      }}
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                        active
                          ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                          : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100'
                      }`}
                    >
                      {d.label} ({formatShortDateISO(d.dateISO)})
                    </button>
                  );
                })}
                <label className="ios-glass-control inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-blue-700 dark:text-cyan-300">
                  <Calendar className="h-3 w-3" />
                  <input
                    type="date"
                    value={part2DateISO}
                    onChange={(e) => {
                      if (e.target.value) setPart2DateISO(e.target.value);
                    }}
                    className="w-[104px] bg-transparent text-[11px] font-semibold focus:outline-none"
                  />
                </label>
              </div>

              {/* Start & End Time Pickers */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    Part 2 Start
                  </label>
                  <button
                    type="button"
                    onClick={() => setClockTarget('part2Start')}
                    className="ios-glass-control tabular-nums mt-1 flex min-h-[42px] w-full items-center justify-between rounded-full px-3.5 text-xs font-bold text-[#07142B] dark:text-white"
                  >
                    <span>{formatTime12h(part2StartTime)}</span>
                    <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                  </button>
                </div>

                <div>
                  <label className="block text-[10.5px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    Part 2 End ({formatDuration(part2DurationMins)})
                  </label>
                  <button
                    type="button"
                    onClick={() => setClockTarget('part2End')}
                    className="ios-glass-control tabular-nums mt-1 flex min-h-[42px] w-full items-center justify-between rounded-full px-3.5 text-xs font-bold text-[#07142B] dark:text-white"
                  >
                    <span>
                      {formatTime12h(part2EndTime)}
                      {part2IsOvernight ? ' (+1d)' : ''}
                    </span>
                    <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                  </button>
                </div>
              </div>

              {/* Quick Duration Stretch Chips on Part 2 */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                  Part 2 length:
                </span>
                {[cutMetrics.remainingMins, 60, 90, 120]
                  .filter((m, idx, arr) => m >= 15 && arr.indexOf(m) === idx)
                  .map((m) => {
                    const active = part2DurationMins === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setPart2EndTime(minutesToHHMM(toMinutes(part2StartTime) + m));
                        }}
                        className={`tabular-nums rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                          active
                            ? 'bg-emerald-600 text-white'
                            : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100'
                        }`}
                      >
                        {formatDuration(m)}
                        {m === cutMetrics.remainingMins ? ' (rem)' : ''}
                      </button>
                    );
                  })}
              </div>

              {invalidPart2Time && (
                <p className="text-[11px] font-semibold text-orange-600 dark:text-orange-300">
                  Part 2 must be at least 15 minutes long.
                </p>
              )}

              {part2Conflicts.length > 0 && (
                <div className="flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    Overlaps with {part2Conflicts.join(', ')}
                  </span>
                </div>
              )}
            </div>
          )}

          {part2Mode === 'free-gap' && (
            <div className="mt-3 space-y-1.5">
              {freeGaps.length === 0 ? (
                <p className="py-3 text-center text-xs text-[#0B234A]/70 dark:text-sky-200/75">
                  No automatic free gaps found — switch to Pick Time or Queue Later.
                </p>
              ) : (
                freeGaps.map((sug) => (
                  <button
                    key={sug.id}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setPart2DateISO(sug.dateISO ?? originDateISO);
                      setPart2StartTime(sug.startTime);
                      setPart2EndTime(sug.endTime);
                      setPart2Mode('schedule');
                    }}
                    className="ios-glass-control flex w-full items-center justify-between gap-2 rounded-[16px] px-3.5 py-2.5 text-left text-xs transition-transform active:scale-[0.98]"
                  >
                    <div>
                      <p className="font-bold text-[#07142B] dark:text-white">
                        {sug.day} {sug.dateISO ? formatShortDateISO(sug.dateISO) : ''} ·{' '}
                        {formatTime12h(sug.startTime)} – {formatTime12h(sug.endTime)}
                      </p>
                      <p className="text-[10.5px] text-[#0B234A]/70 dark:text-sky-200/75">
                        {sug.reason}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-600/15 px-2.5 py-1 text-[10.5px] font-bold text-blue-700 dark:bg-cyan-400/18 dark:text-cyan-200">
                      <Sparkles className="h-3 w-3" />
                      Use
                    </span>
                  </button>
                ))
              )}
            </div>
          )}

          {part2Mode === 'queue' && (
            <div className="ios-glass-control mt-3 flex items-center gap-2.5 rounded-[18px] px-3.5 py-3 text-xs text-[#0B234A]/80 dark:text-sky-100/85">
              <Inbox className="h-4 w-4 shrink-0 text-blue-600 dark:text-cyan-300" />
              <span>
                Part 2 ({formatDuration(cutMetrics.remainingMins)}) moves to your unscheduled queue.
              </span>
            </div>
          )}
        </div>

        {/* Checklist Split Preference */}
        {hasChecklist && (
          <div className="ios-glass-control mt-3 rounded-[22px] p-3">
            <p className="text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
              Checklist &amp; Sub-Tasks
            </p>
            <LiquidSegmentedControl
              options={[
                { id: 'unchecked-to-part2', label: 'Move Unchecked → Pt 2' },
                { id: 'keep-both', label: 'Keep on Both' },
              ]}
              value={checklistSplitMode}
              onChange={(v) => setChecklistSplitMode(v)}
              size="sm"
              className="mt-2"
            />
          </div>
        )}
      </CrystalSheet>

      <GlassTimePicker
        open={clockTarget !== null}
        zIndexClass="z-[115]"
        label={
          clockTarget === 'cut'
            ? 'Cut Session At'
            : clockTarget === 'part2Start'
              ? 'Part 2 Start Time'
              : 'Part 2 End Time'
        }
        value={
          clockTarget === 'cut'
            ? cutTime
            : clockTarget === 'part2Start'
              ? part2StartTime
              : part2EndTime
        }
        onChange={(val) => {
          if (clockTarget === 'cut') {
            handleApplyCutTime(val);
          } else if (clockTarget === 'part2Start') {
            const oldDur = Math.max(15, getDurationMinutes(part2StartTime, part2EndTime));
            setPart2StartTime(val);
            setPart2EndTime(minutesToHHMM(toMinutes(val) + oldDur));
          } else if (clockTarget === 'part2End') {
            setPart2EndTime(val);
          }
        }}
        onClose={() => setClockTarget(null)}
      />
    </>
  );
});
