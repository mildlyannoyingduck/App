import { isSchoolSlot } from '../data/previewData';
import {
  DayCompletionLog,
  FridayAnchor,
  FridayWeekOverrides,
  PaperEntry,
  SubjectId,
  TimetableSlot,
} from '../types';
import {
  addDaysISO,
  formatFullDateLabel,
  formatShortDateISO,
  formatWeekRange,
  getDayOfWeek,
  getMondayISOForDate,
  getWeekDaysFromMondayISO,
  parseISODateLocal,
} from './dateUtils';
import { FridayWeekResolver, isSlotActiveOnDate } from './schedulerEngine';
import {
  evaluateDailyStudyGrade,
  evaluateWeeklyStudyGrade,
  GradeTierSpec,
} from './studyGrades';
import {
  allocateSlotChronologicalMinutes,
  getSlotMidnightSplitMinutes,
} from './timeUtils';

export type LeaderboardFilter = 'total' | 'class' | 'self-study';

export interface DaySessionBreakdownItem {
  id: string;
  title: string;
  subject: SubjectId;
  category: 'class' | 'self-study' | 'paper';
  minutes: number;
  isPartial: boolean;
}

export interface DayRecordEntry {
  dateISO: string;
  shortDate: string;
  fullDate: string;
  dayShort: string;
  isToday: boolean;
  /** Pure studied minutes (selfMins + classMins). Strictly excludes school hours. */
  totalMins: number;
  classMins: number;
  selfMins: number;
  paperMins: number;
  plannedPureMins: number;
  completionPct: number;
  doneSessionsCount: number;
  grade: GradeTierSpec;
  sessions: DaySessionBreakdownItem[];
}

export interface WeekDayBarEntry {
  day: string;
  dateISO: string;
  shortDate: string;
  isToday: boolean;
  totalMins: number;
  classMins: number;
  selfMins: number;
}

export interface WeekRecordEntry {
  weekStartISO: string;
  rangeLabel: string;
  isCurrentWeek: boolean;
  /** Pure studied minutes across Mon-Sun (selfMins + classMins). Strictly excludes school hours. */
  totalMins: number;
  classMins: number;
  selfMins: number;
  activeDaysCount: number;
  avgActiveDayMins: number;
  completionPct: number;
  grade: GradeTierSpec;
  days: WeekDayBarEntry[];
}

export interface RankedEntry<T> {
  rank: number;
  item: T;
  metricMins: number;
}

export interface StudyRecordsSummary {
  allDays: DayRecordEntry[];
  allWeeks: WeekRecordEntry[];
  todayEntry: DayRecordEntry;
  currentWeekEntry: WeekRecordEntry;
}

export function getMetricMinutesForDay(day: DayRecordEntry, filter: LeaderboardFilter): number {
  if (filter === 'class') return day.classMins;
  if (filter === 'self-study') return day.selfMins;
  return day.totalMins;
}

export function getMetricMinutesForWeek(week: WeekRecordEntry, filter: LeaderboardFilter): number {
  if (filter === 'class') return week.classMins;
  if (filter === 'self-study') return week.selfMins;
  return week.totalMins;
}

export function getMetricMinutesForBar(bar: WeekDayBarEntry, filter: LeaderboardFilter): number {
  if (filter === 'class') return bar.classMins;
  if (filter === 'self-study') return bar.selfMins;
  return bar.totalMins;
}

