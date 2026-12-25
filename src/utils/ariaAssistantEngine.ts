import { SUBJECT_META, SYLLABUS_UNITS, isSchoolSlot } from '../data/previewData';
import {
  DayCompletionLog,
  DayOfWeek,
  FridayAnchor,
  FridayWeekOverrides,
  ManagedClassEntry,
  MissedLessonItem,
  PaperEntry,
  PaperFormat,
  ProgressionState,
  SeriesSeason,
  SlotSuggestion,
  StudyGoal,
  StudyTask,
  SubjectId,
  TabId,
  TimetableSlot,
} from '../types';
import {
  addDaysISO,
  diffDaysISO,
  formatDeadlineRelative,
  formatShortDateISO,
  getDayOfWeek,
  getMondayISOForDate,
  getTodayISO,
  getWeekDaysForOffset,
  parseISODateLocal,
} from './dateUtils';
import { evaluateStudyGoals } from './goalsEngine';
import {
  FridayWeekResolver,
  getActiveSlotsForExactDate,
  isSlotActiveOnDate,
  minutesToHHMM,
  suggestMultiDaySeriesSlots,
} from './schedulerEngine';
import { buildDefaultSeasons } from './seasonUtils';
import {
  computeDatePureMinutes,
  computeWeeklyGrindDuel,
  evaluateWeeklyStudyGrade,
} from './studyGrades';
import {
  formatDuration,
  formatTime12h,
  getDurationMinutes,
  getEffectiveDurationMinutes,
  getSlotMidnightSplitMinutes,
  toMinutes,
} from './timeUtils';

export interface AriaAppSnapshot {
  slots: TimetableSlot[];
  tasks: StudyTask[];
  missedItems: MissedLessonItem[];
  papers: PaperEntry[];
  goals: StudyGoal[];
  dailyLogs: Record<string, DayCompletionLog>;
  unitCoveredMap: Record<string, boolean>;
  managedClasses: ManagedClassEntry[];
  savedTutors: string[];
  fridayAnchor: FridayAnchor;
  fridayOverrides: FridayWeekOverrides;
  progression: ProgressionState;
  isDark: boolean;
  manualLockUntil: number;
}

export type AriaAction =
  | {
      type: 'add-slot';
      slot: TimetableSlot;
    }
  | {
      type: 'remove-slots-range';
      mode: 'unschedule-study' | 'delete-study' | 'skip-classes-too';
      startDateISO: string;
      endDateISO: string;
      subjectFilter?: SubjectId;
      rangeLabel: string;
    }
  | {
      type: 'create-series';
      task: StudyTask;
      suggestions: SlotSuggestion[];
      autoSchedule: boolean;
    }
  | {
      type: 'unschedule-series';
      taskId: string;
      slotIds: string[];
      title: string;
    }
  | {
      type: 'reschedule-series';
      task: StudyTask;
      suggestions: SlotSuggestion[];
    }
  | {
      type: 'add-missed';
      item: MissedLessonItem;
    }
  | {
      type: 'add-paper';
      paper: PaperEntry;
    }
  | {
      type: 'toggle-unit';
      unitId: string;
      covered: boolean;
      label: string;
    }
  | {
      type: 'add-goal';
      goal: StudyGoal;
    }
  | {
      type: 'start-lock';
      durationMins: number;
    }
  | {
      type: 'navigate';
      tab?: TabId;
      overlay?: 'goals' | 'blocker' | 'auto-plan' | 'bounce-back' | 'countdown' | 'leaderboard' | 'appearance' | 'weekly-focus';
    }
  | {
      type: 'set-theme';
      dark: boolean;
    }
  | {
      type: 'undo';
    }
  | {
      type: 'export-backup';
    }
  | {
      type: 'smart-gap-filler';
    }
  | {
      type: 'focus-series';
      taskId: string;
    }
  | {
      type: 'send-prompt';
      prompt: string;
    };

export interface AriaActionButton {
  id: string;
  label: string;
  tone?: 'primary' | 'danger' | 'neutral';
  action: AriaAction;
}

export interface AriaStatRow {
  label: string;
  value: string;
  accent?: 'blue' | 'emerald' | 'amber' | 'rose' | 'cyan';
}

export interface AriaMessage {
  id: string;
  role: 'user' | 'aria';
  text: string;
  title?: string;
  stats?: AriaStatRow[];
  bullets?: string[];
  buttons?: AriaActionButton[];
  timestampMs: number;
}

const WEEKDAY_MAP: Array<{ aliases: string[]; dow: DayOfWeek; offsetFromMon: number }> = [
  { aliases: ['monday', 'mon'], dow: 'Mon', offsetFromMon: 0 },
  { aliases: ['tuesday', 'tues', 'tue'], dow: 'Tue', offsetFromMon: 1 },
  { aliases: ['wednesday', 'wed'], dow: 'Wed', offsetFromMon: 2 },
  { aliases: ['thursday', 'thurs', 'thu'], dow: 'Thu', offsetFromMon: 3 },
  { aliases: ['friday', 'fri'], dow: 'Fri', offsetFromMon: 4 },
  { aliases: ['saturday', 'sat'], dow: 'Sat', offsetFromMon: 5 },
  { aliases: ['sunday', 'sun'], dow: 'Sun', offsetFromMon: 6 },
];

const MONTHS: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function detectSubject(text: string): SubjectId | undefined {
  const low = text.toLowerCase();
  if (/\b(bio|biology)\b/.test(low)) return 'biology';
  if (/\b(phy|physics)\b/.test(low)) return 'physics';
  if (/\b(chem|chemistry)\b/.test(low)) return 'chemistry';
  if (/\b(other|english|general)\b/.test(low)) return 'other';
  return undefined;
}

function parseClockToken(rawHour: string, rawMin: string | undefined, mer: string | undefined): number | null {
  let h = Number(rawHour);
  const m = rawMin ? Number(rawMin) : 0;
  if (!Number.isFinite(h) || !Number.isFinite(m) || m < 0 || m > 59) return null;
  const ap = mer?.toLowerCase();
  if (ap === 'am') {
    if (h === 12) h = 0;
  } else if (ap === 'pm') {
    if (h < 12) h += 12;
  }
  if (h < 0 || h > 23) return null;
  return h * 60 + m;
}

export function parseTimeRangeFromText(text: string): {
  startTime: string;
  endTime: string;
  durationMins: number;
} | null {
  // Range: "from 2am to 4am", "2:30pm - 5pm", "14:00 to 16:30"
  const rangeMatch = text.match(
    /(?:from\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:to|-|–|until)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i,
  );
  if (rangeMatch) {
    const [, h1, m1, mer1, h2, m2, mer2] = rangeMatch;
    // Inherit meridiem if user wrote "2 to 4pm"
    const resolvedMer1 = mer1 ?? (mer2 && Number(h1) <= Number(h2) ? mer2 : undefined);
    const startMin = parseClockToken(h1, m1, resolvedMer1);
    const endMin = parseClockToken(h2, m2, mer2);
    if (startMin !== null && endMin !== null) {
      const startTime = minutesToHHMM(startMin);
      const endTime = minutesToHHMM(endMin);
      const dur = getDurationMinutes(startTime, endTime);
      if (dur >= 15 && dur <= 18 * 60) {
        return { startTime, endTime, durationMins: dur };
      }
    }
  }

  // Single time + duration: "at 7pm for 90m"
  const atMatch = text.match(/(?:at|@)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  const durMatch = text.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/i);
  if (atMatch) {
    const startMin = parseClockToken(atMatch[1], atMatch[2], atMatch[3]);
    if (startMin !== null) {
      let dur = 60;
      if (durMatch) {
        const val = Number(durMatch[1]);
        const isHrs = /^h/i.test(durMatch[2]);
        dur = Math.max(15, Math.min(12 * 60, Math.round(isHrs ? val * 60 : val)));
      }
      const startTime = minutesToHHMM(startMin);
      const endTime = minutesToHHMM((startMin + dur) % 1440);
      return { startTime, endTime, durationMins: dur };
    }
  }

  return null;
}

