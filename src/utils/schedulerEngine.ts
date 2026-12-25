import { DAYS_ORDER, SUBJECT_META, SYLLABUS_UNITS } from '../data/previewData';
import {
  DayOfWeek,
  FridayAnchor,
  FridayWeekMode,
  FridayWeekOverrides,
  MissedLessonItem,
  PaperEntry,
  RevisionStage,
  SlotSuggestion,
  StudyTask,
  SubjectId,
  TaskImportance,
  TimeExclusionWindow,
  TimePreference,
  TimetableSlot,
} from '../types';
import {
  addDaysISO,
  addWeeksISO,
  diffDaysISO,
  formatShortDateISO,
  getDayOfWeek,
  getMondayISOForDate,
  getTodayISO,
  getWeekDaysForOffset,
  parseISODateLocal,
  WeekDayInfo,
} from './dateUtils';
import {
  formatDuration,
  formatTime12h,
  getEffectiveDurationMinutes,
  toExtendedEndMinutes,
  toMinutes,
} from './timeUtils';

export type FridayWeekResolver =
  | FridayWeekMode
  | { anchor: FridayAnchor; overrides?: FridayWeekOverrides };

export function resolveFridayModeForWeek(
  weekMondayISO: string,
  anchor: FridayAnchor,
  overrides: FridayWeekOverrides = {},
): FridayWeekMode {
  if (overrides[weekMondayISO]) {
    return overrides[weekMondayISO];
  }
  const weekDiff = Math.round(diffDaysISO(anchor.mondayISO, weekMondayISO) / 7);
  if (Math.abs(weekDiff) % 2 === 0) {
    return anchor.mode;
  }
  return anchor.mode === 'bio-week' ? 'chem-only-week' : 'bio-week';
}

export function getFridayModeForDate(
  dateISO: string,
  resolver: FridayWeekResolver = 'bio-week',
): FridayWeekMode {
  if (typeof resolver === 'string') return resolver;
  const mondayISO = getMondayISOForDate(dateISO);
  return resolveFridayModeForWeek(mondayISO, resolver.anchor, resolver.overrides);
}

export interface BusyInterval {
  startMin: number;
  endMin: number;
  kind: 'slot' | 'transit' | 'excluded';
  slotId?: string;
}

export function expandTimeExclusionsToBusyIntervals(
  windows?: TimeExclusionWindow[],
): BusyInterval[] {
  if (!windows || windows.length === 0) return [];
  const out: BusyInterval[] = [];
  for (const w of windows) {
    const s = toMinutes(w.startTime);
    const eRaw = toMinutes(w.endTime);
    if (w.endTime === '00:00' && s > 0) {
      out.push({ startMin: s, endMin: 1440, kind: 'excluded', slotId: `excl:${w.id}` });
    } else if (eRaw > s) {
      out.push({ startMin: s, endMin: eRaw, kind: 'excluded', slotId: `excl:${w.id}` });
    } else if (eRaw < s) {
      out.push({ startMin: s, endMin: 1440, kind: 'excluded', slotId: `excl:${w.id}:pm` });
      if (eRaw > 0) {
        out.push({ startMin: 0, endMin: eRaw, kind: 'excluded', slotId: `excl:${w.id}:am` });
      }
    }
  }
  return out;
}

interface TimePreferenceInterval {
  startMin: number;
  endMin: number;
  label: string;
}

function expandTimeWindowsToIntervals(
  windows?: TimeExclusionWindow[],
): TimePreferenceInterval[] {
  if (!windows || windows.length === 0) return [];
  const out: TimePreferenceInterval[] = [];
  for (const w of windows) {
    const s = toMinutes(w.startTime);
    const eRaw = toMinutes(w.endTime);
    const label = w.label
      ? `${w.label} window`
      : `${formatTime12h(w.startTime)}–${formatTime12h(w.endTime)}`;
    if (w.endTime === '00:00' && s > 0) {
      out.push({ startMin: s, endMin: 1440, label });
    } else if (eRaw > s) {
      out.push({ startMin: s, endMin: eRaw, label });
    } else if (eRaw < s) {
      out.push({ startMin: s, endMin: 1440, label });
      if (eRaw > 0) {
        out.push({ startMin: 0, endMin: eRaw, label });
      }
    }
  }
  return out;
}

export interface SlotTravelVisual {
  slotId: string;
  beforeStartMin: number | null;
  beforeMins: number;
  afterEndMin: number | null;
  afterMins: number;
}

export function isSlotActiveOnDate(
  slot: TimetableSlot,
  fridayResolver: FridayWeekResolver = 'bio-week',
  dateISO: string = getTodayISO(),
): boolean {
  if (slot.isUnscheduled) {
    return false;
  }
  if (slot.specificDateISO) {
    return slot.specificDateISO === dateISO;
  }
  if (slot.skippedDates && slot.skippedDates.includes(dateISO)) {
    return false;
  }
  if (slot.expiresAtISO && dateISO >= slot.expiresAtISO) {
    return false;
  }
  const fridayMode = getFridayModeForDate(dateISO, fridayResolver);
  if (slot.weekPattern === 'week-a' && fridayMode !== 'bio-week') {
    return false;
  }
  if (slot.weekPattern === 'week-b' && fridayMode !== 'chem-only-week') {
    return false;
  }
  if (slot.weekPattern === 'biweekly') {
    const anchorMon = getMondayISOForDate(slot.biweeklyAnchorISO ?? getTodayISO());
    const targetMon = getMondayISOForDate(dateISO);
    const weeksDiff = Math.round(diffDaysISO(anchorMon, targetMon) / 7);
    if (((weeksDiff % 2) + 2) % 2 !== 0) {
      return false;
    }
  }
  return true;
}

export function getActiveSlotsForSchedule(
  slots: TimetableSlot[],
  fridayResolver: FridayWeekResolver = 'bio-week',
  dateISO: string = getTodayISO(),
): TimetableSlot[] {
  const dow = getDayOfWeek(parseISODateLocal(dateISO));
  return slots.filter((slot) => {
    if (slot.isUnscheduled) {
      return false;
    }
    if (slot.specificDateISO) {
      return slot.specificDateISO === dateISO;
    }
    if (slot.day === dow) {
      return isSlotActiveOnDate(slot, fridayResolver, dateISO);
    }
    // Preserve other recurring slots during single-day schedule callers where week context isn't expanded
    return true;
  });
}

export function getActiveSlotsForWeek(
  slots: TimetableSlot[],
  weekDays: WeekDayInfo[],
  fridayResolver: FridayWeekResolver = 'bio-week',
): {
  slotsByDay: Record<DayOfWeek, TimetableSlot[]>;
  allWeekSlots: TimetableSlot[];
  skippedThisWeek: { slot: TimetableSlot; dateISO: string }[];
} {
  const slotsByDay: Record<DayOfWeek, TimetableSlot[]> = {
    Mon: [],
    Tue: [],
    Wed: [],
    Thu: [],
    Fri: [],
    Sat: [],
    Sun: [],
  };
  const allWeekSlots: TimetableSlot[] = [];
  const skippedThisWeek: { slot: TimetableSlot; dateISO: string }[] = [];

  for (const wd of weekDays) {
    for (const slot of slots) {
      if (slot.isUnscheduled) continue;
      const targetDay = slot.specificDateISO
        ? getDayOfWeek(parseISODateLocal(slot.specificDateISO))
        : slot.day;
      if (targetDay !== wd.day) continue;

      if (!slot.specificDateISO && slot.skippedDates?.includes(wd.dateISO)) {
        skippedThisWeek.push({ slot, dateISO: wd.dateISO });
        continue;
      }

      if (isSlotActiveOnDate(slot, fridayResolver, wd.dateISO)) {
        const normalized = slot.specificDateISO ? { ...slot, day: wd.day } : slot;
        slotsByDay[wd.day].push(normalized);
        allWeekSlots.push(normalized);
      }
    }
    slotsByDay[wd.day].sort((a, b) => a.startTime.localeCompare(b.startTime));
  }

  return { slotsByDay, allWeekSlots, skippedThisWeek };
}

export interface TimetableDaySlice {
  slot: TimetableSlot;
  renderStartMin: number;
  renderEndMin: number;
  isOvernightHead: boolean;
  isOvernightTail: boolean;
  originDateISO: string;
  originDay: DayOfWeek;
  continuationDay?: DayOfWeek;
}

export function projectWeekOvernightSlices(
  slots: TimetableSlot[],
  weekDays: WeekDayInfo[],
  fridayResolver: FridayWeekResolver = 'bio-week',
): {
  slicesByDay: Record<DayOfWeek, TimetableDaySlice[]>;
  allWeekSlots: TimetableSlot[];
  skippedThisWeek: { slot: TimetableSlot; dateISO: string }[];
} {
  const { slotsByDay, allWeekSlots, skippedThisWeek } = getActiveSlotsForWeek(
    slots,
    weekDays,
    fridayResolver,
  );

  const slicesByDay: Record<DayOfWeek, TimetableDaySlice[]> = {
    Mon: [],
    Tue: [],
    Wed: [],
    Thu: [],
    Fri: [],
    Sat: [],
    Sun: [],
  };

  for (const wd of weekDays) {
    // 1) Carryover tail from yesterday's overnight session (crosses midnight, including Sun -> Mon)
    const prevDateISO = addDaysISO(wd.dateISO, -1);
    const prevDay = getDayOfWeek(parseISODateLocal(prevDateISO));
    const prevDaySlots = getActiveSlotsForExactDate(slots, prevDateISO, fridayResolver);

    for (const ps of prevDaySlots) {
      const extEnd = toExtendedEndMinutes(ps.startTime, ps.endTime);
      if (extEnd > 1440) {
        const tailEndMin = Math.min(1440, extEnd - 1440);
        if (tailEndMin > 0) {
          slicesByDay[wd.day].push({
            slot: ps,
            renderStartMin: 0,
            renderEndMin: tailEndMin,
            isOvernightHead: false,
            isOvernightTail: true,
            originDateISO: prevDateISO,
            originDay: prevDay,
            continuationDay: wd.day,
          });
        }
      }
    }

    // 2) Same-day regular or overnight head slices
    const daySlots = slotsByDay[wd.day] ?? [];
    for (const s of daySlots) {
      const startMin = toMinutes(s.startTime);
      const extEnd = toExtendedEndMinutes(s.startTime, s.endTime);
      const isHead = extEnd > 1440;
      slicesByDay[wd.day].push({
        slot: s,
        renderStartMin: startMin,
        renderEndMin: Math.min(1440, extEnd),
        isOvernightHead: isHead,
        isOvernightTail: false,
        originDateISO: wd.dateISO,
        originDay: wd.day,
        continuationDay: isHead ? getNextDayOfWeek(wd.day) : undefined,
      });
    }

    slicesByDay[wd.day].sort((a, b) => a.renderStartMin - b.renderStartMin);
  }

  return { slicesByDay, allWeekSlots, skippedThisWeek };
}

