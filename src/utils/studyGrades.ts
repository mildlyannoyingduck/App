import { isSchoolSlot } from '../data/previewData';
import {
  DayCompletionLog,
  FridayAnchor,
  FridayWeekOverrides,
  PaperEntry,
  TimetableSlot,
} from '../types';
import {
  addDaysISO,
  getDayOfWeek,
  getTodayISO,
  getWeekDaysForOffset,
  parseISODateLocal,
} from './dateUtils';
import {
  FridayWeekResolver,
  isSlotActiveOnDate,
} from './schedulerEngine';
import {
  allocateSlotChronologicalMinutes,
  formatDuration,
  getSlotMidnightSplitMinutes,
} from './timeUtils';

export type StudyGradeLetter = 'S' | 'A' | 'B' | 'C' | 'D' | 'E' | 'CM';

export interface GradeTierSpec {
  letter: StudyGradeLetter;
  title: string;
  badgeClass: string;
  ringColorHex: string;
  nextLetter: StudyGradeLetter | null;
  minsToNext: number;
  nextThresholdMins: number | null;
  isMarathonProtected: boolean;
  contextNote: string;
}

export const GRIND_REWARDS = {
  beatYesterdayXp: 75,
  beatYesterdayCry: 15,
  beatWeekXp: 250,
  beatWeekCry: 50,
  dailyGradeAXp: 45,
  dailyGradeACry: 10,
  dailyGradeSXp: 45,
  dailyGradeSCry: 10,
  weeklyGradeAXp: 120,
  weeklyGradeACry: 25,
  weeklyGradeSXp: 130,
  weeklyGradeSCry: 30,
} as const;

const GRADE_STYLE: Record<StudyGradeLetter, { badgeClass: string; ringColorHex: string }> = {
  S: {
    badgeClass:
      'border-amber-400/80 bg-gradient-to-br from-amber-400/30 via-yellow-300/25 to-cyan-400/25 text-amber-800 dark:border-amber-300/65 dark:text-amber-200',
    ringColorHex: '#F59E0B',
  },
  A: {
    badgeClass:
      'border-emerald-500/75 bg-emerald-500/20 text-emerald-800 dark:border-emerald-400/60 dark:text-emerald-200',
    ringColorHex: '#10B981',
  },
  B: {
    badgeClass:
      'border-cyan-500/70 bg-cyan-500/18 text-cyan-800 dark:border-cyan-400/55 dark:text-cyan-200',
    ringColorHex: '#06B6D4',
  },
  C: {
    badgeClass:
      'border-blue-500/65 bg-blue-500/16 text-blue-800 dark:border-blue-400/55 dark:text-blue-200',
    ringColorHex: '#3B82F6',
  },
  D: {
    badgeClass:
      'border-orange-500/60 bg-orange-500/16 text-orange-800 dark:border-orange-400/50 dark:text-orange-200',
    ringColorHex: '#F97316',
  },
  E: {
    badgeClass:
      'border-rose-500/55 bg-rose-500/15 text-rose-800 dark:border-rose-400/45 dark:text-rose-200',
    ringColorHex: '#F43F5E',
  },
  CM: {
    badgeClass:
      'border-sky-400/75 bg-gradient-to-br from-blue-500/25 to-amber-400/25 text-blue-900 dark:border-sky-300/60 dark:text-sky-100',
    ringColorHex: '#38BDF8',
  },
};

/**
 * Computes Daily Grade strictly from Self-Study + Past Paper hours (classes/school excluded).
 * Includes Marathon Class Protection when classes exceed 5h (heavy) or 8h+ (marathon/class-only days).
 */