export function parseDateFromText(text: string, todayISO: string): {
  dateISO: string;
  label: string;
  explicit: boolean;
} {
  const low = text.toLowerCase();
  const baseDate = parseISODateLocal(todayISO);

  // Explicit ISO YYYY-MM-DD
  const isoMatch = low.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    return {
      dateISO: isoMatch[1],
      label: `${getDayOfWeek(parseISODateLocal(isoMatch[1]))} ${formatShortDateISO(isoMatch[1])}`,
      explicit: true,
    };
  }

  if (/\btoday\b/.test(low)) {
    return { dateISO: todayISO, label: `Today (${formatShortDateISO(todayISO)})`, explicit: true };
  }
  if (/\b(tomorrow|tmr)\b/.test(low)) {
    const d = addDaysISO(todayISO, 1);
    return { dateISO: d, label: `Tomorrow (${formatShortDateISO(d)})`, explicit: true };
  }
  if (/\byesterday\b/.test(low)) {
    const d = addDaysISO(todayISO, -1);
    return { dateISO: d, label: `Yesterday (${formatShortDateISO(d)})`, explicit: true };
  }

  const inDaysMatch = low.match(/\bin\s+(\d+)\s+days?\b/);
  if (inDaysMatch) {
    const d = addDaysISO(todayISO, Number(inDaysMatch[1]));
    return {
      dateISO: d,
      label: `${getDayOfWeek(parseISODateLocal(d))} ${formatShortDateISO(d)}`,
      explicit: true,
    };
  }

  // Month + Day e.g. "Dec 26", "26 Dec", "23rd December"
  const monthDayA = low.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/,
  );
  const monthDayB = low.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?\b/,
  );
  if (monthDayA || monthDayB) {
    const dayNum = Number(monthDayA ? monthDayA[1] : monthDayB![2]);
    const monthStr = (monthDayA ? monthDayA[2] : monthDayB![1]).toLowerCase();
    const monthIdx = MONTHS[monthStr];
    if (monthIdx !== undefined && dayNum >= 1 && dayNum <= 31) {
      let year = baseDate.getFullYear();
      const cand = new Date(year, monthIdx, dayNum);
      if (cand.getTime() < baseDate.getTime() - 180 * 86400000) {
        year += 1;
      }
      const d = toISODate(new Date(year, monthIdx, dayNum));
      return {
        dateISO: d,
        label: `${getDayOfWeek(parseISODateLocal(d))} ${formatShortDateISO(d)}`,
        explicit: true,
      };
    }
  }

  // Ordinal date like "23rd" / "23rd, Tuesday" / "on the 23rd"
  const ordMatch = low.match(/\b(\d{1,2})(?:st|nd|rd|th)\b/);
  if (ordMatch) {
    const targetDom = Number(ordMatch[1]);
    if (targetDom >= 1 && targetDom <= 31) {
      // Search current month and next two months for targetDom (prefer matching weekday if mentioned)
      const mentionedDow = WEEKDAY_MAP.find((w) =>
        w.aliases.some((a) => new RegExp(`\\b${a}\\b`, 'i').test(low)),
      )?.dow;

      const candidates: string[] = [];
      for (let mOffset = 0; mOffset <= 3; mOffset++) {
        const dt = new Date(baseDate.getFullYear(), baseDate.getMonth() + mOffset, targetDom);
        if (dt.getDate() !== targetDom) continue;
        const iso = toISODate(dt);
        if (diffDaysISO(todayISO, iso) >= -3) {
          candidates.push(iso);
        }
      }
      const picked =
        (mentionedDow
          ? candidates.find((iso) => getDayOfWeek(parseISODateLocal(iso)) === mentionedDow)
          : undefined) ?? candidates[0];
      if (picked) {
        return {
          dateISO: picked,
          label: `${getDayOfWeek(parseISODateLocal(picked))} ${formatShortDateISO(picked)}`,
          explicit: true,
        };
      }
    }
  }

  // Named weekday + "this week" / "next week" / default upcoming
  const wdMatch = WEEKDAY_MAP.find((w) =>
    w.aliases.some((a) => new RegExp(`\\b${a}\\b`, 'i').test(low)),
  );
  if (wdMatch) {
    const thisMon = getMondayISOForDate(todayISO);
    if (/\bnext\s+week\b/.test(low)) {
      const d = addDaysISO(thisMon, 7 + wdMatch.offsetFromMon);
      return {
        dateISO: d,
        label: `${wdMatch.dow} ${formatShortDateISO(d)} (next week)`,
        explicit: true,
      };
    }
    if (/\bthis\s+week\b/.test(low)) {
      const d = addDaysISO(thisMon, wdMatch.offsetFromMon);
      return {
        dateISO: d,
        label: `${wdMatch.dow} ${formatShortDateISO(d)} (this week)`,
        explicit: true,
      };
    }
    // Otherwise nearest upcoming occurrence (including today if same weekday)
    const thisWeekDay = addDaysISO(thisMon, wdMatch.offsetFromMon);
    const d = thisWeekDay >= todayISO ? thisWeekDay : addDaysISO(thisWeekDay, 7);
    return {
      dateISO: d,
      label: `${wdMatch.dow} ${formatShortDateISO(d)}`,
      explicit: true,
    };
  }

  return {
    dateISO: todayISO,
    label: `Today (${formatShortDateISO(todayISO)})`,
    explicit: false,
  };
}

function getResolver(snap: AriaAppSnapshot): FridayWeekResolver {
  return { anchor: snap.fridayAnchor, overrides: snap.fridayOverrides };
}

function computeWeeklyHoursReport(
  snap: AriaAppSnapshot,
  todayISO: string,
  weekOffset: 0 | -1 | 1,
) {
  const resolver = getResolver(snap);
  const weekDays = getWeekDaysForOffset(weekOffset, parseISODateLocal(todayISO));
  let selfMins = 0;
  let classMins = 0;
  let schoolMins = 0;
  let marathonDays = 0;
  let plannedRemainingSelfMins = 0;
  let plannedRemainingClassMins = 0;

  const subjectStudiedMins: Record<SubjectId, number> = {
    biology: 0,
    physics: 0,
    chemistry: 0,
    other: 0,
  };
  const subjectPlannedRemainingMins: Record<SubjectId, number> = {
    biology: 0,
    physics: 0,
    chemistry: 0,
    other: 0,
  };

  for (const wd of weekDays) {
    const pure = computeDatePureMinutes(
      wd.dateISO,
      snap.slots,
      snap.dailyLogs,
      snap.papers,
      resolver,
    );
    selfMins += pure.selfMins;
    classMins += pure.classMins;
    schoolMins += pure.schoolMins;
    if (pure.isMarathonClassDay) marathonDays += 1;

    const log = snap.dailyLogs[wd.dateISO];
    const doneIds = new Set(log?.completedSlotIds ?? []);
    const incIds = new Set(log?.incompleteSlotIds ?? []);
    const loggedMap = log?.loggedMinutesBySlot ?? {};

    const activeDaySlots = getActiveSlotsForExactDate(snap.slots, wd.dateISO, resolver);
    for (const s of activeDaySlots) {
      const { day1Mins } = getSlotMidnightSplitMinutes(s);
      const school = isSchoolSlot(s);
      const logged = doneIds.has(s.id)
        ? day1Mins
        : incIds.has(s.id)
          ? Math.min(day1Mins, loggedMap[s.id] ?? 0)
          : 0;
      if (logged > 0 && !school) {
        subjectStudiedMins[s.subject] = (subjectStudiedMins[s.subject] ?? 0) + logged;
      }
      const remaining = Math.max(0, day1Mins - logged);
      if (remaining > 0 && wd.dateISO >= todayISO && !doneIds.has(s.id)) {
        if (s.category === 'self-study') {
          plannedRemainingSelfMins += remaining;
          subjectPlannedRemainingMins[s.subject] =
            (subjectPlannedRemainingMins[s.subject] ?? 0) + remaining;
        } else if (!school) {
          plannedRemainingClassMins += remaining;
        }
      }
    }
  }

  return {
    weekDays,
    selfMins,
    classMins,
    schoolMins,
    totalStudiedMins: selfMins + classMins,
    marathonDays,
    plannedRemainingSelfMins,
    plannedRemainingClassMins,
    subjectStudiedMins,
    subjectPlannedRemainingMins,
  };
}