export function minutesToHHMM(totalMins: number): string {
  const wrapped = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getEffectiveEndMin(slot: TimetableSlot): number {
  return toExtendedEndMinutes(slot.startTime, slot.endTime);
}

export function getPreviousDayOfWeek(day: DayOfWeek): DayOfWeek {
  const idx = DAYS_ORDER.indexOf(day);
  return DAYS_ORDER[(idx + 6) % 7];
}

export function getNextDayOfWeek(day: DayOfWeek): DayOfWeek {
  const idx = DAYS_ORDER.indexOf(day);
  return DAYS_ORDER[(idx + 1) % 7];
}

export function computePhysicalTravelVisuals(
  slots: TimetableSlot[],
  day: DayOfWeek,
): Record<string, SlotTravelVisual> {
  const physicalSlots = slots
    .filter((s) => {
      if (s.isUnscheduled) return false;
      const effectiveDay = s.specificDateISO
        ? getDayOfWeek(parseISODateLocal(s.specificDateISO))
        : s.day;
      return effectiveDay === day && s.mode === 'physical';
    })
    .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));

  const visuals: Record<string, SlotTravelVisual> = {};

  for (let i = 0; i < physicalSlots.length; i++) {
    const curr = physicalSlots[i];
    const prev = i > 0 ? physicalSlots[i - 1] : null;
    const next = i < physicalSlots.length - 1 ? physicalSlots[i + 1] : null;

    const currStart = toMinutes(curr.startTime);
    const currEnd = Math.min(1440, getEffectiveEndMin(curr));

    const chainedFromPrev =
      prev !== null && currStart - Math.min(1440, getEffectiveEndMin(prev)) <= 120;
    const chainedToNext =
      next !== null && toMinutes(next.startTime) - currEnd <= 120;

    const beforeMins = chainedFromPrev ? 0 : (curr.travelBeforeMins ?? 120);
    const afterMins = chainedToNext ? 0 : (curr.travelAfterMins ?? 120);

    visuals[curr.id] = {
      slotId: curr.id,
      beforeStartMin: beforeMins > 0 ? Math.max(0, currStart - beforeMins) : null,
      beforeMins,
      afterEndMin: afterMins > 0 ? Math.min(1440, currEnd + afterMins) : null,
      afterMins,
    };
  }

  return visuals;
}