export function computeSingleDayRecord(
  dateISO: string,
  todayISO: string,
  slots: TimetableSlot[],
  dailyLogs: Record<string, DayCompletionLog>,
  papers: PaperEntry[],
  resolver: FridayWeekResolver,
): DayRecordEntry {
  const dt = parseISODateLocal(dateISO);
  const dow = getDayOfWeek(dt);
  const daySlots = slots.filter((s) =>
    s.isUnscheduled
      ? false
      : s.specificDateISO
        ? s.specificDateISO === dateISO
        : s.day === dow && isSlotActiveOnDate(s, resolver, dateISO),
  );

  const log = dailyLogs[dateISO];
  const doneIds = log?.completedSlotIds ?? [];
  const incIds = log?.incompleteSlotIds ?? [];
  const loggedMap = log?.loggedMinutesBySlot ?? {};

  let liveSelfMins = 0;
  let liveClassMins = 0;
  let plannedPureMins = 0;
  let doneSessionsCount = 0;
  const completedPaperSubjects = new Set<SubjectId>();
  const sessions: DaySessionBreakdownItem[] = [];

  for (const s of daySlots) {
    const school = isSchoolSlot(s);
    if (school) continue; // Strictly exclude school hours

    const { day1Mins, spansMidnight } = getSlotMidnightSplitMinutes(s);
    plannedPureMins += day1Mins;

    let credited = 0;
    let isPartial = false;
    if (doneIds.includes(s.id)) {
      credited = day1Mins;
      doneSessionsCount += 1;
      if (s.classPresetId?.includes('paper') || s.title.toLowerCase().includes('paper')) {
        completedPaperSubjects.add(s.subject);
      }
    } else if (incIds.includes(s.id) && loggedMap[s.id]) {
      credited = allocateSlotChronologicalMinutes(s, loggedMap[s.id]).day1Credited;
      isPartial = credited > 0;
    }

    if (credited > 0) {
      if (s.category === 'class') {
        liveClassMins += credited;
      } else {
        liveSelfMins += credited;
      }
      sessions.push({
        id: s.id,
        title: spansMidnight ? `${s.title} (Day 1 slice)` : s.title,
        subject: s.subject,
        category: s.category === 'class' ? 'class' : 'self-study',
        minutes: credited,
        isPartial,
      });
    }
  }

  // Overnight carryover tail from yesterday's sessions crossing 12:00 AM into dateISO
  const prevDateISO = addDaysISO(dateISO, -1);
  const prevDow = getDayOfWeek(parseISODateLocal(prevDateISO));
  const prevLog = dailyLogs[prevDateISO];
  const prevDoneIds = prevLog?.completedSlotIds ?? [];
  const prevIncIds = prevLog?.incompleteSlotIds ?? [];
  const prevLoggedMap = prevLog?.loggedMinutesBySlot ?? {};
  const carryoverSlots = slots.filter((s) => {
    if (s.isUnscheduled) return false;
    const matchesPrev = s.specificDateISO
      ? s.specificDateISO === prevDateISO
      : s.day === prevDow && isSlotActiveOnDate(s, resolver, prevDateISO);
    return matchesPrev && getSlotMidnightSplitMinutes(s).spansMidnight;
  });

  for (const s of carryoverSlots) {
    const school = isSchoolSlot(s);
    if (school) continue;

    const { day2Mins } = getSlotMidnightSplitMinutes(s);
    plannedPureMins += day2Mins;

    let credited = 0;
    let isPartial = false;
    if (prevDoneIds.includes(s.id)) {
      credited = day2Mins;
      doneSessionsCount += 1;
    } else if (prevIncIds.includes(s.id) && prevLoggedMap[s.id]) {
      credited = allocateSlotChronologicalMinutes(s, prevLoggedMap[s.id]).day2Credited;
      isPartial = credited > 0;
    }

    if (credited > 0) {
      if (s.category === 'class') {
        liveClassMins += credited;
      } else {
        liveSelfMins += credited;
      }
      sessions.push({
        id: `${s.id}__carryover`,
        title: `${s.title} (From ${prevDow})`,
        subject: s.subject,
        category: s.category === 'class' ? 'class' : 'self-study',
        minutes: credited,
        isPartial,
      });
    }
  }

  let paperMins = 0;
  for (const p of papers) {
    if (p.date !== dateISO) continue;
    if (completedPaperSubjects.has(p.subject)) continue;
    const est = p.format === 'both' ? 90 : 45;
    paperMins += est;
    liveSelfMins += est;
    sessions.push({
      id: `paper-${p.id}`,
      title: p.paperName || `${p.subject.toUpperCase()} Past Paper`,
      subject: p.subject,
      category: 'paper',
      minutes: est,
      isPartial: false,
    });
  }

  // Respect locked snapshots only when historical logged slots were later removed (prevents stale pre-split snapshots double-counting overnight tails)
  const snapSelf = typeof log?.selfMinutes === 'number' ? Math.max(0, log.selfMinutes) : 0;
  const snapClass = typeof log?.classMinutes === 'number' ? Math.max(0, log.classMinutes) : 0;
  const daySlotIdSet = new Set(daySlots.map((s) => s.id));
  const hasOrphanedLoggedSlot =
    doneIds.some((id) => !daySlotIdSet.has(id)) ||
    incIds.some((id) => !daySlotIdSet.has(id));
  const useSnapshotFallback =
    hasOrphanedLoggedSlot ||
    (liveSelfMins - paperMins <= 0 &&
      liveClassMins === 0 &&
      doneIds.length === 0 &&
      incIds.length === 0 &&
      (snapSelf > 0 || snapClass > 0));

  // Compute paper-adjusted selfMins vs live slot-only selfMins when comparing with snapshot
  const liveSlotOnlySelf = Math.max(0, liveSelfMins - paperMins);
  const resolvedSelfMins =
    (useSnapshotFallback ? Math.max(liveSlotOnlySelf, snapSelf) : liveSlotOnlySelf) + paperMins;
  const resolvedClassMins = useSnapshotFallback
    ? Math.max(liveClassMins, snapClass)
    : liveClassMins;

  // Legacy fallback: if a historical log has completedMinutes > 0, no category snapshot yet, and 0 active slots matched
  const legacyUnattributed =
    log &&
    typeof log.selfMinutes !== 'number' &&
    typeof log.classMinutes !== 'number' &&
    liveSlotOnlySelf === 0 &&
    liveClassMins === 0 &&
    log.completedMinutes > 0 &&
    daySlots.filter((s) => !isSchoolSlot(s)).length === 0 &&
    carryoverSlots.filter((s) => !isSchoolSlot(s)).length === 0
      ? Math.max(0, log.completedMinutes)
      : 0;

  const totalMins = resolvedSelfMins + resolvedClassMins + legacyUnattributed;
  const effectivePlanned = Math.max(plannedPureMins, totalMins > 0 && plannedPureMins === 0 ? log?.plannedMinutes ?? 0 : 0);
  const completionPct =
    effectivePlanned > 0
      ? Math.min(100, Math.round(((totalMins - paperMins) / effectivePlanned) * 100))
      : totalMins > 0
        ? 100
        : 0;

  sessions.sort((a, b) => b.minutes - a.minutes);

  return {
    dateISO,
    shortDate: formatShortDateISO(dateISO),
    fullDate: formatFullDateLabel(dt),
    dayShort: dow,
    isToday: dateISO === todayISO,
    totalMins,
    classMins: resolvedClassMins,
    selfMins: resolvedSelfMins,
    paperMins,
    plannedPureMins: effectivePlanned,
    completionPct,
    doneSessionsCount,
    grade: evaluateDailyStudyGrade(resolvedSelfMins, resolvedClassMins),
    sessions,
  };
}

