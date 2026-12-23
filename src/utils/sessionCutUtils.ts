import {
  StudyChecklistItem,
  TimetableSlot,
} from '../types';
import {
  addDaysISO,
  formatShortDateISO,
  getDayOfWeek,
  parseISODateLocal,
} from './dateUtils';
import {
  minutesToHHMM,
} from './schedulerEngine';
import {
  formatDuration,
  formatTime12h,
  getDurationMinutes,
  getSessionIntervalWindow,
  toExtendedEndMinutes,
  toMinutes,
} from './timeUtils';

export type ChecklistSplitMode = 'unchecked-to-part2' | 'keep-both';

export type CutPlacementMode = 'schedule' | 'free-gap' | 'queue';

export interface CutSessionPayload {
  sourceSlot: TimetableSlot;
  originDateISO: string;
  recurringScope: 'this-only' | 'all-recurring';
  cutTimeHHMM: string;
  markPart1Done: boolean;
  part2Mode: CutPlacementMode;
  part2DateISO: string;
  part2StartTime: string;
  part2EndTime: string;
  checklistSplitMode: ChecklistSplitMode;
}

export interface CutSessionResult {
  updatedSourceSlot: TimetableSlot;
  newSlotsToAdd: TimetableSlot[];
  part1Id: string;
  part2Id: string;
  markPart1DoneDateISO?: string;
  markPart1DoneSlotId?: string;
  summaryHeadline: string;
  summaryDetail: string;
}

function stripPartSuffix(title: string): string {
  return title.replace(/\s*·\s*Pt\s*\d+$/i, '').trim() || title.trim();
}

export function splitChecklistForCut(
  checklist: StudyChecklistItem[] | undefined,
  mode: ChecklistSplitMode,
): { part1Checklist?: StudyChecklistItem[]; part2Checklist?: StudyChecklistItem[] } {
  if (!checklist || checklist.length === 0) {
    return { part1Checklist: undefined, part2Checklist: undefined };
  }

  if (mode === 'keep-both') {
    const clone = (list: StudyChecklistItem[]) =>
      list.map((it) => ({
        ...it,
        subtasks: it.subtasks ? it.subtasks.map((sub) => ({ ...sub })) : undefined,
      }));
    return {
      part1Checklist: clone(checklist),
      part2Checklist: clone(checklist),
    };
  }

  // Move unchecked items/subtasks to Part 2 while keeping checked items on Part 1
  const p1: StudyChecklistItem[] = [];
  const p2: StudyChecklistItem[] = [];

  for (const item of checklist) {
    const subs = item.subtasks ?? [];
    if (subs.length > 0) {
      const doneSubs = subs.filter((s) => s.done).map((s) => ({ ...s }));
      const undoneSubs = subs.filter((s) => !s.done).map((s) => ({ ...s }));
      if (item.done || undoneSubs.length === 0) {
        p1.push({ ...item, subtasks: subs.map((s) => ({ ...s })) });
      } else if (doneSubs.length === 0) {
        p2.push({ ...item, subtasks: subs.map((s) => ({ ...s })) });
      } else {
        p1.push({ ...item, done: true, subtasks: doneSubs });
        p2.push({ ...item, done: false, subtasks: undoneSubs });
      }
    } else if (item.done) {
      p1.push({ ...item });
    } else {
      p2.push({ ...item });
    }
  }

  return {
    part1Checklist: p1.length > 0 ? p1 : undefined,
    part2Checklist: p2.length > 0 ? p2 : undefined,
  };
}

export function computePart1RemainingMinutes(
  slot: TimetableSlot,
  cutTimeHHMM: string,
): { part1SpanMins: number; remainingMins: number; part1ExtCutMin: number } {
  const startMin = toMinutes(slot.startTime);
  const extEndMin = toExtendedEndMinutes(slot.startTime, slot.endTime);
  let extCutMin = toMinutes(cutTimeHHMM);
  if (extEndMin > 1440 && extCutMin <= startMin) {
    extCutMin += 1440;
  }
  const safeCutMin = Math.max(startMin + 15, Math.min(extEndMin - 15, extCutMin));
  const part1SpanMins = Math.max(15, safeCutMin - startMin);
  const totalSpanMins = Math.max(30, extEndMin - startMin);
  const remainingMins = Math.max(15, totalSpanMins - part1SpanMins);
  return { part1SpanMins, remainingMins, part1ExtCutMin: safeCutMin };
}

