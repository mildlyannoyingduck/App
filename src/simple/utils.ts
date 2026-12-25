import { syncNativeBlockerAndAlarms } from '../native/thisWeekBridge';
import type { TimetableSlot } from '../types';
import {
  computeDefaultIntervalWindow,
  getEffectiveDurationMinutes,
  getSessionIntervalMinutes,
  getSessionIntervalWindow,
} from '../utils/timeUtils';
import type { SessionIntervalWindow } from '../utils/timeUtils';
import {
  SIMPLE_DAYS,
  SIMPLE_SUBJECT_META,
  SIMPLE_SUBJECT_ORDER,
  SimpleDayLog,
  SimpleDayOfWeek,
  SimpleLockInfo,
  SimpleSlot,
  SimpleSubjectId,
} from './types';

export type { SessionIntervalWindow as SimpleIntervalWindow };
export {
  computeDefaultIntervalWindow,
  getEffectiveDurationMinutes,
  getSessionIntervalMinutes as getSimpleIntervalMinutes,
  getSessionIntervalWindow as getSimpleIntervalWindow,
};

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(now: Date = new Date()): string {
  return toISODate(now);
}

export function parseISODate(iso: string): Date {
  const parts = iso.split('-').map((p) => Number(p));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return new Date();
  }
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function addDaysISO(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function getDayOfWeek(date: Date = new Date()): SimpleDayOfWeek {
  // JS: Sun=0..Sat=6 -> Mon=0..Sun=6
  const idx = (date.getDay() + 6) % 7;
  return SIMPLE_DAYS[idx];
}

export function getMondayISO(date: Date = new Date()): string {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - offset);
  return toISODate(copy);
}

export function getWeekDatesForOffset(weekOffset: number, now: Date = new Date()): {
  day: SimpleDayOfWeek;
  dateISO: string;
  dateNum: number;
  isToday: boolean;
}[] {
  const todayISO = getTodayISO(now);
  const mon = parseISODate(getMondayISO(now));
  mon.setDate(mon.getDate() + weekOffset * 7);
  return SIMPLE_DAYS.map((day, idx) => {
    const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + idx);
    const dateISO = toISODate(d);
    return {
      day,
      dateISO,
      dateNum: d.getDate(),
      isToday: dateISO === todayISO,
    };
  });
}

export function formatFullDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

export function formatWeekRangeLabel(startISO: string, endISO: string): string {
  const s = parseISODate(startISO);
  const e = parseISODate(endISO);
  const sText = s.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const eText = e.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `${sText} – ${eText}`;
}

export function toMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function toExtendedEndMinutes(startTime: string, endTime: string): number {
  const s = toMinutes(startTime);
  const e = toMinutes(endTime);
  if (e === 0 && s > 0) return 1440;
  if (e <= s) return e + 1440;
  return e;
}

export function getDurationMinutes(startTime: string, endTime: string): number {
  return Math.max(0, toExtendedEndMinutes(startTime, endTime) - toMinutes(startTime));
}