function buildBriefingReply(snap: AriaAppSnapshot, todayISO: string, now: Date): AriaMessage {
  const resolver = getResolver(snap);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const todaySlots = getActiveSlotsForExactDate(snap.slots, todayISO, resolver).sort(
    (a, b) => toMinutes(a.startTime) - toMinutes(b.startTime),
  );
  const todayLog = snap.dailyLogs[todayISO];
  const doneSet = new Set(todayLog?.completedSlotIds ?? []);
  const pendingToday = todaySlots.filter((s) => !doneSet.has(s.id));
  const currentSlot = pendingToday.find((s) => {
    const start = toMinutes(s.startTime);
    const end = start + getEffectiveDurationMinutes(s);
    return nowMin >= start && nowMin < end;
  });
  const nextSlot = pendingToday.find((s) => toMinutes(s.startTime) > nowMin);

  const remainingSelfMins = pendingToday
    .filter((s) => s.category === 'self-study')
    .reduce((acc, s) => acc + getEffectiveDurationMinutes(s), 0);
  const remainingClassMins = pendingToday
    .filter((s) => s.category === 'class' && !isSchoolSlot(s))
    .reduce((acc, s) => acc + getEffectiveDurationMinutes(s), 0);

  const activeMissed = snap.missedItems.filter((m) => m.status === 'active');
  const missedMins = activeMissed.reduce((acc, m) => acc + Math.max(0, m.estimatedMins), 0);

  const upcomingDeadlines = snap.tasks
    .filter((t) => t.status === 'active' && t.deadlineISO)
    .sort((a, b) => (a.deadlineISO ?? '9999').localeCompare(b.deadlineISO ?? '9999'))
    .slice(0, 3);

  const weekReport = computeWeeklyHoursReport(snap, todayISO, 0);
  const projectedGrade = evaluateWeeklyStudyGrade(
    weekReport.selfMins + weekReport.plannedRemainingSelfMins,
    weekReport.marathonDays,
  );

  const bullets: string[] = [];
  if (currentSlot) {
    bullets.push(
      `Live now: ${currentSlot.title} (${formatTime12h(currentSlot.startTime)}–${formatTime12h(currentSlot.endTime)})`,
    );
  } else if (nextSlot) {
    bullets.push(
      `Up next: ${nextSlot.title} at ${formatTime12h(nextSlot.startTime)} (${formatDuration(getEffectiveDurationMinutes(nextSlot))})`,
    );
  } else {
    bullets.push(
      todaySlots.length === 0
        ? 'Today’s timetable is completely open.'
        : 'No remaining scheduled blocks for today.',
    );
  }
  if (upcomingDeadlines.length > 0) {
    bullets.push(
      `Nearest deadlines: ${upcomingDeadlines
        .map((t) => `${t.title} (${formatDeadlineRelative(t.deadlineISO, todayISO)})`)
        .join(' · ')}`,
    );
  }
  if (activeMissed.length > 0) {
    bullets.push(
      `Backlog: ${activeMissed.length} missed lesson${activeMissed.length === 1 ? '' : 's'} totaling ${formatDuration(missedMins)}.`,
    );
  }

  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: 'Daily Briefing',
    text: `Here is your live study snapshot for ${formatShortDateISO(todayISO)}.`,
    stats: [
      {
        label: 'Remaining Today',
        value: `${formatDuration(remainingSelfMins)} study · ${formatDuration(remainingClassMins)} class`,
        accent: 'cyan',
      },
      {
        label: 'Week Self-Study',
        value: `${formatDuration(weekReport.selfMins)} logged`,
        accent: 'blue',
      },
      {
        label: 'Projected Week Grade',
        value: `${projectedGrade.letter} (${projectedGrade.title})`,
        accent: projectedGrade.letter === 'S' || projectedGrade.letter === 'A' ? 'emerald' : 'amber',
      },
      {
        label: 'Missed Backlog',
        value: activeMissed.length === 0 ? 'Clear' : `${activeMissed.length} (${formatDuration(missedMins)})`,
        accent: activeMissed.length > 0 ? 'rose' : 'emerald',
      },
    ],
    bullets,
    buttons: [
      { id: 'br-auto', label: 'Auto-Plan Day', tone: 'primary', action: { type: 'navigate', overlay: 'auto-plan' } },
      ...(activeMissed.length > 0
        ? [{ id: 'br-gap', label: 'Smart Gap Filler', tone: 'neutral' as const, action: { type: 'smart-gap-filler' as const } }]
        : []),
      { id: 'br-tt', label: 'Timetable', tone: 'neutral', action: { type: 'navigate', tab: 'timetable' } },
    ],
    timestampMs: Date.now(),
  };
}

function buildHoursReply(snap: AriaAppSnapshot, todayISO: string, text: string): AriaMessage {
  const low = text.toLowerCase();
  const isLastWeek = /\blast\s+week\b/.test(low);
  const isTodayOnly = /\btoday\b/.test(low) && !/\bweek\b/.test(low);
  const resolver = getResolver(snap);

  if (isTodayOnly) {
    const pure = computeDatePureMinutes(todayISO, snap.slots, snap.dailyLogs, snap.papers, resolver);
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: `Study Hours · Today (${formatShortDateISO(todayISO)})`,
      text: `You’ve logged ${formatDuration(pure.selfMins)} of pure self-study and ${formatDuration(pure.classMins)} of classes today.`,
      stats: [
        { label: 'Pure Self-Study', value: formatDuration(pure.selfMins), accent: 'emerald' },
        { label: 'Classes', value: formatDuration(pure.classMins), accent: 'blue' },
        { label: 'Total Tracked', value: formatDuration(pure.selfMins + pure.classMins), accent: 'cyan' },
      ],
      timestampMs: Date.now(),
    };
  }

  const offset: 0 | -1 = isLastWeek ? -1 : 0;
  const rep = computeWeeklyHoursReport(snap, todayISO, offset);
  const duel = computeWeeklyGrindDuel(
    todayISO,
    snap.slots,
    snap.dailyLogs,
    snap.papers,
    snap.fridayAnchor,
    snap.fridayOverrides,
  );
  const grade = evaluateWeeklyStudyGrade(rep.selfMins, rep.marathonDays);
  const label = isLastWeek ? 'Last Week' : 'This Week';

  const bullets: string[] = [
    `Biology: ${formatDuration(rep.subjectStudiedMins.biology)} · Physics: ${formatDuration(rep.subjectStudiedMins.physics)} · Chemistry: ${formatDuration(rep.subjectStudiedMins.chemistry)}`,
  ];
  if (!isLastWeek && duel.lastWeekSelfMins > 0) {
    bullets.push(
      duel.beaten
        ? `You’re ahead of last week (${formatDuration(duel.lastWeekSelfMins)}) by ${formatDuration(duel.minsAhead)}.`
        : `${formatDuration(duel.minsRemaining)} more self-study to beat last week (${formatDuration(duel.lastWeekSelfMins)}).`,
    );
  }
  if (!isLastWeek && rep.plannedRemainingSelfMins > 0) {
    bullets.push(
      `${formatDuration(rep.plannedRemainingSelfMins)} more self-study is still scheduled before Sunday.`,
    );
  }

  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: `Study Hours · ${label}`,
    text: `${label}, you have studied ${formatDuration(rep.selfMins)} of pure self-study & papers${rep.classMins > 0 ? ` plus ${formatDuration(rep.classMins)} of classes` : ''}.`,
    stats: [
      { label: 'Self-Study & Papers', value: formatDuration(rep.selfMins), accent: 'emerald' },
      { label: 'Tuition Classes', value: formatDuration(rep.classMins), accent: 'blue' },
      { label: 'Combined Output', value: formatDuration(rep.totalStudiedMins), accent: 'cyan' },
      { label: 'Current Grade', value: `${grade.letter} · ${grade.title}`, accent: 'amber' },
    ],
    bullets,
    buttons: [
      {
        id: 'hr-proj',
        label: 'See Projected Results',
        tone: 'primary',
        action: { type: 'send-prompt', prompt: 'projected weekly results' },
      },
      {
        id: 'hr-rec',
        label: 'Open Records',
        tone: 'neutral',
        action: { type: 'navigate', overlay: 'leaderboard' },
      },
    ],
    timestampMs: Date.now(),
  };
}