export function evaluateDailyStudyGrade(
  selfStudiedMins: number,
  classStudiedMins: number,
): GradeTierSpec {
  const safeSelf = Math.max(0, Math.round(selfStudiedMins));
  const safeClass = Math.max(0, Math.round(classStudiedMins));

  // Class Marathon Day (>= 8h tuition classes, e.g. 10h class-only day)
  if (safeClass >= 480) {
    if (safeSelf < 30) {
      return {
        letter: 'CM',
        title: 'Class Marathon',
        ...GRADE_STYLE.CM,
        nextLetter: 'B',
        minsToNext: Math.max(1, 90 - safeSelf),
        nextThresholdMins: 90,
        isMarathonProtected: true,
        contextNote: `${formatDuration(safeClass)} class marathon · Protected`,
      };
    }
    const tiers: Array<{ letter: StudyGradeLetter; title: string; min: number }> = [
      { letter: 'S', title: 'Iron Scholar', min: 270 },
      { letter: 'A', title: 'Marathon A', min: 180 },
      { letter: 'B', title: 'Class + Grind', min: 90 },
      { letter: 'C', title: 'Post-Class Effort', min: 30 },
    ];
    return pickTier(
      safeSelf,
      tiers,
      `${formatDuration(safeClass)} class day · Adjusted thresholds`,
      true,
    );
  }

  // Heavy Class Day (5h - 7h59m tuition classes)
  if (safeClass >= 300) {
    const tiers: Array<{ letter: StudyGradeLetter; title: string; min: number }> = [
      { letter: 'S', title: 'Apex Effort', min: 420 },
      { letter: 'A', title: 'Target Hit', min: 300 },
      { letter: 'B', title: 'Strong Balance', min: 180 },
      { letter: 'C', title: 'Solid Study', min: 90 },
      { letter: 'D', title: 'Light Review', min: 30 },
      { letter: 'E', title: 'Idle', min: 0 },
    ];
    return pickTier(
      safeSelf,
      tiers,
      `${formatDuration(safeClass)} classes · Scaled target (5h = A)`,
      true,
    );
  }

  // Standard Pure Self-Study Day: >= 7h (420m) = A
  const standardTiers: Array<{ letter: StudyGradeLetter; title: string; min: number }> = [
    { letter: 'S', title: 'Apex Grind', min: 540 },
    { letter: 'A', title: 'Honour Day', min: 420 },
    { letter: 'B', title: 'Strong Day', min: 300 },
    { letter: 'C', title: 'Solid Base', min: 180 },
    { letter: 'D', title: 'Light Warmup', min: 60 },
    { letter: 'E', title: 'Needs Push', min: 0 },
  ];
  return pickTier(safeSelf, standardTiers, 'Self-Study only (7h+ = A)', false);
}

/**
 * Balanced Weekly Grading (Option B — tailored around weekly physical classes):
 * Pure Self-Study + Past Papers only (Classes & School excluded).
 * >= 42h = A, >= 52h = S.
 */
export function evaluateWeeklyStudyGrade(
  weekSelfStudiedMins: number,
  marathonClassDaysCount = 0,
): GradeTierSpec {
  const safeSelf = Math.max(0, Math.round(weekSelfStudiedMins));
  const tiers: Array<{ letter: StudyGradeLetter; title: string; min: number }> = [
    { letter: 'S', title: 'Elite Week', min: 52 * 60 },
    { letter: 'A', title: 'Honour Week', min: 42 * 60 },
    { letter: 'B', title: 'Strong Week', min: 32 * 60 },
    { letter: 'C', title: 'Steady Week', min: 22 * 60 },
    { letter: 'D', title: 'Warmup Week', min: 10 * 60 },
    { letter: 'E', title: 'Low Output', min: 0 },
  ];
  const note =
    marathonClassDaysCount > 0
      ? `Pure Self-Study (42h = A) · ${marathonClassDaysCount} Class Marathon ${marathonClassDaysCount === 1 ? 'day' : 'days'}`
      : 'Pure Self-Study only (42h = A · 52h = S)';
  return pickTier(safeSelf, tiers, note, false);
}

function pickTier(
  mins: number,
  tiers: Array<{ letter: StudyGradeLetter; title: string; min: number }>,
  contextNote: string,
  isMarathonProtected: boolean,
): GradeTierSpec {
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    if (mins >= t.min) {
      const upper = i > 0 ? tiers[i - 1] : null;
      return {
        letter: t.letter,
        title: t.title,
        ...GRADE_STYLE[t.letter],
        nextLetter: upper ? upper.letter : null,
        minsToNext: upper ? Math.max(0, upper.min - mins) : 0,
        nextThresholdMins: upper ? upper.min : null,
        isMarathonProtected,
        contextNote,
      };
    }
  }
  const last = tiers[tiers.length - 1];
  return {
    letter: last.letter,
    title: last.title,
    ...GRADE_STYLE[last.letter],
    nextLetter: null,
    minsToNext: 0,
    nextThresholdMins: null,
    isMarathonProtected,
    contextNote,
  };
}