export function minutesToHHMM(totalMinutes: number): string {
  const norm = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(hhmm: string): string {
  const total = toMinutes(hhmm) % 1440;
  const h24 = Math.floor(total / 60);
  const m = total % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe === 0) return '0h';
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function isSlotOnDate(slot: SimpleSlot, dateISO: string): boolean {
  if (slot.specificDateISO) {
    return slot.specificDateISO === dateISO;
  }
  return slot.day === getDayOfWeek(parseISODate(dateISO));
}

export function getSlotsForDate(slots: SimpleSlot[], dateISO: string): SimpleSlot[] {
  return slots
    .filter((s) => isSlotOnDate(s, dateISO))
    .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
}

export function isSlotDoneOnDate(
  logs: Record<string, SimpleDayLog>,
  dateISO: string,
  slotId: string,
): boolean {
  return Boolean(logs[dateISO]?.completedSlotIds?.includes(slotId));
}

export function computeSimpleLockInfo(
  slots: SimpleSlot[],
  manualLockUntilMs: number,
  now: Date,
): SimpleLockInfo {
  const nowMs = now.getTime();
  const todayISO = getTodayISO(now);
  const yesterdayISO = addDaysISO(todayISO, -1);
  const currentMin = now.getHours() * 60 + now.getMinutes();

  let matchedTail = false;
  let activeBreak: { title: string; untilTimeLabel: string } | undefined;

  const activeSlot = slots.find((slot) => {
    if (!slot.autoBlock) return false;
    const startMin = toMinutes(slot.startTime);
    const endMin = toExtendedEndMinutes(slot.startTime, slot.endTime);

    if (isSlotOnDate(slot, todayISO) && currentMin >= startMin && currentMin < endMin) {
      const iv = getSessionIntervalWindow(slot);
      if (iv && currentMin >= iv.startMin && currentMin < iv.endMin) {
        if (!activeBreak) {
          activeBreak = {
            title: slot.title,
            untilTimeLabel: formatTime12h(iv.endTime),
          };
        }
        return false;
      }
      matchedTail = false;
      return true;
    }

    if (endMin > 1440 && isSlotOnDate(slot, yesterdayISO) && currentMin < endMin - 1440) {
      const iv = getSessionIntervalWindow(slot);
      const virtualMin = currentMin + 1440;
      if (iv && virtualMin >= iv.startMin && virtualMin < iv.endMin) {
        if (!activeBreak) {
          activeBreak = {
            title: slot.title,
            untilTimeLabel: formatTime12h(iv.endTime),
          };
        }
        return false;
      }
      matchedTail = true;
      return true;
    }

    return false;
  });

  let slotEndMs = 0;
  let slotUntilLabel = '';
  if (activeSlot) {
    const iv = getSessionIntervalWindow(activeSlot);
    const virtualNowMin = matchedTail ? currentMin + 1440 : currentMin;
    const nextLockBoundary =
      iv && virtualNowMin < iv.startMin ? iv.startTime : activeSlot.endTime;
    slotUntilLabel = formatTime12h(nextLockBoundary);
    const startMin = toMinutes(activeSlot.startTime);
    let boundaryMin = toExtendedEndMinutes(activeSlot.startTime, nextLockBoundary);
    if (matchedTail) {
      boundaryMin = Math.max(currentMin, boundaryMin - 1440);
    } else if (nextLockBoundary === '00:00' && startMin > 0) {
      boundaryMin = 1440;
    }
    const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    endDate.setMinutes(boundaryMin);
    slotEndMs = endDate.getTime();
  }

  const manualActive = manualLockUntilMs > nowMs;
  if (activeSlot && (!manualActive || slotEndMs >= manualLockUntilMs)) {
    return {
      active: true,
      source: 'auto-slot',
      title: `${activeSlot.title} · ${SIMPLE_SUBJECT_META[activeSlot.subject].label}`,
      untilTimeLabel: slotUntilLabel,
      untilTimestampMs: slotEndMs,
    };
  }

  if (manualActive) {
    const endD = new Date(manualLockUntilMs);
    const hhmm = `${String(endD.getHours()).padStart(2, '0')}:${String(endD.getMinutes()).padStart(2, '0')}`;
    return {
      active: true,
      source: 'manual',
      title: 'Manual focus timer is running',
      untilTimeLabel: formatTime12h(hhmm),
      untilTimestampMs: manualLockUntilMs,
    };
  }

  return {
    active: false,
    source: 'none',
    title: '',
    untilTimeLabel: '',
    untilTimestampMs: 0,
    onBreak: activeBreak,
  };
}

export interface HoursBreakdown {
  totalMins: number;
  classMins: number;
  selfMins: number;
  sessionsDone: number;
  bySubject: Record<SimpleSubjectId, number>;
}

function createEmptyBreakdown(): HoursBreakdown {
  return {
    totalMins: 0,
    classMins: 0,
    selfMins: 0,
    sessionsDone: 0,
    bySubject: {
      chemistry: 0,
      physics: 0,
      'pure-maths': 0,
      'applied-maths': 0,
    },
  };
}

export function computeHoursForDate(
  slots: SimpleSlot[],
  logs: Record<string, SimpleDayLog>,
  dateISO: string,
): HoursBreakdown & { plannedMins: number; plannedCount: number } {
  const bySlotId = new Map(slots.map((s) => [s.id, s]));
  const dateSlots = getSlotsForDate(slots, dateISO);
  const plannedMins = dateSlots.reduce((sum, s) => sum + getEffectiveDurationMinutes(s), 0);

  const out = createEmptyBreakdown();
  const doneIds = logs[dateISO]?.completedSlotIds ?? [];
  const seen = new Set<string>();
  for (const id of doneIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const slot = bySlotId.get(id);
    if (!slot) continue;
    const dur = getEffectiveDurationMinutes(slot);
    out.totalMins += dur;
    if (slot.category === 'class') out.classMins += dur;
    else out.selfMins += dur;
    out.bySubject[slot.subject] = (out.bySubject[slot.subject] ?? 0) + dur;
    out.sessionsDone += 1;
  }

  return { ...out, plannedMins, plannedCount: dateSlots.length };
}

export function computeAllTimeHours(
  slots: SimpleSlot[],
  logs: Record<string, SimpleDayLog>,
): HoursBreakdown {
  const bySlotId = new Map(slots.map((s) => [s.id, s]));
  const out = createEmptyBreakdown();

  for (const log of Object.values(logs)) {
    const seen = new Set<string>();
    for (const id of log.completedSlotIds ?? []) {
      if (seen.has(id)) continue;
      seen.add(id);
      const slot = bySlotId.get(id);
      if (!slot) continue;
      const dur = getEffectiveDurationMinutes(slot);
      out.totalMins += dur;
      if (slot.category === 'class') out.classMins += dur;
      else out.selfMins += dur;
      out.bySubject[slot.subject] = (out.bySubject[slot.subject] ?? 0) + dur;
      out.sessionsDone += 1;
    }
  }

  return out;
}

export function computeWeekSummary(
  slots: SimpleSlot[],
  logs: Record<string, SimpleDayLog>,
  now: Date = new Date(),
) {
  const days = getWeekDatesForOffset(0, now);
  const totals = createEmptyBreakdown();
  let activeDays = 0;

  const dayEntries = days.map((d) => {
    const stats = computeHoursForDate(slots, logs, d.dateISO);
    if (stats.totalMins > 0) activeDays += 1;
    totals.totalMins += stats.totalMins;
    totals.classMins += stats.classMins;
    totals.selfMins += stats.selfMins;
    totals.sessionsDone += stats.sessionsDone;
    for (const subj of SIMPLE_SUBJECT_ORDER) {
      totals.bySubject[subj] += stats.bySubject[subj];
    }
    return {
      ...d,
      totalMins: stats.totalMins,
      plannedMins: stats.plannedMins,
    };
  });

  return {
    rangeLabel: formatWeekRangeLabel(days[0].dateISO, days[6].dateISO),
    activeDays,
    days: dayEntries,
    ...totals,
  };
}

/** Syncs the current simple slots (including break intervals) & manual lock timer using the exact main-app native Android blocker bridge. */
export function syncSimpleNativePhoneLock(
  slots: SimpleSlot[],
  manualLockUntilMs: number,
): void {
  const mapped: TimetableSlot[] = slots.map((s) => {
    const iv = getSessionIntervalWindow(s);
    const nativeSubject: TimetableSlot['subject'] =
      s.subject === 'chemistry' || s.subject === 'physics' ? s.subject : 'other';
    return {
      id: s.id,
      day: s.day,
      startTime: s.startTime,
      endTime: s.endTime,
      ...(iv
        ? {
            intervalStartTime: iv.startTime,
            intervalEndTime: iv.endTime,
          }
        : {}),
      specificDateISO: s.specificDateISO,
      category: s.category,
      subject: nativeSubject,
      title: s.title,
      subtitle: SIMPLE_SUBJECT_META[s.subject].label,
      autoBlock: s.autoBlock,
      mode: 'online',
      travelBeforeMins: 0,
      travelAfterMins: 0,
    };
  });

  void syncNativeBlockerAndAlarms(mapped, manualLockUntilMs);
}

export function triggerHaptic(kind: 'tick' | 'success' = 'tick'): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'success' ? [12, 30, 18] : 8);
    }
  } catch {
    // Ignore unsupported devices
  }
}
