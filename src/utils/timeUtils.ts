export function toMinutes(hhmm: string): number {
  if (typeof hhmm !== 'string' || !hhmm.includes(':')) return 0;
  const [hRaw, mRaw] = hhmm.split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function crossesMidnight(start: string, end: string): boolean {
  const s = toMinutes(start);
  const e = toMinutes(end);
  return s > 0 && e < s && end !== '00:00';
}

export function toExtendedEndMinutes(start: string, end: string): number {
  const s = toMinutes(start);
  let e = toMinutes(end);
  if (s > 0 && (end === '00:00' || e < s)) {
    e += 1440;
  }
  return Math.max(s, e);
}

export function getDurationMinutes(start: string, end: string): number {
  const s = toMinutes(start);
  const e = toExtendedEndMinutes(start, end);
  return Math.max(0, e - s);
}

export interface SessionIntervalWindow {
  startTime: string;
  endTime: string;
  startMin: number;
  endMin: number;
  durationMins: number;
}

export function getSessionIntervalWindow(slot: {
  startTime: string;
  endTime: string;
  intervalStartTime?: string;
  intervalEndTime?: string;
}): SessionIntervalWindow | null {
  if (!slot || !slot.intervalStartTime || !slot.intervalEndTime) return null;
  const s = toMinutes(slot.startTime);
  const e = toExtendedEndMinutes(slot.startTime, slot.endTime);
  if (e <= s) return null;

  let is = toMinutes(slot.intervalStartTime);
  let ie = toMinutes(slot.intervalEndTime);
  if (e > 1440) {
    if (is < s) is += 1440;
    if (ie < s || ie < is) ie += 1440;
  } else if (slot.intervalEndTime === '00:00' && is > 0) {
    ie = 1440;
  }
  if (is < s || ie > e || ie <= is) return null;

  const durationMins = ie - is;
  if (durationMins >= e - s) return null;

  return {
    startTime: slot.intervalStartTime,
    endTime: slot.intervalEndTime,
    startMin: is,
    endMin: ie,
    durationMins,
  };
}

export function getSessionIntervalMinutes(slot: {
  startTime: string;
  endTime: string;
  intervalStartTime?: string;
  intervalEndTime?: string;
}): number {
  return getSessionIntervalWindow(slot)?.durationMins ?? 0;
}

export function getEffectiveDurationMinutes(slot: {
  startTime: string;
  endTime: string;
  intervalStartTime?: string;
  intervalEndTime?: string;
  isUnscheduled?: boolean;
  plannedDurationMins?: number;
}): number {
  if (!slot) return 0;
  if (
    slot.isUnscheduled &&
    typeof slot.plannedDurationMins === 'number' &&
    Number.isFinite(slot.plannedDurationMins) &&
    slot.plannedDurationMins > 0
  ) {
    return slot.plannedDurationMins;
  }
  const span = getDurationMinutes(slot.startTime, slot.endTime);
  const intervalMins = getSessionIntervalMinutes(slot);
  return Math.max(0, span - intervalMins);
}

export interface SlotMidnightSplit {
  day1Mins: number;
  day2Mins: number;
  spansMidnight: boolean;
}

export function getSlotMidnightSplitMinutes(slot: {
  startTime: string;
  endTime: string;
  intervalStartTime?: string;
  intervalEndTime?: string;
  isUnscheduled?: boolean;
  plannedDurationMins?: number;
}): SlotMidnightSplit {
  if (!slot) {
    return { day1Mins: 0, day2Mins: 0, spansMidnight: false };
  }
  if (
    slot.isUnscheduled &&
    typeof slot.plannedDurationMins === 'number' &&
    Number.isFinite(slot.plannedDurationMins) &&
    slot.plannedDurationMins > 0
  ) {
    return { day1Mins: slot.plannedDurationMins, day2Mins: 0, spansMidnight: false };
  }

  const s = toMinutes(slot.startTime);
  const e = toExtendedEndMinutes(slot.startTime, slot.endTime);
  if (e <= 1440) {
    return {
      day1Mins: getEffectiveDurationMinutes(slot),
      day2Mins: 0,
      spansMidnight: false,
    };
  }

  const iv = getSessionIntervalWindow(slot);
  const ivStart = iv?.startMin ?? 0;
  const ivEnd = iv?.endMin ?? 0;

  const rawDay1 = Math.max(0, 1440 - s);
  const ivOverlapDay1 = iv
    ? Math.max(0, Math.min(ivEnd, 1440) - Math.max(ivStart, s))
    : 0;
  const day1Mins = Math.max(0, rawDay1 - ivOverlapDay1);

  const rawDay2 = Math.max(0, e - 1440);
  const ivOverlapDay2 = iv
    ? Math.max(0, Math.min(ivEnd, e) - Math.max(ivStart, 1440))
    : 0;
  const day2Mins = Math.max(0, rawDay2 - ivOverlapDay2);

  return {
    day1Mins,
    day2Mins,
    spansMidnight: day2Mins > 0,
  };
}

export function allocateSlotChronologicalMinutes(
  slot: {
    startTime: string;
    endTime: string;
    intervalStartTime?: string;
    intervalEndTime?: string;
    isUnscheduled?: boolean;
    plannedDurationMins?: number;
  },
  totalCreditedMins: number,
): { day1Credited: number; day2Credited: number } {
  const safeTotal = Math.max(0, Math.round(totalCreditedMins));
  const { day1Mins, day2Mins, spansMidnight } = getSlotMidnightSplitMinutes(slot);
  if (!spansMidnight) {
    return { day1Credited: safeTotal, day2Credited: 0 };
  }
  const day1Credited = Math.min(day1Mins, safeTotal);
  const day2Credited = Math.min(day2Mins, Math.max(0, safeTotal - day1Mins));
  return { day1Credited, day2Credited };
}

function minsToHHMM(mins: number): string {
  const wrapped = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeDefaultIntervalWindow(
  startTime: string,
  endTime: string,
): { intervalStartTime: string; intervalEndTime: string } {
  const s = toMinutes(startTime);
  const e = toExtendedEndMinutes(startTime, endTime);
  const span = Math.max(0, e - s);
  const breakDur = span >= 120 ? 30 : span >= 45 ? 15 : Math.max(5, Math.floor(span / 3));
  const rawStart = s + Math.floor((span - breakDur) / 2);
  const snappedStart =
    span >= 60 ? Math.max(s + 15, Math.min(e - breakDur - 15, Math.round(rawStart / 15) * 15)) : rawStart;
  const clampedStart = Math.max(s, Math.min(e - breakDur, snappedStart));
  return {
    intervalStartTime: minsToHHMM(clampedStart),
    intervalEndTime: minsToHHMM(clampedStart + breakDur),
  };
}

export function formatDuration(minutes: number): string {
  const safe = Number.isFinite(minutes) ? Math.max(0, Math.round(minutes)) : 0;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatTime12h(hhmm: string): string {
  if (typeof hhmm !== 'string' || !hhmm.includes(':')) return '12:00 AM';
  const [hStr, mStr] = hhmm.split(':');
  const hRaw = Number(hStr);
  const mRaw = Number(mStr);
  if (!Number.isFinite(hRaw) || !Number.isFinite(mRaw)) return '12:00 AM';
  const h24 = ((Math.floor(hRaw) % 24) + 24) % 24;
  const m = Math.max(0, Math.min(59, Math.floor(mRaw)));
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m).padStart(2, '0')} ${period}`;
}

export interface CountdownBreakdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  weeks: number;
  weekends: number;
  totalHours: number;
  prepProgressPercent: number;
}

// Target: August 3, 2027 08:30 AM Sri Lanka Standard Time (+05:30)
const EXAM_START_MS = new Date('2027-08-03T08:30:00+05:30').getTime();
// Reference start of final year prep window (Jan 1, 2026) for visual progress bar
const PREP_ORIGIN_MS = new Date('2026-01-01T00:00:00+05:30').getTime();

export function getExamCountdown(nowMs: number = Date.now()): CountdownBreakdown {
  const diff = Math.max(0, EXAM_START_MS - nowMs);
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const weeks = Math.floor(days / 7);
  const weekends = Math.floor(days / 7);
  const totalHours = Math.floor(diff / 3600000);

  const totalSpan = EXAM_START_MS - PREP_ORIGIN_MS;
  const elapsed = Math.max(0, Math.min(totalSpan, nowMs - PREP_ORIGIN_MS));
  const prepProgressPercent = Math.round((elapsed / totalSpan) * 100);

  return {
    days,
    hours,
    minutes,
    seconds,
    weeks,
    weekends,
    totalHours,
    prepProgressPercent,
  };
}