function buildProjectedResultsReply(snap: AriaAppSnapshot, todayISO: string): AriaMessage {
  const rep = computeWeeklyHoursReport(snap, todayISO, 0);
  const currentGrade = evaluateWeeklyStudyGrade(rep.selfMins, rep.marathonDays);
  const projectedSelfMins = rep.selfMins + rep.plannedRemainingSelfMins;
  const projectedClassMins = rep.classMins + rep.plannedRemainingClassMins;
  const projectedGrade = evaluateWeeklyStudyGrade(projectedSelfMins, rep.marathonDays);

  const duel = computeWeeklyGrindDuel(
    todayISO,
    snap.slots,
    snap.dailyLogs,
    snap.papers,
    snap.fridayAnchor,
    snap.fridayOverrides,
  );
  const willBeatLastWeek = projectedSelfMins > duel.targetMins;

  const bullets: string[] = [];
  if (projectedGrade.nextLetter && projectedGrade.minsToNext > 0) {
    bullets.push(
      `You need ${formatDuration(projectedGrade.minsToNext)} more planned self-study to hit Grade ${projectedGrade.nextLetter} (${formatDuration(projectedGrade.nextThresholdMins ?? 0)} threshold).`,
    );
  } else {
    bullets.push('Projected to reach the top S tier (52h+ pure self-study).');
  }
  bullets.push(
    `Projected by subject (logged + remaining): Bio ${formatDuration(rep.subjectStudiedMins.biology + rep.subjectPlannedRemainingMins.biology)} · Phy ${formatDuration(rep.subjectStudiedMins.physics + rep.subjectPlannedRemainingMins.physics)} · Chem ${formatDuration(rep.subjectStudiedMins.chemistry + rep.subjectPlannedRemainingMins.chemistry)}.`,
  );
  if (duel.lastWeekSelfMins > 0) {
    bullets.push(
      willBeatLastWeek
        ? `On pace to beat last week’s ${formatDuration(duel.lastWeekSelfMins)} by ${formatDuration(projectedSelfMins - duel.targetMins)}.`
        : `Projected ${formatDuration(duel.targetMins - projectedSelfMins)} short of last week (${formatDuration(duel.lastWeekSelfMins)}).`,
    );
  }

  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: 'Projected Weekly Results',
    text: `If you complete every scheduled session left this week, you’ll finish at ${formatDuration(projectedSelfMins)} pure self-study — Grade ${projectedGrade.letter} (${projectedGrade.title}).`,
    stats: [
      { label: 'Logged So Far', value: `${formatDuration(rep.selfMins)} (${currentGrade.letter})`, accent: 'blue' },
      { label: 'Remaining Planned', value: formatDuration(rep.plannedRemainingSelfMins), accent: 'cyan' },
      { label: 'Projected Self-Study', value: `${formatDuration(projectedSelfMins)} (${projectedGrade.letter})`, accent: projectedGrade.letter === 'S' || projectedGrade.letter === 'A' ? 'emerald' : 'amber' },
      { label: 'Projected + Classes', value: formatDuration(projectedSelfMins + projectedClassMins), accent: 'blue' },
    ],
    bullets,
    buttons: [
      { id: 'pr-focus', label: 'Find Focus Gaps', tone: 'primary', action: { type: 'navigate', overlay: 'weekly-focus' } },
      { id: 'pr-tt', label: 'View Timetable', tone: 'neutral', action: { type: 'navigate', tab: 'timetable' } },
    ],
    timestampMs: Date.now(),
  };
}

