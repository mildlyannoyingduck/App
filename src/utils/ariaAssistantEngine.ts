import { SUBJECT_META, SYLLABUS_UNITS, isSchoolSlot } from '../data/previewData';
import {
  AbilityId,
  CrestFrameId,
  CurrencyDisplayMode,
  DayCompletionLog,
  DayOfWeek,
  ExchangeRateState,
  FridayAnchor,
  FridayWeekMode,
  FridayWeekOverrides,
  KavindiProfileState,
  ManagedClassEntry,
  MissedLessonItem,
  PaperEntry,
  PaperFormat,
  ProgressionState,
  RingSkinId,
  SeriesSeason,
  SeriesTemplate,
  SlotSuggestion,
  StudyGoal,
  StudyTask,
  SubjectId,
  TabId,
  TimetableSlot,
  VaultArtifactId,
  WealthState,
  WeekPattern,
} from '../types';
import {
  AriaConversationContext,
  deriveContextFromMessage,
  enrichMessageWithIntelligence,
  normalizeNaturalCommand,
  splitCompoundCommands,
  tryHandleSmartCommand,
} from './ariaIntelligence';
export type { AriaConversationContext } from './ariaIntelligence';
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
import { formatCurrency } from './exchangeRate';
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
import {
  computeNetWorthUsd,
  getCareerRankById,
  getWealthTierForNetWorth,
  WEALTH_TIERS,
} from './wealthEngine';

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
  wealth?: WealthState;
  kavindiProfile?: KavindiProfileState;
  fxRate?: ExchangeRateState;
  userTemplates?: SeriesTemplate[];
  glassTransparency?: number;
  calmBackdrop?: boolean;
}

export type AriaAction =
  | {
      type: 'add-slot';
      slot: TimetableSlot;
    }
  | {
      type: 'move-slot';
      slotId: string;
      targetDateISO: string;
      targetDay: DayOfWeek;
      startTime: string;
      endTime: string;
      title: string;
    }
  | {
      type: 'delete-single-slot';
      slotIds: string[];
      label: string;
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
      type: 'unlock-phone';
    }
  | {
      type: 'pay-kavindi-salary';
    }
  | {
      type: 'give-kavindi-bonus';
      amountUsd: number;
    }
  | {
      type: 'set-kavindi-salary';
      amountUsd: number;
    }
  | {
      type: 'add-tutor';
      tutorName: string;
    }
  | {
      type: 'delete-tutor';
      tutorName: string;
    }
  | {
      type: 'delete-all-tutors';
    }
  | {
      type: 'delete-managed-class';
      entryId: string;
      title: string;
      removeLinkedSlots: boolean;
    }
  | {
      type: 'delete-all-classes';
      includeStandaloneClassSlots: boolean;
    }
  | {
      type: 'delete-class-fixture';
      entryId: string;
      fixtureId: string;
      label: string;
    }
  | {
      type: 'update-class-fixture-cadence';
      entryId: string;
      fixtureId: string;
      repeatPattern: WeekPattern | 'one-off';
      biweeklyAnchorISO?: string;
      specificDateISO?: string;
      label: string;
    }
  | {
      type: 'delete-all-class-slots';
    }
  | {
      type: 'skip-slot-date';
      slotId: string;
      dateISO: string;
      label: string;
    }
  | {
      type: 'delete-task';
      taskId: string;
      title: string;
    }
  | {
      type: 'complete-task';
      taskId: string;
      title: string;
    }
  | {
      type: 'delete-all-tasks';
    }
  | {
      type: 'delete-missed';
      itemId: string;
      title: string;
    }
  | {
      type: 'toggle-missed-covered';
      itemId: string;
      title: string;
      covered: boolean;
    }
  | {
      type: 'clear-all-missed';
    }
  | {
      type: 'delete-paper';
      paperId: string;
      title: string;
    }
  | {
      type: 'clear-all-papers';
    }
  | {
      type: 'delete-goal';
      goalId: string;
      title: string;
    }
  | {
      type: 'clear-all-goals';
    }
  | {
      type: 'toggle-slot-complete';
      slotId: string;
      dateISO: string;
      title: string;
    }
  | {
      type: 'set-currency-mode';
      mode: CurrencyDisplayMode;
    }
  | {
      type: 'set-kavindi-autopay';
      enabled: boolean;
    }
  | {
      type: 'set-friday-mode';
      weekMondayISO: string;
      mode: FridayWeekMode;
      label: string;
    }
  | {
      type: 'adjust-liquid-cash';
      deltaUsd: number;
      note: string;
    }
  | {
      type: 'clear-all-study-data';
    }
  | {
      type: 'batch-actions';
      actions: AriaAction[];
      label: string;
    }
  | {
      type: 'create-managed-class';
      entry: ManagedClassEntry;
      syncToTimetable: boolean;
      autoReviseLoop?: boolean;
    }
  | {
      type: 'update-managed-class';
      entry: ManagedClassEntry;
      syncToTimetable: boolean;
    }
  | {
      type: 'generate-revise-loop';
      classSlotId: string;
      title: string;
      subject: SubjectId;
      days?: number;
    }
  | {
      type: 'edit-slot';
      slotId: string;
      patch: Partial<TimetableSlot>;
      label: string;
    }
  | {
      type: 'move-slot-one-week';
      slotId: string;
      sourceDateISO: string;
      targetDateISO: string;
      startTime: string;
      endTime: string;
      label: string;
    }
  | {
      type: 'restore-skipped-date';
      slotId: string;
      dateISO: string;
      label: string;
    }
  | {
      type: 'start-focus-session';
      slotId: string;
      label: string;
    }
  | {
      type: 'restore-default-classes';
    }
  | {
      type: 'run-auto-plan-day';
      dateISO?: string;
    }
  | {
      type: 'delete-template';
      templateId: string;
      title: string;
    }
  | {
      type: 'edit-paper';
      paperId: string;
      patch: Partial<PaperEntry>;
      label: string;
    }
  | {
      type: 'adjust-goal-manual';
      goalId: string;
      delta: number;
      title: string;
    }
  | {
      type: 'clear-daily-logs';
      scope: 'today' | 'week' | 'all';
      dateISO?: string;
    }
  | {
      type: 'transfer-to-reserve';
      amountUsd: number;
    }
  | {
      type: 'refresh-fx';
    }
  | {
      type: 'buy-asset';
      kind: 'vehicle' | 'luxury';
      catalogId: string;
      label: string;
    }
  | {
      type: 'sell-asset';
      instanceId: string;
      label: string;
    }
  | {
      type: 'toggle-wishlist';
      catalogId: string;
      label: string;
    }
  | {
      type: 'set-featured-asset';
      instanceId: string;
      label: string;
    }
  | {
      type: 'unlock-ability';
      abilityId: AbilityId;
      label: string;
    }
  | {
      type: 'buy-ability-charge';
      abilityId: 'streak_shield' | 'focus_rush';
      label: string;
    }
  | {
      type: 'activate-focus-rush';
    }
  | {
      type: 'use-scholar-hourglass';
    }
  | {
      type: 'buy-cosmetic';
      kind: 'artifact' | 'ring' | 'crest' | 'gear';
      id: string;
      label: string;
    }
  | {
      type: 'equip-cosmetic';
      kind: 'artifact' | 'ring' | 'crest';
      id: VaultArtifactId | RingSkinId | CrestFrameId | null;
      label: string;
    }
  | {
      type: 'adjust-xp-crystals';
      xpDelta: number;
      crystalsDelta: number;
      note: string;
    }
  | {
      type: 'set-calm-backdrop';
      enabled: boolean;
    }
  | {
      type: 'set-glass-transparency';
      value: number;
    }
  | {
      type: 'factory-reset-all';
    }
  | {
      type: 'navigate';
      tab?: TabId;
      overlay?:
        | 'goals'
        | 'blocker'
        | 'auto-plan'
        | 'bounce-back'
        | 'countdown'
        | 'leaderboard'
        | 'appearance'
        | 'weekly-focus'
        | 'wealth'
        | 'forbes'
        | 'abilities'
        | 'permissions';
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
  nextContext?: AriaConversationContext;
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
  if (/\b(bio|biol|biolo|biology)\b/.test(low)) return 'biology';
  if (/\b(phy|phys|physics)\b/.test(low)) return 'physics';
  if (/\b(chem|chems|chemist|chemistry)\b/.test(low)) return 'chemistry';
  if (/\b(other|english|general)\b/.test(low)) return 'other';
  return undefined;
}