export function computeStudyRecords(
  todayISO: string,
  slots: TimetableSlot[],
  dailyLogs: Record<string, DayCompletionLog>,
  papers: PaperEntry[],
  fridayAnchor?: FridayAnchor,
  fridayOverrides?: FridayWeekOverrides,
): StudyRecordsSummary {
  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : 'bio-week';

  const overnightSlotIds = new Set(
    slots
      .filter((s) => !s.isUnscheduled && getSlotMidnightSplitMinutes(s).spansMidnight)
      .map((s) => s.id),
  );
  const dateSet = new Set<string>([todayISO]);
  for (const key of Object.keys(dailyLogs)) {
    if (!key) continue;
    dateSet.add(key);
    const l = dailyLogs[key];
    const hasOvernight =
      (l?.completedSlotIds ?? []).some((id) => overnightSlotIds.has(id)) ||
      (l?.incompleteSlotIds ?? []).some((id) => overnightSlotIds.has(id));
    if (hasOvernight) {
      dateSet.add(addDaysISO(key, 1));
    }
  }
  for (const p of papers) {
    if (p.date) dateSet.add(p.date);
  }

  const dayMap = new Map<string, DayRecordEntry>();
  for (const dateISO of dateSet) {
    dayMap.set(
      dateISO,
      computeSingleDayRecord(dateISO, todayISO, slots, dailyLogs, papers, resolver),
    );
  }

  const todayEntry =
    dayMap.get(todayISO) ??
    computeSingleDayRecord(todayISO, todayISO, slots, dailyLogs, papers, resolver);

  // Collect unique Mondays (including current week)
  const currentMondayISO = getMondayISOForDate(todayISO);
  const weekMondaySet = new Set<string>([currentMondayISO]);
  for (const dateISO of dateSet) {
    weekMondaySet.add(getMondayISOForDate(dateISO));
  }

  const todayDateObj = parseISODateLocal(todayISO);
  const allWeeks: WeekRecordEntry[] = [];

  for (const weekStartISO of weekMondaySet) {
    const weekDays = getWeekDaysFromMondayISO(weekStartISO, todayDateObj);
    let totalMins = 0;
    let classMins = 0;
    let selfMins = 0;
    let plannedPureMins = 0;
    let activeDaysCount = 0;
    let marathonDaysCount = 0;

    const bars: WeekDayBarEntry[] = weekDays.map((wd) => {
      const entry =
        dayMap.get(wd.dateISO) ??
        computeSingleDayRecord(wd.dateISO, todayISO, slots, dailyLogs, papers, resolver);
      if (!dayMap.has(wd.dateISO) && entry.totalMins > 0) {
        dayMap.set(wd.dateISO, entry);
      }

      totalMins += entry.totalMins;
      classMins += entry.classMins;
      selfMins += entry.selfMins;
      plannedPureMins += entry.plannedPureMins;
      if (entry.totalMins > 0) activeDaysCount += 1;
      if (entry.classMins >= 480) marathonDaysCount += 1;

      return {
        day: wd.day,
        dateISO: wd.dateISO,
        shortDate: wd.shortDate,
        isToday: wd.dateISO === todayISO,
        totalMins: entry.totalMins,
        classMins: entry.classMins,
        selfMins: entry.selfMins,
      };
    });

    const isCurrentWeek = weekStartISO === currentMondayISO;
    const avgActiveDayMins = activeDaysCount > 0 ? Math.round(totalMins / activeDaysCount) : 0;
    const completionPct =
      plannedPureMins > 0
        ? Math.min(100, Math.round((totalMins / plannedPureMins) * 100))
        : totalMins > 0
          ? 100
          : 0;

    allWeeks.push({
      weekStartISO,
      rangeLabel: formatWeekRange(weekStartISO),
      isCurrentWeek,
      totalMins,
      classMins,
      selfMins,
      activeDaysCount,
      avgActiveDayMins,
      completionPct,
      grade: evaluateWeeklyStudyGrade(selfMins, marathonDaysCount),
      days: bars,
    });
  }

  const currentWeekEntry =
    allWeeks.find((w) => w.isCurrentWeek) ??
    allWeeks[0];

  const allDays = Array.from(dayMap.values());

  return {
    allDays,
    allWeeks,
    todayEntry,
    currentWeekEntry,
  };
}