export function getDayBusyIntervals(
  slots: TimetableSlot[],
  day: DayOfWeek,
  extraBusy: BusyInterval[] = [],
  prevDaySlots?: TimetableSlot[],
): BusyInterval[] {
  const daySlots = slots.filter((s) => {
    if (s.isUnscheduled) return false;
    const effectiveDay = s.specificDateISO
      ? getDayOfWeek(parseISODateLocal(s.specificDateISO))
      : s.day;
    return effectiveDay === day;
  });
  const travelVisuals = computePhysicalTravelVisuals(slots, day);
  const raw: BusyInterval[] = [...extraBusy];

  // Include overnight carryover intervals spilling from previous day past 00:00
  const prevDay = getPreviousDayOfWeek(day);
  const overnightSources = prevDaySlots ?? slots;
  for (const ps of overnightSources) {
    if (ps.isUnscheduled) continue;
    const pDay = ps.specificDateISO
      ? getDayOfWeek(parseISODateLocal(ps.specificDateISO))
      : ps.day;
    if (pDay !== prevDay) continue;
    const pEnd = getEffectiveEndMin(ps);
    if (pEnd > 1440) {
      raw.push({
        startMin: 0,
        endMin: Math.min(1440, pEnd - 1440),
        kind: 'slot',
        slotId: ps.id,
      });
    }
  }

  for (const slot of daySlots) {
    const startMin = toMinutes(slot.startTime);
    const endMin = Math.min(1440, getEffectiveEndMin(slot));
    raw.push({ startMin, endMin, kind: 'slot', slotId: slot.id });

    const tv = travelVisuals[slot.id];
    if (tv) {
      if (tv.beforeStartMin !== null && tv.beforeMins > 0) {
        raw.push({
          startMin: tv.beforeStartMin,
          endMin: startMin,
          kind: 'transit',
          slotId: slot.id,
        });
      }
      if (tv.afterEndMin !== null && tv.afterMins > 0) {
        raw.push({
          startMin: endMin,
          endMin: tv.afterEndMin,
          kind: 'transit',
          slotId: slot.id,
        });
      }
    }
  }

  if (raw.length === 0) return [];
  raw.sort((a, b) => a.startMin - b.startMin);

  const merged: BusyInterval[] = [{ ...raw[0] }];
  for (let i = 1; i < raw.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = raw[i];
    if (curr.startMin <= prev.endMin) {
      if (curr.endMin > prev.endMin) {
        prev.endMin = curr.endMin;
        prev.kind = curr.kind;
        prev.slotId = curr.slotId;
      } else if (curr.endMin === prev.endMin && curr.kind === 'slot') {
        prev.kind = curr.kind;
        prev.slotId = curr.slotId;
      }
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

function getSearchRanges(pref: TimePreference): { min: number; max: number }[] {
  switch (pref) {
    case 'morning':
      return [{ min: 5 * 60, max: 12 * 60 }];
    case 'afternoon':
      return [{ min: 12 * 60, max: 18 * 60 }];
    case 'night':
      return [{ min: 18 * 60, max: 1440 }];
    case 'late-night':
      return [
        { min: 22 * 60, max: 1440 },
        { min: 0, max: 5 * 60 + 30 },
      ];
    default:
      // Zero restriction: full 24h scan (12:00 AM through midnight next night)
      return [{ min: 0, max: 1440 }];
  }
}

interface DayCandidate {
  startMin: number;
  endMin: number;
  reason: string;
  score: number;
  deadlineFit: 'before-deadline' | 'after-deadline' | 'no-deadline';
}

function findDayCandidates(options: {
  slots: TimetableSlot[];
  prevDaySlots?: TimetableSlot[];
  nextDaySlots?: TimetableSlot[];
  day: DayOfWeek;
  durationMins: number;
  pref: TimePreference;
  minStartAfterMin?: number;
  extraBusy?: BusyInterval[];
  nextDayExtraBusy?: BusyInterval[];
  importance?: TaskImportance;
  offsetFromToday?: number;
  daysUntilDeadline?: number | null;
  allowOvernight?: boolean;
  preferredStartMin?: number;
  preferredTimeWindows?: TimeExclusionWindow[];
}): DayCandidate[] {
  const {
    slots,
    prevDaySlots,
    nextDaySlots,
    day,
    durationMins,
    pref,
    minStartAfterMin = 0,
    extraBusy = [],
    nextDayExtraBusy = [],
    importance = 'medium',
    offsetFromToday = 0,
    daysUntilDeadline = null,
    allowOvernight = false,
    preferredStartMin,
    preferredTimeWindows,
  } = options;
  const prefIntervals = expandTimeWindowsToIntervals(preferredTimeWindows);

  const busy = getDayBusyIntervals(slots, day, extraBusy, prevDaySlots);
  const ranges = getSearchRanges(pref);

  const daySlots = slots.filter((s) => {
    if (s.isUnscheduled) return false;
    const effectiveDay = s.specificDateISO
      ? getDayOfWeek(parseISODateLocal(s.specificDateISO))
      : s.day;
    return effectiveDay === day;
  });
  const existingSlotMins = daySlots.reduce(
    (acc, s) => acc + Math.max(0, Math.min(1440, getEffectiveEndMin(s)) - toMinutes(s.startTime)),
    0,
  );
  const extraScheduledMins = extraBusy.reduce((acc, b) => {
    if (b.kind === 'excluded') return acc;
    return acc + Math.max(0, Math.min(1440, b.endMin) - Math.max(0, b.startMin));
  }, 0);
  const dayLoadMins = Math.min(1440, existingSlotMins + extraScheduledMins);

  const deadlineFit: DayCandidate['deadlineFit'] =
    daysUntilDeadline === null
      ? 'no-deadline'
      : offsetFromToday <= daysUntilDeadline
        ? 'before-deadline'
        : 'after-deadline';

  const candidates: DayCandidate[] = [];
  const seenStarts = new Set<number>();

  // If overnight is allowed, find the earliest busy block on D+1 to see how far past midnight is clear
  let overnightCeiling = 1440;
  if (allowOvernight) {
    const nextDay = getNextDayOfWeek(day);
    const nextBusy = getDayBusyIntervals(nextDaySlots ?? slots, nextDay, nextDayExtraBusy, daySlots);
    const firstNextBusy = nextBusy.find((b) => b.endMin > 0);
    const earliestNextBusyMin = firstNextBusy
      ? Math.max(0, firstNextBusy.kind === 'excluded' ? firstNextBusy.startMin : firstNextBusy.startMin - 15)
      : 6 * 60;
    overnightCeiling = 1440 + Math.min(8 * 60, earliestNextBusyMin);
  }

  for (const range of ranges) {
    const searchMin = Math.max(range.min, minStartAfterMin);
    const searchMax =
      allowOvernight && range.max === 1440 ? overnightCeiling : range.max;
    if (searchMax - searchMin < durationMins) continue;

    const gaps: { start: number; end: number }[] = [];
    let cursor = searchMin;

    for (const block of busy) {
      if (block.endMin <= cursor) continue;
      if (block.startMin >= searchMax) break;
      if (block.startMin > cursor) {
        gaps.push({ start: cursor, end: Math.min(block.startMin, searchMax) });
      }
      const breather = block.kind === 'transit' ? 15 : block.kind === 'excluded' ? 0 : 10;
      cursor = Math.max(cursor, block.endMin + breather);
    }
    if (cursor < searchMax) {
      gaps.push({ start: cursor, end: searchMax });
    }

    for (const gap of gaps) {
      if (gap.end - gap.start < durationMins) continue;

      const earliestSnapped = Math.ceil(gap.start / 5) * 5;
      const anchors = [earliestSnapped];
      if (
        preferredStartMin !== undefined &&
        preferredStartMin >= gap.start &&
        preferredStartMin + durationMins <= gap.end
      ) {
        const snappedPref = Math.round(preferredStartMin / 5) * 5;
        if (snappedPref + durationMins <= gap.end && !anchors.includes(snappedPref)) {
          anchors.push(snappedPref);
        }
      }
      if (prefIntervals.length > 0) {
        for (const pWin of prefIntervals) {
          const targetStart = Math.max(gap.start, pWin.startMin);
          const snappedTarget = Math.ceil(targetStart / 5) * 5;
          if (
            snappedTarget < pWin.endMin &&
            snappedTarget + durationMins <= gap.end &&
            !anchors.includes(snappedTarget)
          ) {
            anchors.push(snappedTarget);
          }
        }
      }
      if (pref === 'any' || pref === 'late-night') {
        for (const anchor of [5 * 60 + 30, 8 * 60 + 30, 14 * 60, 20 * 60, 22 * 60]) {
          if (anchor > earliestSnapped + 15 && anchor + durationMins <= gap.end) {
            anchors.push(anchor);
          }
        }
      }

      for (const startMin of anchors) {
        const endMin = startMin + durationMins;
        if (endMin > gap.end || seenStarts.has(startMin)) continue;
        // Double-check against day busy intervals (within 0..1440)
        const clampedEnd = Math.min(1440, endMin);
        const collides = busy.some((b) => startMin < b.endMin && clampedEnd > b.startMin);
        if (collides) continue;

        seenStarts.add(startMin);

        const priorBlock = daySlots
          .filter((s) => Math.min(1440, getEffectiveEndMin(s)) <= startMin)
          .sort((a, b) => Math.min(1440, getEffectiveEndMin(b)) - Math.min(1440, getEffectiveEndMin(a)))[0];

        const isOvernightSpan = endMin > 1440;
        const isVeryEarlyOrLate = startMin < 5 * 60 || startMin >= 23 * 60;
        let reason = isOvernightSpan
          ? `Overnight unbroken ${formatDuration(durationMins)} span (past 12 AM)`
          : `Free ${formatDuration(Math.min(1440, gap.end) - gap.start)} window`;
        if (!isOvernightSpan) {
          if (importance === 'urgent' && offsetFromToday <= 1) {
            reason = `Urgent priority · earliest open gap`;
          } else if (priorBlock) {
            reason = `Open gap after ${priorBlock.title}`;
          } else if (startMin < 5 * 60) {
            reason = `Late-night / pre-dawn quiet window`;
          } else if (startMin < 8 * 60) {
            reason = `Early 5:30 AM+ head-start window`;
          } else if (dayLoadMins <= 120) {
            reason = `Light study day · ${formatDuration(durationMins)} clean block`;
          } else if (startMin < 12 * 60) {
            reason = `Fresh morning window`;
          } else if (startMin >= 18 * 60) {
            reason = `Night focus block`;
          }
        }

        if (deadlineFit === 'before-deadline' && daysUntilDeadline !== null) {
          const bufferDays = daysUntilDeadline - offsetFromToday;
          if (bufferDays === 0) {
            reason += ' · On deadline day';
          } else if (bufferDays >= 1) {
            reason += ` · ${bufferDays}d before deadline`;
          }
        } else if (deadlineFit === 'after-deadline') {
          reason = `After deadline · ${reason}`;
        }

        const loadPenalty = dayLoadMins / 60;
        let score = 100;

        if (deadlineFit === 'before-deadline') {
          score += 240;
          if (daysUntilDeadline !== null && daysUntilDeadline <= 1) {
            score += 90 - offsetFromToday * 40;
          } else if (daysUntilDeadline !== null && daysUntilDeadline <= 3) {
            score += 50 - offsetFromToday * 16;
          }
        } else if (deadlineFit === 'after-deadline') {
          score -= 180 + (offsetFromToday - (daysUntilDeadline ?? 0)) * 20;
        }

        if (importance === 'urgent') {
          score += 140 - offsetFromToday * 28 - startMin / 120;
          score -= loadPenalty * 3.0;
        } else if (importance === 'high') {
          score += 75 - offsetFromToday * 14 - loadPenalty * 6.5 - startMin / 200;
        } else if (importance === 'medium') {
          score += 25 - offsetFromToday * 5 - loadPenalty * 10.5;
          if (isVeryEarlyOrLate && pref === 'any') score -= 18;
        } else {
          score -= offsetFromToday * 1.5 + loadPenalty * 14.0;
          if (isVeryEarlyOrLate && pref === 'any') score -= 35;
        }

        if (isOvernightSpan) score -= 22;
        if (pref === 'any' && importance !== 'urgent' && startMin === 0 && preferredStartMin === undefined) {
          score -= 16;
        }
        if (prefIntervals.length > 0) {
          const clampedEndForPref = Math.min(1440, endMin);
          const fullMatch = prefIntervals.find(
            (pWin) => startMin >= pWin.startMin && clampedEndForPref <= pWin.endMin,
          );
          const startMatch =
            fullMatch ??
            prefIntervals.find((pWin) => startMin >= pWin.startMin && startMin < pWin.endMin);
          if (fullMatch) {
            score += 280;
            reason = `In preferred ${fullMatch.label}`;
          } else if (startMatch) {
            score += 210;
            reason = `Starts in preferred ${startMatch.label}`;
          } else {
            score -= 120;
          }
        }
        if (preferredStartMin !== undefined) {
          const rawDist = Math.abs(startMin - preferredStartMin);
          const circDist = Math.min(rawDist, 1440 - rawDist);
          // Strong reward for matching the user's preferred time of day
          score += Math.max(-140, 260 - circDist * 1.15);
          if (circDist <= 30) {
            reason = `Near preferred ${formatTime12h(minutesToHHMM(preferredStartMin))}`;
          }
        }

        candidates.push({ startMin, endMin, reason, score, deadlineFit });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

export function getActiveSlotsForExactDate(
  slots: TimetableSlot[],
  dateISO: string,
  resolver: FridayWeekResolver,
): TimetableSlot[] {
  const day = getDayOfWeek(parseISODateLocal(dateISO));
  return slots
    .filter((s) => {
      if (s.isUnscheduled) return false;
      const sDay = s.specificDateISO ? getDayOfWeek(parseISODateLocal(s.specificDateISO)) : s.day;
      return sDay === day && isSlotActiveOnDate(s, resolver, dateISO);
    })
    .map((s) => (s.specificDateISO ? { ...s, day } : s));
}

export function suggestSlotsForTask(options: {
  slots: TimetableSlot[];
  subject: SubjectId;
  durationMins: number;
  timePreference: TimePreference;
  autoBlockDefault: boolean;
  fridayWeekMode?: FridayWeekMode;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  scanWeekOffset?: number;
  scanDays?: number;
  deadlineISO?: string;
  importance?: TaskImportance;
  startFromDay?: DayOfWeek;
  now?: Date;
  extraBusyByDay?: Partial<Record<DayOfWeek, BusyInterval[]>>;
  allowOvernight?: boolean;
  excludedDays?: DayOfWeek[];
  excludedTimeWindows?: TimeExclusionWindow[];
  minDateISO?: string;
  maxDateISO?: string;
  minStartTimeOnMinDate?: string;
  preferredStartMin?: number;
  preferredTimeWindows?: TimeExclusionWindow[];
}): SlotSuggestion[] {
  const {
    slots,
    durationMins,
    timePreference,
    autoBlockDefault,
    fridayWeekMode = 'bio-week',
    fridayAnchor,
    fridayOverrides,
    scanWeekOffset = 0,
    scanDays = 7,
    deadlineISO,
    importance = 'medium',
    now = new Date(),
    extraBusyByDay = {},
    allowOvernight = false,
    excludedDays = [],
    excludedTimeWindows = [],
    minDateISO,
    maxDateISO,
    minStartTimeOnMinDate,
    preferredStartMin,
    preferredTimeWindows,
  } = options;

  const excludedBusy = expandTimeExclusionsToBusyIntervals(excludedTimeWindows);
  const safeScanDays = Math.max(1, Math.min(365, scanDays));
  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : fridayWeekMode;

  const todayISO = getTodayISO(now);
  const rawScanBaseISO =
    scanWeekOffset > 0
      ? addWeeksISO(getMondayISOForDate(todayISO), scanWeekOffset)
      : todayISO;
  const scanBaseISO =
    minDateISO && minDateISO > rawScanBaseISO ? minDateISO : rawScanBaseISO;
  const currentMin =
    scanWeekOffset > 0 || options.startFromDay
      ? 0
      : now.getHours() * 60 + now.getMinutes() + 10;

  const scoredResults: (SlotSuggestion & { _score: number })[] = [];

  for (let offset = 0; offset < safeScanDays; offset++) {
    const dateISO = addDaysISO(scanBaseISO, offset);
    if (minDateISO && dateISO < minDateISO) continue;
    if (maxDateISO && dateISO > maxDateISO) continue;
    const day = getDayOfWeek(parseISODateLocal(dateISO));
    if (excludedDays.includes(day)) continue;
    const offsetFromToday = diffDaysISO(todayISO, dateISO);
    const daysUntilDeadline = deadlineISO ? diffDaysISO(todayISO, deadlineISO) : null;

    const activeDaySchedule = getActiveSlotsForExactDate(slots, dateISO, resolver);
    const prevDateISO = addDaysISO(dateISO, -1);
    const prevDaySchedule = getActiveSlotsForExactDate(slots, prevDateISO, resolver);
    const nextDateISO = addDaysISO(dateISO, 1);
    const nextDaySchedule = getActiveSlotsForExactDate(slots, nextDateISO, resolver);
    const nextDay = getDayOfWeek(parseISODateLocal(nextDateISO));
    const baseMinAfter = dateISO === todayISO && scanWeekOffset === 0 ? currentMin : 0;
    const siblingMinAfter =
      minDateISO && dateISO === minDateISO && minStartTimeOnMinDate
        ? toMinutes(minStartTimeOnMinDate)
        : 0;
    const minAfter = Math.max(baseMinAfter, siblingMinAfter);

    const dayCands = findDayCandidates({
      slots: activeDaySchedule,
      prevDaySlots: prevDaySchedule,
      nextDaySlots: nextDaySchedule,
      day,
      durationMins,
      pref: timePreference,
      minStartAfterMin: minAfter,
      extraBusy: [...(extraBusyByDay[day] ?? []), ...excludedBusy],
      nextDayExtraBusy: [...(extraBusyByDay[nextDay] ?? []), ...excludedBusy],
      importance,
      offsetFromToday: Math.max(0, offsetFromToday),
      daysUntilDeadline,
      allowOvernight,
      preferredStartMin,
      preferredTimeWindows,
    });

    const dateTag = dateISO === todayISO ? 'Today' : `${day} ${formatShortDateISO(dateISO)}`;

    for (const cand of dayCands) {
      scoredResults.push({
        id: `sug-${dateISO}-${cand.startMin}-${scoredResults.length}`,
        day,
        dateISO,
        startTime: minutesToHHMM(cand.startMin),
        endTime: minutesToHHMM(cand.endMin),
        durationMins,
        reason: `${dateTag} · ${cand.reason}`,
        autoBlock: autoBlockDefault,
        deadlineFit: cand.deadlineFit,
        _score: cand.score,
      });
    }
  }

  if (scoredResults.length === 0 && timePreference !== 'any') {
    return suggestSlotsForTask({ ...options, timePreference: 'any' });
  }

  // If still nothing found and allowOvernight wasn't tried yet, allow overnight cross-midnight bridge automatically
  if (scoredResults.length === 0 && !allowOvernight) {
    return suggestSlotsForTask({ ...options, timePreference: 'any', allowOvernight: true });
  }

  // If strict sibling window had zero room (e.g. tight gap between S1 and S3), widen past maxDateISO before giving up
  if (scoredResults.length === 0 && maxDateISO) {
    return suggestSlotsForTask({ ...options, maxDateISO: undefined, timePreference: 'any' });
  }

  scoredResults.sort((a, b) => b._score - a._score);

  const resultCap = safeScanDays > 7 ? 12 : 4;
  const picked: SlotSuggestion[] = [];
  const usedDates = new Set<string>();
  for (const item of scoredResults) {
    if (picked.length >= resultCap) break;
    const key = item.dateISO ?? item.day;
    if (!usedDates.has(key) || scoredResults.length <= resultCap) {
      const { _score: _, ...clean } = item;
      picked.push(clean);
      usedDates.add(key);
    }
  }
  for (const item of scoredResults) {
    if (picked.length >= resultCap) break;
    if (!picked.some((p) => p.id === item.id)) {
      const { _score: _, ...clean } = item;
      picked.push(clean);
    }
  }

  return picked;
}

export function suggestMultiSessionPlan(options: {
  slots: TimetableSlot[];
  subject: SubjectId;
  totalRemainingMins: number;
  chunkMins: number;
  timePreference: TimePreference;
  autoBlockDefault: boolean;
  fridayWeekMode?: FridayWeekMode;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  scanWeekOffset?: number;
  scanDays?: number;
  deadlineISO?: string;
  importance?: TaskImportance;
  now?: Date;
  allowOvernight?: boolean;
  excludedDays?: DayOfWeek[];
  excludedTimeWindows?: TimeExclusionWindow[];
  preferredTimeWindows?: TimeExclusionWindow[];
}): SlotSuggestion[] {
  const {
    slots,
    subject,
    totalRemainingMins,
    chunkMins,
    timePreference,
    autoBlockDefault,
    fridayWeekMode = 'bio-week',
    fridayAnchor,
    fridayOverrides,
    scanWeekOffset = 0,
    scanDays = 7,
    deadlineISO,
    importance = 'high',
    now = new Date(),
    allowOvernight = false,
    excludedDays = [],
    excludedTimeWindows = [],
    preferredTimeWindows,
  } = options;

  const plan: SlotSuggestion[] = [];
  const extraBusyByDay: Partial<Record<DayOfWeek, BusyInterval[]>> = {};
  let left = Math.max(15, totalRemainingMins);
  let guard = 0;

  while (left > 0 && guard < 8) {
    guard += 1;
    const dur = Math.min(left, chunkMins);
    const cands = suggestSlotsForTask({
      slots,
      subject,
      durationMins: dur,
      timePreference,
      autoBlockDefault,
      fridayWeekMode,
      fridayAnchor,
      fridayOverrides,
      scanWeekOffset,
      scanDays,
      deadlineISO,
      importance,
      now,
      extraBusyByDay,
      allowOvernight,
      excludedDays,
      excludedTimeWindows,
      preferredTimeWindows,
    });

    const best = cands[0];
    if (!best) break;

    plan.push({
      ...best,
      id: `multi-${best.dateISO ?? best.day}-${best.startTime}-${guard}-${Date.now()}`,
    });

    const startMin = toMinutes(best.startTime);
    const endMin = toExtendedEndMinutes(best.startTime, best.endTime);
    extraBusyByDay[best.day] = [
      ...(extraBusyByDay[best.day] ?? []),
      { startMin, endMin: Math.min(1440, endMin), kind: 'slot' },
    ];
    if (endMin > 1440) {
      const nextDay = getNextDayOfWeek(best.day);
      extraBusyByDay[nextDay] = [
        ...(extraBusyByDay[nextDay] ?? []),
        { startMin: 0, endMin: endMin - 1440, kind: 'slot' },
      ];
    }
    left -= dur;
  }

  return plan;
}

export type PlanningFrequencyId =
  | 'auto'
  | 'every-day'
  | 'weekdays'
  | 'weekends'
  | 'every-other-day'
  | 'every-3-days'
  | 'every-4-days'
  | 'every-5-days'
  | '1x-week'
  | '2x-week'
  | '3x-week'
  | '4x-week'
  | '5x-week'
  | '6x-week'
  | 'mon-wed-fri'
  | 'tue-thu-sat'
  | 'mon-thu'
  | 'tue-fri'
  | 'wed-sat'
  | 'every-mon'
  | 'every-tue'
  | 'every-wed'
  | 'every-thu'
  | 'every-fri'
  | 'every-sat'
  | 'every-sun'
  | 'every-10-days'
  | 'biweekly'
  | 'every-3-weeks'
  | 'monthly'
  | 'bimonthly';

const FREQUENCY_ALLOWED_DAYS: Partial<Record<PlanningFrequencyId, DayOfWeek[]>> = {
  weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  weekends: ['Sat', 'Sun'],
  'mon-wed-fri': ['Mon', 'Wed', 'Fri'],
  'tue-thu-sat': ['Tue', 'Thu', 'Sat'],
  'mon-thu': ['Mon', 'Thu'],
  'tue-fri': ['Tue', 'Fri'],
  'wed-sat': ['Wed', 'Sat'],
  'every-mon': ['Mon'],
  'every-tue': ['Tue'],
  'every-wed': ['Wed'],
  'every-thu': ['Thu'],
  'every-fri': ['Fri'],
  'every-sat': ['Sat'],
  'every-sun': ['Sun'],
};

const FREQUENCY_STEP_DAYS: Partial<Record<PlanningFrequencyId, number>> = {
  'every-day': 1,
  'every-other-day': 2,
  'every-3-days': 3,
  'every-4-days': 4,
  'every-5-days': 5,
  'every-10-days': 10,
  biweekly: 14,
  'every-3-weeks': 21,
  monthly: 30,
  bimonthly: 60,
};

const FREQUENCY_PER_WEEK: Partial<Record<PlanningFrequencyId, number>> = {
  '1x-week': 1,
  '2x-week': 2,
  '3x-week': 3,
  '4x-week': 4,
  '5x-week': 5,
  '6x-week': 6,
};

export function estimateFrequencySpanDays(
  frequency: PlanningFrequencyId,
  sessionCount: number,
): number {
  const count = Math.max(1, sessionCount);
  if (frequency === 'auto') {
    return Math.min(365, Math.max(14, Math.ceil(count / 3) * 7));
  }
  const step = FREQUENCY_STEP_DAYS[frequency];
  if (step) {
    return Math.min(365, Math.max(7, count * step + Math.min(7, step)));
  }
  const perWeek = FREQUENCY_PER_WEEK[frequency];
  if (perWeek) {
    return Math.min(365, Math.max(7, Math.ceil(count / perWeek) * 7));
  }
  const allowedDays = FREQUENCY_ALLOWED_DAYS[frequency];
  if (allowedDays && allowedDays.length > 0) {
    return Math.min(365, Math.max(7, Math.ceil(count / allowedDays.length) * 7));
  }
  return Math.min(365, Math.max(14, Math.ceil(count / 3) * 7));
}

function generateTargetDatesForFrequency(options: {
  frequency: PlanningFrequencyId;
  count: number;
  scanBaseISO: string;
  excludedDays: DayOfWeek[];
  maxAllowedSpanDays: number;
}): string[] {
  const { frequency, count, scanBaseISO, excludedDays, maxAllowedSpanDays } = options;
  if (count <= 0) return [];

  const isAllowed = (dateISO: string, allowedList?: DayOfWeek[]) => {
    const dow = getDayOfWeek(parseISODateLocal(dateISO));
    if (excludedDays.includes(dow)) return false;
    if (allowedList && !allowedList.includes(dow)) return false;
    return true;
  };

  const results: string[] = [];
  const step = FREQUENCY_STEP_DAYS[frequency];
  if (step) {
    let cursorOffset = 0;
    for (let i = 0; i < count; i++) {
      let chosenISO = addDaysISO(scanBaseISO, cursorOffset);
      // Slide forward up to 6 days if cursor lands on an excluded weekday
      for (let bump = 0; bump < 7; bump++) {
        const probe = addDaysISO(scanBaseISO, cursorOffset + bump);
        if (isAllowed(probe)) {
          chosenISO = probe;
          cursorOffset += bump;
          break;
        }
      }
      results.push(chosenISO);
      cursorOffset += step;
    }
    return results;
  }

  const allowedList = FREQUENCY_ALLOWED_DAYS[frequency];
  if (allowedList && allowedList.length > 0) {
    for (let offset = 0; offset < 365 && results.length < count; offset++) {
      const dISO = addDaysISO(scanBaseISO, offset);
      if (isAllowed(dISO, allowedList)) {
        results.push(dISO);
      }
    }
    // If all allowed weekdays were excluded by the user, fall back to unrestricted days
    if (results.length === 0) {
      for (let offset = 0; offset < count; offset++) {
        results.push(addDaysISO(scanBaseISO, offset));
      }
    }
    return results;
  }

  const perWeek = FREQUENCY_PER_WEEK[frequency];
  if (perWeek) {
    for (let wk = 0; wk < 52 && results.length < count; wk++) {
      const weekDates: string[] = [];
      for (let d = 0; d < 7; d++) {
        const dISO = addDaysISO(scanBaseISO, wk * 7 + d);
        if (isAllowed(dISO)) weekDates.push(dISO);
      }
      if (weekDates.length === 0) continue;
      const take = Math.min(perWeek, weekDates.length, count - results.length);
      for (let k = 0; k < take; k++) {
        const idx =
          take === 1
            ? 0
            : Math.round((k * (weekDates.length - 1)) / Math.max(1, take - 1));
        const pick = weekDates[idx];
        if (!results.includes(pick)) results.push(pick);
      }
    }
    return results;
  }

  // Default ('auto'): return evenly distributed dates across maxAllowedSpanDays
  const eligible: string[] = [];
  for (let offset = 0; offset < maxAllowedSpanDays; offset++) {
    const dISO = addDaysISO(scanBaseISO, offset);
    if (isAllowed(dISO)) eligible.push(dISO);
  }
  if (eligible.length === 0) {
    for (let offset = 0; offset < maxAllowedSpanDays; offset++) {
      eligible.push(addDaysISO(scanBaseISO, offset));
    }
  }
  for (let i = 0; i < count; i++) {
    const idx = Math.min(
      eligible.length - 1,
      Math.floor((i * eligible.length) / count),
    );
    results.push(eligible[idx]);
  }
  return results;
}

export function suggestMultiDaySeriesSlots(options: {
  slots: TimetableSlot[];
  subject: SubjectId;
  dayCount: number;
  dayIndices?: number[];
  durationMins: number;
  timePreference: TimePreference;
  autoBlockDefault: boolean;
  fridayWeekMode?: FridayWeekMode;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  scanWeekOffset?: number;
  scanHorizonDays?: number;
  maxSessionsPerWeek?: number;
  maxSessionsPerDay?: number;
  frequencyMode?: PlanningFrequencyId;
  preferredStartMin?: number;
  preferredTimeWindows?: TimeExclusionWindow[];
  spreadAcrossWeeks?: boolean;
  deadlineISO?: string;
  importance?: TaskImportance;
  sessionDurationsByDay?: Record<number, number>;
  sessionNamesByDay?: Record<number, string>;
  now?: Date;
  allowOvernight?: boolean;
  excludedDays?: DayOfWeek[];
  excludedTimeWindows?: TimeExclusionWindow[];
  siblingDateBoundsByOrder?: Record<number, { minDateISO?: string; maxDateISO?: string }>;
}): SlotSuggestion[] {
  const {
    slots,
    durationMins,
    timePreference,
    autoBlockDefault,
    fridayWeekMode = 'bio-week',
    fridayAnchor,
    fridayOverrides,
    scanWeekOffset = 0,
    scanHorizonDays = 14,
    maxSessionsPerWeek,
    maxSessionsPerDay,
    frequencyMode = 'auto',
    preferredStartMin,
    preferredTimeWindows,
    spreadAcrossWeeks,
    deadlineISO,
    importance = 'medium',
    sessionDurationsByDay,
    sessionNamesByDay,
    now = new Date(),
    allowOvernight = false,
    excludedDays = [],
    excludedTimeWindows = [],
    siblingDateBoundsByOrder,
  } = options;
  const excludedBusy = expandTimeExclusionsToBusyIntervals(excludedTimeWindows);

  const rawDayIndices =
    options.dayIndices && options.dayIndices.length > 0
      ? options.dayIndices
      : Array.from({ length: Math.max(1, options.dayCount) }, (_, i) => i + 1);
  // Always schedule sessions in ascending session order (S1, S2, S3, ...)
  const targetDayIndices = [...rawDayIndices].sort((a, b) => a - b);
  const totalSessions = targetDayIndices.length;

  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : fridayWeekMode;

  const todayISO = getTodayISO(now);
  const currentMin = now.getHours() * 60 + now.getMinutes() + 10;
  const daysUntilDeadline = deadlineISO ? diffDaysISO(todayISO, deadlineISO) : null;

  const isExplicitFreq = frequencyMode !== 'auto';
  const freqSpan = isExplicitFreq
    ? estimateFrequencySpanDays(frequencyMode, totalSessions)
    : scanHorizonDays;
  const horizonDays = Math.max(
    1,
    Math.min(365, isExplicitFreq ? Math.max(scanHorizonDays, freqSpan) : scanHorizonDays),
  );
  const shouldSpread = spreadAcrossWeeks ?? horizonDays > 7;
  const scanBaseISO =
    scanWeekOffset > 0
      ? addWeeksISO(getMondayISOForDate(todayISO), scanWeekOffset)
      : todayISO;
  const baseOffsetFromToday = Math.max(0, diffDaysISO(todayISO, scanBaseISO));

  // Effective span used to spread sessions proportionally (strictly respects deadline when present)
  const deadlineSpan =
    daysUntilDeadline !== null && daysUntilDeadline >= baseOffsetFromToday
      ? Math.max(1, daysUntilDeadline - baseOffsetFromToday + 1)
      : horizonDays;
  const effectiveSpanDays =
    !isExplicitFreq && shouldSpread ? Math.min(horizonDays, deadlineSpan) : horizonDays;

  // Build ordered list of eligible non-excluded dates across the full effective span
  const effectiveDates: string[] = [];
  for (let relOffset = 0; relOffset < effectiveSpanDays; relOffset++) {
    const dISO = addDaysISO(scanBaseISO, relOffset);
    const dDow = getDayOfWeek(parseISODateLocal(dISO));
    if (!excludedDays.includes(dDow)) {
      effectiveDates.push(dISO);
    }
  }
  const allHorizonDates: string[] = [...effectiveDates];
  for (let relOffset = effectiveSpanDays; relOffset < horizonDays; relOffset++) {
    const dISO = addDaysISO(scanBaseISO, relOffset);
    const dDow = getDayOfWeek(parseISODateLocal(dISO));
    if (!excludedDays.includes(dDow)) {
      allHorizonDates.push(dISO);
    }
  }
  const datePool = effectiveDates.length > 0 ? effectiveDates : allHorizonDates;
  const poolIndexByDate: Record<string, number> = {};
  datePool.forEach((d, idx) => {
    poolIndexByDate[d] = idx;
  });

  // For explicit frequency modes, compute exact target date for every session
  const explicitTargetDates = isExplicitFreq
    ? generateTargetDatesForFrequency({
        frequency: frequencyMode,
        count: totalSessions,
        scanBaseISO,
        excludedDays,
        maxAllowedSpanDays: horizonDays,
      })
    : [];

  // Derive per-day cap: honor user slider if provided; otherwise mathematically even across datePool
  const maxAllowedPerDay =
    maxSessionsPerDay !== undefined
      ? Math.max(1, Math.min(8, Math.round(maxSessionsPerDay)))
      : Math.max(1, Math.ceil(totalSessions / Math.max(1, datePool.length)));

  const extraBusyByDate: Record<string, BusyInterval[]> = {};
  const countByDate: Record<string, number> = {};
  const addedMinsByDate: Record<string, number> = {};
  const countByWeekKey: Record<string, number> = {};
  const picked: SlotSuggestion[] = [];

  const scanList = isExplicitFreq
    ? Array.from(new Set([...allHorizonDates, ...explicitTargetDates])).sort()
    : allHorizonDates;

  // Precompute existing scheduled workload (minutes) per eligible date for even daily balancing
  const existingMinsByDate: Record<string, number> = {};
  for (const dISO of scanList) {
    const active = getActiveSlotsForExactDate(slots, dISO, resolver);
    existingMinsByDate[dISO] = active.reduce((acc, s) => {
      if (s.isUnscheduled) return acc;
      return acc + Math.max(0, Math.min(1440, getEffectiveEndMin(s)) - toMinutes(s.startTime));
    }, 0);
  }

  for (let i = 0; i < totalSessions; i++) {
    const seriesDayIdx = targetDayIndices[i];
    const effectiveDurMins = Math.max(15, sessionDurationsByDay?.[seriesDayIdx] ?? durationMins);
    const customLabel = sessionNamesByDay?.[seriesDayIdx];

    const prevPicked = picked[picked.length - 1];
    const prevPickedDate = prevPicked?.dateISO;
    const prevPickedEndMin = prevPicked
      ? toExtendedEndMinutes(prevPicked.startTime, prevPicked.endTime)
      : -1;

    // Evenly space ideal target indices across [0, M-1] so sessions balance from start to end
    const M = Math.max(1, datePool.length);
    const idealGapDays =
      totalSessions > 1 && M > 1 ? (M - 1) / (totalSessions - 1) : 1;
    const evenTargetIdx =
      totalSessions <= 1
        ? 0
        : Math.round((i * (M - 1)) / (totalSessions - 1));
    const bucketStartIdx = isExplicitFreq
      ? Math.max(0, poolIndexByDate[explicitTargetDates[i]] ?? evenTargetIdx)
      : Math.floor((i * M) / totalSessions);
    const bucketEndIdx = isExplicitFreq
      ? bucketStartIdx
      : M >= totalSessions
        ? Math.max(bucketStartIdx, Math.floor(((i + 1) * M) / totalSessions) - 1)
        : bucketStartIdx;
    const targetDateISO = isExplicitFreq
      ? (explicitTargetDates[i] ?? datePool[Math.min(M - 1, bucketStartIdx)])
      : datePool[Math.min(M - 1, Math.max(0, evenTargetIdx))];
    const targetRelDay = Math.max(0, diffDaysISO(scanBaseISO, targetDateISO));

    type ScoredEntry = SlotSuggestion & { _score: number };
    // Strict preference tiers so sessions stay inside their proportional window / exact cadence day
    const inBucketFresh: ScoredEntry[] = [];
    const inBucketBalanced: ScoredEntry[] = [];
    const nearBucketFresh: ScoredEntry[] = [];
    const nearBucketBalanced: ScoredEntry[] = [];
    const orderedFresh: ScoredEntry[] = [];
    const orderedBalanced: ScoredEntry[] = [];
    const orderedCands: ScoredEntry[] = [];
    const allCands: ScoredEntry[] = [];

    for (const dateISO of scanList) {
      const offsetFromToday = Math.max(0, diffDaysISO(todayISO, dateISO));
      const relOffset = Math.max(0, diffDaysISO(scanBaseISO, dateISO));
      const day = getDayOfWeek(parseISODateLocal(dateISO));
      if (excludedDays.includes(day)) continue;

      const dateLoad = countByDate[dateISO] ?? 0;
      const weekKey = getMondayISOForDate(dateISO);
      const weekLoad = countByWeekKey[weekKey] ?? 0;
      const pIdx = poolIndexByDate[dateISO];

      const isInsideBucket = isExplicitFreq
        ? dateISO === targetDateISO
        : pIdx !== undefined && pIdx >= bucketStartIdx && pIdx <= bucketEndIdx;
      const distDaysFromTarget = Math.abs(relOffset - targetRelDay);
      const isNearBucket = isExplicitFreq
        ? distDaysFromTarget <= 2
        : pIdx !== undefined && pIdx >= bucketStartIdx - 1 && pIdx <= bucketEndIdx + 1;

      const activeDaySchedule = getActiveSlotsForExactDate(slots, dateISO, resolver);
      const prevDateISO = addDaysISO(dateISO, -1);
      const prevDaySchedule = getActiveSlotsForExactDate(slots, prevDateISO, resolver);
      const nextDateISO = addDaysISO(dateISO, 1);
      const nextDaySchedule = getActiveSlotsForExactDate(slots, nextDateISO, resolver);

      const dayCands = findDayCandidates({
        slots: activeDaySchedule,
        prevDaySlots: prevDaySchedule,
        nextDaySlots: nextDaySchedule,
        day,
        durationMins: effectiveDurMins,
        pref: timePreference,
        minStartAfterMin: dateISO === todayISO ? currentMin : 0,
        extraBusy: [...(extraBusyByDate[dateISO] ?? []), ...excludedBusy],
        nextDayExtraBusy: [...(extraBusyByDate[nextDateISO] ?? []), ...excludedBusy],
        importance,
        offsetFromToday,
        daysUntilDeadline,
        allowOvernight,
        preferredStartMin,
        preferredTimeWindows,
      });

      const sibBound = siblingDateBoundsByOrder?.[seriesDayIdx];
      const sibMinDate = sibBound?.minDateISO;
      const sibMaxDate = sibBound?.maxDateISO;
      const violatesSibMin = Boolean(sibMinDate && dateISO < sibMinDate);
      const violatesSibMax = Boolean(sibMaxDate && dateISO > sibMaxDate);
      const sibPenalty = (violatesSibMin ? -2500 : 0) + (violatesSibMax ? -2200 : 0);

      // Neutralize date-recency bias completely and apply an UNCAPPED linear drift penalty
      // so busy early weeks never push sessions into a late deadline pile-up!
      const weekCapPenalty =
        maxSessionsPerWeek !== undefined && weekLoad >= maxSessionsPerWeek ? -1800 : 0;
      const weekBalancePenalty = -weekLoad * 180;
      const combinedDayHours =
        ((existingMinsByDate[dateISO] ?? 0) + (addedMinsByDate[dateISO] ?? 0)) / 60;
      const combinedLoadBalancePenalty = -combinedDayHours * 42;
      const exactMatchBonus = isInsideBucket ? 400 : 0;
      const uncappedDriftPenalty = -distDaysFromTarget * (isExplicitFreq ? 120 : 85);
      const dayLoadBalancePenalty = -dateLoad * 5000;

      const dateTag = dateISO === todayISO ? 'Today' : `${day} ${formatShortDateISO(dateISO)}`;
      for (const cand of dayCands) {
        const isStrictlyAfterDate = !prevPickedDate || dateISO > prevPickedDate;
        const isSameDayAfterPrev =
          Boolean(prevPickedDate) &&
          dateISO === prevPickedDate &&
          cand.startMin >= prevPickedEndMin;
        const isMonotonic = (isStrictlyAfterDate || isSameDayAfterPrev) && !violatesSibMin;
        const underDayCap = dateLoad < maxAllowedPerDay;
        const gapBalancePenalty =
          !isExplicitFreq && i > 0 && prevPickedDate && isStrictlyAfterDate
            ? -Math.abs(Math.max(0, diffDaysISO(prevPickedDate, dateISO)) - idealGapDays) * 45
            : 0;

        // Strip out findDayCandidates' recency term when pacing evenly so Day 0 and Day 29 play fair
        const score =
          cand.score +
          offsetFromToday *
            (importance === 'urgent' ? 28 : importance === 'high' ? 14 : importance === 'medium' ? 5 : 1.5) +
          exactMatchBonus +
          uncappedDriftPenalty +
          dayLoadBalancePenalty +
          combinedLoadBalancePenalty +
          weekBalancePenalty +
          gapBalancePenalty +
          weekCapPenalty +
          sibPenalty +
          (isStrictlyAfterDate ? 60 : isSameDayAfterPrev ? 0 : -2000);

        const entry: ScoredEntry = {
          id: `series-d${seriesDayIdx}-${dateISO}-${cand.startMin}-${Date.now()}`,
          day,
          dateISO,
          startTime: minutesToHHMM(cand.startMin),
          endTime: minutesToHHMM(cand.endMin),
          durationMins: effectiveDurMins,
          reason: `${customLabel ? customLabel : `Session ${seriesDayIdx}`} · ${dateTag} · ${cand.reason}`,
          autoBlock: autoBlockDefault,
          deadlineFit: cand.deadlineFit,
          seriesDayIndex: seriesDayIdx,
          sessionTitle: customLabel,
          _score: score,
        };

        allCands.push(entry);
        if (isMonotonic) {
          orderedCands.push(entry);
          if (underDayCap) {
            orderedBalanced.push(entry);
            if (isNearBucket) nearBucketBalanced.push(entry);
            if (isInsideBucket) inBucketBalanced.push(entry);
          }
          if (dateLoad === 0) {
            orderedFresh.push(entry);
            if (isNearBucket) nearBucketFresh.push(entry);
            if (isInsideBucket) inBucketFresh.push(entry);
          }
        }
      }
    }

    if (orderedCands.length === 0 && timePreference !== 'any') {
      return suggestMultiDaySeriesSlots({
        ...options,
        dayIndices: targetDayIndices,
        timePreference: 'any',
      });
    }

    // Strict anti-clustering level-filling hierarchy:
    // 1. Always pick a FRESH (0 added sessions) day before ever doubling up ANY day:
    //    ideal bucket -> ±2d neighbor -> any monotonic day in horizon.
    // 2. Only when every eligible day already has a session (e.g. more sessions than days),
    //    fill strictly by lowest countByDate level first (so every day gets 2 before any day gets 3).
    const pickLeastLoaded = (entries: ScoredEntry[]): ScoredEntry[] => {
      if (entries.length === 0) return entries;
      const minLoad = entries.reduce(
        (min, e) => Math.min(min, e.dateISO ? (countByDate[e.dateISO] ?? 0) : 0),
        Number.POSITIVE_INFINITY,
      );
      return entries.filter((e) => (e.dateISO ? (countByDate[e.dateISO] ?? 0) : 0) === minLoad);
    };

    const pool =
      inBucketFresh.length > 0
        ? inBucketFresh
        : nearBucketFresh.length > 0
          ? nearBucketFresh
          : orderedFresh.length > 0
            ? orderedFresh
            : inBucketBalanced.length > 0
              ? pickLeastLoaded(inBucketBalanced)
              : nearBucketBalanced.length > 0
                ? pickLeastLoaded(nearBucketBalanced)
                : orderedBalanced.length > 0
                  ? pickLeastLoaded(orderedBalanced)
                  : orderedCands.length > 0
                    ? pickLeastLoaded(orderedCands)
                    : pickLeastLoaded(allCands);
    pool.sort((a, b) => b._score - a._score);
    const best = pool[0];
    if (!best) break;

    const { _score: _, ...clean } = best;
    picked.push(clean);
    if (clean.dateISO) {
      countByDate[clean.dateISO] = (countByDate[clean.dateISO] ?? 0) + 1;
      const pickedWeek = getMondayISOForDate(clean.dateISO);
      countByWeekKey[pickedWeek] = (countByWeekKey[pickedWeek] ?? 0) + 1;

      const sMin = toMinutes(clean.startTime);
      const eMin = toExtendedEndMinutes(clean.startTime, clean.endTime);
      const day1Added = Math.max(0, Math.min(1440, eMin) - Math.max(0, sMin));
      addedMinsByDate[clean.dateISO] = (addedMinsByDate[clean.dateISO] ?? 0) + day1Added;
      extraBusyByDate[clean.dateISO] = [
        ...(extraBusyByDate[clean.dateISO] ?? []),
        { startMin: sMin, endMin: Math.min(1440, eMin), kind: 'slot' },
      ];
      if (eMin > 1440) {
        const nextDateISO = addDaysISO(clean.dateISO, 1);
        const spillMins = eMin - 1440;
        addedMinsByDate[nextDateISO] = (addedMinsByDate[nextDateISO] ?? 0) + spillMins;
        extraBusyByDate[nextDateISO] = [
          ...(extraBusyByDate[nextDateISO] ?? []),
          { startMin: 0, endMin: spillMins, kind: 'slot' },
        ];
      }
    }
  }

  // Hard invariant: guarantee Session numbers strictly follow chronological (dateISO, startTime) order
  const hasOrderViolation = picked.some((cur, idx) => {
    if (idx === 0) return false;
    const prev = picked[idx - 1];
    const prevDate = prev.dateISO ?? '';
    const curDate = cur.dateISO ?? '';
    if (curDate !== prevDate) return curDate < prevDate;
    return toMinutes(cur.startTime) < toMinutes(prev.startTime);
  });

  if (hasOrderViolation) {
    const chronoSlots = [...picked].sort((a, b) => {
      const d = (a.dateISO ?? '').localeCompare(b.dateISO ?? '');
      if (d !== 0) return d;
      return toMinutes(a.startTime) - toMinutes(b.startTime);
    });
    return chronoSlots.map((slot, idx) => {
      const seriesDayIdx = targetDayIndices[idx] ?? slot.seriesDayIndex ?? idx + 1;
      const customLabel = sessionNamesByDay?.[seriesDayIdx];
      const dateTag =
        slot.dateISO === todayISO
          ? 'Today'
          : `${slot.day} ${slot.dateISO ? formatShortDateISO(slot.dateISO) : ''}`.trim();
      const rawReasonParts = slot.reason.split(' · ');
      const tailReason =
        rawReasonParts.length > 2 ? rawReasonParts.slice(2).join(' · ') : slot.reason;
      return {
        ...slot,
        id: `series-d${seriesDayIdx}-${slot.dateISO ?? 'date'}-${toMinutes(slot.startTime)}-${Date.now()}-${idx}`,
        seriesDayIndex: seriesDayIdx,
        sessionTitle: customLabel,
        reason: `${customLabel ? customLabel : `Session ${seriesDayIdx}`} · ${dateTag} · ${tailReason}`,
      };
    });
  }

  return picked;
}

export function resolveClassCycleStartISO(
  classSlot: Pick<
    TimetableSlot,
    'day' | 'specificDateISO' | 'skippedDates' | 'weekPattern' | 'biweeklyAnchorISO'
  >,
  fridayResolver: FridayWeekResolver = 'bio-week',
  referenceDateISO: string = getTodayISO(),
): string {
  if (classSlot.specificDateISO) {
    return classSlot.specificDateISO;
  }
  const classIdx = Math.max(0, DAYS_ORDER.indexOf(classSlot.day));
  const mondayISO = getMondayISOForDate(referenceDateISO);
  const baseISO = addDaysISO(mondayISO, classIdx);

  for (let weekShift = 0; weekShift < 8; weekShift++) {
    const candidateISO = addDaysISO(baseISO, weekShift * 7);
    const cycleEndISO = addDaysISO(candidateISO, 6);
    if (cycleEndISO < referenceDateISO) continue;
    // If the class day is 5+ days in the past (e.g. today is Sat/Sun and class was Mon), plan the upcoming week's cycle
    if (candidateISO < referenceDateISO && diffDaysISO(candidateISO, referenceDateISO) >= 5) {
      continue;
    }
    if (classSlot.skippedDates?.includes(candidateISO)) continue;
    const fMode = getFridayModeForDate(candidateISO, fridayResolver);
    if (classSlot.weekPattern === 'week-a' && fMode !== 'bio-week') continue;
    if (classSlot.weekPattern === 'week-b' && fMode !== 'chem-only-week') continue;
    if (classSlot.weekPattern === 'biweekly') {
      const anchorMon = getMondayISOForDate(classSlot.biweeklyAnchorISO ?? referenceDateISO);
      const candMon = getMondayISOForDate(candidateISO);
      const weeksDiff = Math.round(diffDaysISO(anchorMon, candMon) / 7);
      if (((weeksDiff % 2) + 2) % 2 !== 0) continue;
    }
    return candidateISO;
  }

  return baseISO;
}

export function suggestRecallCadence(options: {
  classSlot: TimetableSlot;
  allSlots: TimetableSlot[];
  r1Mins?: number;
  r2Mins?: number;
  r3Mins?: number;
  r4Mins?: number;
  autoBlockDefault: boolean;
  fridayWeekMode?: FridayWeekMode;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  cycleStartISO?: string;
  referenceDateISO?: string;
}): Record<RevisionStage, SlotSuggestion> {
  const {
    classSlot,
    allSlots,
    r1Mins = 40,
    r2Mins = 40,
    r3Mins = 40,
    r4Mins = 40,
    autoBlockDefault,
    fridayWeekMode = 'bio-week',
    fridayAnchor,
    fridayOverrides,
    referenceDateISO = getTodayISO(),
  } = options;

  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : fridayWeekMode;
  const cycleStartISO =
    options.cycleStartISO ??
    resolveClassCycleStartISO(classSlot, resolver, referenceDateISO);

  // Exclude uncompleted draft recall slots from this same source class inside this cycle week
  const cycleEndISO = addDaysISO(cycleStartISO, 6);
  const cleanPool = allSlots.filter(
    (s) =>
      !(
        s.sourceClassSlotId === classSlot.id &&
        s.revisionStage &&
        !s.isCompleted &&
        (!s.specificDateISO || (s.specificDateISO >= cycleStartISO && s.specificDateISO <= cycleEndISO))
      ),
  );
  const classIdx = Math.max(0, DAYS_ORDER.indexOf(classSlot.day));
  const classEndMin = getEffectiveEndMin(classSlot);
  const afterCommuteMins =
    classSlot.mode === 'physical' ? (classSlot.travelAfterMins ?? 120) : 0;
  const r1ReadyMin = classEndMin + afterCommuteMins + 10;

  const usedDayIndices = new Set<number>();
  const extraBusyByDate: Record<string, BusyInterval[]> = {};

  const getCandidatesForCycleOffset = (
    offset: number,
    durationMins: number,
    pref: TimePreference,
    minStartAfterMin: number,
    allowOvernight = false,
  ) => {
    const dateISO = addDaysISO(cycleStartISO, offset);
    const day = getDayOfWeek(parseISODateLocal(dateISO));
    const daySlots = getActiveSlotsForExactDate(cleanPool, dateISO, resolver);
    const prevSlots = getActiveSlotsForExactDate(cleanPool, addDaysISO(dateISO, -1), resolver);
    const nextSlots = getActiveSlotsForExactDate(cleanPool, addDaysISO(dateISO, 1), resolver);
    const cands = findDayCandidates({
      slots: daySlots,
      prevDaySlots: prevSlots,
      nextDaySlots: nextSlots,
      day,
      durationMins,
      pref,
      minStartAfterMin,
      importance: offset <= 1 ? 'high' : 'medium',
      extraBusy: extraBusyByDate[dateISO] ?? [],
      allowOvernight,
    });
    return { dateISO, day, cands };
  };

  const reserveDateBusy = (dateISO: string, startMin: number, endMin: number) => {
    extraBusyByDate[dateISO] = [
      ...(extraBusyByDate[dateISO] ?? []),
      { startMin, endMin, kind: 'slot' },
    ];
  };

  const pickFirstFreeDayInCycle = (
    preferredOffsets: number[],
    durationMins: number,
    pref: TimePreference = 'any',
    minStartAfterMin = 0,
  ): {
    dayIdx: number;
    day: DayOfWeek;
    dateISO: string;
    picked: { startMin: number; endMin: number; reason: string };
    offsetFromClass: number;
  } => {
    const allCycleOffsets = [1, 2, 3, 4, 5, 6, 0];
    const orderedOffsets = [
      ...preferredOffsets,
      ...allCycleOffsets.filter((o) => !preferredOffsets.includes(o)),
    ];

    for (const offset of orderedOffsets) {
      const idx = (classIdx + offset) % 7;
      if (usedDayIndices.has(idx)) continue;
      const { dateISO, day, cands } = getCandidatesForCycleOffset(
        offset,
        durationMins,
        pref,
        offset === 0 ? minStartAfterMin : 0,
        false,
      );
      if (cands.length > 0) {
        return {
          dayIdx: idx,
          day,
          dateISO,
          picked: cands[0],
          offsetFromClass: offset,
        };
      }
    }

    // Last-resort scan across ALL days on full 24h without overlapping existing slots
    for (const offset of orderedOffsets) {
      const idx = (classIdx + offset) % 7;
      if (usedDayIndices.has(idx)) continue;
      const { dateISO, day, cands } = getCandidatesForCycleOffset(
        offset,
        durationMins,
        'any',
        0,
        true,
      );
      if (cands.length > 0) {
        return {
          dayIdx: idx,
          day,
          dateISO,
          picked: cands[0],
          offsetFromClass: offset,
        };
      }
    }

    // Even if every day already had a recall session, pick the cleanest non-overlapping gap on the week
    for (const offset of orderedOffsets) {
      const idx = (classIdx + offset) % 7;
      const { dateISO, day, cands } = getCandidatesForCycleOffset(
        offset,
        durationMins,
        'any',
        0,
        true,
      );
      if (cands.length > 0) {
        return {
          dayIdx: idx,
          day,
          dateISO,
          picked: cands[0],
          offsetFromClass: offset,
        };
      }
    }

    const fallbackOffset =
      orderedOffsets.find((o) => !usedDayIndices.has((classIdx + o) % 7)) ?? 0;
    const fallbackIdx = (classIdx + fallbackOffset) % 7;
    const fallbackDateISO = addDaysISO(cycleStartISO, fallbackOffset);
    const fallbackDay = getDayOfWeek(parseISODateLocal(fallbackDateISO));
    const defaultStart =
      fallbackOffset === 0 ? Math.min(21 * 60, Math.max(6 * 60, r1ReadyMin)) : 17 * 60;
    return {
      dayIdx: fallbackIdx,
      day: fallbackDay,
      dateISO: fallbackDateISO,
      picked: {
        startMin: defaultStart,
        endMin: Math.min(24 * 60, defaultStart + durationMins),
        reason: `${fallbackDay} · Tight week fallback`,
      },
      offsetFromClass: fallbackOffset,
    };
  };

  // Pass 1 (+0d): Same Day after class + travel buffer; if packed, spill to +1d morning
  let r1Offset = 0;
  let r1Idx = classIdx;
  let r1DateISO = cycleStartISO;
  let r1Day = getDayOfWeek(parseISODateLocal(r1DateISO));
  let { cands: r1Cands } = getCandidatesForCycleOffset(
    0,
    r1Mins,
    'any',
    r1ReadyMin,
    false,
  );
  let r1Note =
    classSlot.mode === 'physical'
      ? `Same day · after ${formatDuration(afterCommuteMins)} commute`
      : 'Same day · right after class';

  if (r1Cands.length === 0) {
    r1Offset = 1;
    r1Idx = (classIdx + 1) % 7;
    r1DateISO = addDaysISO(cycleStartISO, 1);
    r1Day = getDayOfWeek(parseISODateLocal(r1DateISO));
    r1Cands = getCandidatesForCycleOffset(1, r1Mins, 'morning', 5 * 60 + 30, false).cands;
    if (r1Cands.length === 0) {
      r1Cands = getCandidatesForCycleOffset(1, r1Mins, 'any', 0, true).cands;
    }
    r1Note = 'Next morning · late return shift';
  }

  let r1Picked: { startMin: number; endMin: number; reason: string } | undefined = r1Cands[0];
  if (!r1Picked) {
    const anyDay = pickFirstFreeDayInCycle([1, 2, 3, 4, 5, 6, 0], r1Mins, 'any');
    r1Offset = anyDay.offsetFromClass;
    r1Idx = anyDay.dayIdx;
    r1Day = anyDay.day;
    r1DateISO = anyDay.dateISO;
    r1Picked = { ...anyDay.picked, reason: anyDay.picked.reason };
  }
  usedDayIndices.add(r1Idx);
  reserveDateBusy(r1DateISO, r1Picked.startMin, r1Picked.endMin);

  // Pass 2 (+1d): Next Day — strictly NO MERGE if Pass 1 spilled onto +1d; move to first open day in cycle (+2d, +3d...)
  const r2Res = pickFirstFreeDayInCycle([1, 2, 3, 5, 4, 6], r2Mins, 'any');
  usedDayIndices.add(r2Res.dayIdx);
  reserveDateBusy(r2Res.dateISO, r2Res.picked.startMin, r2Res.picked.endMin);

  // Pass 3 (+4d): Mid-cycle recall — fourth day after class (+4d), or nearest free unmerged day
  const r3Res = pickFirstFreeDayInCycle([4, 3, 5, 2, 6, 1], r3Mins, 'any');
  usedDayIndices.add(r3Res.dayIdx);
  reserveDateBusy(r3Res.dateISO, r3Res.picked.startMin, r3Res.picked.endMin);

  // Pass 4 (+6d): Final synthesis — sixth day after class (+6d), or nearest free unmerged day
  const r4Res = pickFirstFreeDayInCycle([6, 5, 4, 3, 2, 1], r4Mins, 'any');
  usedDayIndices.add(r4Res.dayIdx);

  const nowTs = Date.now();
  return {
    r1: {
      id: `r1-${nowTs}`,
      day: r1Day,
      dateISO: r1DateISO,
      startTime: minutesToHHMM(r1Picked.startMin),
      endTime: minutesToHHMM(r1Picked.endMin),
      durationMins: r1Mins,
      reason: `Fresh Spark · ${r1Note} (${formatTime12h(minutesToHHMM(r1Picked.startMin))})`,
      autoBlock: autoBlockDefault,
      revisionStage: 'r1',
      note: r1Note,
    },
    r2: {
      id: `r2-${nowTs + 1}`,
      day: r2Res.day,
      dateISO: r2Res.dateISO,
      startTime: minutesToHHMM(r2Res.picked.startMin),
      endTime: minutesToHHMM(r2Res.picked.endMin),
      durationMins: r2Mins,
      reason:
        r2Res.offsetFromClass === 1
          ? `24h Recall (+1d) · ${r2Res.picked.reason}`
          : `24h Recall (shifted +${r2Res.offsetFromClass}d · no overlap) · ${r2Res.picked.reason}`,
      autoBlock: autoBlockDefault,
      revisionStage: 'r2',
    },
    r3: {
      id: `r3-${nowTs + 2}`,
      day: r3Res.day,
      dateISO: r3Res.dateISO,
      startTime: minutesToHHMM(r3Res.picked.startMin),
      endTime: minutesToHHMM(r3Res.picked.endMin),
      durationMins: r3Mins,
      reason: `Fade Guard (+${r3Res.offsetFromClass}d) · ${r3Res.picked.reason}`,
      autoBlock: autoBlockDefault,
      revisionStage: 'r3',
    },
    r4: {
      id: `r4-${nowTs + 3}`,
      day: r4Res.day,
      dateISO: r4Res.dateISO,
      startTime: minutesToHHMM(r4Res.picked.startMin),
      endTime: minutesToHHMM(r4Res.picked.endMin),
      durationMins: r4Mins,
      reason: `Pre-Class Lock (+${r4Res.offsetFromClass}d) · ${r4Res.picked.reason}`,
      autoBlock: autoBlockDefault,
      revisionStage: 'r4',
    },
  };
}

export const suggestThreeStepRevisionLoop = (options: {
  classSlot: TimetableSlot;
  allSlots: TimetableSlot[];
  r1Mins: number;
  r2Mins: number;
  r3Mins: number;
  r4Mins?: number;
  autoBlockDefault: boolean;
  fridayWeekMode?: FridayWeekMode;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
}) => suggestRecallCadence({ ...options, r4Mins: options.r4Mins ?? 40 });

export interface SubjectWeeklyStudyStats {
  subject: SubjectId;
  selfStudyMins: number;
  selfStudyCount: number;
  classMins: number;
  plannedTotalMins: number;
  coveredUnits: number;
  totalUnits: number;
  activeTasksCount: number;
  pendingMissedCount: number;
  unreviewedPapersCount: number;
}

export interface SuggestedWeeklyTaskPlan {
  id: string;
  source: 'existing-task' | 'missed-item' | 'paper-review' | 'syllabus-unit' | 'general-drill';
  subject: SubjectId;
  title: string;
  subtitle: string;
  durationMins: number;
  importance: TaskImportance;
  deadlineISO?: string;
  unitId?: string;
  existingTaskId?: string;
  linkedMissedId?: string;
  linkedPaperId?: string;
  checklistTexts?: string[];
}

export interface WeeklyFocusSuggestionResult {
  recommendedSubject: SubjectId;
  activeSubject: SubjectId;
  reason: string;
  selfStudyRankings: SubjectWeeklyStudyStats[];
  suggestedTasks: SuggestedWeeklyTaskPlan[];
  primaryTask: SuggestedWeeklyTaskPlan;
}

const IMPORTANCE_WEIGHT: Record<TaskImportance, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function suggestLeastSelfStudyFocus(options: {
  slots: TimetableSlot[];
  tasks: StudyTask[];
  missedItems: MissedLessonItem[];
  papers: PaperEntry[];
  unitCoveredMap: Record<string, boolean>;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  preferredSubject?: SubjectId;
  now?: Date;
}): WeeklyFocusSuggestionResult {
  const {
    slots,
    tasks,
    missedItems,
    papers,
    unitCoveredMap,
    fridayAnchor,
    fridayOverrides,
    preferredSubject,
    now = new Date(),
  } = options;

  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : 'bio-week';

  const weekDays = getWeekDaysForOffset(0, now);
  const { allWeekSlots } = getActiveSlotsForWeek(slots, weekDays, resolver);

  const subjects: SubjectId[] = ['biology', 'physics', 'chemistry'];
  const statsList: SubjectWeeklyStudyStats[] = subjects.map((subj) => {
    const subjWeekSlots = allWeekSlots.filter((s) => s.subject === subj);
    const selfStudySlots = subjWeekSlots.filter((s) => s.category === 'self-study');
    const classSlots = subjWeekSlots.filter((s) => s.category === 'class');

    const selfStudyMins = selfStudySlots.reduce(
      (acc, s) => acc + getEffectiveDurationMinutes(s),
      0,
    );
    const classMins = classSlots.reduce(
      (acc, s) => acc + getEffectiveDurationMinutes(s),
      0,
    );

    const subjUnits = SYLLABUS_UNITS[subj];
    const coveredUnits = subjUnits.filter((u) => unitCoveredMap[u.id]).length;

    return {
      subject: subj,
      selfStudyMins,
      selfStudyCount: selfStudySlots.length,
      classMins,
      plannedTotalMins: selfStudyMins + classMins,
      coveredUnits,
      totalUnits: subjUnits.length,
      activeTasksCount: tasks.filter((t) => t.status === 'active' && t.subject === subj).length,
      pendingMissedCount: missedItems.filter(
        (m) => m.status === 'active' && !m.rescheduleLocked && m.subject === subj,
      ).length,
      unreviewedPapersCount: papers.filter(
        (p) => p.reviewStatus === 'needs-review' && p.subject === subj,
      ).length,
    };
  });

  // Sort strictly ascending by self-study minutes planned this week;
  // tie-break by pending backlog count, then lower syllabus % covered, then lower total class load.
  const selfStudyRankings = [...statsList].sort((a, b) => {
    if (a.selfStudyMins !== b.selfStudyMins) {
      return a.selfStudyMins - b.selfStudyMins;
    }
    const backlogA = a.activeTasksCount + a.pendingMissedCount + a.unreviewedPapersCount;
    const backlogB = b.activeTasksCount + b.pendingMissedCount + b.unreviewedPapersCount;
    if (backlogA !== backlogB) {
      return backlogB - backlogA;
    }
    const covA = a.totalUnits > 0 ? a.coveredUnits / a.totalUnits : 1;
    const covB = b.totalUnits > 0 ? b.coveredUnits / b.totalUnits : 1;
    if (covA !== covB) {
      return covA - covB;
    }
    return a.classMins - b.classMins;
  });

  const recommendedSubject = selfStudyRankings[0].subject;
  const activeSubject = preferredSubject ?? recommendedSubject;

  const activeStat =
    selfStudyRankings.find((s) => s.subject === activeSubject) ?? selfStudyRankings[0];
  const mostStudied = selfStudyRankings[selfStudyRankings.length - 1];
  const subjMeta = SUBJECT_META[activeSubject];

  let reason = '';
  if (activeSubject === recommendedSubject) {
    if (activeStat.selfStudyMins === 0 && mostStudied.selfStudyMins > 0) {
      reason = `${subjMeta.name} has 0m self-study planned this week vs ${SUBJECT_META[mostStudied.subject].name} (${formatDuration(mostStudied.selfStudyMins)}).`;
    } else if (activeStat.selfStudyMins < mostStudied.selfStudyMins) {
      reason = `${subjMeta.name} has the least weekly self-study (${formatDuration(activeStat.selfStudyMins)} vs ${SUBJECT_META[mostStudied.subject].name}: ${formatDuration(mostStudied.selfStudyMins)}).`;
    } else if (activeStat.selfStudyMins === 0) {
      reason = `No self-study blocks scheduled this week yet — ${subjMeta.name} stands out with ${activeStat.activeTasksCount + activeStat.pendingMissedCount + activeStat.unreviewedPapersCount} pending items / ${activeStat.totalUnits - activeStat.coveredUnits} uncovered units.`;
    } else {
      reason = `${subjMeta.name} matches your lightest self-study balance (${formatDuration(activeStat.selfStudyMins)} this week).`;
    }
  } else {
    reason = `${subjMeta.name} currently has ${formatDuration(activeStat.selfStudyMins)} self-study planned this week.`;
  }

  const suggestedTasks: SuggestedWeeklyTaskPlan[] = [];

  // 1. Existing active Planner tasks for the subject (needs-slot & due-soonest first)
  const subjActiveTasks = tasks
    .filter((t) => t.status === 'active' && t.subject === activeSubject)
    .sort((a, b) => {
      const aHasSlot = slots.some((s) => s.linkedTaskId === a.id);
      const bHasSlot = slots.some((s) => s.linkedTaskId === b.id);
      if (aHasSlot !== bHasSlot) return aHasSlot ? 1 : -1;
      if (a.deadlineISO && b.deadlineISO && a.deadlineISO !== b.deadlineISO) {
        return a.deadlineISO.localeCompare(b.deadlineISO);
      }
      if (a.deadlineISO && !b.deadlineISO) return -1;
      if (!a.deadlineISO && b.deadlineISO) return 1;
      const impDiff =
        IMPORTANCE_WEIGHT[a.importance ?? 'medium'] - IMPORTANCE_WEIGHT[b.importance ?? 'medium'];
      if (impDiff !== 0) return impDiff;
      return a.order - b.order;
    });

  for (const t of subjActiveTasks.slice(0, 3)) {
    const hasSlot = slots.some((s) => s.linkedTaskId === t.id);
    suggestedTasks.push({
      id: `wsug-task-${t.id}`,
      source: 'existing-task',
      subject: activeSubject,
      title: t.title,
      subtitle: hasSlot
        ? 'Active Planner task · Book an extra reinforcement session'
        : 'Active Planner task · Needs a Timetable self-study slot',
      durationMins: t.defaultSessionMins || 60,
      importance: t.importance ?? 'high',
      deadlineISO: t.deadlineISO,
      unitId: t.unitId,
      existingTaskId: t.id,
    });
  }

  // 2. Pending missed lesson/homework for the subject
  const subjMissed = missedItems
    .filter((m) => m.status === 'active' && !m.rescheduleLocked && m.subject === activeSubject)
    .sort((a, b) => {
      const impDiff = IMPORTANCE_WEIGHT[a.importance] - IMPORTANCE_WEIGHT[b.importance];
      if (impDiff !== 0) return impDiff;
      return (a.deadlineISO ?? '9999').localeCompare(b.deadlineISO ?? '9999');
    });

  for (const m of subjMissed.slice(0, 2)) {
    suggestedTasks.push({
      id: `wsug-missed-${m.id}`,
      source: 'missed-item',
      subject: activeSubject,
      title: `${m.category === 'recording' ? 'Catch Up Rec' : 'Finish HW'}: ${m.title}`,
      subtitle: 'Pending item from your Missed queue',
      durationMins: Math.max(15, m.estimatedMins || 60),
      importance: m.importance,
      deadlineISO: m.deadlineISO,
      unitId: m.unitId,
      linkedMissedId: m.id,
    });
  }

  // 3. Unreviewed past papers for the subject
  const subjPapers = papers.filter(
    (p) => p.reviewStatus === 'needs-review' && p.subject === activeSubject,
  );
  for (const p of subjPapers.slice(0, 2)) {
    suggestedTasks.push({
      id: `wsug-paper-${p.id}`,
      source: 'paper-review',
      subject: activeSubject,
      title: `Review Paper: ${p.paperName}`,
      subtitle: `Scored ${p.combinedPercent}% · Needs mistake review`,
      durationMins: 60,
      importance: p.combinedPercent < 65 ? 'urgent' : 'high',
      unitId: p.weakUnitIds?.[0],
      linkedPaperId: p.id,
      checklistTexts: [
        `Re-solve missed MCQ & Part II questions (${p.paperName})`,
        'Write key concept notes for weak syllabus points',
      ],
    });
  }

  // 4. Next uncovered syllabus units
  const uncoveredUnits = SYLLABUS_UNITS[activeSubject].filter((u) => !unitCoveredMap[u.id]);
  for (const u of uncoveredUnits.slice(0, 2)) {
    suggestedTasks.push({
      id: `wsug-unit-${u.id}`,
      source: 'syllabus-unit',
      subject: activeSubject,
      title: `Cover ${u.code}: ${u.title}`,
      subtitle: `Next uncovered ${subjMeta.name} syllabus unit (${activeStat.coveredUnits}/${activeStat.totalUnits} done)`,
      durationMins: 60,
      importance: 'high',
      unitId: u.id,
      checklistTexts: [
        `Summarize theory & core mechanisms for ${u.code}`,
        `Complete 20 timed MCQ & structured questions`,
      ],
    });
  }

  // 5. Fallback general timed drill
  suggestedTasks.push({
    id: `wsug-drill-${activeSubject}`,
    source: 'general-drill',
    subject: activeSubject,
    title: `${subjMeta.name} Timed Past Paper & Recall Drill`,
    subtitle: 'Focused weekly self-study boost for A/L exam readiness',
    durationMins: 60,
    importance: 'medium',
    checklistTexts: [
      `Timed 30-min ${subjMeta.name} MCQ / structured set`,
      'Check marking scheme & log weak topics',
    ],
  });

  return {
    recommendedSubject,
    activeSubject,
    reason,
    selfStudyRankings,
    suggestedTasks,
    primaryTask: suggestedTasks[0],
  };
}

export interface DayHeatmapCell {
  dateISO: string;
  day: DayOfWeek;
  busyHours: number;
  maxFreeGapMins: number;
  tone: 'green' | 'amber' | 'red';
}

export function getWeekConflictHeatmap(options: {
  slots: TimetableSlot[];
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  scanWeekOffset?: number;
  now?: Date;
}): DayHeatmapCell[] {
  const { slots, fridayAnchor, fridayOverrides, scanWeekOffset = 0, now = new Date() } = options;
  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : 'bio-week';
  const todayISO = getTodayISO(now);
  const baseISO =
    scanWeekOffset > 0 ? addWeeksISO(getMondayISOForDate(todayISO), scanWeekOffset) : todayISO;

  const cells: DayHeatmapCell[] = [];
  for (let offset = 0; offset < 7; offset++) {
    const dateISO = addDaysISO(baseISO, offset);
    const day = getDayOfWeek(parseISODateLocal(dateISO));
    const active = getActiveSlotsForExactDate(slots, dateISO, resolver);
    const prev = getActiveSlotsForExactDate(slots, addDaysISO(dateISO, -1), resolver);
    const busy = getDayBusyIntervals(active, day, [], prev);
    const busyMins = busy.reduce((acc, b) => acc + Math.max(0, b.endMin - b.startMin), 0);

    let cursor = 6 * 60;
    let maxFreeGapMins = 0;
    for (const b of busy) {
      if (b.startMin > cursor) {
        maxFreeGapMins = Math.max(maxFreeGapMins, b.startMin - cursor);
      }
      cursor = Math.max(cursor, b.endMin);
    }
    if (23 * 60 + 30 > cursor) {
      maxFreeGapMins = Math.max(maxFreeGapMins, 23 * 60 + 30 - cursor);
    }

    const tone: DayHeatmapCell['tone'] =
      busyMins >= 10 * 60 || maxFreeGapMins < 60
        ? 'red'
        : busyMins >= 6 * 60 || maxFreeGapMins < 120
          ? 'amber'
          : 'green';

    cells.push({
      dateISO,
      day,
      busyHours: Number((busyMins / 60).toFixed(1)),
      maxFreeGapMins,
      tone,
    });
  }
  return cells;
}

export interface SchedulePreflightResult {
  hasConflict: boolean;
  conflictDetail?: string;
  loadWarning?: string;
  deadlineSummary?: string;
  prereqWarning?: string;
}

export function evaluateSchedulePreflight(params: {
  slots: TimetableSlot[];
  day: DayOfWeek;
  dateISO?: string;
  startTime: string;
  endTime: string;
  excludeSlotId?: string;
  deadlineISO?: string;
  deepSessionsThisWeekCount?: number;
  unfinishedPrereqTitles?: string[];
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  excludedTimeWindows?: TimeExclusionWindow[];
}): SchedulePreflightResult {
  const {
    slots,
    day,
    dateISO,
    startTime,
    endTime,
    excludeSlotId,
    deadlineISO,
    unfinishedPrereqTitles = [],
    fridayAnchor,
    fridayOverrides,
    excludedTimeWindows = [],
  } = params;

  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : 'bio-week';

  const targetDate = dateISO ?? getTodayISO();
  const activeDaySlots = (
    dateISO
      ? getActiveSlotsForExactDate(slots, dateISO, resolver)
      : slots.filter((s) => !s.isUnscheduled && s.day === day)
  ).filter((s) => s.id !== excludeSlotId);

  const busy = getDayBusyIntervals(
    activeDaySlots,
    day,
    expandTimeExclusionsToBusyIntervals(excludedTimeWindows),
  );
  const startMin = toMinutes(startTime);
  const endMin = Math.min(1440, toExtendedEndMinutes(startTime, endTime));
  const hit = busy.find((b) => startMin < b.endMin && endMin > b.startMin);
  const hitSlot = hit?.slotId && !hit.slotId.startsWith('excl:') ? slots.find((s) => s.id === hit.slotId) : undefined;

  const conflictDetail = hit
    ? hitSlot
      ? `Overlaps ${hitSlot.title} (${formatTime12h(hitSlot.startTime)}–${formatTime12h(hitSlot.endTime)})`
      : hit.kind === 'excluded'
        ? `Overlaps excluded time (${formatTime12h(minutesToHHMM(hit.startMin))}–${formatTime12h(minutesToHHMM(hit.endMin))})`
        : `Overlaps booked buffer (${formatTime12h(minutesToHHMM(hit.startMin))}–${formatTime12h(minutesToHHMM(hit.endMin))})`
    : undefined;

  const selfStudyCountThisWeek = slots.filter(
    (s) => !s.isUnscheduled && s.category === 'self-study' && !s.isCompleted,
  ).length;
  const loadWarning =
    selfStudyCountThisWeek >= 4
      ? `${selfStudyCountThisWeek + 1}th active study session this week`
      : undefined;

  let deadlineSummary: string | undefined;
  if (deadlineISO) {
    const diff = diffDaysISO(targetDate, deadlineISO);
    if (diff > 0) deadlineSummary = `${diff}d before deadline`;
    else if (diff === 0) deadlineSummary = 'On deadline day';
    else deadlineSummary = `${Math.abs(diff)}d after deadline`;
  }

  const prereqWarning =
    unfinishedPrereqTitles.length > 0
      ? `Prereq "${unfinishedPrereqTitles[0]}" not done yet`
      : undefined;

  return {
    hasConflict: Boolean(conflictDetail),
    conflictDetail,
    loadWarning,
    deadlineSummary,
    prereqWarning,
  };
}