function parseClockToken(rawHour: string, rawMin: string | undefined, mer: string | undefined): number | null {
  let h = Number(rawHour);
  const m = rawMin ? Number(rawMin) : 0;
  if (!Number.isFinite(h) || !Number.isFinite(m) || m < 0 || m > 59) return null;
  const ap = mer?.toLowerCase();
  if (ap === 'am') {
    if (h < 1 || h > 12) return null;
    if (h === 12) h = 0;
  } else if (ap === 'pm') {
    if (h < 1 || h > 12) return null;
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
  // Range: "from 2am to 4am", "2:30pm - 5pm", "14:00 to 16:30", "7pm to 9"
  const rangeRegex =
    /(from\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:to|-|–|until)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?!\s*(?:sessions?|seasons?|days?|hours?|hrs?|mins?|minutes?|%|papers?|marks?|units?|weeks?|years?|yrs?)\b)/gi;
  let rangeMatch: RegExpExecArray | null;
  while ((rangeMatch = rangeRegex.exec(text)) !== null) {
    const [, hasFrom, h1, m1, mer1, h2, m2, mer2] = rangeMatch;
    const hasTimeSignal = Boolean(hasFrom || mer1 || mer2 || m1 || m2);
    const n1 = Number(h1);
    const n2 = Number(h2);
    // Skip bare numeric spans like "10 to 2" or "2-4" unless time signal is explicit
    if (!hasTimeSignal) continue;
    // Bidirectional meridiem inheritance
    let resolvedMer1 = mer1?.toLowerCase();
    let resolvedMer2 = mer2?.toLowerCase();
    if (!resolvedMer1 && resolvedMer2 && n1 <= 12 && n2 <= 12) {
      resolvedMer1 = n1 <= n2 ? resolvedMer2 : resolvedMer2 === 'pm' ? 'am' : 'pm';
    } else if (resolvedMer1 && !resolvedMer2 && n1 <= 12 && n2 <= 12) {
      if (n2 === 12) {
        resolvedMer2 = resolvedMer1 === 'am' ? 'pm' : 'am';
      } else if (n2 >= n1) {
        resolvedMer2 = resolvedMer1;
      } else if (resolvedMer1 === 'am') {
        resolvedMer2 = 'pm';
      } else {
        resolvedMer2 = 'am';
      }
    }
    const startMin = parseClockToken(h1, m1, resolvedMer1);
    const endMin = parseClockToken(h2, m2, resolvedMer2);
    if (startMin !== null && endMin !== null) {
      const startTime = minutesToHHMM(startMin);
      const endTime = minutesToHHMM(endMin);
      const dur = getDurationMinutes(startTime, endTime);
      if (dur >= 15 && dur <= 12 * 60) {
        return { startTime, endTime, durationMins: dur };
      }
    }
  }

  // Single time + optional duration: "at 7pm for 90m"
  const atMatch = text.match(/(?:at|@)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (atMatch) {
    const startMin = parseClockToken(atMatch[1], atMatch[2], atMatch[3]);
    if (startMin !== null) {
      const textWithoutClock = text.replace(atMatch[0], ' ');
      const durMatch = textWithoutClock.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/i);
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

  // Explicit ISO YYYY-MM-DD (strict calendar validation)
  const isoMatch = low.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const mo = Number(isoMatch[2]) - 1;
    const da = Number(isoMatch[3]);
    const dt = new Date(y, mo, da);
    if (dt.getFullYear() === y && dt.getMonth() === mo && dt.getDate() === da) {
      const iso = toISODate(dt);
      return {
        dateISO: iso,
        label: `${getDayOfWeek(dt)} ${formatShortDateISO(iso)}`,
        explicit: true,
      };
    }
  }

  if (/\bday\s+after\s+(?:tomorrow|tmr|tmrw|tomm?orr?ow)\b/.test(low)) {
    const d = addDaysISO(todayISO, 2);
    return {
      dateISO: d,
      label: `${getDayOfWeek(parseISODateLocal(d))} ${formatShortDateISO(d)}`,
      explicit: true,
    };
  }
  if (/\b(today|tonight)\b/.test(low)) {
    return { dateISO: todayISO, label: `Today (${formatShortDateISO(todayISO)})`, explicit: true };
  }
  if (/\b(tomorrow|tmr|tmrw|tomm?orr?ow|tommorow)\b/.test(low)) {
    const d = addDaysISO(todayISO, 1);
    return { dateISO: d, label: `Tomorrow (${formatShortDateISO(d)})`, explicit: true };
  }
  if (/\b(yesterday|yestarday)\b/.test(low)) {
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

  // Month + Day e.g. "Dec 26", "26 Dec", "23rd December" (reject rollover like 31 Feb)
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
      let cand = new Date(year, monthIdx, dayNum);
      if (cand.getMonth() !== monthIdx || cand.getDate() !== dayNum) {
        // Invalid calendar date (e.g., Feb 31) — ignore instead of rolling over
      } else {
        if (cand.getTime() < baseDate.getTime() - 180 * 86400000) {
          year += 1;
          cand = new Date(year, monthIdx, dayNum);
        }
        const d = toISODate(cand);
        return {
          dateISO: d,
          label: `${getDayOfWeek(cand)} ${formatShortDateISO(d)}`,
          explicit: true,
        };
      }
    }
  }

  // Ordinal date like "23rd" / "23rd, Tuesday" — ignore ordinals describing sessions/seasons/units/etc.
  const ordMatch = low.match(
    /\b(\d{1,2})(?:st|nd|rd|th)\b(?!\s+(?:session|season|part|unit|paper|hour|min|minute|floor|time|attempt|try|class|week|day)\b)/,
  );
  if (ordMatch) {
    const targetDom = Number(ordMatch[1]);
    if (targetDom >= 1 && targetDom <= 31) {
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

  // Named weekday + "this week" / "next week" / "next <weekday>" / default upcoming
  const wdMatch = WEEKDAY_MAP.find((w) =>
    w.aliases.some((a) => new RegExp(`\\b${a}\\b`, 'i').test(low)),
  );
  if (wdMatch) {
    const thisMon = getMondayISOForDate(todayISO);
    const nextWeekdayPattern = new RegExp(`\\bnext\\s+(?:${wdMatch.aliases.join('|')})\\b`, 'i');
    if (/\bnext\s+week\b/.test(low)) {
      const d = addDaysISO(thisMon, 7 + wdMatch.offsetFromMon);
      return {
        dateISO: d,
        label: `${wdMatch.dow} ${formatShortDateISO(d)} (next week)`,
        explicit: true,
      };
    }
    if (nextWeekdayPattern.test(low)) {
      const d = addDaysISO(thisMon, 7 + wdMatch.offsetFromMon);
      return {
        dateISO: d,
        label: `${wdMatch.dow} ${formatShortDateISO(d)} (next ${wdMatch.dow})`,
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
  const namedMatch = text.match(/(?:named|called|titled)\s+["']?([^"']+?)["']?(?=\s+(?:from|on|at|for|this|next|$))/i);

  // If key details are vague, ask first instead of guessing silently!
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
          id: 'tm-4-6',
          label: '4:00 PM – 6:00 PM',
          tone: 'primary',
          action: {
            type: 'send-prompt',
            prompt: `add ${subject ?? 'biology'} session from 4pm to 6pm on ${parsedDate.dateISO}`,
          },
        },
        {
          id: 'tm-7-9',
          label: '7:00 PM – 9:00 PM',
          tone: 'neutral',
          action: {
            type: 'send-prompt',
            prompt: `add ${subject ?? 'biology'} session from 7pm to 9pm on ${parsedDate.dateISO}`,
          },
        },
        {
          id: 'tm-2-4a',
          label: '2:00 AM – 4:00 AM',
          tone: 'neutral',
          action: {
            type: 'send-prompt',
            prompt: `add ${subject ?? 'physics'} session from 2am to 4am on ${parsedDate.dateISO}`,
          },
        },
      ],
      timestampMs: Date.now(),
    };
  }

  if (!subject && !namedMatch) {
    const tLabel = `${formatTime12h(timeRange.startTime)} to ${formatTime12h(timeRange.endTime)}`;
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Which Subject?',
      text: `Which subject should I book for ${tLabel} on ${parsedDate.label}?`,
      buttons: (['biology', 'physics', 'chemistry', 'other'] as SubjectId[]).map((s, idx) => ({
        id: `subj-${s}`,
        label: SUBJECT_META[s].name,
        tone: idx === 0 ? ('primary' as const) : ('neutral' as const),
        action: {
          type: 'send-prompt' as const,
          prompt: `add ${s} session from ${formatTime12h(timeRange.startTime)} to ${formatTime12h(timeRange.endTime)} on ${parsedDate.dateISO}`,
        },
      })),
      timestampMs: Date.now(),
    };
  }

  const finalSubject: SubjectId = subject ?? 'other';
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

  const warnings: string[] = [];
  if (conflicts.length > 0) {
    warnings.push(
      `Overlaps with: ${conflicts.map((c) => `${c.title} (${formatTime12h(c.startTime)}–${formatTime12h(c.endTime)})`).join(', ')}`,
    );
  }
  if (timeRange.durationMins > 8 * 60) {
    warnings.push(
      `Unusually long block (${formatDuration(timeRange.durationMins)}). Double-check AM/PM before confirming.`,
    );
  }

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
    title: conflicts.length > 0 ? 'Confirm Session (Conflict Detected)' : 'Confirm New Timetable Session',
    text:
      conflicts.length > 0
        ? `Ready to add "${title}" on ${parsedDate.label}, though it overlaps an existing block.`
        : `No conflicts found! Ready to add "${title}" on ${parsedDate.label}.`,
    stats: [
      { label: 'Subject', value: SUBJECT_META[finalSubject].name, accent: 'cyan' },
      { label: 'Date', value: parsedDate.label, accent: 'blue' },
      { label: 'Time', value: `${formatTime12h(timeRange.startTime)} – ${formatTime12h(timeRange.endTime)}`, accent: 'emerald' },
      { label: 'Duration', value: formatDuration(timeRange.durationMins), accent: 'amber' },
    ],
    bullets: warnings.length > 0 ? warnings : undefined,
    buttons: [
      {
        id: 'add-confirm',
        label: conflicts.length > 0 ? 'Add Anyway' : 'Add to Timetable',
        tone: 'primary',
        action: { type: 'add-slot', slot: newSlot },
      },
      ...(conflicts.length > 0
        ? [{ id: 'add-gaps', label: 'Find Free Gaps', tone: 'neutral' as const, action: { type: 'send-prompt' as const, prompt: `when am i free on ${parsedDate.dateISO}` } }]
        : []),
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

function formatSnapMoney(
  amountUsd: number,
  snap: AriaAppSnapshot,
  compact = false,
  signed = false,
): string {
  const mode = snap.wealth?.currencyMode;
  const rate = snap.fxRate !== undefined ? snap.fxRate.usdToLkr : undefined;
  return formatCurrency(amountUsd, { mode, rate, compact, signed });
}

function parseMoneyAmountUsd(text: string, snap: AriaAppSnapshot): number | null {
  const cleaned = text.replace(/,/g, '');
  // First prefer explicit currency marker or k/m suffix
  const explicitMatch =
    cleaned.match(/(?:\$|usd\s*)(\d+(?:\.\d+)?)\s*(k|m|million|thousand)?\b/i) ??
    cleaned.match(/(?:rs\.?|lkr)\s*(\d+(?:\.\d+)?)\s*(k|m|million|thousand)?\b/i) ??
    cleaned.match(/\b(\d+(?:\.\d+)?)\s*(k|m|million|thousand|usd|lkr|rs\.?)\b/i);

  const fallbackMatch = !explicitMatch
    ? cleaned.match(
        /\b(\d+(?:\.\d+)?)\b(?!\s*(?:days?|hours?|hrs?|h|mins?|minutes?|m|%|sessions?|seasons?|years?|yrs?|am|pm)\b)/i,
      )
    : null;

  const chosen = explicitMatch ?? fallbackMatch;
  if (!chosen) return null;

  let val = Number(chosen[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const suffix = chosen[2]?.toLowerCase();
  if (suffix === 'k' || suffix === 'thousand') val *= 1_000;
  if (suffix === 'm' || suffix === 'million') val *= 1_000_000;
  const explicitLkr = /\b(?:rs\.?|lkr)\b/i.test(text);
  const rate = snap.fxRate?.usdToLkr;
  if (explicitLkr && rate && rate > 10) {
    val = Math.round(val / rate);
  }
  const rounded = Math.round(val);
  if (rounded < 1) return null;
  return Math.max(25, Math.min(25_000_000, rounded));
}

function buildWealthStatusReply(snap: AriaAppSnapshot): AriaMessage {
  if (!snap.wealth) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Wealth Hub',
      text: 'Open the Wealth Hub to view your Net Worth, Forbes World Ranking, and USD / LKR conversion.',
      buttons: [
        { id: 'w-open', label: 'Open Wealth Hub', tone: 'primary', action: { type: 'navigate', overlay: 'wealth' } },
      ],
      timestampMs: Date.now(),
    };
  }
  const nw = computeNetWorthUsd(snap.wealth);
  const tier = getWealthTierForNetWorth(nw);
  const nextTier = WEALTH_TIERS[tier.order + 1] ?? null;
  const career = getCareerRankById(snap.wealth.employment.currentRankId);

  const bullets: string[] = [
    nextTier
      ? `Next Wealth Tier: ${nextTier.name} (${formatSnapMoney(Math.max(0, nextTier.minNetWorthUsd - nw), snap, true)} to go)`
      : 'Top Wealth Tier Unlocked: Zenith Sovereign',
  ];
  if (snap.kavindiProfile) {
    bullets.push(
      `${snap.kavindiProfile.fullName}: Net Worth ${formatSnapMoney(snap.kavindiProfile.netWorthUsd, snap, true)} · Salary ${formatSnapMoney(snap.kavindiProfile.dailySalaryUsd, snap)}/day`,
    );
  }
  bullets.push(
    `Portfolio Assets: ${snap.wealth.ownedAssets.length} owned · Currency Display: ${(snap.wealth.currencyMode ?? 'usd').toUpperCase()}`,
  );

  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: `Wealth & Forbes · ${tier.name}`,
    text: `Your total Net Worth stands at ${formatSnapMoney(nw, snap)} (${career.title}).`,
    stats: [
      { label: 'Net Worth', value: formatSnapMoney(nw, snap, true), accent: 'emerald' },
      { label: 'Liquid Cash', value: formatSnapMoney(snap.wealth.liquidCashUsd, snap, true), accent: 'cyan' },
      { label: 'Career Rank', value: career.title, accent: 'amber' },
      { label: 'Reserved Vault', value: formatSnapMoney(snap.wealth.reservedEndowmentUsd, snap, true), accent: 'blue' },
    ],
    bullets,
    buttons: [
      { id: 'w-hub', label: 'Open Wealth Hub', tone: 'primary', action: { type: 'navigate', overlay: 'wealth' } },
      { id: 'w-forbes', label: 'Open Forbes List', tone: 'neutral', action: { type: 'navigate', overlay: 'forbes' } },
    ],
    timestampMs: Date.now(),
  };
}

function buildKavindiPayrollReply(text: string, snap: AriaAppSnapshot, todayISO: string): AriaMessage {
  const kp = snap.kavindiProfile;
  if (!kp) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Kavindi Profile',
      text: 'Tap my avatar or Info (i) at the top of chat to inspect my full profile, salary, and net worth.',
      timestampMs: Date.now(),
    };
  }
  const low = text.toLowerCase();
  const parsedAmt = parseMoneyAmountUsd(text, snap);

  // Set / Adjust daily salary
  if (/\b(set|change|update|make|adjust|raise|increase|lower|reduce)\b/i.test(low) && /\bsalary|pay|wage|rate\b/i.test(low)) {
    if (!parsedAmt) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Adjust My Daily Salary',
        text: `My current daily salary is ${formatSnapMoney(kp.dailySalaryUsd, snap)}/day. Which new daily rate would you like to set?`,
        buttons: [
          { id: 'sal-250', label: formatSnapMoney(250, snap), tone: 'neutral', action: { type: 'set-kavindi-salary', amountUsd: 250 } },
          { id: 'sal-500', label: formatSnapMoney(500, snap), tone: 'primary', action: { type: 'set-kavindi-salary', amountUsd: 500 } },
          { id: 'sal-1000', label: formatSnapMoney(1000, snap), tone: 'neutral', action: { type: 'set-kavindi-salary', amountUsd: 1000 } },
          { id: 'sal-2500', label: formatSnapMoney(2500, snap), tone: 'neutral', action: { type: 'set-kavindi-salary', amountUsd: 2500 } },
        ],
        timestampMs: Date.now(),
      };
    }
    const clamped = Math.max(25, Math.min(25_000, parsedAmt));
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Confirm Daily Salary Update',
      text: `Update ${kp.fullName}'s daily salary from ${formatSnapMoney(kp.dailySalaryUsd, snap)} to ${formatSnapMoney(clamped, snap)}/day?`,
      buttons: [
        {
          id: 'sal-apply',
          label: `Set ${formatSnapMoney(clamped, snap)}/day`,
          tone: 'primary',
          action: { type: 'set-kavindi-salary', amountUsd: clamped },
        },
      ],
      timestampMs: Date.now(),
    };
  }

  // Bonus
  if (/\b(bonus|tip|reward)\b/i.test(low)) {
    if (!parsedAmt) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Send Appreciation Bonus',
        text: `How much of a bonus would you like to send ${kp.fullName}?`,
        buttons: [
          { id: 'bon-500', label: `Send ${formatSnapMoney(500, snap)}`, tone: 'neutral', action: { type: 'give-kavindi-bonus', amountUsd: 500 } },
          { id: 'bon-2500', label: `Send ${formatSnapMoney(2500, snap)}`, tone: 'primary', action: { type: 'give-kavindi-bonus', amountUsd: 2500 } },
          { id: 'bon-10k', label: `Send ${formatSnapMoney(10000, snap)}`, tone: 'neutral', action: { type: 'give-kavindi-bonus', amountUsd: 10000 } },
        ],
        timestampMs: Date.now(),
      };
    }
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Confirm Bonus Transfer',
      text: `Send a ${formatSnapMoney(parsedAmt, snap)} bonus from your Liquid Cash to ${kp.fullName}?`,
      buttons: [
        {
          id: 'bon-ok',
          label: `Send ${formatSnapMoney(parsedAmt, snap)} Bonus`,
          tone: 'primary',
          action: { type: 'give-kavindi-bonus', amountUsd: parsedAmt },
        },
      ],
      timestampMs: Date.now(),
    };
  }

  // Pay today's salary
  if (/\b(pay|send|give)\b/i.test(low) && /\b(salary|kavindi|wage|payroll|today)\b/i.test(low)) {
    const paidToday = kp.lastPaidDateISO === todayISO;
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: paidToday ? 'Already Paid Today' : 'Confirm Daily Salary Payout',
      text: paidToday
        ? `Today's daily salary (${formatSnapMoney(kp.dailySalaryUsd, snap)}) is already settled. Would you like to send a bonus or adjust the daily rate instead?`
        : `Pay ${kp.fullName}'s daily salary of ${formatSnapMoney(kp.dailySalaryUsd, snap)} from your Liquid Cash?`,
      buttons: paidToday
        ? [
            { id: 'pay-bon', label: `Send ${formatSnapMoney(500, snap)} Bonus`, tone: 'primary', action: { type: 'give-kavindi-bonus', amountUsd: 500 } },
            { id: 'pay-forbes', label: 'View Forbes Rank', tone: 'neutral', action: { type: 'navigate', overlay: 'forbes' } },
          ]
        : [
            { id: 'pay-go', label: `Pay ${formatSnapMoney(kp.dailySalaryUsd, snap)} Today`, tone: 'primary', action: { type: 'pay-kavindi-salary' } },
          ],
      timestampMs: Date.now(),
    };
  }

  // General Kavindi salary / net worth query
  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: `${kp.fullName} · Payroll & Stats`,
    text: `I work under your study workspace as your ${kp.role} (Age ${kp.age}, ${kp.location}). Tap my header photo or Info (i) anytime for the full profile page.`,
    stats: [
      { label: 'Daily Salary', value: `${formatSnapMoney(kp.dailySalaryUsd, snap)}/day`, accent: 'emerald' },
      { label: 'Kavindi Net Worth', value: formatSnapMoney(kp.netWorthUsd, snap, true), accent: 'cyan' },
      { label: 'Days Employed', value: `${kp.daysEmployed} days`, accent: 'amber' },
      { label: 'Today Status', value: kp.lastPaidDateISO === todayISO ? 'Settled' : 'Pending', accent: kp.lastPaidDateISO === todayISO ? 'emerald' : 'blue' },
    ],
    buttons: [
      ...(kp.lastPaidDateISO !== todayISO
        ? [{ id: 'kv-pay', label: `Pay ${formatSnapMoney(kp.dailySalaryUsd, snap)} Today`, tone: 'primary' as const, action: { type: 'pay-kavindi-salary' as const } }]
        : []),
      { id: 'kv-bon', label: `Bonus ${formatSnapMoney(500, snap)}`, tone: 'neutral', action: { type: 'give-kavindi-bonus', amountUsd: 500 } },
      { id: 'kv-forbes', label: 'Open Forbes List', tone: 'neutral', action: { type: 'navigate', overlay: 'forbes' } },
    ],
    timestampMs: Date.now(),
  };
}