function buildAddSlotReply(text: string, snap: AriaAppSnapshot, todayISO: string): AriaMessage {
  const subject = detectSubject(text);
  const timeRange = parseTimeRangeFromText(text);
  const parsedDate = parseDateFromText(text, todayISO);
  const low = text.toLowerCase();

  // If key details are vague, ask first!
  if (!timeRange) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Need Time Window',
      text: `Which hours should I schedule${subject ? ` ${SUBJECT_META[subject].name}` : ''} on ${parsedDate.label}?`,
      bullets: [
        'Example: "Add a physics session from 2am to 4am on Tuesday this week"',
        'Example: "Add bio from 7pm to 9pm on 23rd"',
      ],
      buttons: [
        {
          id: 'tm-2-4',
          label: '2:00 AM – 4:00 AM',
          tone: 'primary',
          action: {
            type: 'send-prompt',
            prompt: `add ${subject ?? 'physics'} session from 2am to 4am on ${parsedDate.dateISO}`,
          },
        },
        {
          id: 'tm-7-9',
          label: '7:00 PM – 9:00 PM',
          tone: 'neutral',
          action: {
            type: 'send-prompt',
            prompt: `add ${subject ?? 'physics'} session from 7pm to 9pm on ${parsedDate.dateISO}`,
          },
        },
      ],
      timestampMs: Date.now(),
    };
  }

  const finalSubject: SubjectId = subject ?? 'physics';
  // Extract optional custom title after "called/named" or default cleanly
  const namedMatch = text.match(/(?:named|called|titled)\s+["']?([^"']+?)["']?(?=\s+(?:from|on|at|for|this|next|$))/i);
  const title = namedMatch
    ? namedMatch[1].trim()
    : `${SUBJECT_META[finalSubject].name} ${/\bclass\b/i.test(low) ? 'Class' : /\bpaper\b/i.test(low) ? 'Paper Practice' : /\brevision\b/i.test(low) ? 'Revision' : 'Study Session'}`;

  const category = /\bclass\b/i.test(low) ? 'class' : 'self-study';
  const dow = getDayOfWeek(parseISODateLocal(parsedDate.dateISO));

  // Check conflicts on that exact date
  const resolver = getResolver(snap);
  const existingOnDate = getActiveSlotsForExactDate(snap.slots, parsedDate.dateISO, resolver);
  const newStart = toMinutes(timeRange.startTime);
  const newEnd = newStart + timeRange.durationMins;
  const conflicts = existingOnDate.filter((s) => {
    const sStart = toMinutes(s.startTime);
    const sEnd = sStart + getEffectiveDurationMinutes(s);
    return newStart < sEnd && Math.min(1440, newEnd) > sStart;
  });

  const newSlot: TimetableSlot = {
    id: `slot-aria-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    day: dow,
    specificDateISO: parsedDate.dateISO,
    startTime: timeRange.startTime,
    endTime: timeRange.endTime,
    category,
    sessionKind: category === 'class' ? 'live' : 'study',
    subject: finalSubject,
    title,
    subtitle: `${formatDuration(timeRange.durationMins)} · Added by Kavindi`,
    autoBlock: true,
    mode: 'online',
    travelBeforeMins: 0,
    travelAfterMins: 0,
    plannedDurationMins: timeRange.durationMins,
  };

  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: 'Confirm New Timetable Session',
    text:
      conflicts.length > 0
        ? `Ready to add "${title}" on ${parsedDate.label}. Note: overlaps with ${conflicts.map((c) => c.title).join(', ')}.`
        : `No conflicts found! Ready to add "${title}" on ${parsedDate.label}.`,
    stats: [
      { label: 'Subject', value: SUBJECT_META[finalSubject].name, accent: 'cyan' },
      { label: 'Date', value: parsedDate.label, accent: 'blue' },
      { label: 'Time', value: `${formatTime12h(timeRange.startTime)} – ${formatTime12h(timeRange.endTime)}`, accent: 'emerald' },
      { label: 'Duration', value: formatDuration(timeRange.durationMins), accent: 'amber' },
    ],
    buttons: [
      {
        id: 'add-confirm',
        label: 'Add to Timetable',
        tone: 'primary',
        action: { type: 'add-slot', slot: newSlot },
      },
    ],
    timestampMs: Date.now(),
  };
}

function buildRemoveSessionsReply(text: string, snap: AriaAppSnapshot, todayISO: string): AriaMessage {
  const low = text.toLowerCase();
  const subjectFilter = detectSubject(text);
  const resolver = getResolver(snap);

  let startDateISO = todayISO;
  let endDateISO = todayISO;
  let rangeLabel = 'Today';

  if (/\bnext\s+week\b/.test(low)) {
    const days = getWeekDaysForOffset(1, parseISODateLocal(todayISO));
    startDateISO = days[0].dateISO;
    endDateISO = days[6].dateISO;
    rangeLabel = `Next Week (${formatShortDateISO(startDateISO)} – ${formatShortDateISO(endDateISO)})`;
  } else if (/\bthis\s+week\b|\bweek\b/.test(low)) {
    const days = getWeekDaysForOffset(0, parseISODateLocal(todayISO));
    startDateISO = days[0].dateISO;
    endDateISO = days[6].dateISO;
    rangeLabel = `This Week (${formatShortDateISO(startDateISO)} – ${formatShortDateISO(endDateISO)})`;
  } else {
    const parsed = parseDateFromText(text, todayISO);
    if (!parsed.explicit) {
      // Vague scope -> Ask user first!
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Which sessions should I clear?',
        text: 'Before removing anything, tell me which range you want to clear (your study sessions or everything including classes).',
        buttons: [
          {
            id: 'cl-today',
            label: 'Clear Today',
            tone: 'neutral',
            action: { type: 'send-prompt', prompt: `remove all sessions today${subjectFilter ? ` ${subjectFilter}` : ''}` },
          },
          {
            id: 'cl-this',
            label: 'Clear This Week',
            tone: 'neutral',
            action: { type: 'send-prompt', prompt: `remove all sessions this week${subjectFilter ? ` ${subjectFilter}` : ''}` },
          },
          {
            id: 'cl-next',
            label: 'Clear Next Week',
            tone: 'neutral',
            action: { type: 'send-prompt', prompt: `remove all sessions next week${subjectFilter ? ` ${subjectFilter}` : ''}` },
          },
        ],
        timestampMs: Date.now(),
      };
    }
    startDateISO = parsed.dateISO;
    endDateISO = parsed.dateISO;
    rangeLabel = parsed.label;
  }

  // Count what actually falls in that range
  let studyCount = 0;
  let classCount = 0;
  const seenIds = new Set<string>();

  let cur = startDateISO;
  let guard = 0;
  while (cur <= endDateISO && guard < 14) {
    guard++;
    const dow = getDayOfWeek(parseISODateLocal(cur));
    for (const s of snap.slots) {
      if (s.isUnscheduled) continue;
      if (subjectFilter && s.subject !== subjectFilter) continue;
      const matches = s.specificDateISO
        ? s.specificDateISO === cur
        : s.day === dow && isSlotActiveOnDate(s, resolver, cur);
      if (!matches) continue;
      const key = s.specificDateISO ? s.id : `${s.id}@${cur}`;
      if (seenIds.has(key)) continue;
      seenIds.add(key);
      if (s.category === 'class' && !s.specificDateISO) {
        classCount += 1;
      } else {
        studyCount += 1;
      }
    }
    cur = addDaysISO(cur, 1);
  }

  if (studyCount === 0 && classCount === 0) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: `Nothing to Clear · ${rangeLabel}`,
      text: `There are no scheduled${subjectFilter ? ` ${SUBJECT_META[subjectFilter].name}` : ''} sessions found in ${rangeLabel}.`,
      timestampMs: Date.now(),
    };
  }

  // Ask confirmation / mode choice first (Unschedule vs Delete vs Include Classes)
  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: `Confirm Clear · ${rangeLabel}`,
    text: `Found ${studyCount} study/custom session${studyCount === 1 ? '' : 's'} and ${classCount} recurring class block${classCount === 1 ? '' : 's'} in ${rangeLabel}. How should I handle them?`,
    stats: [
      { label: 'Study / Custom Slots', value: `${studyCount}`, accent: 'amber' },
      { label: 'Recurring Classes', value: `${classCount}`, accent: 'blue' },
    ],
    buttons: [
      ...(studyCount > 0
        ? [
            {
              id: 'rm-unsched',
              label: `Unschedule ${studyCount} to Queue (Safe)`,
              tone: 'primary' as const,
              action: {
                type: 'remove-slots-range' as const,
                mode: 'unschedule-study' as const,
                startDateISO,
                endDateISO,
                subjectFilter,
                rangeLabel,
              },
            },
            {
              id: 'rm-del',
              label: `Delete ${studyCount} Study Slots`,
              tone: 'danger' as const,
              action: {
                type: 'remove-slots-range' as const,
                mode: 'delete-study' as const,
                startDateISO,
                endDateISO,
                subjectFilter,
                rangeLabel,
              },
            },
          ]
        : []),
      ...(classCount > 0
        ? [
            {
              id: 'rm-all',
              label: `Clear Study + Skip ${classCount} Classes`,
              tone: 'danger' as const,
              action: {
                type: 'remove-slots-range' as const,
                mode: 'skip-classes-too' as const,
                startDateISO,
                endDateISO,
                subjectFilter,
                rangeLabel,
              },
            },
          ]
        : []),
    ],
    timestampMs: Date.now(),
  };
}

function buildCreateSeriesReply(text: string, snap: AriaAppSnapshot, todayISO: string): AriaMessage {
  const subject = detectSubject(text) ?? 'biology';

  // Extract name: "named bio notes", "called organic chem", "bio series"
  const nameMatch = text.match(
    /(?:named|called|titled)\s+["']?(.+?)["']?(?=\s+(?:with|\d+\s*sessions?|\d+\s*seasons?|auto|for|each|$))/i,
  );
  const rawName = nameMatch?.[1]?.trim();

  const sessionsMatch = text.match(/(\d+)\s*(?:sessions?|parts?|days?|lessons?)/i);
  const totalSessions = Math.max(
    1,
    Math.min(60, sessionsMatch ? Number(sessionsMatch[1]) : 6),
  );

  const seasonsMatch = text.match(/(\d+)\s*seasons?/i);
  const seasonCount = seasonsMatch ? Math.max(1, Math.min(12, Number(seasonsMatch[1]))) : 0;

  const durMatch = text.match(/(\d+)\s*(?:min|mins|minutes|h|hr|hrs|hours)/i);
  let sessionMins = 60;
  if (durMatch) {
    const val = Number(durMatch[1]);
    sessionMins = /h/i.test(durMatch[0]) ? Math.round(val * 60) : Math.round(val);
    sessionMins = Math.max(15, Math.min(360, sessionMins));
  }

  const autoSchedule = /\b(auto|schedule|plan|spread)\b/i.test(text);
  const title = rawName
    ? rawName
    : `${SUBJECT_META[subject].name} Study Series`;

  const nowTs = Date.now();
  const seasons: SeriesSeason[] | undefined =
    seasonCount > 0 ? buildDefaultSeasons(seasonCount, undefined, nowTs) : undefined;

  const task: StudyTask = {
    id: `task-aria-${nowTs}`,
    kind: 'task',
    title,
    subject,
    importance: 'medium',
    defaultSessionMins: sessionMins,
    plannedDays: totalSessions,
    order: snap.tasks.length + 1,
    autoBlockDefault: true,
    notes: 'Created via Kavindi offline assistant',
    checklist: [],
    status: 'active',
    createdAtISO: todayISO,
    seasons,
  };

  // Compute balanced multi-day auto-schedule preview using our improved schedulerEngine!
  const horizonDays = Math.max(14, Math.min(90, Math.ceil(totalSessions * 2.2)));
  const suggestions = autoSchedule
    ? suggestMultiDaySeriesSlots({
        slots: snap.slots,
        subject,
        dayCount: totalSessions,
        durationMins: sessionMins,
        timePreference: 'any',
        autoBlockDefault: true,
        fridayAnchor: snap.fridayAnchor,
        fridayOverrides: snap.fridayOverrides,
        scanHorizonDays: horizonDays,
        spreadAcrossWeeks: true,
        importance: 'medium',
      })
    : [];

  const bullets: string[] = [];
  if (seasons && seasons.length > 0) {
    const perSeason = Math.floor(totalSessions / seasons.length);
    const rem = totalSessions % seasons.length;
    bullets.push(
      `Seasons: ${seasons
        .map((s, idx) => `${s.title} (${perSeason + (idx < rem ? 1 : 0)} sessions)`)
        .join(' · ')}`,
    );
  }
  if (suggestions.length > 0) {
    const previewDates = suggestions
      .slice(0, 5)
      .map(
        (s, idx) =>
          `S${idx + 1}: ${s.day} ${formatShortDateISO(s.dateISO ?? todayISO)} ${formatTime12h(s.startTime)}`,
      )
      .join(' · ');
    bullets.push(
      `Balanced schedule preview: ${previewDates}${suggestions.length > 5 ? ` … +${suggestions.length - 5} more` : ''}`,
    );
  }

  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: 'Confirm Series Creation',
    text: autoSchedule
      ? `Prepared "${title}" with ${totalSessions} balanced sessions (${formatDuration(sessionMins)} each)${seasons ? ` across ${seasons.length} seasons` : ''}.`
      : `Prepared "${title}" with ${totalSessions} queued sessions${seasons ? ` across ${seasons.length} seasons` : ''}.`,
    stats: [
      { label: 'Subject', value: SUBJECT_META[subject].name, accent: 'cyan' },
      { label: 'Sessions', value: `${totalSessions} × ${formatDuration(sessionMins)}`, accent: 'blue' },
      { label: 'Seasons', value: seasons ? `${seasons.length}` : 'Single', accent: 'amber' },
      { label: 'Schedule', value: autoSchedule ? `${suggestions.length} auto-fitted` : 'Unscheduled Queue', accent: 'emerald' },
    ],
    bullets,
    buttons: [
      ...(suggestions.length > 0
        ? [
            {
              id: 'ser-auto',
              label: `Create & Auto-Schedule (${suggestions.length})`,
              tone: 'primary' as const,
              action: {
                type: 'create-series' as const,
                task,
                suggestions,
                autoSchedule: true,
              },
            },
          ]
        : []),
      {
        id: 'ser-queue',
        label: autoSchedule ? 'Create Unscheduled Instead' : 'Create Series in Queue',
        tone: suggestions.length > 0 ? ('neutral' as const) : ('primary' as const),
        action: {
          type: 'create-series',
          task,
          suggestions: [],
          autoSchedule: false,
        },
      },
    ],
    timestampMs: Date.now(),
  };
}

function findMatchingSeries(text: string, tasks: StudyTask[]): StudyTask | undefined {
  const low = text.toLowerCase();
  const activeOrAll = [...tasks].sort((a, b) =>
    a.status === b.status ? 0 : a.status === 'active' ? -1 : 1,
  );
  // Direct title inclusion
  const exact = activeOrAll.find((t) => t.title.trim().length > 2 && low.includes(t.title.toLowerCase()));
  if (exact) return exact;
  // Token overlap score
  const words = low.split(/\W+/).filter((w) => w.length >= 3);
  let best: { task: StudyTask; score: number } | null = null;
  for (const t of activeOrAll) {
    const tWords = t.title.toLowerCase().split(/\W+/).filter((w) => w.length >= 3);
    const hits = tWords.filter((tw) => words.includes(tw)).length;
    if (hits > 0 && (!best || hits > best.score)) {
      best = { task: t, score: hits };
    }
  }
  return best?.task;
}

export function processAriaCommand(
  rawInput: string,
  snap: AriaAppSnapshot,
  now: Date = new Date(),
): AriaMessage {
  const text = rawInput.trim();
  const low = text.toLowerCase();
  const todayISO = getTodayISO(now);

  // 1. Briefing / What's left / Summary
  if (
    /^(brief|briefing|summary|status|overview|plan|what'?s left|today'?s plan)/i.test(low) ||
    /\b(briefing|daily summary|what do i have today)\b/i.test(low)
  ) {
    return buildBriefingReply(snap, todayISO, now);
  }

  // 2. Projected weekly results
  if (
    /\b(project|projected|projection|predict|forecast|finish.*grade|what grade|weekly result|results?)\b/i.test(low)
  ) {
    return buildProjectedResultsReply(snap, todayISO);
  }

  // 3. Hours studied query
  if (
    /\b(how many hours|study hours|hours?.*stud|studied|how much.*stud|total hours|hours? this week|hours? last week|hours? today)\b/i.test(
      low,
    )
  ) {
    return buildHoursReply(snap, todayISO, text);
  }

  // 4. Undo
  if (/^(undo|revert|undo last)\b/i.test(low)) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Undo Last Change',
      text: 'I can revert your most recent timetable or series change.',
      buttons: [{ id: 'act-undo', label: 'Undo Last Action', tone: 'primary', action: { type: 'undo' } }],
      timestampMs: Date.now(),
    };
  }

  // 5. Theme
  if (/\b(dark mode|light mode|switch theme|toggle theme)\b/i.test(low)) {
    const wantDark = /\bdark\b/i.test(low) ? true : /\blight\b/i.test(low) ? false : !snap.isDark;
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Theme Switch',
      text: `Switch the app appearance to ${wantDark ? 'Dark' : 'Light'} Mode?`,
      buttons: [
        {
          id: 'act-theme',
          label: `Switch to ${wantDark ? 'Dark' : 'Light'} Mode`,
          tone: 'primary',
          action: { type: 'set-theme', dark: wantDark },
        },
      ],
      timestampMs: Date.now(),
    };
  }

  // 6. Focus lock ("lock phone 45m", "lock for 1h")
  if (/\b(lock phone|focus lock|start lock|lock for|block apps)\b/i.test(low)) {
    const durMatch = low.match(/(\d+(?:\.\d+)?)\s*(h|hr|hrs|hours?|m|min|mins|minutes?)/i);
    if (!durMatch) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Choose Focus Lock Duration',
        text: 'How long should I lock distracting apps right now?',
        buttons: [
          { id: 'lk-30', label: '30 mins', tone: 'neutral', action: { type: 'start-lock', durationMins: 30 } },
          { id: 'lk-45', label: '45 mins', tone: 'primary', action: { type: 'start-lock', durationMins: 45 } },
          { id: 'lk-60', label: '60 mins', tone: 'neutral', action: { type: 'start-lock', durationMins: 60 } },
          { id: 'lk-90', label: '90 mins', tone: 'neutral', action: { type: 'start-lock', durationMins: 90 } },
        ],
        timestampMs: Date.now(),
      };
    }
    const val = Number(durMatch[1]);
    const mins = Math.max(5, Math.min(360, Math.round(/^h/i.test(durMatch[2]) ? val * 60 : val)));
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Confirm Focus Lock',
      text: `Ready to start a ${formatDuration(mins)} phone focus lock?`,
      buttons: [
        {
          id: 'lk-go',
          label: `Lock Phone (${formatDuration(mins)})`,
          tone: 'primary',
          action: { type: 'start-lock', durationMins: mins },
        },
      ],
      timestampMs: Date.now(),
    };
  }

  // 7. Create a Series (with optional seasons & auto schedule)
  if (
    (/\b(add|create|make|start|new)\b/i.test(low) && /\b(series|seasons?)\b/i.test(low)) ||
    (/\bseries\b/i.test(low) && /\d+\s*sessions?/i.test(low))
  ) {
    return buildCreateSeriesReply(text, snap, todayISO);
  }

  // 8. Reschedule / Unschedule an existing Series
  if (/\b(unschedule|reschedule)\b/i.test(low) && !/\ball\b.*\bweek\b/i.test(low)) {
    const matched = findMatchingSeries(text, snap.tasks);
    if (!matched) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Which Series?',
        text: 'Tell me the name of the series you want to unschedule or reschedule.',
        bullets:
          snap.tasks.filter((t) => t.status === 'active').length > 0
            ? [
                `Active series: ${snap.tasks
                  .filter((t) => t.status === 'active')
                  .slice(0, 6)
                  .map((t) => t.title)
                  .join(', ')}`,
              ]
            : ['You have no active series yet.'],
        timestampMs: Date.now(),
      };
    }

    const linked = snap.slots.filter((s) => s.linkedTaskId === matched.id && !s.isCompleted);
    if (/\bunschedule\b/i.test(low)) {
      const schedIds = linked.filter((s) => !s.isUnscheduled).map((s) => s.id);
      if (schedIds.length === 0) {
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: matched.title,
          text: `All uncompleted sessions in "${matched.title}" are already unscheduled.`,
          timestampMs: Date.now(),
        };
      }
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: `Unschedule "${matched.title}"`,
        text: `Move ${schedIds.length} remaining scheduled session${schedIds.length === 1 ? '' : 's'} into your Queue?`,
        buttons: [
          {
            id: 'un-ser',
            label: `Unschedule All (${schedIds.length})`,
            tone: 'primary',
            action: {
              type: 'unschedule-series',
              taskId: matched.id,
              slotIds: schedIds,
              title: matched.title,
            },
          },
        ],
        timestampMs: Date.now(),
      };
    } else {
      // Reschedule remaining sessions cleanly
      const dayIndices = linked.map((s, i) => s.seriesOrder ?? s.seriesDayIndex ?? i + 1);
      if (dayIndices.length === 0) {
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: matched.title,
          text: `No uncompleted sessions found in "${matched.title}" to reschedule.`,
          timestampMs: Date.now(),
        };
      }
      const suggestions = suggestMultiDaySeriesSlots({
        slots: snap.slots.filter((s) => s.linkedTaskId !== matched.id || s.isCompleted),
        subject: matched.subject,
        dayCount: dayIndices.length,
        dayIndices,
        durationMins: matched.defaultSessionMins || 60,
        timePreference: 'any',
        autoBlockDefault: matched.autoBlockDefault ?? true,
        fridayAnchor: snap.fridayAnchor,
        fridayOverrides: snap.fridayOverrides,
        scanHorizonDays: Math.max(14, dayIndices.length * 2),
        spreadAcrossWeeks: true,
        importance: matched.importance,
      });
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: `Reschedule "${matched.title}"`,
        text: `Prepared balanced new dates for ${suggestions.length} remaining session${suggestions.length === 1 ? '' : 's'}.`,
        bullets: suggestions.slice(0, 4).map(
          (s, idx) =>
            `Session ${s.seriesDayIndex ?? idx + 1}: ${s.day} ${formatShortDateISO(s.dateISO ?? todayISO)} · ${formatTime12h(s.startTime)}`,
        ),
        buttons: [
          {
            id: 'resched-ok',
            label: `Apply Reschedule (${suggestions.length})`,
            tone: 'primary',
            action: { type: 'reschedule-series', task: matched, suggestions },
          },
          {
            id: 'resched-open',
            label: 'Open in Tasks',
            tone: 'neutral',
            action: { type: 'focus-series', taskId: matched.id },
          },
        ],
        timestampMs: Date.now(),
      };
    }
  }

  // 9. Remove / Clear / Delete sessions (single date, week, next week)
  if (/\b(remove|delete|clear|wipe)\b/i.test(low) && /\b(session|sessions|slot|slots|everything|schedule|timetable)\b/i.test(low)) {
    return buildRemoveSessionsReply(text, snap, todayISO);
  }

  // 10. Add a missed lesson
  if (/\b(add|log)\b/i.test(low) && /\bmissed\b/i.test(low)) {
    const subj = detectSubject(text) ?? 'biology';
    const durMatch = low.match(/(\d+)\s*(?:m|min|mins|minutes?|h|hr|hrs)/i);
    const dur = durMatch
      ? Math.max(15, Math.round(/h/i.test(durMatch[0]) ? Number(durMatch[1]) * 60 : Number(durMatch[1])))
      : 60;
    const isHw = /\b(homework|hw)\b/i.test(low);
    const title = `${SUBJECT_META[subj].name} ${isHw ? 'Homework' : 'Missed Recording'}`;
    const item: MissedLessonItem = {
      id: `missed-aria-${Date.now()}`,
      subject: subj,
      category: isHw ? 'homework' : 'recording',
      title,
      notes: 'Added via Kavindi assistant',
      estimatedMins: dur,
      importance: 'medium',
      autoBlockDefault: true,
      createdAtISO: todayISO,
      status: 'active',
    };
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Confirm Missed Entry',
      text: `Log "${title}" (${formatDuration(dur)}) into Missed Lessons?`,
      buttons: [
        { id: 'ms-add', label: 'Add to Missed', tone: 'primary', action: { type: 'add-missed', item } },
      ],
      timestampMs: Date.now(),
    };
  }

  // 11. Log past paper
  if (/\b(log|add|record)\b/i.test(low) && /\bpaper\b/i.test(low)) {
    const subj = detectSubject(text);
    const scoreMatch = text.match(/(\d{1,3}(?:\.\d+)?)\s*(?:%|\/\s*(\d{2,3}))?/g);
    const yearMatch = text.match(/\b(19\d{2}|20\d{2})\b/);
    if (!subj || !scoreMatch) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Paper Details Needed',
        text: 'Tell me the subject, year, and marks — e.g. "Log Biology 2023 MCQ 84%".',
        timestampMs: Date.now(),
      };
    }
    const nums = text.match(/\b(\d{1,3})\s*%?/g) ?? [];
    const scoreVal = Number(nums.map((n) => parseInt(n, 10)).find((n) => n <= 100 && n !== Number(yearMatch?.[1] ?? -1)) ?? 75);
    const format: PaperFormat = /\b(mcq|part\s*1)\b/i.test(low)
      ? 'part1'
      : /\b(essay|struct|part\s*2)\b/i.test(low)
        ? 'part2'
        : 'both';
    const year = yearMatch ? Number(yearMatch[1]) : 2023;
    const paper: PaperEntry = {
      id: `paper-aria-${Date.now()}`,
      subject: subj,
      classLabel: `${SUBJECT_META[subj].short} Past Paper`,
      paperName: `${SUBJECT_META[subj].short} ${year} Paper`,
      format,
      part1Score: format !== 'part2' ? scoreVal : undefined,
      part2Score: format !== 'part1' ? scoreVal : undefined,
      combinedPercent: scoreVal,
      date: todayISO,
      reviewStatus: 'none',
    };
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Confirm Paper Log',
      text: `Save ${SUBJECT_META[subj].name} ${year} (${format === 'part1' ? 'MCQ' : format === 'part2' ? 'Essay/Struct' : 'Full Paper'}) at ${scoreVal}%?`,
      buttons: [
        { id: 'pp-add', label: 'Save Paper Score', tone: 'primary', action: { type: 'add-paper', paper } },
      ],
      timestampMs: Date.now(),
    };
  }

  // 12. Add a single Timetable session (must check after more specific add-intents)
  if (
    /\b(add|schedule|book|put|create)\b/i.test(low) &&
    (/\b(session|slot|study|class|block)\b/i.test(low) ||
      Boolean(parseTimeRangeFromText(text)) ||
      Boolean(detectSubject(text)))
  ) {
    return buildAddSlotReply(text, snap, todayISO);
  }

  // 13. Smart Gap Filler / Bounce Back / Auto-Plan
  if (/\bsmart\s*gap\s*filler\b/i.test(low)) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Smart Gap Filler',
      text: 'Scan upcoming timetable gaps and schedule your pending missed recordings?',
      buttons: [
        { id: 'sgf-go', label: 'Run Smart Gap Filler', tone: 'primary', action: { type: 'smart-gap-filler' } },
      ],
      timestampMs: Date.now(),
    };
  }

  // 14. Syllabus unit check/toggle
  if (/\b(unit|syllabus)\b/i.test(low)) {
    const subj = detectSubject(text);
    const numMatch = low.match(/\bunit\s*(\d{1,2})\b/);
    if (subj && numMatch) {
      const unitNum = Number(numMatch[1]);
      const found = SYLLABUS_UNITS[subj].find((u) => u.number === unitNum);
      if (found) {
        const isCov = Boolean(snap.unitCoveredMap[found.id]);
        const wantCovered = /\b(uncover|unmark|uncheck|reset)\b/i.test(low) ? false : !isCov;
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: `${found.code} · ${found.title}`,
          text: `${found.code} is currently marked ${isCov ? 'Covered' : 'Not Covered'}.`,
          buttons: [
            {
              id: 'u-tog',
              label: wantCovered ? 'Mark Unit Covered' : 'Unmark Covered',
              tone: 'primary',
              action: {
                type: 'toggle-unit',
                unitId: found.id,
                covered: wantCovered,
                label: `${found.code} ${found.title}`,
              },
            },
          ],
          timestampMs: Date.now(),
        };
      }
    }

    const totalAll = (['biology', 'physics', 'chemistry'] as SubjectId[]).reduce(
      (acc, s) => acc + SYLLABUS_UNITS[s].length,
      0,
    );
    const coveredAll = (['biology', 'physics', 'chemistry'] as SubjectId[]).reduce(
      (acc, s) => acc + SYLLABUS_UNITS[s].filter((u) => snap.unitCoveredMap[u.id]).length,
      0,
    );
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Syllabus Progress',
      text: `${coveredAll} of ${totalAll} A/L syllabus units covered (${Math.round((coveredAll / Math.max(1, totalAll)) * 100)}%).`,
      stats: (['biology', 'physics', 'chemistry'] as SubjectId[]).map((s) => {
        const cov = SYLLABUS_UNITS[s].filter((u) => snap.unitCoveredMap[u.id]).length;
        return {
          label: SUBJECT_META[s].name,
          value: `${cov}/${SYLLABUS_UNITS[s].length} covered`,
          accent: s === 'biology' ? 'emerald' : s === 'physics' ? 'amber' : 'blue',
        };
      }),
      buttons: [
        { id: 'syl-go', label: 'Open Units in Tasks', tone: 'primary', action: { type: 'navigate', tab: 'planner' } },
      ],
      timestampMs: Date.now(),
    };
  }

  // 15. Goals status or quick goal add
  if (/\bgoals?\b/i.test(low)) {
    const hourTarget = low.match(/\badd\b.*?(\d+)\s*(?:hours?|hrs?|h)\b/i);
    if (hourTarget) {
      const targetVal = Math.max(1, Number(hourTarget[1]));
      const subj = detectSubject(text) ?? 'all';
      const timeframe = /\bdaily\b/i.test(low) ? 'daily' : /\bmonth/i.test(low) ? 'monthly' : 'weekly';
      const newGoal: StudyGoal = {
        id: `goal-aria-${Date.now()}`,
        title: `${targetVal}h ${timeframe} ${subj === 'all' ? 'study' : SUBJECT_META[subj].name} goal`,
        type: 'hours',
        timeframe,
        targetValue: targetVal,
        unitLabel: 'hrs',
        subject: subj,
        hoursScope: 'self-study',
        recurring: true,
        rewardCashUsd: 500,
        createdAtISO: todayISO,
      };
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Confirm New Goal',
        text: `Create ${newGoal.title}?`,
        buttons: [
          { id: 'gl-add', label: 'Create Goal', tone: 'primary', action: { type: 'add-goal', goal: newGoal } },
        ],
        timestampMs: Date.now(),
      };
    }

    const evals = evaluateStudyGoals({
      goals: snap.goals,
      todayISO,
      slots: snap.slots,
      dailyLogs: snap.dailyLogs,
      papers: snap.papers,
      tasks: snap.tasks,
      streakDays: snap.progression.streakDays,
      fridayAnchor: snap.fridayAnchor,
      fridayOverrides: snap.fridayOverrides,
    });
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: `Study Goals (${evals.length})`,
      text:
        evals.length === 0
          ? 'No active goals yet. Try saying "Add 40 hours weekly goal".'
          : `You have ${evals.filter((g) => g.isComplete).length}/${evals.length} goals completed for their current cycle.`,
      bullets: evals.slice(0, 4).map((g) => `${g.goal.title}: ${g.progressDisplay} (${g.progressPct}%)`),
      buttons: [
        { id: 'gl-open', label: 'Open Goals', tone: 'primary', action: { type: 'navigate', overlay: 'goals' } },
      ],
      timestampMs: Date.now(),
    };
  }

  // 16. Classes list
  if (/\b(my classes|list classes|show classes|classes)\b/i.test(low)) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: `Saved Classes (${snap.managedClasses.length})`,
      text:
        snap.managedClasses.length === 0
          ? 'No class entries saved under Tasks → Classes yet.'
          : `You have ${snap.managedClasses.length} saved class${snap.managedClasses.length === 1 ? '' : 'es'} and ${snap.savedTutors.length} saved tutor${snap.savedTutors.length === 1 ? '' : 's'}.`,
      bullets: snap.managedClasses.slice(0, 5).map(
        (c) => `${c.title} (${c.tutorName}) · ${c.fixtures.map((f) => `${f.day} ${formatTime12h(f.startTime)}`).join(', ')}`,
      ),
      buttons: [
        { id: 'cls-go', label: 'Open Tasks', tone: 'primary', action: { type: 'navigate', tab: 'planner' } },
      ],
      timestampMs: Date.now(),
    };
  }

  // 17. Export backup JSON
  if (/\b(export|backup)\b/i.test(low)) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Export Backup',
      text: 'Download a full offline JSON backup of your timetable, series, classes, tutors, papers, and wealth?',
      buttons: [
        { id: 'exp-go', label: 'Download Backup JSON', tone: 'primary', action: { type: 'export-backup' } },
      ],
      timestampMs: Date.now(),
    };
  }

  // 18. Navigation commands
  if (/\b(open|go to|show|view)\b/i.test(low)) {
    if (/\btimetable|schedule|calendar\b/i.test(low)) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        text: 'Opening your Weekly Timetable.',
        buttons: [{ id: 'nv-tt', label: 'Go to Timetable', tone: 'primary', action: { type: 'navigate', tab: 'timetable' } }],
        timestampMs: Date.now(),
      };
    }
    if (/\btask|tasks|series|planner\b/i.test(low)) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        text: 'Opening Tasks & Series.',
        buttons: [{ id: 'nv-pl', label: 'Go to Tasks', tone: 'primary', action: { type: 'navigate', tab: 'planner' } }],
        timestampMs: Date.now(),
      };
    }
    if (/\bmissed\b/i.test(low)) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        text: 'Opening Missed Lessons.',
        buttons: [{ id: 'nv-ms', label: 'Go to Missed', tone: 'primary', action: { type: 'navigate', tab: 'missed' } }],
        timestampMs: Date.now(),
      };
    }
    if (/\bpaper|papers\b/i.test(low)) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        text: 'Opening Past Papers.',
        buttons: [{ id: 'nv-pp', label: 'Go to Papers', tone: 'primary', action: { type: 'navigate', tab: 'papers' } }],
        timestampMs: Date.now(),
      };
    }
    if (/\bcountdown|exam\b/i.test(low)) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        text: 'Opening Exam Countdown.',
        buttons: [{ id: 'nv-cd', label: 'Open Exam Countdown', tone: 'primary', action: { type: 'navigate', overlay: 'countdown' } }],
        timestampMs: Date.now(),
      };
    }
    if (/\bauto\s*plan\b/i.test(low)) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        text: 'Opening Auto-Plan Day.',
        buttons: [{ id: 'nv-ap', label: 'Open Auto-Plan Day', tone: 'primary', action: { type: 'navigate', overlay: 'auto-plan' } }],
        timestampMs: Date.now(),
      };
    }
    if (/\bbounce\s*back\b/i.test(low)) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        text: 'Opening Bounce Back recovery planner.',
        buttons: [{ id: 'nv-bb', label: 'Open Bounce Back', tone: 'primary', action: { type: 'navigate', overlay: 'bounce-back' } }],
        timestampMs: Date.now(),
      };
    }
    if (/\bappearance|theme|glass\b/i.test(low)) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        text: 'Opening Appearance Studio.',
        buttons: [{ id: 'nv-ap2', label: 'Open Appearance', tone: 'primary', action: { type: 'navigate', overlay: 'appearance' } }],
        timestampMs: Date.now(),
      };
    }
  }

  // Fallback — helpful guide with clickable quick examples
  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: "Ayubowan! I'm Kavindi",
    text: "I didn't catch a specific action for that yet, but I work 100% offline across your whole app. Try one of these or rephrase what you want:",
    bullets: [
      'Briefing · "How many hours have I studied this week?" · "Projected weekly results"',
      '"Add a physics session from 2am to 4am on Tuesday this week"',
      '"Add a series named Bio Unit 4 with 10 sessions with 2 seasons auto schedule"',
      '"Remove all sessions this week" · "Lock phone 45m" · "Log bio 2023 mcq 85%"',
    ],
    buttons: [
      { id: 'hp-br', label: 'Briefing', tone: 'primary', action: { type: 'send-prompt', prompt: 'briefing' } },
      { id: 'hp-hr', label: 'Hours This Week', tone: 'neutral', action: { type: 'send-prompt', prompt: 'how many hours have i studied this week' } },
      { id: 'hp-pr', label: 'Projected Results', tone: 'neutral', action: { type: 'send-prompt', prompt: 'projected weekly results' } },
    ],
    timestampMs: Date.now(),
  };
}