export interface DayPureMinutes {
  dateISO: string;
  selfMins: number;
  classMins: number;
  schoolMins: number;
  isMarathonClassDay: boolean;
}

export function computeDatePureMinutes(
  dateISO: string,
  slots: TimetableSlot[],
  dailyLogs: Record<string, DayCompletionLog>,
  papers: PaperEntry[],
  resolver: FridayWeekResolver,
): DayPureMinutes {
  const dow = getDayOfWeek(parseISODateLocal(dateISO));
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

  let selfMins = 0;
  let classMins = 0;
  let schoolMins = 0;
  let plannedClassMins = 0;
  const completedPaperSubjects = new Set<string>();

  for (const s of daySlots) {
    const { day1Mins } = getSlotMidnightSplitMinutes(s);
    const school = isSchoolSlot(s);
    if (!school && s.category === 'class') {
      plannedClassMins += day1Mins;
    }

    let credited = 0;
    if (doneIds.includes(s.id)) {
      credited = day1Mins;
      if (
        !school &&
        (s.classPresetId?.includes('paper') || s.title.toLowerCase().includes('paper'))
      ) {
        completedPaperSubjects.add(s.subject);
      }
    } else if (incIds.includes(s.id) && loggedMap[s.id]) {
      credited = allocateSlotChronologicalMinutes(s, loggedMap[s.id]).day1Credited;
    }

    if (credited > 0) {
      if (school) schoolMins += credited;
      else if (s.category === 'class') classMins += credited;
      else selfMins += credited;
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
    const { day2Mins } = getSlotMidnightSplitMinutes(s);
    const school = isSchoolSlot(s);
    if (!school && s.category === 'class') {
      plannedClassMins += day2Mins;
    }

    let credited = 0;
    if (prevDoneIds.includes(s.id)) {
      credited = day2Mins;
    } else if (prevIncIds.includes(s.id) && prevLoggedMap[s.id]) {
      credited = allocateSlotChronologicalMinutes(s, prevLoggedMap[s.id]).day2Credited;
    }

    if (credited > 0) {
      if (school) schoolMins += credited;
      else if (s.category === 'class') classMins += credited;
      else selfMins += credited;
    }
  }

  for (const p of papers) {
    if (p.date !== dateISO) continue;
    if (completedPaperSubjects.has(p.subject)) continue;
    selfMins += p.format === 'both' ? 90 : 45;
  }

  const effectiveClassMins = Math.max(classMins, plannedClassMins >= 480 ? plannedClassMins : 0);
  return {
    dateISO,
    selfMins,
    classMins,
    schoolMins,
    isMarathonClassDay: classMins >= 480 || effectiveClassMins >= 480,
  };
}

export interface GrindDuelStatus {
  currentMins: number;
  targetMins: number;
  rawYesterdayMins: number;
  baselineLabel: string;
  beaten: boolean;
  minsAhead: number;
  minsRemaining: number;
  progressPct: number;
  rewardXp: number;
  rewardCry: number;
  usedMarathonLookback: boolean;
}

/**
 * Compares Today's Self-Study against Yesterday's Self-Study.
 * If yesterday was a Class Marathon day (>=8h classes) or 0m self-study, walks back up to 5 days
 * to find a fair non-marathon benchmark (or uses a 90m fair baseline floor).
 */
export function computeDailyGrindDuel(
  todayISO: string,
  slots: TimetableSlot[],
  dailyLogs: Record<string, DayCompletionLog>,
  papers: PaperEntry[],
  fridayAnchor?: FridayAnchor,
  fridayOverrides?: FridayWeekOverrides,
): GrindDuelStatus {
  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : 'bio-week';

  const todayStats = computeDatePureMinutes(todayISO, slots, dailyLogs, papers, resolver);
  const ydayISO = addDaysISO(todayISO, -1);
  const ydayStats = computeDatePureMinutes(ydayISO, slots, dailyLogs, papers, resolver);

  let benchmarkMins = ydayStats.selfMins;
  let baselineLabel = 'Yesterday';
  let usedMarathonLookback = false;

  if (ydayStats.isMarathonClassDay || ydayStats.selfMins < 60) {
    usedMarathonLookback = true;
    let foundLookback = false;
    for (let d = 2; d <= 5; d++) {
      const candidateISO = addDaysISO(todayISO, -d);
      const cand = computeDatePureMinutes(candidateISO, slots, dailyLogs, papers, resolver);
      if (!cand.isMarathonClassDay && cand.selfMins >= 60) {
        benchmarkMins = cand.selfMins;
        baselineLabel = `${d}d ago (last study day)`;
        foundLookback = true;
        break;
      }
    }
    if (!foundLookback) {
      benchmarkMins = Math.max(benchmarkMins, 90);
      baselineLabel = ydayStats.isMarathonClassDay
        ? 'Yday was Class Marathon · 90m floor'
        : '90m starter bar';
    }
  }

  const targetMins = Math.max(60, benchmarkMins);
  const beaten = todayStats.selfMins > targetMins && todayStats.selfMins >= 60;
  const minsAhead = Math.max(0, todayStats.selfMins - targetMins);
  const minsRemaining = beaten ? 0 : Math.max(1, targetMins + 1 - todayStats.selfMins);
  const progressPct = Math.min(100, Math.round((todayStats.selfMins / (targetMins + 1)) * 100));

  return {
    currentMins: todayStats.selfMins,
    targetMins,
    rawYesterdayMins: ydayStats.selfMins,
    baselineLabel,
    beaten,
    minsAhead,
    minsRemaining,
    progressPct,
    rewardXp: GRIND_REWARDS.beatYesterdayXp,
    rewardCry: GRIND_REWARDS.beatYesterdayCry,
    usedMarathonLookback,
  };
}

export interface WeeklyGrindSummary {
  weekMondayISO: string;
  thisWeekSelfMins: number;
  lastWeekSelfMins: number;
  targetMins: number;
  beaten: boolean;
  minsAhead: number;
  minsRemaining: number;
  progressPct: number;
  marathonClassDaysCount: number;
  rewardXp: number;
  rewardCry: number;
}

export function computeWeeklyGrindDuel(
  todayISO: string,
  slots: TimetableSlot[],
  dailyLogs: Record<string, DayCompletionLog>,
  papers: PaperEntry[],
  fridayAnchor?: FridayAnchor,
  fridayOverrides?: FridayWeekOverrides,
): WeeklyGrindSummary {
  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : 'bio-week';

  const todayDate = parseISODateLocal(todayISO);
  const thisWeekDays = getWeekDaysForOffset(0, todayDate);
  const lastWeekDays = getWeekDaysForOffset(-1, todayDate);

  let thisWeekSelfMins = 0;
  let marathonClassDaysCount = 0;
  for (const wd of thisWeekDays) {
    const stats = computeDatePureMinutes(wd.dateISO, slots, dailyLogs, papers, resolver);
    thisWeekSelfMins += stats.selfMins;
    if (stats.isMarathonClassDay) marathonClassDaysCount += 1;
  }

  let lastWeekSelfMins = 0;
  for (const wd of lastWeekDays) {
    const stats = computeDatePureMinutes(wd.dateISO, slots, dailyLogs, papers, resolver);
    lastWeekSelfMins += stats.selfMins;
  }

  const targetMins = Math.max(10 * 60, lastWeekSelfMins);
  const beaten = thisWeekSelfMins > targetMins;
  const minsAhead = Math.max(0, thisWeekSelfMins - targetMins);
  const minsRemaining = beaten ? 0 : Math.max(1, targetMins + 1 - thisWeekSelfMins);
  const progressPct = Math.min(100, Math.round((thisWeekSelfMins / (targetMins + 1)) * 100));

  return {
    weekMondayISO: thisWeekDays[0]?.dateISO ?? getTodayISO(),
    thisWeekSelfMins,
    lastWeekSelfMins,
    targetMins,
    beaten,
    minsAhead,
    minsRemaining,
    progressPct,
    marathonClassDaysCount,
    rewardXp: GRIND_REWARDS.beatWeekXp,
    rewardCry: GRIND_REWARDS.beatWeekCry,
  };
}