function buildFreeGapsReply(text: string, snap: AriaAppSnapshot, todayISO: string, now: Date): AriaMessage {
  const parsed = parseDateFromText(text, todayISO);
  const resolver = getResolver(snap);
  const daySlots = getActiveSlotsForExactDate(snap.slots, parsed.dateISO, resolver)
    .map((s) => ({
      start: Math.max(0, toMinutes(s.startTime)),
      end: Math.min(1440, toMinutes(s.startTime) + getEffectiveDurationMinutes(s)),
      title: s.title,
    }))
    .sort((a, b) => a.start - b.start);

  const isToday = parsed.dateISO === todayISO;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const windowStart = isToday ? Math.max(6 * 60, Math.ceil(nowMin / 15) * 15) : 6 * 60;
  const windowEnd = 23 * 60 + 30;

  let cursor = windowStart;
  const gaps: Array<{ start: number; end: number; dur: number }> = [];
  for (const s of daySlots) {
    if (s.end <= cursor) continue;
    if (s.start > cursor) {
      const gapEnd = Math.min(s.start, windowEnd);
      if (gapEnd - cursor >= 30) {
        gaps.push({ start: cursor, end: gapEnd, dur: gapEnd - cursor });
      }
    }
    cursor = Math.max(cursor, s.end);
    if (cursor >= windowEnd) break;
  }
  if (cursor < windowEnd && windowEnd - cursor >= 30) {
    gaps.push({ start: cursor, end: windowEnd, dur: windowEnd - cursor });
  }

  const totalFree = gaps.reduce((acc, g) => acc + g.dur, 0);
  const largest = gaps.reduce((best, g) => (g.dur > best.dur ? g : best), gaps[0] ?? { start: windowStart, end: windowStart, dur: 0 });

  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: `Open Gaps · ${parsed.label}`,
    text:
      gaps.length === 0
        ? `No 30m+ open gaps remain on ${parsed.label} between ${formatTime12h(minutesToHHMM(windowStart))} and 11:30 PM.`
        : `Found ${gaps.length} open window${gaps.length === 1 ? '' : 's'} totaling ${formatDuration(totalFree)} on ${parsed.label}.`,
    stats: [
      { label: 'Free Time Total', value: formatDuration(totalFree), accent: 'emerald' },
      { label: 'Open Windows', value: `${gaps.length}`, accent: 'cyan' },
      { label: 'Largest Gap', value: largest.dur > 0 ? formatDuration(largest.dur) : 'None', accent: 'amber' },
      { label: 'Booked Blocks', value: `${daySlots.length}`, accent: 'blue' },
    ],
    bullets: gaps.slice(0, 6).map(
      (g) => `${formatTime12h(minutesToHHMM(g.start))} – ${formatTime12h(minutesToHHMM(g.end))} (${formatDuration(g.dur)})`,
    ),
    buttons: [
      { id: 'gap-auto', label: 'Auto-Plan Day', tone: 'primary', action: { type: 'navigate', overlay: 'auto-plan' } },
      { id: 'gap-tt', label: 'Open Timetable', tone: 'neutral', action: { type: 'navigate', tab: 'timetable' } },
    ],
    timestampMs: Date.now(),
  };
}