export function buildCutSessionPlan(payload: CutSessionPayload): CutSessionResult {
  const {
    sourceSlot,
    originDateISO,
    recurringScope,
    cutTimeHHMM,
    markPart1Done,
    part2Mode,
    part2DateISO,
    part2StartTime,
    part2EndTime,
    checklistSplitMode,
  } = payload;

  const baseTitle = stripPartSuffix(sourceSlot.title);
  const stamp = Date.now();
  const { part1ExtCutMin, remainingMins } = computePart1RemainingMinutes(sourceSlot, cutTimeHHMM);
  const startMin = toMinutes(sourceSlot.startTime);
  const part1CutHHMM = minutesToHHMM(part1ExtCutMin);
  const part1CrossesMidnight = part1ExtCutMin > 1440;

  // Preserve break interval in Part 1 only if it cleanly fits inside [startMin, part1ExtCutMin]
  const origIv = getSessionIntervalWindow(sourceSlot);
  const part1Iv =
    origIv && origIv.startMin >= startMin && origIv.endMin <= part1ExtCutMin
      ? {
          intervalStartTime: origIv.startTime,
          intervalEndTime: origIv.endTime,
        }
      : {
          intervalStartTime: undefined,
          intervalEndTime: undefined,
        };

  const { part1Checklist, part2Checklist } = splitChecklistForCut(
    sourceSlot.checklist,
    checklistSplitMode,
  );

  const isRecurring = !sourceSlot.specificDateISO;
  const occurrenceOnly = isRecurring && recurringScope === 'this-only';

  const part2Id = `slot-cut-p2-${stamp}`;
  const part2IsOvernight = toExtendedEndMinutes(part2StartTime, part2EndTime) > 1440;
  const part2Day = getDayOfWeek(parseISODateLocal(part2DateISO));
  const part2Duration =
    part2Mode === 'queue'
      ? remainingMins
      : Math.max(15, getDurationMinutes(part2StartTime, part2EndTime));

  const buildPart2Slot = (asOneOff: boolean): TimetableSlot => ({
    ...sourceSlot,
    id: part2Id,
    title: `${baseTitle} · Pt 2`,
    subtitle: sourceSlot.subtitle
      ? `${sourceSlot.subtitle} · Continued`
      : 'Continued session part',
    day: part2Day,
    specificDateISO:
      part2Mode === 'queue'
        ? undefined
        : asOneOff
          ? part2DateISO
          : sourceSlot.specificDateISO,
    isUnscheduled: part2Mode === 'queue',
    isCompleted: false,
    startTime: part2Mode === 'queue' ? '00:00' : part2StartTime,
    endTime: part2Mode === 'queue' ? '00:00' : part2EndTime,
    plannedDurationMins: part2Duration,
    allowOvernight: part2Mode !== 'queue' ? part2IsOvernight || sourceSlot.allowOvernight : false,
    intervalStartTime: undefined,
    intervalEndTime: undefined,
    travelBeforeMins: 0,
    travelAfterMins: part2Mode === 'queue' ? 0 : (sourceSlot.travelAfterMins ?? 0),
    checklist: part2Checklist,
    skippedDates: undefined,
    seriesDayIndex:
      typeof sourceSlot.seriesDayIndex === 'number'
        ? sourceSlot.seriesDayIndex + 1
        : undefined,
    seriesOrder:
      typeof sourceSlot.seriesOrder === 'number'
        ? sourceSlot.seriesOrder + 0.5
        : undefined,
  });

  if (occurrenceOnly) {
    const part1Id = `slot-cut-p1-${stamp}`;
    const existingSkipped = sourceSlot.skippedDates ?? [];
    const updatedRecurring: TimetableSlot = {
      ...sourceSlot,
      skippedDates: existingSkipped.includes(originDateISO)
        ? existingSkipped
        : [...existingSkipped, originDateISO],
    };

    const part1OneOff: TimetableSlot = {
      ...sourceSlot,
      id: part1Id,
      title: `${baseTitle} · Pt 1`,
      day: getDayOfWeek(parseISODateLocal(originDateISO)),
      specificDateISO: originDateISO,
      isUnscheduled: false,
      startTime: sourceSlot.startTime,
      endTime: part1CutHHMM,
      plannedDurationMins: Math.max(15, part1ExtCutMin - startMin),
      allowOvernight: part1CrossesMidnight,
      intervalStartTime: part1Iv.intervalStartTime,
      intervalEndTime: part1Iv.intervalEndTime,
      travelAfterMins: 0,
      checklist: part1Checklist,
      skippedDates: undefined,
    };

    const part2OneOff = buildPart2Slot(true);

    const summaryHeadline = `Cut ${baseTitle} into 2 parts`;
    const part2Summary =
      part2Mode === 'queue'
        ? `Pt 2 queued (${formatDuration(part2Duration)})`
        : `Pt 2 ${formatShortDateISO(part2DateISO)} ${formatTime12h(part2StartTime)}–${formatTime12h(part2EndTime)}`;

    return {
      updatedSourceSlot: updatedRecurring,
      newSlotsToAdd: [part1OneOff, part2OneOff],
      part1Id,
      part2Id,
      markPart1DoneDateISO: markPart1Done ? originDateISO : undefined,
      markPart1DoneSlotId: markPart1Done ? part1Id : undefined,
      summaryHeadline,
      summaryDetail: `Pt 1 ${formatTime12h(sourceSlot.startTime)}–${formatTime12h(part1CutHHMM)} · ${part2Summary}`,
    };
  }

  // Edit sourceSlot directly into Part 1 (either one-off or all-recurring)
  const part1Updated: TimetableSlot = {
    ...sourceSlot,
    title: `${baseTitle} · Pt 1`,
    endTime: part1CutHHMM,
    plannedDurationMins: Math.max(15, part1ExtCutMin - startMin),
    allowOvernight: part1CrossesMidnight,
    intervalStartTime: part1Iv.intervalStartTime,
    intervalEndTime: part1Iv.intervalEndTime,
    travelAfterMins: 0,
    checklist: part1Checklist,
  };

  const part2Slot = buildPart2Slot(Boolean(sourceSlot.specificDateISO));
  const summaryHeadline = `Cut ${baseTitle} into 2 parts`;
  const part2Summary =
    part2Mode === 'queue'
      ? `Pt 2 queued (${formatDuration(part2Duration)})`
      : `Pt 2 ${formatShortDateISO(part2DateISO)} ${formatTime12h(part2StartTime)}–${formatTime12h(part2EndTime)}`;

  return {
    updatedSourceSlot: part1Updated,
    newSlotsToAdd: [part2Slot],
    part1Id: sourceSlot.id,
    part2Id,
    markPart1DoneDateISO: markPart1Done ? originDateISO : undefined,
    markPart1DoneSlotId: markPart1Done ? sourceSlot.id : undefined,
    summaryHeadline,
    summaryDetail: `Pt 1 ${formatTime12h(sourceSlot.startTime)}–${formatTime12h(part1CutHHMM)} · ${part2Summary}`,
  };
}

export function getSuggestedSecondHalfDates(originDateISO: string): Array<{
  label: string;
  dateISO: string;
}> {
  return [
    { label: 'Same Day', dateISO: originDateISO },
    { label: 'Tomorrow', dateISO: addDaysISO(originDateISO, 1) },
    { label: '+2 Days', dateISO: addDaysISO(originDateISO, 2) },
    { label: '+3 Days', dateISO: addDaysISO(originDateISO, 3) },
  ];
}