export function rankDayRecords(
  days: DayRecordEntry[],
  filter: LeaderboardFilter,
): RankedEntry<DayRecordEntry>[] {
  const qualifying = days
    .map((item) => ({ item, metricMins: getMetricMinutesForDay(item, filter) }))
    .filter((entry) => entry.metricMins > 0)
    .sort((a, b) => {
      if (b.metricMins !== a.metricMins) return b.metricMins - a.metricMins;
      if (b.item.completionPct !== a.item.completionPct) {
        return b.item.completionPct - a.item.completionPct;
      }
      return b.item.dateISO.localeCompare(a.item.dateISO);
    });

  return qualifying.map((entry, idx) => ({
    rank: idx + 1,
    item: entry.item,
    metricMins: entry.metricMins,
  }));
}

export function rankWeekRecords(
  weeks: WeekRecordEntry[],
  filter: LeaderboardFilter,
): RankedEntry<WeekRecordEntry>[] {
  const qualifying = weeks
    .map((item) => ({ item, metricMins: getMetricMinutesForWeek(item, filter) }))
    .filter((entry) => entry.metricMins > 0)
    .sort((a, b) => {
      if (b.metricMins !== a.metricMins) return b.metricMins - a.metricMins;
      if (b.item.completionPct !== a.item.completionPct) {
        return b.item.completionPct - a.item.completionPct;
      }
      return b.item.weekStartISO.localeCompare(a.item.weekStartISO);
    });

  return qualifying.map((entry, idx) => ({
    rank: idx + 1,
    item: entry.item,
    metricMins: entry.metricMins,
  }));
}