function buildMoveSingleSlotReply(text: string, snap: AriaAppSnapshot, todayISO: string): AriaMessage {
  const subj = detectSubject(text);
  const resolver = getResolver(snap);

  // Split around "to <newTime/newDay>" if present so source date & target time don't collide
  const toSplit = text.split(/\bto\b/i);
  const sourceHint = toSplit[0] ?? text;
  const targetHint = toSplit.length > 1 ? toSplit.slice(1).join(' to ') : text;

  const sourceDate = parseDateFromText(sourceHint, todayISO);
  const targetDateParsed = parseDateFromText(targetHint, todayISO);
  const targetDateISO = targetDateParsed.explicit ? targetDateParsed.dateISO : sourceDate.dateISO;
  const targetDateLabel = targetDateParsed.explicit ? targetDateParsed.label : sourceDate.label;

  const candidates = getActiveSlotsForExactDate(snap.slots, sourceDate.dateISO, resolver)
    .filter((s) => !s.isUnscheduled)
    .filter((s) => (!subj ? true : s.subject === subj))
    .filter((s) => {
      if (subj) return true;
      const words = sourceHint
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length >= 3 && !['move', 'shift', 'postpone', 'session', 'today', 'tomorrow', 'from', 'the', 'this', 'week', 'next'].includes(w));
      return words.length > 0 && words.some((w) => s.title.toLowerCase().includes(w));
    });

  if (candidates.length === 0) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Session Not Found',
      text: `I couldn't find a matching${subj ? ` ${SUBJECT_META[subj].name}` : ''} session on ${sourceDate.label} to move.`,
      buttons: [
        { id: 'mv-tt', label: 'View Timetable', tone: 'primary', action: { type: 'navigate', tab: 'timetable' } },
      ],
      timestampMs: Date.now(),
    };
  }

  // Disambiguate when multiple sessions match on the same date!
  if (candidates.length > 1) {
    const targetPhrase = toSplit.length > 1 ? ` to ${targetHint.trim()}` : '';
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: `Which Session Should I Move?`,
      text: `I found ${candidates.length} matching sessions on ${sourceDate.label}. Tap the exact one you want to reschedule:`,
      buttons: candidates.slice(0, 4).map((c, idx) => ({
        id: `mv-pick-${idx}`,
        label: `${c.title} (${formatTime12h(c.startTime)})`,
        tone: idx === 0 ? ('primary' as const) : ('neutral' as const),
        action: {
          type: 'send-prompt' as const,
          prompt: `move ${c.title} on ${sourceDate.dateISO}${targetPhrase}`,
        },
      })),
      timestampMs: Date.now(),
    };
  }

  const picked = candidates[0];
  const origDur = Math.max(15, getDurationMinutes(picked.startTime, picked.endTime));

  // Parse target time: range ("8pm to 10pm") or single clock ("to 8pm")
  let newStart = '';
  let newEnd = '';
  const range = parseTimeRangeFromText(targetHint);
  if (range) {
    newStart = range.startTime;
    newEnd = range.endTime;
  } else {
    const singleClk = targetHint.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
    if (singleClk) {
      const m = parseClockToken(singleClk[1], singleClk[2], singleClk[3]);
      if (m !== null) {
        newStart = minutesToHHMM(m);
        newEnd = minutesToHHMM((m + origDur) % 1440);
      }
    }
  }

  if (!newStart) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: `Move "${picked.title}"`,
      text: `What exact time (with AM/PM) should I move "${picked.title}" (currently ${formatTime12h(picked.startTime)}–${formatTime12h(picked.endTime)} on ${sourceDate.label}) to?`,
      buttons: [
        { id: 'mv-4p', label: '4:00 PM', tone: 'neutral', action: { type: 'send-prompt', prompt: `move ${picked.title} on ${sourceDate.dateISO} to 4pm` } },
        { id: 'mv-6p', label: '6:00 PM', tone: 'primary', action: { type: 'send-prompt', prompt: `move ${picked.title} on ${sourceDate.dateISO} to 6pm` } },
        { id: 'mv-8p', label: '8:00 PM', tone: 'neutral', action: { type: 'send-prompt', prompt: `move ${picked.title} on ${sourceDate.dateISO} to 8pm` } },
      ],
      timestampMs: Date.now(),
    };
  }

  // Overlap check on target date
  const targetStartMin = toMinutes(newStart);
  const targetEndMin = targetStartMin + getDurationMinutes(newStart, newEnd);
  const targetConflicts = getActiveSlotsForExactDate(snap.slots, targetDateISO, resolver).filter((s) => {
    if (s.id === picked.id) return false;
    const sStart = toMinutes(s.startTime);
    const sEnd = sStart + getEffectiveDurationMinutes(s);
    return targetStartMin < sEnd && Math.min(1440, targetEndMin) > sStart;
  });

  const warnings: string[] = [];
  if (picked.category === 'class') {
    warnings.push('Heads up: this is a class slot. Moving it changes its scheduled time.');
  }
  if (targetConflicts.length > 0) {
    warnings.push(
      `Overlaps with: ${targetConflicts.map((c) => `${c.title} (${formatTime12h(c.startTime)}–${formatTime12h(c.endTime)})`).join(', ')}`,
    );
  }

  const targetDow = getDayOfWeek(parseISODateLocal(targetDateISO));
  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: targetConflicts.length > 0 ? 'Confirm Reschedule (Overlap)' : 'Confirm Reschedule',
    text: `Move "${picked.title}" to ${targetDateLabel} from ${formatTime12h(newStart)} to ${formatTime12h(newEnd)}?`,
    stats: [
      { label: 'Session', value: picked.title, accent: 'cyan' },
      { label: 'New Date', value: targetDateLabel, accent: 'blue' },
      { label: 'New Time', value: `${formatTime12h(newStart)} – ${formatTime12h(newEnd)}`, accent: 'emerald' },
    ],
    bullets: warnings.length > 0 ? warnings : undefined,
    buttons: [
      {
        id: 'mv-apply',
        label: targetConflicts.length > 0 ? 'Move Anyway' : 'Move Session',
        tone: 'primary',
        action: {
          type: 'move-slot',
          slotId: picked.id,
          targetDateISO,
          targetDay: targetDow,
          startTime: newStart,
          endTime: newEnd,
          title: picked.title,
        },
      },
    ],
    timestampMs: Date.now(),
  };
}

function buildPapersSummaryReply(text: string, snap: AriaAppSnapshot): AriaMessage {
  const subj = detectSubject(text);
  const filtered = subj ? snap.papers.filter((p) => p.subject === subj) : snap.papers;
  if (filtered.length === 0) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Past Paper Stats',
      text: `No${subj ? ` ${SUBJECT_META[subj].name}` : ''} past papers logged yet. Try saying "Log Biology 2023 MCQ 82%".`,
      buttons: [
        { id: 'pp-go', label: 'Open Papers Tab', tone: 'primary', action: { type: 'navigate', tab: 'papers' } },
      ],
      timestampMs: Date.now(),
    };
  }
  const avgPct = Math.round(filtered.reduce((acc, p) => acc + p.combinedPercent, 0) / filtered.length);
  const distCount = filtered.filter((p) => p.combinedPercent >= 75).length;
  const pendingReview = filtered.filter((p) => p.reviewStatus === 'needs-review').length;
  const sorted = [...filtered].sort((a, b) => b.date.localeCompare(a.date));
  const latest = sorted[0];

  const bySubj = (['biology', 'physics', 'chemistry'] as SubjectId[]).map((s) => {
    const arr = snap.papers.filter((p) => p.subject === s);
    if (arr.length === 0) return `${SUBJECT_META[s].short}: —`;
    const avg = Math.round(arr.reduce((a, p) => a + p.combinedPercent, 0) / arr.length);
    return `${SUBJECT_META[s].short}: ${avg}% (${arr.length})`;
  });

  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: subj ? `${SUBJECT_META[subj].name} Paper Stats` : 'Past Paper Performance',
    text: `Across ${filtered.length} logged paper${filtered.length === 1 ? '' : 's'}, your average is ${avgPct}% (${distCount} Distinction${distCount === 1 ? '' : 's'}).`,
    stats: [
      { label: 'Average Score', value: `${avgPct}%`, accent: avgPct >= 75 ? 'emerald' : 'amber' },
      { label: 'Distinctions (75%+)', value: `${distCount}/${filtered.length}`, accent: 'cyan' },
      { label: 'Latest Paper', value: `${latest.combinedPercent}%`, accent: 'blue' },
      { label: 'Pending Review', value: `${pendingReview}`, accent: pendingReview > 0 ? 'rose' : 'emerald' },
    ],
    bullets: [
      `Subject averages: ${bySubj.join(' · ')}`,
      `Latest: ${latest.paperName} (${formatShortDateISO(latest.date)})`,
    ],
    buttons: [
      { id: 'pp-tab', label: 'Open Past Papers', tone: 'primary', action: { type: 'navigate', tab: 'papers' } },
    ],
    timestampMs: Date.now(),
  };
}

function buildMissedBacklogReply(snap: AriaAppSnapshot, todayISO: string): AriaMessage {
  const active = snap.missedItems.filter((m) => m.status === 'active');
  const covered = snap.missedItems.filter((m) => m.status === 'covered').length;
  const totalMins = active.reduce((acc, m) => acc + Math.max(15, m.estimatedMins), 0);

  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: `Missed Backlog (${active.length})`,
    text:
      active.length === 0
        ? `Your missed backlog is completely clear (${covered} covered overall).`
        : `You have ${active.length} pending missed item${active.length === 1 ? '' : 's'} totaling ${formatDuration(totalMins)}.`,
    stats: [
      { label: 'Pending Items', value: `${active.length}`, accent: active.length > 0 ? 'rose' : 'emerald' },
      { label: 'Catch-Up Needed', value: formatDuration(totalMins), accent: 'amber' },
      { label: 'Already Covered', value: `${covered}`, accent: 'cyan' },
    ],
    bullets: active.slice(0, 5).map(
      (m) =>
        `${m.title} (${SUBJECT_META[m.subject].short} · ${formatDuration(m.estimatedMins)}${m.deadlineISO ? ` · due ${formatDeadlineRelative(m.deadlineISO, todayISO)}` : ''})`,
    ),
    buttons: [
      ...(active.length > 0
        ? [{ id: 'ms-gap', label: 'Run Smart Gap Filler', tone: 'primary' as const, action: { type: 'smart-gap-filler' as const } }]
        : []),
      { id: 'ms-tab', label: 'Open Missed Tab', tone: active.length > 0 ? ('neutral' as const) : ('primary' as const), action: { type: 'navigate', tab: 'missed' } },
    ],
    timestampMs: Date.now(),
  };
}

function buildSeriesProgressReply(snap: AriaAppSnapshot, todayISO: string): AriaMessage {
  const active = snap.tasks.filter((t) => t.status === 'active');
  const completedCount = snap.tasks.filter((t) => t.status === 'completed').length;
  if (active.length === 0) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Study Series',
      text: `No active series right now (${completedCount} completed). Say "Add Bio series with 8 sessions auto schedule" to spin one up!`,
      buttons: [
        { id: 'sr-tab', label: 'Open Series Tab', tone: 'primary', action: { type: 'navigate', tab: 'planner' } },
      ],
      timestampMs: Date.now(),
    };
  }
  const doneSet = new Set<string>();
  for (const l of Object.values(snap.dailyLogs)) {
    for (const id of l.completedSlotIds) doneSet.add(id);
  }
  const bullets = active.slice(0, 5).map((t) => {
    const linked = snap.slots.filter((s) => s.linkedTaskId === t.id);
    const done = linked.filter((s) => s.isCompleted || doneSet.has(s.id)).length;
    const total = Math.max(linked.length, t.plannedDays ?? 1);
    const pct = Math.round((done / Math.max(1, total)) * 100);
    return `${t.title} (${SUBJECT_META[t.subject].short}): ${done}/${total} done (${pct}%)${t.deadlineISO ? ` · ${formatDeadlineRelative(t.deadlineISO, todayISO)}` : ''}`;
  });
  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: `Active Series (${active.length})`,
    text: `Tracking ${active.length} active study series (${completedCount} completed).`,
    bullets,
    buttons: [
      { id: 'sr-pl', label: 'Open Series Tab', tone: 'primary', action: { type: 'navigate', tab: 'planner' } },
    ],
    timestampMs: Date.now(),
  };
}

export function processAriaCommand(
  rawInput: string,
  snap: AriaAppSnapshot,
  now: Date = new Date(),
  context?: AriaConversationContext,
  _isSubCommand = false,
): AriaMessage {
  const normalized = normalizeNaturalCommand(rawInput);
  const todayISO = getTodayISO(now);

  // Compound multi-action command support (e.g. "delete chem, switch to lkr, and lock phone 45m")
  if (!_isSubCommand) {
    const parts = splitCompoundCommands(normalized);
    if (parts.length >= 2) {
      let runningCtx = context;
      const subReplies: Array<{ cmd: string; reply: AriaMessage; primaryAction?: AriaAction; primaryLabel?: string }> = [];
      for (const part of parts.slice(0, 6)) {
        const sub = processAriaCommand(part, snap, now, runningCtx, true);
        runningCtx = sub.nextContext ?? deriveContextFromMessage(sub, runningCtx, snap);
        const primaryBtn = sub.buttons?.find(
          (b) => b.action.type !== 'send-prompt' && b.tone !== 'neutral',
        ) ?? sub.buttons?.find((b) => b.action.type !== 'send-prompt');
        subReplies.push({
          cmd: part,
          reply: sub,
          primaryAction: primaryBtn?.action,
          primaryLabel: primaryBtn?.label,
        });
      }
      const executable = subReplies.filter((s) => s.primaryAction);
      if (executable.length >= 2) {
        const bullets = subReplies.map((s, i) =>
          `${i + 1}. ${s.reply.title ?? s.cmd}: ${s.primaryLabel ?? s.reply.text.slice(0, 72)}`,
        );
        const buttons: AriaActionButton[] = [
          {
            id: `batch-${Date.now()}`,
            label: `Execute All (${executable.length})`,
            tone: 'primary',
            action: {
              type: 'batch-actions',
              actions: executable.map((e) => e.primaryAction!),
              label: `${executable.length} actions`,
            },
          },
          ...executable.slice(0, 3).map((e, i) => ({
            id: `batch-sub-${Date.now()}-${i}`,
            label: e.primaryLabel ?? `Action ${i + 1}`,
            tone: 'neutral' as const,
            action: e.primaryAction!,
          })),
        ];
        return {
          id: `aria-batch-${Date.now()}`,
          role: 'aria',
          title: `Multi-Action Plan (${executable.length})`,
          text: `I understood ${executable.length} actions from your message. Run them all in one tap or pick individually (Undo reverses each step):`,
          bullets,
          buttons,
          timestampMs: Date.now(),
          nextContext: runningCtx,
        };
      }
    }

    // Smart & omnipotent command handler (follow-ups, class studio, 4-day revise, wealth/shop, what-if, cosmetics, factory reset)
    const smart = tryHandleSmartCommand(rawInput, normalized, snap, now, context);
    if (smart) {
      const enriched = enrichMessageWithIntelligence(smart, snap, todayISO);
      const nextCtx = enriched.nextContext ?? deriveContextFromMessage(enriched, context, snap);
      return { ...enriched, nextContext: nextCtx };
    }
  } else {
    const smart = tryHandleSmartCommand(rawInput, normalized, snap, now, context);
    if (smart) {
      const enriched = enrichMessageWithIntelligence(smart, snap, todayISO);
      const nextCtx = enriched.nextContext ?? deriveContextFromMessage(enriched, context, snap);
      return { ...enriched, nextContext: nextCtx };
    }
  }

  const base = processAriaCoreCommand(normalized, snap, now);
  const enriched = enrichMessageWithIntelligence(base, snap, todayISO);
  const nextContext = enriched.nextContext ?? deriveContextFromMessage(enriched, context, snap);
  return { ...enriched, nextContext };
}

