import {
  CalendarClock,
  Clock,
  Lock,
  MoonStar,
  Pencil,
  RefreshCw,
  Scissors,
  Shuffle,
  Sparkles,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { DAYS_ORDER, SUBJECT_META, SUGGEST_SESSION_CHIPS } from '../data/previewData';
import {
  DayOfWeek,
  FridayAnchor,
  FridayWeekOverrides,
  SlotSuggestion,
  SubjectId,
  TaskImportance,
  TimeExclusionWindow,
  TimePreference,
  TimetableSlot,
} from '../types';
import {
  addDaysISO,
  diffDaysISO,
  formatDeadlineRelative,
  formatShortDateISO,
  formatWeekRange,
  getDayOfWeek,
  getMondayISOForDate,
  getTodayISO,
  getWeekDaysForOffset,
  parseISODateLocal,
} from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import { formatUsdCompact } from '../utils/exchangeRate';
import {
  ACADEMIC_PAYOUTS_USD,
  computeSelfStudyEarningsForSession,
} from '../utils/wealthEngine';
import {
  evaluateSchedulePreflight,
  getWeekConflictHeatmap,
  minutesToHHMM,
  resolveFridayModeForWeek,
  suggestMultiDaySeriesSlots,
  suggestMultiSessionPlan,
  suggestSlotsForTask,
} from '../utils/schedulerEngine';
import {
  formatDuration,
  formatTime12h,
  getDurationMinutes,
  toExtendedEndMinutes,
  toMinutes,
} from '../utils/timeUtils';
import { CrystalCheckIcon, CrystalOwlIcon, CrystalWarningIcon } from './CrystalIcons';
import { CrystalSheet, InfoTip, LiquidSegmentedControl, LiquidSwitch } from './FluidControls';
import { GlassTimePicker } from './GlassTimePicker';
import { PreflightBanner } from './SeriesSessionPrimitives';
import { TimeExclusionPicker } from './TimeExclusionPicker';

export interface SmartSlotPickerPayload {
  title: string;
  subject: SubjectId;
  durationMins: number;
  deadlineISO?: string;
  importance?: TaskImportance;
  autoBlockDefault?: boolean;
  badgeLabel?: string;
  subtitleNote?: string;
  initialMode?: 'auto' | 'manual';
  seriesDayIndex?: number;
  targetSessionId?: string;
  batchDayIndices?: number[];
  sessionDurationsByDay?: Record<number, number>;
  sessionNamesByDay?: Record<number, string>;
  allowSessionCount?: boolean;
  defaultSessionCount?: number;
  allowOvernight?: boolean;
  doubleOrNothing?: boolean;
  isRescueContext?: boolean;
  unfinishedPrereqTitles?: string[];
  prefillDateISO?: string;
  prefillStartTime?: string;
  prefillEndTime?: string;
  minDateISO?: string;
  minStartTimeOnMinDate?: string;
  maxDateISO?: string;
  siblingDateBoundsByOrder?: Record<number, { minDateISO?: string; maxDateISO?: string }>;
}

interface SmartSlotPickerSheetProps {
  open: boolean;
  target: SmartSlotPickerPayload | null;
  slots: TimetableSlot[];
  fridayAnchor: FridayAnchor;
  fridayOverrides: FridayWeekOverrides;
  onConfirmSlot: (suggestion: SlotSuggestion & { allowOvernight?: boolean; doubleOrNothing?: boolean }) => void;
  onConfirmBatchSlots?: (suggestions: SlotSuggestion[]) => void;
  onClose: () => void;
}

const HEATMAP_TONE_CLASSES: Record<'green' | 'amber' | 'red', string> = {
  green: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
  amber: 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200',
  red: 'border-rose-500/45 bg-rose-500/15 text-rose-800 dark:text-rose-200',
};

type HorizonMode = 'this-week' | 'next-week' | 'span-2w' | 'span-3w' | 'span-4w' | 'auto-span';
type MaxPerWeekMode = 'auto' | 1 | 2 | 3 | 4 | 5;

const HORIZON_OPTIONS: Array<{ id: HorizonMode; label: string }> = [
  { id: 'this-week', label: 'This Wk' },
  { id: 'next-week', label: 'Next Wk' },
  { id: 'span-2w', label: '2 Wks' },
  { id: 'span-3w', label: '3 Wks' },
  { id: 'span-4w', label: '4 Wks' },
  { id: 'auto-span', label: 'Auto Span' },
];

export const SmartSlotPickerSheet = memo(function SmartSlotPickerSheet({
  open,
  target,
  slots,
  fridayAnchor,
  fridayOverrides,
  onConfirmSlot,
  onConfirmBatchSlots,
  onClose,
}: SmartSlotPickerSheetProps) {
  const todayISO = getTodayISO();
  const [mode, setMode] = useState<'auto' | 'manual'>('auto');
  const [durMins, setDurMins] = useState<number>(60);
  const [timePref, setTimePref] = useState<TimePreference>('any');
  const [preferredTimeStr, setPreferredTimeStr] = useState<string>('');
  const [horizonMode, setHorizonMode] = useState<HorizonMode>('this-week');
  const [maxPerWeekMode, setMaxPerWeekMode] = useState<MaxPerWeekMode>('auto');
  const [maxPerDayLimit, setMaxPerDayLimit] = useState<number>(0); // 0 = auto, 1-4 = slider cap
  const [pickedIdx, setPickedIdx] = useState<number>(0);
  const [scanSpin, setScanSpin] = useState<number>(0);
  const [sessionCount, setSessionCount] = useState<number>(1);
  const [allowOvernight, setAllowOvernight] = useState<boolean>(false);
  const [excludedDays, setExcludedDays] = useState<DayOfWeek[]>([]);
  const [excludedTimeWindows, setExcludedTimeWindows] = useState<TimeExclusionWindow[]>([]);
  const [splitPreviewPlan, setSplitPreviewPlan] = useState<SlotSuggestion[] | null>(null);
  const [doubleOrNothing, setDoubleOrNothing] = useState<boolean>(false);

  // Batch interactive controls
  const [lockedByDayIdx, setLockedByDayIdx] = useState<Record<number, SlotSuggestion>>({});
  const [shuffleOffsetByDayIdx, setShuffleOffsetByDayIdx] = useState<Record<number, number>>({});
  const [durationOverrideByDayIdx, setDurationOverrideByDayIdx] = useState<Record<number, number>>({});
  const [editingBatchDayIdx, setEditingBatchDayIdx] = useState<number | null>(null);

  // Manual controls
  const [manualDateISO, setManualDateISO] = useState<string>(todayISO);
  const [manualStart, setManualStart] = useState<string>('18:00');
  const [manualEnd, setManualEnd] = useState<string>('19:00');
  const [manualAutoBlock, setManualAutoBlock] = useState<boolean>(true);
  const [clockTarget, setClockTarget] = useState<'start' | 'end' | null>(null);

  useEffect(() => {
    if (!open || !target) return;
    const initDur = Math.max(15, target.durationMins || 60);
    const startMode = target.initialMode ?? 'auto';
    const initCount = Math.max(
      1,
      target.batchDayIndices?.length ?? target.defaultSessionCount ?? 1,
    );
    setDurMins(initDur);
    setMode(startMode);
    setTimePref('any');
    setPreferredTimeStr('');
    setHorizonMode(initCount >= 4 ? 'auto-span' : initCount >= 2 ? 'span-2w' : 'this-week');
    setMaxPerWeekMode('auto');
    setMaxPerDayLimit(0);
    setPickedIdx(0);
    setScanSpin(0);
    setSessionCount(initCount);
    setAllowOvernight(Boolean(target.allowOvernight));
    setExcludedDays([]);
    setExcludedTimeWindows([]);
    setSplitPreviewPlan(null);
    setDoubleOrNothing(Boolean(target.doubleOrNothing));
    setLockedByDayIdx({});
    setShuffleOffsetByDayIdx({});
    setDurationOverrideByDayIdx({});
    setEditingBatchDayIdx(null);

    const defaultDate =
      target.prefillDateISO ?? (startMode === 'manual' ? todayISO : addDaysISO(todayISO, 1));
    const startStr = target.prefillStartTime ?? '18:00';
    const endRawMin = target.prefillEndTime
      ? toExtendedEndMinutes(startStr, target.prefillEndTime)
      : toMinutes(startStr) + initDur;
    setManualDateISO(defaultDate);
    setManualStart(startStr);
    setManualEnd(target.prefillEndTime ?? minutesToHHMM(endRawMin));
    if (endRawMin > 1440) {
      setAllowOvernight(true);
    }
    setManualAutoBlock(target.autoBlockDefault ?? true);
  }, [open, target, todayISO]);

  const resolvedScanWeekOffset = horizonMode === 'next-week' ? 1 : 0;

  const resolvedHorizonDays = useMemo(() => {
    if (horizonMode === 'this-week' || horizonMode === 'next-week') return 7;
    if (horizonMode === 'span-2w') return 14;
    if (horizonMode === 'span-3w') return 21;
    if (horizonMode === 'span-4w') return 28;
    // Auto Span: pace comfortably (~3 sessions/week default, min 14d, up to 365d)
    let span = Math.min(365, Math.max(14, Math.ceil(sessionCount / 3) * 7));
    if (excludedDays.length > 0 && excludedDays.length < 7) {
      const usablePerWeek = 7 - excludedDays.length;
      const minNeededSpan = Math.ceil((sessionCount / usablePerWeek) * 7) + 7;
      span = Math.min(365, Math.max(span, minNeededSpan));
    }
    if (target?.deadlineISO) {
      const dlDays = diffDaysISO(todayISO, target.deadlineISO) + 1;
      if (dlDays >= 1 && dlDays < span) {
        span = Math.max(1, dlDays);
      }
    }
    return span;
  }, [horizonMode, sessionCount, excludedDays.length, target?.deadlineISO, todayISO]);

  const weekHeatmap = useMemo(() => {
    if (!open) return [];
    return getWeekConflictHeatmap({
      slots,
      fridayAnchor,
      fridayOverrides,
      scanWeekOffset: resolvedScanWeekOffset,
    });
  }, [open, slots, fridayAnchor, fridayOverrides, resolvedScanWeekOffset]);

  const preferredStartMin = useMemo(() => {
    if (!preferredTimeStr || !/^\d{2}:\d{2}$/.test(preferredTimeStr)) return undefined;
    return toMinutes(preferredTimeStr);
  }, [preferredTimeStr]);

  const suggestions = useMemo(() => {
    if (!open || !target) return [];
    const targetDays = getWeekDaysForOffset(resolvedScanWeekOffset, new Date());
    const fridayMode = resolveFridayModeForWeek(
      targetDays[0]?.dateISO ?? todayISO,
      fridayAnchor,
      fridayOverrides,
    );
    const list = suggestSlotsForTask({
      slots,
      subject: target.subject,
      durationMins: durMins,
      timePreference: timePref,
      preferredStartMin,
      autoBlockDefault: target.autoBlockDefault ?? true,
      fridayWeekMode: fridayMode,
      fridayAnchor,
      fridayOverrides,
      scanWeekOffset: resolvedScanWeekOffset,
      scanDays: resolvedHorizonDays,
      deadlineISO: target.deadlineISO,
      importance: target.importance,
      allowOvernight,
      excludedDays,
      excludedTimeWindows,
      minDateISO: target.minDateISO,
      minStartTimeOnMinDate: target.minStartTimeOnMinDate,
      maxDateISO: target.maxDateISO,
    });
    if (scanSpin === 0 || list.length <= 1) return list;
    const shift = scanSpin % list.length;
    return [...list.slice(shift), ...list.slice(0, shift)];
  }, [
    open,
    target,
    resolvedScanWeekOffset,
    resolvedHorizonDays,
    todayISO,
    fridayAnchor,
    fridayOverrides,
    slots,
    durMins,
    timePref,
    preferredStartMin,
    scanSpin,
    allowOvernight,
    excludedDays,
    excludedTimeWindows,
  ]);

  const canAdjustSessions = Boolean(
    onConfirmBatchSlots &&
      (target?.allowSessionCount ||
        (target?.batchDayIndices && target.batchDayIndices.length > 0)),
  );

  const isBatchAutoMode = Boolean(sessionCount > 1 && onConfirmBatchSlots);

  const effectiveBatchDayIndices = useMemo(() => {
    if (sessionCount <= 1) return undefined;
    const seed = target?.batchDayIndices ? [...target.batchDayIndices] : [];
    const unique = Array.from(new Set(seed)).sort((a, b) => a - b);
    if (unique.length >= sessionCount) return unique.slice(0, sessionCount);
    const used = new Set(unique);
    let nextIdx = unique.length > 0 ? Math.max(...unique) + 1 : 1;
    while (unique.length < sessionCount) {
      while (used.has(nextIdx)) nextIdx += 1;
      used.add(nextIdx);
      unique.push(nextIdx);
      nextIdx += 1;
    }
    return unique.sort((a, b) => a - b);
  }, [sessionCount, target?.batchDayIndices]);

  const batchSuggestions = useMemo(() => {
    if (!open || !target || !isBatchAutoMode || !effectiveBatchDayIndices) return [];
    const targetDays = getWeekDaysForOffset(resolvedScanWeekOffset, new Date());
    const fridayMode = resolveFridayModeForWeek(
      targetDays[0]?.dateISO ?? todayISO,
      fridayAnchor,
      fridayOverrides,
    );

    const mergedDurations: Record<number, number> = {
      ...(target.sessionDurationsByDay ?? {}),
      ...durationOverrideByDayIdx,
    };

    // Keep locked slots intact as extra busy obstacles while computing remaining days
    const unlockedIndices = effectiveBatchDayIndices.filter((idx) => !lockedByDayIdx[idx]);
    const virtualBusySlots: TimetableSlot[] = [
      ...slots,
      ...Object.entries(lockedByDayIdx).map(([idxStr, lockedSug]) => ({
        id: `locked-virtual-${idxStr}`,
        day: lockedSug.day,
        specificDateISO: lockedSug.dateISO,
        startTime: lockedSug.startTime,
        endTime: lockedSug.endTime,
        category: 'self-study' as const,
        subject: target.subject,
        title: `Locked S${idxStr}`,
        subtitle: '',
        autoBlock: true,
      })),
    ];

    const computedUnlocked =
      unlockedIndices.length > 0
        ? suggestMultiDaySeriesSlots({
            slots: virtualBusySlots,
            subject: target.subject,
            dayCount: unlockedIndices.length,
            dayIndices: unlockedIndices,
            durationMins: durMins,
            sessionDurationsByDay: mergedDurations,
            sessionNamesByDay: target.sessionNamesByDay,
            timePreference: timePref,
            preferredStartMin,
            autoBlockDefault: target.autoBlockDefault ?? true,
            fridayWeekMode: fridayMode,
            fridayAnchor,
            fridayOverrides,
            scanWeekOffset: resolvedScanWeekOffset,
            scanHorizonDays: resolvedHorizonDays,
            maxSessionsPerWeek: maxPerWeekMode === 'auto' ? undefined : maxPerWeekMode,
            maxSessionsPerDay: maxPerDayLimit > 0 ? maxPerDayLimit : undefined,
            spreadAcrossWeeks: resolvedHorizonDays > 7,
            deadlineISO: target.deadlineISO,
            importance: target.importance,
            allowOvernight,
            excludedDays,
            excludedTimeWindows,
            siblingDateBoundsByOrder: target.siblingDateBoundsByOrder,
          })
        : [];

    // Apply per-session shuffle rotation on unlocked items with monotonic bounds from neighboring items
    const resolvedByIdx = new Map<number, SlotSuggestion>();
    for (const [idxStr, lockedSug] of Object.entries(lockedByDayIdx)) {
      resolvedByIdx.set(Number(idxStr), lockedSug);
    }
    computedUnlocked.forEach((sug) => {
      const idx = sug.seriesDayIndex ?? 1;
      const shuffleShift = shuffleOffsetByDayIdx[idx] ?? 0;
      if (shuffleShift > 0) {
        const sibBound = target.siblingDateBoundsByOrder?.[idx];
        let lowerDate = sibBound?.minDateISO;
        let upperDate = sibBound?.maxDateISO;
        for (const [otherIdx, otherSug] of resolvedByIdx.entries()) {
          if (!otherSug.dateISO) continue;
          if (otherIdx < idx && (!lowerDate || otherSug.dateISO > lowerDate)) {
            lowerDate = otherSug.dateISO;
          }
          if (otherIdx > idx && (!upperDate || otherSug.dateISO < upperDate)) {
            upperDate = otherSug.dateISO;
          }
        }
        const altCands = suggestSlotsForTask({
          slots: virtualBusySlots,
          subject: target.subject,
          durationMins: mergedDurations[idx] ?? sug.durationMins,
          timePreference: timePref,
          preferredStartMin,
          autoBlockDefault: target.autoBlockDefault ?? true,
          fridayWeekMode: fridayMode,
          fridayAnchor,
          fridayOverrides,
          scanWeekOffset: resolvedScanWeekOffset,
          scanDays: resolvedHorizonDays,
          deadlineISO: target.deadlineISO,
          importance: target.importance,
          allowOvernight,
          excludedDays,
          excludedTimeWindows,
          minDateISO: lowerDate,
          maxDateISO: upperDate,
        });
        const alt = altCands[shuffleShift % Math.max(1, altCands.length)];
        if (alt) {
          resolvedByIdx.set(idx, {
            ...alt,
            id: sug.id,
            seriesDayIndex: idx,
            sessionTitle: sug.sessionTitle,
          });
          return;
        }
      }
      resolvedByIdx.set(idx, sug);
    });

    return effectiveBatchDayIndices
      .map((idx) => resolvedByIdx.get(idx))
      .filter((s): s is SlotSuggestion => Boolean(s));
  }, [
    open,
    target,
    isBatchAutoMode,
    effectiveBatchDayIndices,
    resolvedScanWeekOffset,
    resolvedHorizonDays,
    maxPerWeekMode,
    maxPerDayLimit,
    todayISO,
    fridayAnchor,
    fridayOverrides,
    slots,
    durMins,
    timePref,
    preferredStartMin,
    allowOvernight,
    excludedDays,
    excludedTimeWindows,
    lockedByDayIdx,
    shuffleOffsetByDayIdx,
    durationOverrideByDayIdx,
  ]);

  const batchWeekGroups = useMemo(() => {
    const groups: Array<{
      weekMondayISO: string;
      label: string;
      items: Array<{ sug: SlotSuggestion; orderIdx: number }>;
    }> = [];
    const byWeek = new Map<
      string,
      { weekMondayISO: string; label: string; items: Array<{ sug: SlotSuggestion; orderIdx: number }> }
    >();
    batchSuggestions.forEach((sug, idx) => {
      const wk = sug.dateISO
        ? getMondayISOForDate(sug.dateISO)
        : getMondayISOForDate(todayISO);
      let grp = byWeek.get(wk);
      if (!grp) {
        grp = {
          weekMondayISO: wk,
          label: `Week of ${formatWeekRange(wk)}`,
          items: [],
        };
        byWeek.set(wk, grp);
        groups.push(grp);
      }
      grp.items.push({ sug, orderIdx: idx });
    });
    groups.sort((a, b) => a.weekMondayISO.localeCompare(b.weekMondayISO));
    groups.forEach((grp) => {
      grp.items.sort((a, b) => {
        const d = (a.sug.dateISO ?? '').localeCompare(b.sug.dateISO ?? '');
        if (d !== 0) return d;
        const t = a.sug.startTime.localeCompare(b.sug.startTime);
        if (t !== 0) return t;
        return (a.sug.seriesDayIndex ?? a.orderIdx) - (b.sug.seriesDayIndex ?? b.orderIdx);
      });
    });
    return groups;
  }, [batchSuggestions, todayISO]);

  const manualPreflight = useMemo(() => {
    if (!open || mode !== 'manual' || !manualDateISO || !target) return null;
    const targetDay = getDayOfWeek(parseISODateLocal(manualDateISO));
    return evaluateSchedulePreflight({
      slots,
      day: targetDay,
      dateISO: manualDateISO,
      startTime: manualStart,
      endTime: manualEnd,
      deadlineISO: target.deadlineISO,
      unfinishedPrereqTitles: target.unfinishedPrereqTitles,
      fridayAnchor,
      fridayOverrides,
      excludedTimeWindows,
    });
  }, [open, mode, manualDateISO, manualStart, manualEnd, target, slots, fridayAnchor, fridayOverrides, excludedTimeWindows]);

  if (!target) return null;
  const subj = SUBJECT_META[target.subject];
  const selectedSug = suggestions[pickedIdx] ?? suggestions[0] ?? null;
  const effectiveSeriesDayIndex = target.seriesDayIndex ?? effectiveBatchDayIndices?.[0];

  const durHoursPart = Math.floor(durMins / 60);
  const durMinsPart = durMins % 60;
  const manualDur = getDurationMinutes(manualStart, manualEnd);
  const manualValid = manualDur > 0 && Boolean(manualDateISO);

  const handleSetDurationFromHM = (nextH: number, nextM: number) => {
    const cleanH = Math.max(0, Math.min(18, Number.isFinite(nextH) ? nextH : 0));
    const cleanM = Math.max(0, Math.min(59, Number.isFinite(nextM) ? nextM : 0));
    const total = Math.max(15, cleanH * 60 + cleanM);
    setDurMins(total);
    setSplitPreviewPlan(null);
    setPickedIdx(0);
    if (mode === 'manual') {
      const endTotal = toMinutes(manualStart) + total;
      setManualEnd(minutesToHHMM(endTotal));
      if (endTotal > 1440) setAllowOvernight(true);
    }
  };

  const handleTriggerOptionalSplit = () => {
    if (!target) return;
    haptics.tap();
    const targetDays = getWeekDaysForOffset(resolvedScanWeekOffset, new Date());
    const fridayMode = resolveFridayModeForWeek(
      targetDays[0]?.dateISO ?? todayISO,
      fridayAnchor,
      fridayOverrides,
    );
    const plan = suggestMultiSessionPlan({
      slots,
      subject: target.subject,
      totalRemainingMins: durMins,
      chunkMins: Math.min(120, Math.max(45, Math.round(durMins / 2 / 15) * 15)),
      timePreference: timePref,
      autoBlockDefault: target.autoBlockDefault ?? true,
      fridayWeekMode: fridayMode,
      fridayAnchor,
      fridayOverrides,
      scanWeekOffset: resolvedScanWeekOffset,
      scanDays: resolvedHorizonDays,
      deadlineISO: target.deadlineISO,
      importance: target.importance,
      allowOvernight,
      excludedDays,
      excludedTimeWindows,
    });
    setSplitPreviewPlan(plan);
  };

  const handleConfirmManual = () => {
    if (!manualValid) return;
    const dObj = parseISODateLocal(manualDateISO);
    const isOvernightManual = toExtendedEndMinutes(manualStart, manualEnd) > 1440;
    const sug: SlotSuggestion & { allowOvernight?: boolean; doubleOrNothing?: boolean } = {
      id: `manual-${Date.now()}`,
      day: getDayOfWeek(dObj),
      dateISO: manualDateISO,
      startTime: manualStart,
      endTime: manualEnd,
      durationMins: manualDur,
      reason: target.subtitleNote ?? 'Scheduled manually',
      autoBlock: manualAutoBlock,
      seriesDayIndex: effectiveSeriesDayIndex,
      targetSessionId: target.targetSessionId,
      allowOvernight: allowOvernight || isOvernightManual,
      doubleOrNothing,
    };
    haptics.success();
    onConfirmSlot(sug);
  };

  const toggleExcludedDay = (d: DayOfWeek) => {
    haptics.tick();
    setExcludedDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : prev.length < 6 ? [...prev, d] : prev,
    );
    setPickedIdx(0);
  };

  return (
    <CrystalSheet
      open={open}
      onClose={onClose}
      zIndexClass="z-[85]"
      maxWidthClass="max-w-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-xs font-semibold ${subj.text}`}>
            {target.badgeLabel ?? `${subj.name} · Slot Finder`}
          </p>
          <h2 className="mt-0.5 truncate text-lg font-semibold text-[#07142B] dark:text-white">
            {target.title}
          </h2>
          {target.deadlineISO && (
            <p className="mt-0.5 text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
              Deadline: {formatShortDateISO(target.deadlineISO)} ({formatDeadlineRelative(target.deadlineISO, todayISO)})
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close slot picker"
          className="ios-glass-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#07142B] dark:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Mode Switcher: Auto-Fit vs Manual */}
      <LiquidSegmentedControl
        options={[
          { id: 'auto', label: 'Auto-Fit Gaps' },
          { id: 'manual', label: 'Pick Date & Time' },
        ]}
        value={mode}
        onChange={(val) => setMode(val)}
        size="md"
        className="mt-3"
      />

      {mode === 'auto' ? (
        <div className="mt-3 space-y-3">
          {/* Uncapped Duration Selector: Presets + Custom Hours/Minutes */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Session length (no limit)
              </p>
              <span className="tabular-nums text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                {formatDuration(durMins)} · +{formatUsdCompact(computeSelfStudyEarningsForSession(0, durMins))}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {SUGGEST_SESSION_CHIPS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setDurMins(mins);
                    setSplitPreviewPlan(null);
                    setPickedIdx(0);
                  }}
                  className={`min-h-[30px] rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                    durMins === mins
                      ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                      : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100/85'
                  }`}
                >
                  {formatDuration(mins)}
                </button>
              ))}
            </div>

            {/* Custom H + M Duration Inputs + Overnight Toggle */}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div className="ios-glass-control flex items-center gap-1.5 rounded-full px-3 py-1">
                <span className="text-[10.5px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                  Custom:
                </span>
                <input
                  type="number"
                  min={0}
                  max={18}
                  value={durHoursPart}
                  onChange={(e) => handleSetDurationFromHM(Number(e.target.value), durMinsPart)}
                  aria-label="Custom session hours"
                  className="tabular-nums w-9 bg-transparent text-center text-xs font-bold text-[#07142B] focus:outline-none dark:text-white"
                />
                <span className="text-[10.5px] font-semibold opacity-70">h</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  step={5}
                  value={durMinsPart}
                  onChange={(e) => handleSetDurationFromHM(durHoursPart, Number(e.target.value))}
                  aria-label="Custom session minutes"
                  className="tabular-nums w-9 bg-transparent text-center text-xs font-bold text-[#07142B] focus:outline-none dark:text-white"
                />
                <span className="text-[10.5px] font-semibold opacity-70">m</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  setAllowOvernight((v) => !v);
                  setPickedIdx(0);
                }}
                className={`inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 text-[11px] font-semibold transition-colors ${
                  allowOvernight
                    ? 'bg-indigo-600 text-white shadow-sm dark:bg-indigo-500'
                    : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-200/80'
                }`}
              >
                <MoonStar className="h-3 w-3" />
                <span>Overnight 12 AM+</span>
              </button>
            </div>
          </div>

          {/* Time Preference + Multi-Week Horizon */}
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'any', label: 'Any', lateOwl: false },
                  { id: 'morning', label: 'Morning', lateOwl: false },
                  { id: 'afternoon', label: 'Afternoon', lateOwl: false },
                  { id: 'night', label: 'Night', lateOwl: false },
                  { id: 'late-night', label: 'Late', lateOwl: true },
                ] as const
              ).map((pref) => (
                <button
                  key={pref.id}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setTimePref(pref.id);
                    setPickedIdx(0);
                  }}
                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold ${
                    timePref === pref.id
                      ? 'bg-cyan-500/25 text-blue-800 ring-1 ring-blue-500/50 dark:text-cyan-200 dark:ring-cyan-300/60'
                      : 'ios-glass-control text-[#0B234A]/75 dark:text-sky-200/75'
                  }`}
                >
                  {pref.lateOwl && <CrystalOwlIcon className="h-3.5 w-3.5 shrink-0" />}
                  <span>{pref.label}</span>
                </button>
              ))}
            </div>

            {/* Preferred Specific Start Time */}
            <div className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3 py-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-cyan-300" />
                <span className="truncate text-[11px] font-semibold text-[#07142B] dark:text-white">
                  Preferred Time
                </span>
                <InfoTip
                  title="Preferred Time"
                  text="Auto-scheduler aims each suggestion as close as possible to this exact start time inside open gaps."
                />
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <input
                  type="time"
                  value={preferredTimeStr}
                  onChange={(e) => {
                    haptics.tick();
                    setPreferredTimeStr(e.target.value);
                    setPickedIdx(0);
                  }}
                  aria-label="Preferred start time"
                  className="tabular-nums rounded-full bg-white/60 px-2.5 py-0.5 text-[11px] font-bold text-[#07142B] focus:outline-none dark:bg-sky-950/60 dark:text-cyan-200"
                />
                {preferredTimeStr && (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setPreferredTimeStr('');
                      setPickedIdx(0);
                    }}
                    className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold text-orange-600 dark:text-orange-300"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                  Schedule Horizon
                </span>
                <span className="tabular-nums text-[10.5px] font-semibold text-blue-700 dark:text-cyan-300">
                  {horizonMode === 'next-week'
                    ? 'Next week (7d)'
                    : horizonMode === 'auto-span'
                      ? `Auto spread (${Math.max(1, Math.ceil(resolvedHorizonDays / 7))} wks · ${resolvedHorizonDays}d)`
                      : resolvedHorizonDays > 7
                        ? `Across ${Math.round(resolvedHorizonDays / 7)} weeks (${resolvedHorizonDays}d)`
                        : 'This week (7d)'}
                </span>
              </div>
              <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5">
                {HORIZON_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setHorizonMode(opt.id);
                      setPickedIdx(0);
                    }}
                    className={`min-h-[30px] shrink-0 rounded-full px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      horizonMode === opt.id
                        ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                        : 'ios-glass-control text-[#0B234A]/75 dark:text-sky-200/75'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Conflict Heatmap + Excluded Days Constraints (#10) */}
          <div className="ios-glass-control rounded-[20px] p-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-[10.5px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                Week Load Heatmap · Tap a day to exclude
              </span>
              {excludedDays.length > 0 && (
                <button
                  type="button"
                  onClick={() => setExcludedDays([])}
                  className="text-[10.5px] font-semibold text-blue-600 dark:text-cyan-300"
                >
                  Clear skip ({excludedDays.length})
                </button>
              )}
            </div>
            <div className="mt-1.5 grid grid-cols-7 gap-1">
              {(weekHeatmap.length > 0
                ? weekHeatmap
                : DAYS_ORDER.map((day) => ({
                    day,
                    dateISO: todayISO,
                    busyHours: 0,
                    maxFreeGapMins: 480,
                    tone: 'green' as const,
                  }))
              ).map((cell) => {
                const isExcluded = excludedDays.includes(cell.day);
                return (
                  <button
                    key={cell.day}
                    type="button"
                    onClick={() => toggleExcludedDay(cell.day)}
                    title={`${cell.day}: ${cell.busyHours}h busy · max ${formatDuration(cell.maxFreeGapMins)} gap`}
                    className={`flex flex-col items-center rounded-xl border py-1 text-center transition-all ${
                      isExcluded
                        ? 'border-slate-400/35 bg-slate-500/15 opacity-45 line-through'
                        : HEATMAP_TONE_CLASSES[cell.tone]
                    }`}
                  >
                    <span className="text-[10px] font-bold">{cell.day}</span>
                    <span className="tabular-nums text-[9px] font-semibold opacity-80">
                      {Math.floor(cell.maxFreeGapMins / 60)}h
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <TimeExclusionPicker
            value={excludedTimeWindows}
            onChange={(next) => {
              setExcludedTimeWindows(next);
              setSplitPreviewPlan(null);
              setPickedIdx(0);
            }}
          />

          {/* Days / Slots / Sessions Selector */}
          {canAdjustSessions && (
            <div className="space-y-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    Days / Slots / Sessions
                  </p>
                  <span className="tabular-nums text-[11px] font-bold text-blue-700 dark:text-cyan-300">
                    {sessionCount} {sessionCount === 1 ? 'session (single slot)' : 'sessions'}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <div className="ios-glass-control grid flex-1 grid-cols-5 gap-1 rounded-full p-1">
                    {[1, 2, 3, 4, 5].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setSessionCount(cnt);
                          if (cnt >= 4 && horizonMode === 'this-week') {
                            setHorizonMode('auto-span');
                          } else if (cnt >= 2 && horizonMode === 'this-week') {
                            setHorizonMode('span-2w');
                          }
                          setPickedIdx(0);
                        }}
                        className={`tabular-nums min-h-[30px] rounded-full text-[11px] font-semibold transition-colors ${
                          sessionCount === cnt
                            ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                            : 'text-[#0B234A]/80 dark:text-sky-100/85'
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                  <div className="ios-glass-control flex items-center gap-0.5 rounded-full p-1">
                    <button
                      type="button"
                      disabled={sessionCount <= 1}
                      onClick={() => {
                        haptics.tick();
                        setSessionCount((c) => Math.max(1, c - 1));
                      }}
                      aria-label="Decrease sessions"
                      className="inline-flex h-[30px] w-7 items-center justify-center rounded-full text-xs font-bold disabled:opacity-35"
                    >
                      -
                    </button>
                    <span className="tabular-nums min-w-[20px] text-center text-[11px] font-bold">
                      {sessionCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        const nextCnt = sessionCount + 1;
                        setSessionCount(nextCnt);
                        if (nextCnt >= 4 && horizonMode === 'this-week') {
                          setHorizonMode('auto-span');
                        } else if (nextCnt >= 2 && horizonMode === 'this-week') {
                          setHorizonMode('span-2w');
                        }
                      }}
                      aria-label="Increase sessions"
                      className="inline-flex h-[30px] w-7 items-center justify-center rounded-full text-xs font-bold disabled:opacity-35"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {isBatchAutoMode && (
                <div className="space-y-2">
                  {/* Auto-Balance Preview Slider (Max sessions per day: Auto or 1–4) */}
                  <div className="ios-glass-control rounded-[20px] px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-[#07142B] dark:text-white">
                          Auto-Balance / Day
                        </span>
                        <InfoTip
                          title="Daily Pacing"
                          text="Dial the maximum sessions placed on a single day. The preview updates immediately so you can spread big series comfortably."
                        />
                      </div>
                      <span className="tabular-nums text-[10.5px] font-bold text-blue-700 dark:text-cyan-300">
                        {maxPerDayLimit === 0 ? 'Auto' : `Max ${maxPerDayLimit}/day`}
                        {batchSuggestions.length > 0 &&
                          ` · ${new Set(batchSuggestions.map((s) => s.dateISO)).size}d span`}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setMaxPerDayLimit(0);
                        }}
                        className={`min-h-[26px] shrink-0 rounded-full px-2.5 text-[10px] font-bold transition-colors ${
                          maxPerDayLimit === 0
                            ? 'bg-blue-600 text-white dark:bg-blue-500'
                            : 'bg-blue-500/12 text-[#0B234A]/75 dark:text-sky-200/75'
                        }`}
                      >
                        Auto
                      </button>
                      <input
                        type="range"
                        min={1}
                        max={4}
                        step={1}
                        value={maxPerDayLimit === 0 ? 1 : maxPerDayLimit}
                        aria-label="Max sessions per day"
                        onChange={(e) => {
                          haptics.tick();
                          setMaxPerDayLimit(Number(e.target.value));
                        }}
                        className="h-2 w-full cursor-pointer accent-blue-600 dark:accent-cyan-400"
                      />
                      <span className="tabular-nums w-8 text-right text-[10.5px] font-bold text-[#0B234A]/80 dark:text-sky-200/80">
                        1–4
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10.5px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                      Max / week pacing
                    </span>
                    <div className="flex items-center gap-1">
                      {(['auto', 1, 2, 3, 4, 5] as MaxPerWeekMode[]).map((cap) => (
                        <button
                          key={String(cap)}
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            setMaxPerWeekMode(cap);
                          }}
                          className={`tabular-nums min-h-[26px] rounded-full px-2 text-[10.5px] font-semibold transition-colors ${
                            maxPerWeekMode === cap
                              ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                              : 'ios-glass-control text-[#0B234A]/75 dark:text-sky-200/75'
                          }`}
                        >
                          {cap === 'auto' ? 'Auto' : `${cap}/wk`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Rescue Double-or-Nothing Risk Mode (#14) */}
          {(target.isRescueContext || target.doubleOrNothing !== undefined) && (
            <div className="ios-glass-control flex items-center justify-between gap-2 rounded-[18px] border border-amber-500/35 px-3.5 py-2">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-300">
                  <Zap className="h-3.5 w-3.5" />
                  <span>Double-or-Nothing Rescue</span>
                </p>
                <p className="text-[10.5px] text-[#0B234A]/70 dark:text-sky-200/75">
                  +{formatUsdCompact(ACADEMIC_PAYOUTS_USD.doubleOrNothingWinBonus)} bonus on win · -{formatUsdCompact(ACADEMIC_PAYOUTS_USD.doubleOrNothingLossFine)} bust fine on second miss
                </p>
              </div>
              <LiquidSwitch
                checked={doubleOrNothing}
                onToggle={() => setDoubleOrNothing((v) => !v)}
                ariaLabel="Toggle Double-or-Nothing Rescue"
              />
            </div>
          )}

          {/* Suggested Windows List (Interactive Batch OR Horizontal Top-4 Candidate Carousel) */}
          {isBatchAutoMode ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#07142B] dark:text-white">
                  Interactive {sessionCount}-Session Batch
                </p>
                <span className="tabular-nums text-[11px] font-semibold text-blue-700 dark:text-cyan-300">
                  {batchSuggestions.length} matched · {batchWeekGroups.length}{' '}
                  {batchWeekGroups.length === 1 ? 'wk' : 'wks'}
                </span>
              </div>

              {batchSuggestions.length === 0 ? (
                <div className="ios-glass-control rounded-[20px] p-4 text-center text-xs text-[#0B234A]/75 dark:text-sky-200/80">
                  No open {formatDuration(durMins)} gaps found across the {resolvedHorizonDays}-day window. Try widening the Schedule Horizon, enabling Overnight 12 AM+, adjusting excluded days, or switching to Pick Date &amp; Time.
                </div>
              ) : (
                <div className="max-h-64 space-y-2.5 overflow-y-auto pr-0.5">
                  {batchWeekGroups.map((grp) => (
                    <div key={grp.weekMondayISO} className="space-y-1.5">
                      <div className="flex items-center justify-between px-1 text-[10.5px] font-bold text-[#0B234A]/70 dark:text-sky-200/75">
                        <span>{grp.label}</span>
                        <span className="tabular-nums">
                          {grp.items.length} {grp.items.length === 1 ? 'session' : 'sessions'}
                        </span>
                      </div>

                      {grp.items.map(({ sug, orderIdx }) => {
                        const dayNum = sug.seriesDayIndex ?? orderIdx + 1;
                        const sessionHeading = sug.sessionTitle
                          ? `S${dayNum} · ${sug.sessionTitle}`
                          : `S${dayNum}`;
                        const isLocked = Boolean(lockedByDayIdx[dayNum]);
                        const isEditing = editingBatchDayIdx === dayNum;
                        const currentDur = durationOverrideByDayIdx[dayNum] ?? sug.durationMins;
                        const isSugOvernight =
                          toExtendedEndMinutes(sug.startTime, sug.endTime) > 1440;

                        return (
                          <div
                            key={`${dayNum}-${sug.dateISO}-${sug.startTime}`}
                            className={`ios-glass-control rounded-[18px] border p-3 transition-colors ${
                              isLocked
                                ? 'border-emerald-500/45 bg-emerald-500/10'
                                : 'border-transparent'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="tabular-nums truncate text-xs font-bold text-[#07142B] dark:text-white">
                                  {sessionHeading} · {sug.day} {sug.dateISO ? formatShortDateISO(sug.dateISO) : ''}
                                </p>
                                <p className="tabular-nums text-[11px] font-semibold text-blue-700 dark:text-cyan-200">
                                  {formatTime12h(sug.startTime)} – {formatTime12h(sug.endTime)}
                                  {isSugOvernight ? ' (+1d)' : ''} ({formatDuration(sug.durationMins)})
                                </p>
                              </div>

                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    haptics.tick();
                                    setLockedByDayIdx((prev) => {
                                      if (prev[dayNum]) {
                                        const next = { ...prev };
                                        delete next[dayNum];
                                        return next;
                                      }
                                      return { ...prev, [dayNum]: sug };
                                    });
                                  }}
                                  aria-label={isLocked ? 'Unlock session slot' : 'Lock session slot'}
                                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                                    isLocked
                                      ? 'bg-emerald-600 text-white'
                                      : 'ios-glass-tile text-[#0B234A]/80 dark:text-sky-200'
                                  }`}
                                >
                                  {isLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                                </button>

                                <button
                                  type="button"
                                  disabled={isLocked}
                                  onClick={() => {
                                    haptics.tick();
                                    setShuffleOffsetByDayIdx((prev) => ({
                                      ...prev,
                                      [dayNum]: (prev[dayNum] ?? 0) + 1,
                                    }));
                                  }}
                                  aria-label="Shuffle this session"
                                  className="ios-glass-tile inline-flex h-7 w-7 items-center justify-center rounded-full text-xs disabled:opacity-40"
                                >
                                  <Shuffle className="h-3 w-3" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setEditingBatchDayIdx(isEditing ? null : dayNum)}
                                  aria-label="Edit session slot inline"
                                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                                    isEditing ? 'bg-blue-600 text-white' : 'ios-glass-tile'
                                  }`}
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                              </div>
                            </div>

                            {isEditing && (
                              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-white/25 pt-2 dark:border-sky-300/15">
                                <button
                                  type="button"
                                  onClick={() => {
                                    haptics.tick();
                                    const nextDur = Math.max(15, currentDur - 15);
                                    setDurationOverrideByDayIdx((prev) => ({ ...prev, [dayNum]: nextDur }));
                                  }}
                                  className="ios-glass-tile rounded-full px-2.5 py-1 text-[10.5px] font-bold"
                                >
                                  -15m
                                </button>
                                <span className="tabular-nums text-[11px] font-bold">
                                  {formatDuration(currentDur)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    haptics.tick();
                                    const nextDur = currentDur + 15;
                                    setDurationOverrideByDayIdx((prev) => ({ ...prev, [dayNum]: nextDur }));
                                  }}
                                  className="ios-glass-tile rounded-full px-2.5 py-1 text-[10.5px] font-bold"
                                >
                                  +15m
                                </button>
                                <input
                                  type="date"
                                  value={sug.dateISO ?? todayISO}
                                  onChange={(e) => {
                                    const newDate = e.target.value;
                                    if (!newDate) return;
                                    const dObj = parseISODateLocal(newDate);
                                    setLockedByDayIdx((prev) => ({
                                      ...prev,
                                      [dayNum]: {
                                        ...sug,
                                        dateISO: newDate,
                                        day: getDayOfWeek(dObj),
                                      },
                                    }));
                                  }}
                                  className="ios-glass-tile ml-auto rounded-full px-2.5 py-1 text-[10.5px] font-semibold"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={batchSuggestions.length === 0}
                onClick={() => {
                  if (batchSuggestions.length === 0 || !onConfirmBatchSlots) return;
                  haptics.success();
                  onConfirmBatchSlots(batchSuggestions);
                }}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-blue-600 text-sm font-semibold text-white shadow-md transition-transform active:scale-[0.98] disabled:opacity-45 dark:bg-blue-500"
              >
                <Sparkles className="h-4 w-4" />
                <span>Schedule All {batchSuggestions.length} Sessions</span>
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#07142B] dark:text-white">
                    {effectiveSeriesDayIndex
                      ? `Top Open Windows · S${effectiveSeriesDayIndex}`
                      : 'Top Open Windows'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setScanSpin((c) => c + 1);
                      setPickedIdx(0);
                    }}
                    className="ios-glass-control inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold text-blue-600 dark:text-cyan-300"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Shuffle</span>
                  </button>
                </div>

                {suggestions.length === 0 ? (
                  <div className="ios-glass-control space-y-2.5 rounded-[20px] p-4 text-center text-xs text-[#0B234A]/80 dark:text-sky-200/85">
                    <p>
                      No single unbroken {formatDuration(durMins)} gap fit across {resolvedHorizonDays} days.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {!allowOvernight && (
                        <button
                          type="button"
                          onClick={() => setAllowOvernight(true)}
                          className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-3.5 py-2 text-[11px] font-semibold text-white"
                        >
                          <MoonStar className="h-3.5 w-3.5" />
                          <span>Try Overnight 12 AM+</span>
                        </button>
                      )}
                      {onConfirmBatchSlots && durMins >= 90 && (
                        <button
                          type="button"
                          onClick={handleTriggerOptionalSplit}
                          className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-3.5 py-2 text-[11px] font-semibold text-white"
                        >
                          <Scissors className="h-3.5 w-3.5" />
                          <span>Split {formatDuration(durMins)} Across Free Gaps</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  /* Top-4 Horizontal Snap Carousel (#27) */
                  <div className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1">
                    {suggestions.slice(0, 4).map((sug, idx) => {
                      const isSelected = idx === pickedIdx;
                      const fitState: 'best' | 'deadline-ok' | 'tight' | 'clean' =
                        idx === 0
                          ? 'best'
                          : sug.deadlineFit === 'before-deadline'
                            ? 'deadline-ok'
                            : sug.deadlineFit === 'after-deadline'
                              ? 'tight'
                              : 'clean';
                      const fitLabel =
                        fitState === 'best'
                          ? 'Best fit'
                          : fitState === 'deadline-ok'
                            ? 'Fits deadline'
                            : fitState === 'tight'
                              ? 'Tight'
                              : 'Clean gap';
                      return (
                        <button
                          key={sug.id}
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            setPickedIdx(idx);
                          }}
                          className={`min-w-[235px] shrink-0 snap-start rounded-[22px] border p-3.5 text-left transition-all ${
                            isSelected
                              ? 'border-blue-500 bg-blue-500/16 shadow-md dark:border-cyan-300 dark:bg-cyan-400/16'
                              : 'ios-glass-control border-transparent'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#07142B] dark:text-white">
                              {sug.day} · {sug.dateISO ? formatShortDateISO(sug.dateISO) : 'This week'}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-bold ${
                                fitState === 'tight'
                                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                                  : isSelected
                                    ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                                    : 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {fitState === 'deadline-ok' && <CrystalCheckIcon className="h-3 w-3 shrink-0" />}
                              {fitState === 'tight' && <CrystalWarningIcon className="h-3 w-3 shrink-0" />}
                              <span>{fitLabel}</span>
                            </span>
                          </div>
                          <p className="tabular-nums mt-1.5 text-base font-extrabold text-blue-700 dark:text-cyan-200">
                            {formatTime12h(sug.startTime)} – {formatTime12h(sug.endTime)}
                          </p>
                          <p className="mt-1 line-clamp-2 text-[10.5px] font-medium text-[#0B234A]/75 dark:text-sky-200/80">
                            {formatDuration(sug.durationMins)} · {sug.reason}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Optional Split Preview Panel */}
                {splitPreviewPlan && splitPreviewPlan.length > 0 && onConfirmBatchSlots && (
                  <div className="ios-glass-control space-y-2 rounded-[20px] border border-blue-500/35 p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-blue-700 dark:text-cyan-300">
                        Split Plan ({splitPreviewPlan.length} sessions)
                      </p>
                      <button
                        type="button"
                        onClick={() => setSplitPreviewPlan(null)}
                        className="text-[11px] font-semibold opacity-70"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="space-y-1">
                      {splitPreviewPlan.map((part, pIdx) => (
                        <p key={part.id} className="tabular-nums text-[11px] font-medium">
                          Part {pIdx + 1}: {part.day} {part.dateISO ? formatShortDateISO(part.dateISO) : ''} · {formatTime12h(part.startTime)}–{formatTime12h(part.endTime)} ({formatDuration(part.durationMins)})
                        </p>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        haptics.success();
                        onConfirmBatchSlots(splitPreviewPlan);
                      }}
                      className="min-h-[40px] w-full rounded-full bg-blue-600 text-xs font-bold text-white"
                    >
                      Confirm Split Schedule ({splitPreviewPlan.length} blocks)
                    </button>
                  </div>
                )}

                {/* Manual split CTA if unbroken options exist and user wants to split anyway */}
                {suggestions.length > 0 && durMins >= 150 && onConfirmBatchSlots && !splitPreviewPlan && (
                  <button
                    type="button"
                    onClick={handleTriggerOptionalSplit}
                    className="inline-flex w-full items-center justify-center gap-1.5 text-[11px] font-semibold text-[#0B234A]/75 underline decoration-dotted dark:text-sky-200/80"
                  >
                    <Scissors className="h-3 w-3" />
                    <span>Prefer splitting {formatDuration(durMins)} across smaller gaps?</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={!selectedSug}
                onClick={() => {
                  if (!selectedSug) return;
                  haptics.success();
                  onConfirmSlot({
                    ...selectedSug,
                    seriesDayIndex: effectiveSeriesDayIndex,
                    targetSessionId: target.targetSessionId,
                    allowOvernight:
                      allowOvernight ||
                      toExtendedEndMinutes(selectedSug.startTime, selectedSug.endTime) > 1440,
                    doubleOrNothing,
                  });
                }}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-blue-600 text-sm font-semibold text-white shadow-md transition-transform active:scale-[0.98] disabled:opacity-45 dark:bg-blue-500"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {effectiveSeriesDayIndex
                    ? `Confirm & Schedule S${effectiveSeriesDayIndex}`
                    : 'Confirm & Schedule Session'}
                </span>
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#07142B] dark:text-white">
              Target Date
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="date"
                value={manualDateISO}
                onChange={(e) => setManualDateISO(e.target.value)}
                className="ios-glass-control min-h-[42px] flex-1 rounded-full px-4 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
              />
              {[0, 1, 2].map((dOff) => {
                const iso = addDaysISO(todayISO, dOff);
                return (
                  <button
                    key={dOff}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setManualDateISO(iso);
                    }}
                    className={`min-h-[38px] rounded-full px-3 text-[11px] font-semibold ${
                      manualDateISO === iso
                        ? 'bg-blue-600 text-white dark:bg-blue-500'
                        : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100'
                    }`}
                  >
                    {dOff === 0 ? 'Today' : dOff === 1 ? 'Tmrw' : formatShortDateISO(iso)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setClockTarget('start')}
              className="ios-glass-control flex min-h-[54px] flex-col justify-center rounded-[20px] px-3.5 text-left"
            >
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                <Clock className="h-3 w-3" /> Start Time
              </span>
              <span className="tabular-nums text-sm font-bold text-[#07142B] dark:text-white">
                {formatTime12h(manualStart)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setClockTarget('end')}
              className="ios-glass-control flex min-h-[54px] flex-col justify-center rounded-[20px] px-3.5 text-left"
            >
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                <CalendarClock className="h-3 w-3" /> End Time
              </span>
              <span className="tabular-nums text-sm font-bold text-[#07142B] dark:text-white">
                {formatTime12h(manualEnd)}
                {toExtendedEndMinutes(manualStart, manualEnd) > 1440 ? ' (+1d)' : ''}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {SUGGEST_SESSION_CHIPS.map((mins) => {
              const active = manualDur === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    const nextEndMin = toMinutes(manualStart) + mins;
                    setManualEnd(minutesToHHMM(nextEndMin));
                    if (nextEndMin > 1440) setAllowOvernight(true);
                  }}
                  className={`tabular-nums min-h-[30px] rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                      : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100/85'
                  }`}
                >
                  {formatDuration(mins)}
                </button>
              );
            })}
          </div>

          {/* Pre-Flight Check Banner (#11) */}
          {manualValid && manualPreflight && (
            <PreflightBanner
              hasConflict={manualPreflight.hasConflict}
              conflictDetail={manualPreflight.conflictDetail}
              loadWarning={manualPreflight.loadWarning}
              deadlineSummary={manualPreflight.deadlineSummary}
              prereqWarning={manualPreflight.prereqWarning}
            />
          )}

          <div className="ios-glass-control flex items-center justify-between rounded-[20px] px-4 py-2.5">
            <span className="text-xs font-semibold text-[#07142B] dark:text-white">
              Enforce Focus Blocker during slot
            </span>
            <LiquidSwitch
              checked={manualAutoBlock}
              onToggle={() => setManualAutoBlock((v) => !v)}
              ariaLabel="Toggle blocker for scheduled slot"
            />
          </div>

          <button
            type="button"
            disabled={!manualValid}
            onClick={handleConfirmManual}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-blue-600 text-sm font-semibold text-white shadow-md transition-transform active:scale-[0.98] disabled:opacity-45 dark:bg-blue-500"
          >
            <span>
              {manualValid
                ? `Schedule (${formatDuration(manualDur)} · +${formatUsdCompact(computeSelfStudyEarningsForSession(0, manualDur))})`
                : 'Schedule (Invalid range)'}
            </span>
          </button>

          {clockTarget && (
            <GlassTimePicker
              open={true}
              label={clockTarget === 'start' ? 'Pick Start Time' : 'Pick End Time'}
              value={clockTarget === 'start' ? manualStart : manualEnd}
              onChange={(val) => {
                if (clockTarget === 'start') {
                  setManualStart(val);
                  const nextEndMin = toMinutes(val) + durMins;
                  setManualEnd(minutesToHHMM(nextEndMin));
                  if (nextEndMin > 1440) setAllowOvernight(true);
                } else {
                  setManualEnd(val);
                  if (toExtendedEndMinutes(manualStart, val) > 1440) setAllowOvernight(true);
                }
              }}
              onClose={() => setClockTarget(null)}
            />
          )}
        </div>
      )}
    </CrystalSheet>
  );
});