function processAriaCoreCommand(
  rawInput: string,
  snap: AriaAppSnapshot,
  now: Date = new Date(),
): AriaMessage {
  const text = rawInput.trim();
  const low = text.toLowerCase();
  const todayISO = getTodayISO(now);

  // 0. Greetings / Polite Help (allow optional "kavindi" suffix)
  if (/^(hi+|hello+|hey+|ayubowan|good\s+(?:morning|afternoon|evening)|thanks?|thank\s+you|help|what\s+can\s+you\s+do|capabilities)(?:\s+kavindi)?[\s!?.]*$/i.test(low)) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: `Ayubowan! I'm ${snap.kavindiProfile?.fullName ?? 'Kavindi'}`,
      text: "I'm ready 100% offline. Ask about your study hours, open free gaps, Net Worth & Forbes rank, payroll, past papers, or tell me to add, move, or clear sessions.",
      bullets: [
        '"When am I free today?" · "My Net Worth" · "Paper averages"',
        '"Add physics 2am to 4am Tuesday" · "Move physics today to 8pm"',
        '"Pay Kavindi salary" · "Raise Kavindi salary to 500" · "Open Forbes list"',
      ],
      buttons: [
        { id: 'hi-br', label: 'Daily Briefing', tone: 'primary', action: { type: 'send-prompt', prompt: 'briefing' } },
        { id: 'hi-gaps', label: 'Free Gaps Today', tone: 'neutral', action: { type: 'send-prompt', prompt: 'when am i free today' } },
        { id: 'hi-wealth', label: 'My Net Worth', tone: 'neutral', action: { type: 'send-prompt', prompt: 'my net worth' } },
      ],
      timestampMs: Date.now(),
    };
  }

  // 0a. Global Currency Display Switch (USD / LKR / DUAL)
  if (
    /\b(currency|convert\s+(?:to|prices|everything)|switch\s+(?:to|currency)|show\s+(?:in|prices\s+in)|use\s+(?:lkr|usd|rupees|dollars))\b/i.test(low) &&
    /\b(lkr|rupees?|rs\.?|usd|dollars?|dual|both)\b/i.test(low)
  ) {
    const mode: CurrencyDisplayMode = /\b(dual|both)\b/i.test(low)
      ? 'dual'
      : /\b(lkr|rupees?|rs\.?)\b/i.test(low)
        ? 'lkr'
        : 'usd';
    const label = mode === 'dual' ? 'Dual (USD + LKR)' : mode === 'lkr' ? 'LKR (Rs)' : 'USD ($)';
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Global Currency Switch',
      text: `Switch all prices, wealth, salaries, and assistant amounts across the app to ${label}?`,
      buttons: [
        {
          id: 'cur-set',
          label: `Switch to ${label}`,
          tone: 'primary',
          action: { type: 'set-currency-mode', mode },
        },
      ],
      timestampMs: Date.now(),
    };
  }

  // 0a2. Kavindi Auto-Pay toggle
  if (/\bauto[\s-]*pay\b/i.test(low)) {
    const cur = snap.kavindiProfile?.autoPayDaily ?? false;
    const wantOn = /\b(on|enable|start|activate)\b/i.test(low)
      ? true
      : /\b(off|disable|stop|pause)\b/i.test(low)
        ? false
        : !cur;
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Kavindi Auto-Pay',
      text: `${wantOn ? 'Enable' : 'Disable'} automatic daily salary settlement from your Liquid Cash?`,
      buttons: [
        {
          id: 'ap-go',
          label: wantOn ? 'Turn Auto-Pay On' : 'Turn Auto-Pay Off',
          tone: 'primary',
          action: { type: 'set-kavindi-autopay', enabled: wantOn },
        },
      ],
      timestampMs: Date.now(),
    };
  }

  // 0a3. Adjust Liquid Cash (add/give/subtract money)
  if (
    /\b(add|give|deposit|credit|grant|subtract|deduct|remove|withdraw)\b/i.test(low) &&
    /\b(cash|money|funds|liquid|wallet|balance|dollars?|usd|lkr|rupees?|\$)\b/i.test(low) &&
    !/\b(kavindi|bonus|salary|wage|payroll|session|class)\b/i.test(low)
  ) {
    const amt = parseMoneyAmountUsd(text, snap);
    if (amt && amt > 0) {
      const isSub = /\b(subtract|deduct|remove|withdraw)\b/i.test(low);
      const delta = isSub ? -amt : amt;
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: isSub ? 'Deduct Liquid Cash' : 'Add Liquid Cash',
        text: `${isSub ? 'Subtract' : 'Add'} ${formatSnapMoney(amt, snap)} ${isSub ? 'from' : 'to'} your Liquid Cash?`,
        buttons: [
          {
            id: 'cash-adj',
            label: `${isSub ? 'Subtract' : 'Add'} ${formatSnapMoney(amt, snap, true)}`,
            tone: isSub ? 'danger' : 'primary',
            action: {
              type: 'adjust-liquid-cash',
              deltaUsd: delta,
              note: `Adjusted via Kavindi (${isSub ? '-' : '+'}${amt} USD)`,
            },
          },
        ],
        timestampMs: Date.now(),
      };
    }
  }

  // 0a4. Switch Friday Week A / Week B (Bio week / Chem-only week)
  if (/\b(week\s*a|week\s*b|bio[\s-]*week|chem[\s-]*only[\s-]*week)\b/i.test(low) && /\b(switch|set|make|change|flip)\b/i.test(low)) {
    const parsed = parseDateFromText(text, todayISO);
    const weekMon = getMondayISOForDate(parsed.dateISO);
    const mode: FridayWeekMode = /\b(week\s*b|chem[\s-]*only)\b/i.test(low) ? 'chem-only-week' : 'bio-week';
    const label = mode === 'bio-week' ? 'Week A (Bio + Chem)' : 'Week B (Chem-Only)';
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Switch Alternating Week',
      text: `Set the week of ${formatShortDateISO(weekMon)} to ${label}?`,
      buttons: [
        {
          id: 'wk-flip',
          label: `Set ${label}`,
          tone: 'primary',
          action: { type: 'set-friday-mode', weekMondayISO: weekMon, mode, label },
        },
      ],
      timestampMs: Date.now(),
    };
  }

  // 0a5. Per-day Class Fixture Cadence Update ("make friday bio biweekly", "set bio monday weekly")
  if (
    /\b(make|set|change|switch)\b/i.test(low) &&
    /\b(bi[\s-]*weekly|every\s*2\s*w|weekly|every\s*week|week\s*a|week\s*b|one[\s-]*off|once|single\s*day)\b/i.test(low) &&
    snap.managedClasses.length > 0
  ) {
    const subj = detectSubject(text);
    const wdMatch = WEEKDAY_MAP.find((w) =>
      w.aliases.some((a) => new RegExp(`\\b${a}\\b`, 'i').test(low)),
    );
    const matchingClasses = snap.managedClasses.filter((c) => {
      if (subj && c.subject !== subj) return false;
      if (wdMatch && !c.fixtures.some((f) => f.day === wdMatch.dow)) return false;
      if (!subj && !wdMatch) {
        return c.title.toLowerCase().split(/\W+/).some((w) => w.length >= 3 && low.includes(w));
      }
      return true;
    });

    if (matchingClasses.length > 0) {
      const targetPat: WeekPattern | 'one-off' = /\b(bi[\s-]*weekly|every\s*2\s*w)\b/i.test(low)
        ? 'biweekly'
        : /\bweek\s*a\b/i.test(low)
          ? 'week-a'
          : /\bweek\s*b\b/i.test(low)
            ? 'week-b'
            : /\b(one[\s-]*off|once|single\s*day)\b/i.test(low)
              ? 'one-off'
              : 'every';
      const thisMon = getMondayISOForDate(todayISO);
      const nextMon = addDaysISO(thisMon, 7);
      const startNext = /\bnext\s+week\b/i.test(low);
      const anchor = targetPat === 'biweekly' ? (startNext ? nextMon : thisMon) : undefined;
      const parsedDate = targetPat === 'one-off' ? parseDateFromText(text, todayISO) : undefined;
      const patLabel =
        targetPat === 'biweekly'
          ? `Biweekly (${startNext ? 'starts next week' : 'starts this week'})`
          : targetPat === 'week-a'
            ? 'Week A'
            : targetPat === 'week-b'
              ? 'Week B'
              : targetPat === 'one-off'
                ? `One-Off (${parsedDate?.label ?? formatShortDateISO(todayISO)})`
                : 'Weekly';

      const targetClass = matchingClasses[0];
      const matchedFixtures = wdMatch
        ? targetClass.fixtures.filter((f) => f.day === wdMatch.dow)
        : targetClass.fixtures;

      if (matchingClasses.length === 1 && matchedFixtures.length === 1) {
        const fx = matchedFixtures[0];
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: 'Update Class Day Repeat',
          text: `Change ${targetClass.title} (${fx.day} ${formatTime12h(fx.startTime)}) to ${patLabel}?`,
          buttons: [
            {
              id: 'fx-cad-go',
              label: `Set ${fx.day} → ${targetPat === 'every' ? 'Weekly' : targetPat === 'biweekly' ? 'Biweekly' : patLabel}`,
              tone: 'primary',
              action: {
                type: 'update-class-fixture-cadence',
                entryId: targetClass.id,
                fixtureId: fx.id,
                repeatPattern: targetPat,
                biweeklyAnchorISO: anchor,
                specificDateISO: parsedDate?.dateISO,
                label: `${targetClass.title} (${fx.day}) → ${patLabel}`,
              },
            },
          ],
          timestampMs: Date.now(),
        };
      }

      const pickButtons: AriaActionButton[] = [];
      for (const cls of matchingClasses.slice(0, 3)) {
        const fxs = wdMatch ? cls.fixtures.filter((f) => f.day === wdMatch.dow) : cls.fixtures;
        for (const fx of fxs.slice(0, 3)) {
          pickButtons.push({
            id: `fx-pick-${cls.id}-${fx.id}`,
            label: `${cls.title} · ${fx.day} (${formatTime12h(fx.startTime)})`,
            tone: pickButtons.length === 0 ? 'primary' : 'neutral',
            action: {
              type: 'update-class-fixture-cadence',
              entryId: cls.id,
              fixtureId: fx.id,
              repeatPattern: targetPat,
              biweeklyAnchorISO: anchor,
              specificDateISO: parsedDate?.dateISO,
              label: `${cls.title} (${fx.day}) → ${patLabel}`,
            },
          });
        }
      }
      if (pickButtons.length > 0) {
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: `Which Class Day → ${patLabel}?`,
          text: 'Tap the exact class day you want to update:',
          buttons: pickButtons.slice(0, 5),
          timestampMs: Date.now(),
        };
      }
    }
  }

  // 0a6. Mark a Timetable Session Complete ("mark physics today done", "complete bio session")
  if (
    /\b(mark|set|tick|check|complete|finish)\b/i.test(low) &&
    /\b(done|complete|completed|finished)\b/i.test(low) &&
    !/\b(series|unit|goal|missed)\b/i.test(low)
  ) {
    const subj = detectSubject(text);
    const parsed = parseDateFromText(text, todayISO);
    const resolver = getResolver(snap);
    const matches = getActiveSlotsForExactDate(snap.slots, parsed.dateISO, resolver)
      .filter((s) => !s.isUnscheduled)
      .filter((s) => (subj ? s.subject === subj : true));
    if (matches.length === 1) {
      const s = matches[0];
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Complete Session',
        text: `Mark "${s.title}" on ${parsed.label} (${formatTime12h(s.startTime)}) as done?`,
        buttons: [
          {
            id: 'slot-done',
            label: `Mark "${s.title}" Done`,
            tone: 'primary',
            action: { type: 'toggle-slot-complete', slotId: s.id, dateISO: parsed.dateISO, title: s.title },
          },
        ],
        timestampMs: Date.now(),
      };
    }
    if (matches.length > 1) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: `Which Session on ${parsed.label}?`,
        text: 'Tap the session to mark complete:',
        buttons: matches.slice(0, 5).map((s, idx) => ({
          id: `slot-dn-${idx}`,
          label: `${s.title} (${formatTime12h(s.startTime)})`,
          tone: idx === 0 ? 'primary' : 'neutral',
          action: { type: 'toggle-slot-complete', slotId: s.id, dateISO: parsed.dateISO, title: s.title },
        })),
        timestampMs: Date.now(),
      };
    }
  }

  // 0a7. Complete / Finish a Study Series
  if (/\b(complete|finish)\b/i.test(low) && /\bseries\b/i.test(low)) {
    const matched = findMatchingSeries(text, snap.tasks.filter((t) => t.status === 'active'));
    if (matched) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: `Complete "${matched.title}"?`,
        text: `Mark series "${matched.title}" as completed?`,
        buttons: [
          {
            id: 'ser-comp',
            label: `Complete "${matched.title}"`,
            tone: 'primary',
            action: { type: 'complete-task', taskId: matched.id, title: matched.title },
          },
        ],
        timestampMs: Date.now(),
      };
    }
  }

  // 0a8. Mark Missed Lesson as Covered
  if (/\b(cover|covered|mark\s+missed|finish\s+missed)\b/i.test(low) && /\bmissed\b/i.test(low)) {
    const activeMissed = snap.missedItems.filter((m) => m.status === 'active');
    const subj = detectSubject(text);
    const matches = activeMissed.filter((m) => (subj ? m.subject === subj : true));
    if (matches.length === 1) {
      const m = matches[0];
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Mark Missed Covered',
        text: `Mark "${m.title}" as caught up & covered?`,
        buttons: [
          {
            id: 'ms-cov',
            label: `Cover "${m.title}"`,
            tone: 'primary',
            action: { type: 'toggle-missed-covered', itemId: m.id, title: m.title, covered: true },
          },
        ],
        timestampMs: Date.now(),
      };
    }
    if (matches.length > 1) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Which Missed Entry?',
        text: 'Tap the missed lesson you finished:',
        buttons: matches.slice(0, 5).map((m, idx) => ({
          id: `ms-cv-${idx}`,
          label: m.title,
          tone: idx === 0 ? 'primary' : 'neutral',
          action: { type: 'toggle-missed-covered', itemId: m.id, title: m.title, covered: true },
        })),
        timestampMs: Date.now(),
      };
    }
  }

  // 0a9. Master Clean-Slate / Wipe Everything
  if (
    /\b(clean\s*slate|wipe\s*everything|reset\s*everything|delete\s*everything|clear\s*everything|remove\s*everything|wipe\s*all\s*data|factory\s*reset)\b/i.test(low)
  ) {
    const classSlotCount = snap.slots.filter((s) => s.category === 'class').length;
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Clean Slate — Confirm Wipe',
      text: `This removes ${snap.managedClasses.length} saved classes, ${classSlotCount} timetable class blocks, ${snap.slots.length} total timetable slots, ${snap.tasks.length} series, and ${snap.missedItems.length} missed items (your Wealth & Backup stay safe, and Undo is available).`,
      buttons: [
        {
          id: 'wipe-all-go',
          label: 'Wipe All Study Data',
          tone: 'danger',
          action: { type: 'clear-all-study-data' },
        },
        {
          id: 'wipe-cls-only',
          label: 'Only Delete All Classes',
          tone: 'neutral',
          action: { type: 'delete-all-classes', includeStandaloneClassSlots: true },
        },
      ],
      timestampMs: Date.now(),
    };
  }

  // 0b. Kavindi Salary / Bonus / Payroll / Profile Info
  if (
    /\b(kavindi|salary|wage|payroll|bonus|raise\s+pay)\b/i.test(low) &&
    !/\b(series|session|paper|class)\b/i.test(low)
  ) {
    return buildKavindiPayrollReply(text, snap, todayISO);
  }

  // 0c. Wealth / Net Worth / Cash / Forbes Rank (narrow "reserve" so "reserve 2 hours" doesn't collide)
  if (
    /\b(net\s*worth|wealth|liquid\s*cash|forbes|rich\s*list|billionaire|how\s*rich|bank\s*balance|my\s*money|endowment|reserve\s*vault|reserved\s*endowment|my\s*reserve)\b/i.test(low) &&
    !/\b(open|go\s+to|show|view)\s+(wealth|forbes)\b/i.test(low)
  ) {
    return buildWealthStatusReply(snap);
  }

  // 0d. Free Gaps / Availability
  if (
    /\b(free\s*time|when\s*am\s*i\s*free|open\s*gaps?|empty\s*slots?|find\s*gaps?|availability)\b/i.test(low)
  ) {
    return buildFreeGapsReply(text, snap, todayISO, now);
  }

  // 0e. Unlock phone
  if (/\b(unlock\s*phone|end\s*lock|stop\s*lock|release\s*lock|unblock\s*phone)\b/i.test(low)) {
    const active = snap.manualLockUntil > Date.now();
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Phone Focus Lock',
      text: active
        ? 'Your manual Focus Lock is currently active. Unlock your phone now?'
        : 'No manual phone lock is active right now.',
      buttons: active
        ? [{ id: 'unlk-go', label: 'Unlock Phone Now', tone: 'primary', action: { type: 'unlock-phone' } }]
        : [{ id: 'unlk-blk', label: 'Open App Blocker', tone: 'neutral', action: { type: 'navigate', overlay: 'blocker' } }],
      timestampMs: Date.now(),
    };
  }

  // 0f. Past Paper Averages & Stats (query)
  if (/\b(paper\s*averages?|average\s*score|my\s*papers|paper\s*stats|mcq\s*average|papers\s*summary)\b/i.test(low)) {
    return buildPapersSummaryReply(text, snap);
  }

  // 0g. Active Series Progress
  if (/\b(my\s*series|series\s*progress|active\s*series|list\s*series|show\s*series)\b/i.test(low)) {
    return buildSeriesProgressReply(snap, todayISO);
  }

  // 0h. Missed Lessons Backlog Query (exclude "add/log/delete/clear/remove missed")
  if (
    /\b(missed\s*lessons?|what\s*did\s*i\s*miss|backlog|pending\s*missed|show\s*missed|my\s*missed)\b/i.test(low) &&
    !/\b(add|log|record|create|delete|remove|clear|wipe|del)\b/i.test(low)
  ) {
    return buildMissedBacklogReply(snap, todayISO);
  }

  // 0i. Add / Delete / List Saved Tutors
  if (/\b(delete|remove|del|clear|wipe)\b/i.test(low) && /\btutors?\b/i.test(low)) {
    if (/\ball\b/i.test(low) || /\btutors\b/i.test(low)) {
      if (snap.savedTutors.length === 0) {
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: 'Saved Tutors',
          text: 'Your saved tutors list is already empty.',
          timestampMs: Date.now(),
        };
      }
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Delete All Saved Tutors?',
        text: `Remove all ${snap.savedTutors.length} saved tutors (${snap.savedTutors.join(', ')})?`,
        buttons: [
          { id: 'tut-clr', label: `Delete All (${snap.savedTutors.length})`, tone: 'danger', action: { type: 'delete-all-tutors' } },
        ],
        timestampMs: Date.now(),
      };
    }
    const matchedTutor = snap.savedTutors.find((t) => low.includes(t.toLowerCase()));
    if (matchedTutor) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Remove Tutor',
        text: `Delete "${matchedTutor}" from your Saved Tutors list?`,
        buttons: [
          { id: 'tut-del', label: `Delete ${matchedTutor}`, tone: 'danger', action: { type: 'delete-tutor', tutorName: matchedTutor } },
        ],
        timestampMs: Date.now(),
      };
    }
    if (snap.savedTutors.length > 0) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Which Tutor?',
        text: 'Tap the tutor you want to remove:',
        buttons: snap.savedTutors.slice(0, 6).map((t, i) => ({
          id: `tut-dp-${i}`,
          label: `Delete ${t}`,
          tone: 'danger' as const,
          action: { type: 'delete-tutor' as const, tutorName: t },
        })),
        timestampMs: Date.now(),
      };
    }
  }
  if (/\b(add|save)\s+tutor\b/i.test(low)) {
    const tutorMatch = text.match(/\btutor\s+(?:named|called)?\s*["']?(.+?)["']?$/i);
    const tutorName = tutorMatch?.[1]?.trim() ?? '';
    if (tutorName.length < 2) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Tutor Name Needed',
        text: 'Tell me the tutor’s name to save — e.g. "Add tutor Sashanka Dhanujaya".',
        timestampMs: Date.now(),
      };
    }
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: 'Save Tutor',
      text: `Save "${tutorName}" to your Saved Tutors list for the Classes tab?`,
      buttons: [
        { id: 'tut-add', label: `Save ${tutorName}`, tone: 'primary', action: { type: 'add-tutor', tutorName } },
      ],
      timestampMs: Date.now(),
    };
  }
  if (/\b(my\s*tutors|saved\s*tutors|list\s*tutors|tutors)\b/i.test(low)) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: `Saved Tutors (${snap.savedTutors.length})`,
      text:
        snap.savedTutors.length === 0
          ? 'No tutors saved yet. Say "Add tutor <name>" or add one in the Classes tab.'
          : `Saved tutors: ${snap.savedTutors.join(', ')}.`,
      buttons: [
        { id: 'tut-cls', label: 'Open Classes Tab', tone: 'primary', action: { type: 'navigate', tab: 'classes' } },
      ],
      timestampMs: Date.now(),
    };
  }

  // 0j. Move / Shift a single session (exclude multi-session series)
  if (
    /\b(move|shift|postpone|bring\s*forward)\b/i.test(low) &&
    !/\b(series|all)\b/i.test(low)
  ) {
    return buildMoveSingleSlotReply(text, snap, todayISO);
  }

  // 1. Briefing / What's left / Summary
  if (
    /^(brief|briefing|summary|status|overview|plan|what'?s left|today'?s plan)/i.test(low) ||
    /\b(briefing|daily summary|what do i have today)\b/i.test(low)
  ) {
    return buildBriefingReply(snap, todayISO, now);
  }

  // 2. Projected weekly results (exclude "paper results" unless projection keywords appear)
  if (
    /\b(project|projected|projection|predict|forecast|finish.*grade|what grade|weekly result)\b/i.test(low) ||
    (/\bresults?\b/i.test(low) && !/\bpaper\b/i.test(low))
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

  // 9. OMNIPOTENT DELETE: Baked/Saved Classes, Class Fixtures, Series, Missed, Papers, Goals, or Timetable Sessions
  if (/\b(remove|delete|del|remv|clear|wipe|cancel|drop)\b/i.test(low)) {
    const isBulkRange = /\b(all|every|everything|this\s*week|next\s*week|whole|baked|built[\s-]*in|default|preloaded)\b/i.test(low);
    const subj = detectSubject(text);
    const parsed = parseDateFromText(text, todayISO);
    const resolver = getResolver(snap);

    // 9a. Delete ALL classes (both saved Classes tab entries AND baked/standalone timetable class slots)
    if (/\bclass(?:es)?\b/i.test(low) && isBulkRange) {
      const classSlotCount = snap.slots.filter((s) => s.category === 'class').length;
      if (snap.managedClasses.length === 0 && classSlotCount === 0) {
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: 'No Classes Found',
          text: 'You have no saved classes or class blocks on the timetable right now.',
          timestampMs: Date.now(),
        };
      }
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Delete All Classes?',
        text: `Found ${snap.managedClasses.length} saved class${snap.managedClasses.length === 1 ? '' : 'es'} and ${classSlotCount} class slot${classSlotCount === 1 ? '' : 's'} on the timetable (including any baked-in weekly classes). Choose what to remove:`,
        buttons: [
          {
            id: 'del-all-cls',
            label: `Delete All Classes (${snap.managedClasses.length + classSlotCount})`,
            tone: 'danger',
            action: { type: 'delete-all-classes', includeStandaloneClassSlots: true },
          },
          ...(classSlotCount > 0
            ? [
                {
                  id: 'del-tt-cls-only',
                  label: `Clear Timetable Class Slots (${classSlotCount})`,
                  tone: 'neutral' as const,
                  action: { type: 'delete-all-class-slots' as const },
                },
              ]
            : []),
        ],
        timestampMs: Date.now(),
      };
    }

    // 9b. Delete a specific saved class OR a single day fixture inside a class ("remove friday from bio class")
    if (/\bclass(?:es)?\b/i.test(low) || (!isBulkRange && snap.managedClasses.length > 0 && subj && /\bfrom\b/i.test(low))) {
      const wdMatch = WEEKDAY_MAP.find((w) =>
        w.aliases.some((a) => new RegExp(`\\b${a}\\b`, 'i').test(low)),
      );
      const matchedManaged = snap.managedClasses.filter((c) => {
        if (subj && c.subject === subj) return true;
        return c.title
          .toLowerCase()
          .split(/\W+/)
          .some((w) => w.length >= 3 && low.includes(w));
      });

      // Single day fixture removal (e.g., "delete friday bio class" / "remove friday from bio")
      if (wdMatch && matchedManaged.length > 0) {
        const fxButtons: AriaActionButton[] = [];
        for (const cls of matchedManaged.slice(0, 3)) {
          for (const fx of cls.fixtures.filter((f) => f.day === wdMatch.dow)) {
            fxButtons.push({
              id: `del-fx-${cls.id}-${fx.id}`,
              label: `Remove ${cls.title} · ${fx.day} (${formatTime12h(fx.startTime)})`,
              tone: 'danger',
              action: {
                type: 'delete-class-fixture',
                entryId: cls.id,
                fixtureId: fx.id,
                label: `${cls.title} (${fx.day})`,
              },
            });
          }
        }
        if (fxButtons.length > 0) {
          return {
            id: `aria-${Date.now()}`,
            role: 'aria',
            title: `Remove ${wdMatch.dow} Class Fixture?`,
            text: 'Tap the exact day fixture to delete (your other days stay untouched):',
            buttons: fxButtons.slice(0, 5),
            timestampMs: Date.now(),
          };
        }
      }

      // Full managed class delete (also handles standalone baked-in class slots below!)
      const standaloneClassSlots = snap.slots.filter((s) => {
        if (s.category !== 'class') return false;
        if (subj && s.subject === subj) return true;
        return s.title
          .toLowerCase()
          .split(/\W+/)
          .some((w) => w.length >= 3 && low.includes(w));
      });

      if (matchedManaged.length > 0 || standaloneClassSlots.length > 0) {
        const buttons: AriaActionButton[] = [];
        for (const cls of matchedManaged.slice(0, 4)) {
          buttons.push({
            id: `del-mc-${cls.id}`,
            label: `Delete "${cls.title}" (${cls.fixtures.length}d)`,
            tone: 'danger',
            action: {
              type: 'delete-managed-class',
              entryId: cls.id,
              title: cls.title,
              removeLinkedSlots: true,
            },
          });
        }
        const linkedIds = new Set(matchedManaged.flatMap((c) => c.linkedSlotIds ?? []));
        const orphanSlots = standaloneClassSlots.filter((s) => !linkedIds.has(s.id) && !s.id.startsWith('cls-managed-'));
        for (const s of orphanSlots.slice(0, 4)) {
          buttons.push({
            id: `del-sc-${s.id}`,
            label: `Delete ${s.title} (${s.day} ${formatTime12h(s.startTime)})`,
            tone: 'danger',
            action: {
              type: 'delete-single-slot',
              slotIds: [s.id],
              label: `${s.title} (${s.day})`,
            },
          });
          if (parsed.explicit && !s.specificDateISO) {
            buttons.push({
              id: `skip-sc-${s.id}`,
              label: `Skip ${parsed.label} Only`,
              tone: 'neutral',
              action: {
                type: 'skip-slot-date',
                slotId: s.id,
                dateISO: parsed.dateISO,
                label: `${s.title} on ${parsed.label}`,
              },
            });
          }
        }
        if (buttons.length > 0) {
          return {
            id: `aria-${Date.now()}`,
            role: 'aria',
            title: 'Delete Class?',
            text: 'I can permanently remove saved or baked-in timetable classes (Undo is available anytime):',
            buttons: buttons.slice(0, 6),
            timestampMs: Date.now(),
          };
        }
      }

      // List all available classes to delete if user didn't name one
      const allClassSlots = snap.slots.filter((s) => s.category === 'class');
      if (snap.managedClasses.length > 0 || allClassSlots.length > 0) {
        const pickButtons: AriaActionButton[] = [];
        for (const cls of snap.managedClasses.slice(0, 3)) {
          pickButtons.push({
            id: `del-pick-mc-${cls.id}`,
            label: `Delete ${cls.title}`,
            tone: 'danger',
            action: {
              type: 'delete-managed-class',
              entryId: cls.id,
              title: cls.title,
              removeLinkedSlots: true,
            },
          });
        }
        for (const s of allClassSlots.filter((x) => !x.id.startsWith('cls-managed-')).slice(0, 3)) {
          pickButtons.push({
            id: `del-pick-sc-${s.id}`,
            label: `Delete ${s.title} (${s.day})`,
            tone: 'danger',
            action: {
              type: 'delete-single-slot',
              slotIds: [s.id],
              label: `${s.title} (${s.day})`,
            },
          });
        }
        pickButtons.push({
          id: 'del-pick-all',
          label: 'Delete ALL Classes',
          tone: 'danger',
          action: { type: 'delete-all-classes', includeStandaloneClassSlots: true },
        });
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: 'Which Class to Delete?',
          text: 'Pick a specific class or delete them all:',
          buttons: pickButtons.slice(0, 6),
          timestampMs: Date.now(),
        };
      }
    }

    // 9c. Delete Series / Tasks
    if (/\b(series|tasks?)\b/i.test(low)) {
      if (isBulkRange) {
        if (snap.tasks.length === 0) {
          return { id: `aria-${Date.now()}`, role: 'aria', title: 'No Series', text: 'You have no study series to delete.', timestampMs: Date.now() };
        }
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: 'Delete All Study Series?',
          text: `Remove all ${snap.tasks.length} study series and their linked sessions?`,
          buttons: [{ id: 'del-all-ser', label: `Delete All (${snap.tasks.length})`, tone: 'danger', action: { type: 'delete-all-tasks' } }],
          timestampMs: Date.now(),
        };
      }
      const matched = findMatchingSeries(text, snap.tasks);
      if (matched) {
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: `Delete "${matched.title}"?`,
          text: `Permanently delete series "${matched.title}" and all its linked sessions?`,
          buttons: [{ id: 'del-ser', label: `Delete "${matched.title}"`, tone: 'danger', action: { type: 'delete-task', taskId: matched.id, title: matched.title } }],
          timestampMs: Date.now(),
        };
      }
      if (snap.tasks.length > 0) {
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: 'Which Series?',
          text: 'Tap the series to delete:',
          buttons: snap.tasks.slice(0, 5).map((t, i) => ({
            id: `del-st-${i}`,
            label: `Delete ${t.title}`,
            tone: 'danger' as const,
            action: { type: 'delete-task' as const, taskId: t.id, title: t.title },
          })),
          timestampMs: Date.now(),
        };
      }
    }

    // 9d. Delete Missed Lessons
    if (/\bmissed\b/i.test(low)) {
      if (isBulkRange || snap.missedItems.length === 0) {
        if (snap.missedItems.length === 0) {
          return { id: `aria-${Date.now()}`, role: 'aria', title: 'Missed Clear', text: 'Your missed lessons list is already empty.', timestampMs: Date.now() };
        }
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: 'Clear All Missed Lessons?',
          text: `Remove all ${snap.missedItems.length} missed entries?`,
          buttons: [{ id: 'del-all-ms', label: `Clear All (${snap.missedItems.length})`, tone: 'danger', action: { type: 'clear-all-missed' } }],
          timestampMs: Date.now(),
        };
      }
      const list = snap.missedItems.filter((m) => (subj ? m.subject === subj : true));
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Delete Missed Entry',
        text: 'Tap which missed lesson to remove:',
        buttons: [
          ...list.slice(0, 4).map((m, i) => ({
            id: `del-ms-${i}`,
            label: `Delete ${m.title}`,
            tone: 'danger' as const,
            action: { type: 'delete-missed' as const, itemId: m.id, title: m.title },
          })),
          { id: 'del-ms-all', label: 'Clear All Missed', tone: 'neutral', action: { type: 'clear-all-missed' } },
        ],
        timestampMs: Date.now(),
      };
    }

    // 9e. Delete Past Papers
    if (/\bpapers?\b/i.test(low)) {
      if (isBulkRange) {
        if (snap.papers.length === 0) {
          return { id: `aria-${Date.now()}`, role: 'aria', title: 'No Papers', text: 'You have no logged past papers to delete.', timestampMs: Date.now() };
        }
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: 'Delete All Past Papers?',
          text: `Remove all ${snap.papers.length} logged past papers?`,
          buttons: [{ id: 'del-all-pp', label: `Delete All (${snap.papers.length})`, tone: 'danger', action: { type: 'clear-all-papers' } }],
          timestampMs: Date.now(),
        };
      }
      const filtered = [...snap.papers]
        .filter((p) => (subj ? p.subject === subj : true))
        .sort((a, b) => b.date.localeCompare(a.date));
      if (filtered.length > 0) {
        const wantsLatest = /\b(last|latest|recent)\b/i.test(low);
        const picks = wantsLatest ? [filtered[0]] : filtered.slice(0, 4);
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: 'Delete Past Paper?',
          text: wantsLatest ? `Delete latest paper "${filtered[0].paperName}" (${filtered[0].combinedPercent}%)?` : 'Tap the paper to delete:',
          buttons: picks.map((p, i) => ({
            id: `del-pp-${i}`,
            label: `Delete ${p.paperName} (${p.combinedPercent}%)`,
            tone: 'danger' as const,
            action: { type: 'delete-paper' as const, paperId: p.id, title: p.paperName },
          })),
          timestampMs: Date.now(),
        };
      }
    }

    // 9f. Delete Goals
    if (/\bgoals?\b/i.test(low)) {
      if (isBulkRange) {
        if (snap.goals.length === 0) {
          return { id: `aria-${Date.now()}`, role: 'aria', title: 'No Goals', text: 'You have no goals to delete.', timestampMs: Date.now() };
        }
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: 'Delete All Goals?',
          text: `Remove all ${snap.goals.length} study goals?`,
          buttons: [{ id: 'del-all-gl', label: `Delete All (${snap.goals.length})`, tone: 'danger', action: { type: 'clear-all-goals' } }],
          timestampMs: Date.now(),
        };
      }
      if (snap.goals.length > 0) {
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: 'Delete Goal',
          text: 'Tap the goal to remove:',
          buttons: snap.goals.slice(0, 5).map((g, i) => ({
            id: `del-gl-${i}`,
            label: `Delete ${g.title}`,
            tone: 'danger' as const,
            action: { type: 'delete-goal' as const, goalId: g.id, title: g.title },
          })),
          timestampMs: Date.now(),
        };
      }
    }

    // 9g. Delete single timetable slot (now supports both study sessions AND recurring class slots!)
    if (!isBulkRange) {
      const daySlots = getActiveSlotsForExactDate(snap.slots, parsed.dateISO, resolver).filter(
        (s) => !s.isUnscheduled,
      );
      const nonClassMatches = daySlots.filter((s) => {
        if (s.category === 'class') return false;
        if (subj) return s.subject === subj;
        const keywords = low
          .split(/\W+/)
          .filter((w) => w.length >= 3 && !['remove', 'delete', 'del', 'remv', 'clear', 'cancel', 'drop', 'session', 'slot', 'today', 'tomorrow', 'from', 'the', 'this', 'week', 'next'].includes(w));
        return keywords.length > 0 && keywords.some((w) => s.title.toLowerCase().includes(w));
      });
      if (nonClassMatches.length === 1) {
        const s = nonClassMatches[0];
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: 'Remove Single Session?',
          text: `Delete "${s.title}" on ${parsed.label} (${formatTime12h(s.startTime)}–${formatTime12h(s.endTime)})?`,
          buttons: [
            {
              id: 'del-one',
              label: `Delete "${s.title}" (${formatTime12h(s.startTime)})`,
              tone: 'danger',
              action: { type: 'delete-single-slot', slotIds: [s.id], label: s.title },
            },
          ],
          timestampMs: Date.now(),
        };
      }
      if (nonClassMatches.length > 1) {
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: subj ? `Which ${SUBJECT_META[subj].name} Session?` : 'Which Session?',
          text: `Found ${nonClassMatches.length} matching sessions on ${parsed.label}. Tap the one you want to delete:`,
          buttons: nonClassMatches.slice(0, 4).map((s, idx) => ({
            id: `del-pick-${idx}`,
            label: `${s.title} (${formatTime12h(s.startTime)})`,
            tone: 'danger' as const,
            action: { type: 'delete-single-slot' as const, slotIds: [s.id], label: s.title },
          })),
          timestampMs: Date.now(),
        };
      }
      // Also allow directly deleting or skipping matched recurring class slots on that date!
      const classMatches = daySlots.filter((s) => s.category === 'class' && (!subj || s.subject === subj));
      if (classMatches.length > 0 && subj) {
        const buttons: AriaActionButton[] = [];
        for (const c of classMatches.slice(0, 3)) {
          buttons.push({
            id: `del-cls-${c.id}`,
            label: `Delete ${c.title} Completely`,
            tone: 'danger',
            action: { type: 'delete-single-slot', slotIds: [c.id], label: c.title },
          });
          if (!c.specificDateISO) {
            buttons.push({
              id: `skip-cls-${c.id}`,
              label: `Skip ${parsed.label} Only`,
              tone: 'neutral',
              action: { type: 'skip-slot-date', slotId: c.id, dateISO: parsed.dateISO, label: `${c.title} on ${parsed.label}` },
            });
          }
        }
        return {
          id: `aria-${Date.now()}`,
          role: 'aria',
          title: 'Delete or Skip Class?',
          text: `Found recurring class${classMatches.length === 1 ? '' : 'es'} for ${SUBJECT_META[subj].name} on ${parsed.label}. Delete permanently or skip just this date:`,
          buttons: buttons.slice(0, 6),
          timestampMs: Date.now(),
        };
      }
    }

    if (/\b(session|sessions|slot|slots|everything|schedule|timetable|today|week)\b/i.test(low)) {
      return buildRemoveSessionsReply(text, snap, todayISO);
    }
  }

  // 10. Add a missed lesson
  if (/\b(add|log)\b/i.test(low) && /\bmissed\b/i.test(low)) {
    const subj = detectSubject(text);
    if (!subj) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Which Subject Was Missed?',
        text: 'Select the subject for this missed lesson entry:',
        buttons: (['biology', 'physics', 'chemistry', 'other'] as SubjectId[]).map((s, idx) => ({
          id: `ms-sub-${s}`,
          label: SUBJECT_META[s].name,
          tone: idx === 0 ? ('primary' as const) : ('neutral' as const),
          action: { type: 'send-prompt' as const, prompt: `${text} ${s}` },
        })),
        timestampMs: Date.now(),
      };
    }
    const durMatch = low.match(/(\d+(?:\.\d+)?)\s*(?:m|min|mins|minutes?|h|hr|hrs|hours?)\b/i);
    const dur = durMatch
      ? Math.max(15, Math.min(8 * 60, Math.round(/h/i.test(durMatch[0]) ? Number(durMatch[1]) * 60 : Number(durMatch[1]))))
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

  // 11. Log past paper (supports fractions like 42/50 -> 84%, never silently defaults to 75%)
  if (/\b(log|add|record)\b/i.test(low) && /\bpaper\b/i.test(low)) {
    const subj = detectSubject(text);
    const yearMatch = text.match(/\b(19\d{2}|20\d{2})\b/);
    const yearNum = yearMatch ? Number(yearMatch[1]) : null;
    const fracMatch = text.match(/\b(\d{1,3}(?:\.\d+)?)\s*\/\s*(\d{1,3}(?:\.\d+)?)\b/);
    const pctMatch = text.match(/\b(\d{1,3}(?:\.\d+)?)\s*%/);

    let scoreVal: number | null = null;
    if (fracMatch) {
      const got = Number(fracMatch[1]);
      const max = Number(fracMatch[2]);
      if (max > 0 && got >= 0 && got <= max) {
        scoreVal = Math.round((got / max) * 100);
      }
    } else if (pctMatch) {
      const p = Number(pctMatch[1]);
      if (p >= 0 && p <= 100) scoreVal = Math.round(p);
    } else {
      const bareNums = (text.match(/\b\d{1,3}\b/g) ?? [])
        .map((n) => Number(n))
        .filter((n) => n >= 0 && n <= 100 && n !== yearNum);
      if (bareNums.length > 0) {
        scoreVal = bareNums[bareNums.length - 1];
      }
    }

    if (!subj || scoreVal === null) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        title: 'Paper Details Needed',
        text: !subj
          ? 'Which subject was this past paper for? Include year and marks, e.g. "Log Biology 2023 MCQ 84%" or "Log Physics 2022 42/50".'
          : `What score did you get for this ${SUBJECT_META[subj].name} paper? Example: "Log ${SUBJECT_META[subj].name} ${yearNum ?? 2023} MCQ 84%" or "42/50".`,
        timestampMs: Date.now(),
      };
    }

    const format: PaperFormat = /\b(mcq|part\s*1)\b/i.test(low)
      ? 'part1'
      : /\b(essay|struct|part\s*2)\b/i.test(low)
        ? 'part2'
        : 'both';
    const year = yearNum ?? 2023;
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
      text: `Save ${SUBJECT_META[subj].name} ${year} (${format === 'part1' ? 'MCQ' : format === 'part2' ? 'Essay/Struct' : 'Full Paper'}) at ${scoreVal}%${fracMatch ? ` (from ${fracMatch[1]}/${fracMatch[2]})` : ''}?`,
      buttons: [
        { id: 'pp-add', label: `Save ${scoreVal}%`, tone: 'primary', action: { type: 'add-paper', paper } },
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

  // 16. Classes list (tight query match so stray mentions don't hijack)
  if (/\b(my classes|list classes|show classes|view classes)\b/i.test(low) || /^classes[\s?!.]*$/i.test(low)) {
    return {
      id: `aria-${Date.now()}`,
      role: 'aria',
      title: `Saved Classes (${snap.managedClasses.length})`,
      text:
        snap.managedClasses.length === 0
          ? 'No class entries saved in the Classes tab yet.'
          : `You have ${snap.managedClasses.length} saved class${snap.managedClasses.length === 1 ? '' : 'es'} and ${snap.savedTutors.length} saved tutor${snap.savedTutors.length === 1 ? '' : 's'}.`,
      bullets: snap.managedClasses.slice(0, 5).map(
        (c) => `${c.title} (${c.tutorName}) · ${c.fixtures.map((f) => `${f.day} ${formatTime12h(f.startTime)}`).join(', ')}`,
      ),
      buttons: [
        { id: 'cls-go', label: 'Open Classes Tab', tone: 'primary', action: { type: 'navigate', tab: 'classes' } },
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
    if (/\bclass|classes\b/i.test(low)) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        text: 'Opening Classes.',
        buttons: [{ id: 'nv-cls', label: 'Go to Classes', tone: 'primary', action: { type: 'navigate', tab: 'classes' } }],
        timestampMs: Date.now(),
      };
    }
    if (/\btask|tasks|series|planner\b/i.test(low)) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        text: 'Opening Series & Planner.',
        buttons: [{ id: 'nv-pl', label: 'Go to Series', tone: 'primary', action: { type: 'navigate', tab: 'planner' } }],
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
    if (/\bforbes|rich\s*list|billionaire\b/i.test(low)) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        text: 'Opening the Forbes World Billionaires List.',
        buttons: [{ id: 'nv-fb', label: 'Open Forbes List', tone: 'primary', action: { type: 'navigate', overlay: 'forbes' } }],
        timestampMs: Date.now(),
      };
    }
    if (/\bwealth|bank|garage|dealership|marketplace|portfolio|money\b/i.test(low)) {
      return {
        id: `aria-${Date.now()}`,
        role: 'aria',
        text: 'Opening the Wealth & Assets Hub.',
        buttons: [{ id: 'nv-wl', label: 'Open Wealth Hub', tone: 'primary', action: { type: 'navigate', overlay: 'wealth' } }],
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

  // Smart context-aware fallback — suggest tailored actions based on detected subject/keywords
  const detectedSubj = detectSubject(text);
  const subjButtons = detectedSubj
    ? [
        {
          id: 'hp-subj-add',
          label: `Add ${SUBJECT_META[detectedSubj].name} Session`,
          tone: 'primary' as const,
          action: { type: 'send-prompt' as const, prompt: `add ${detectedSubj} session today` },
        },
        {
          id: 'hp-subj-pp',
          label: `${SUBJECT_META[detectedSubj].short} Paper Stats`,
          tone: 'neutral' as const,
          action: { type: 'send-prompt' as const, prompt: `${detectedSubj} paper averages` },
        },
        {
          id: 'hp-subj-gaps',
          label: 'Free Gaps Today',
          tone: 'neutral' as const,
          action: { type: 'send-prompt' as const, prompt: 'when am i free today' },
        },
      ]
    : [
        { id: 'hp-br', label: 'Briefing', tone: 'primary' as const, action: { type: 'send-prompt' as const, prompt: 'briefing' } },
        { id: 'hp-gaps', label: 'Free Gaps', tone: 'neutral' as const, action: { type: 'send-prompt' as const, prompt: 'when am i free today' } },
        { id: 'hp-pr', label: 'Projected Results', tone: 'neutral' as const, action: { type: 'send-prompt' as const, prompt: 'projected weekly results' } },
      ];

  return {
    id: `aria-${Date.now()}`,
    role: 'aria',
    title: detectedSubj
      ? `Did You Mean ${SUBJECT_META[detectedSubj].name}?`
      : `Ayubowan! I'm ${snap.kavindiProfile?.fullName?.split(' ')[0] ?? 'Kavindi'}`,
    text: detectedSubj
      ? `I spotted ${SUBJECT_META[detectedSubj].name} in your message, though I wasn't sure which action you wanted. Pick one below or include a time window or score:`
      : "I didn't catch a specific action for that yet. To avoid mistakes, I'll never guess silently — try one of these:",
    bullets: [
      'Briefing · "How many hours have I studied this week?" · "Projected weekly results"',
      '"When am I free today?" · "My Net Worth" · "Log Biology 2023 42/50"',
      '"Add a physics session from 7pm to 9pm Tuesday" · "Move physics today to 8pm"',
      '"Add Bio series 10 sessions 2 seasons auto schedule" · "Pay Kavindi salary"',
    ],
    buttons: subjButtons,
    timestampMs: Date.now(),
  };
}
