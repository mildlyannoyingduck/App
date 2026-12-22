import {
  Activity,
  ArrowRight,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Compass,
  FileBarChart2,
  Flame,
  HeartHandshake,
  History,
  Inbox,
  Layers,
  ListChecks,
  Lock,
  Play,
  PlaySquare,
  Plus,
  RotateCcw,
  Sparkles,
  Swords,
  Target,
  TrendingUp,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  CSSProperties,
  memo,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  TouchEvent as ReactTouchEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CLASS_SESSION_KINDS,
  findSyllabusUnit,
  formatSessionKindLabel,
  getSlotCheckStyle,
  getSlotGlassClass,
  getSlotVisualMeta,
  isSchoolSlot,
  resolveSlotSessionKind,
  SCHOOL_VISUAL_META,
  SELF_STUDY_SESSION_KINDS,
  SESSION_KIND_META,
  SUBJECT_GLASS_CARD,
  SUBJECT_META,
  SUGGEST_SESSION_CHIPS,
  SYLLABUS_UNITS,
} from '../data/previewData';
import {
  ActiveLockInfo,
  AppearanceStudioConfig,
  DayCompletionLog,
  FridayAnchor,
  FridayWeekOverrides,
  MissedCategory,
  MissedLessonItem,
  PaperEntry,
  ProgressionState,
  RegularSlotKind,
  SessionKind,
  SlotCategory,
  SlotSuggestion,
  StudyChecklistItem,
  StudyTask,
  SubjectId,
  TaskImportance,
  TimetableSlot,
  WealthTransaction,
  WeekPerformance,
} from '../types';
import {
  addDaysISO,
  diffDaysISO,
  formatDeadlineRelative,
  formatFullDateLabel,
  formatShortDateISO,
  formatWeekRange,
  getDayOfWeek,
  getMondayOfWeek,
  getTodayISO,
  getWeekDaysForOffset,
  parseISODateLocal,
  toISODate,
} from '../utils/dateUtils';
import {
  addSubtasksToParent,
  countChecklistProgress,
  removeSubtaskFromParent,
  resetAllChecklistItems,
  toggleParentChecklistItem,
  toggleSubtaskItem,
} from '../utils/checklistUtils';
import { formatUsdCompact } from '../utils/exchangeRate';
import { GoalsSummary } from '../utils/goalsEngine';
import { haptics } from '../utils/haptics';
import { emitWaterSplashAtElement } from '../utils/liquidMotion';
import { RollingNumber } from './FluidControls';
import {
  ACCENT_PRESETS,
  isAbilityActive,
  isFocusRushActive,
  resolveEffectiveStudio,
  RING_SKINS,
} from '../utils/progressionEngine';
import {
  ACADEMIC_PAYOUTS_USD,
  computeSelfStudyEarningsForSession,
  computeSlotCashPreview,
} from '../utils/wealthEngine';
import {
  FridayWeekResolver,
  getActiveSlotsForExactDate,
  getActiveSlotsForWeek,
  isSlotActiveOnDate,
  minutesToHHMM,
  SuggestedWeeklyTaskPlan,
  suggestLeastSelfStudyFocus,
} from '../utils/schedulerEngine';
import {
  computeDailyGrindDuel,
  computeDatePureMinutes,
  computeWeeklyGrindDuel,
  evaluateDailyStudyGrade,
  evaluateWeeklyStudyGrade,
  StudyGradeLetter,
} from '../utils/studyGrades';
import {
  computeStudyRecords,
  rankDayRecords,
  rankWeekRecords,
} from '../utils/studyRecords';
import {
  allocateSlotChronologicalMinutes,
  computeDefaultIntervalWindow,
  formatDuration,
  formatTime12h,
  getDurationMinutes,
  getEffectiveDurationMinutes,
  getExamCountdown,
  getSessionIntervalWindow,
  getSlotMidnightSplitMinutes,
  toExtendedEndMinutes,
  toMinutes,
} from '../utils/timeUtils';
import {
  CrystalHourglassIcon,
  CrystalWandIcon,
  CustomGlyphIcon,
} from './CrystalIcons';
import { CrystalSheet, InfoTip, LiquidSegmentedControl, LiquidSwitch } from './FluidControls';
import { GlassTimePicker } from './GlassTimePicker';
import { RegularSlotDetailSheet } from './RegularSlotDetailSheet';
import { getSessionIconGlyph } from './SeriesSessionPrimitives';
import { SmartSlotPickerPayload } from './SmartSlotPickerSheet';
import { SwipeableSessionRow } from './SwipeableSessionRow';
import { WeeklyRecapModal } from './WeeklyRecapModal';

interface DayViewProps {
  todayISO?: string;
  slots: TimetableSlot[];
  tasks: StudyTask[];
  missedItems?: MissedLessonItem[];
  papers?: PaperEntry[];
  dailyLogs: Record<string, DayCompletionLog>;
  activeLock: ActiveLockInfo;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  unitCoveredMap?: Record<string, boolean>;
  progression: ProgressionState;
  wealthTransactions?: WealthTransaction[];
  studio: AppearanceStudioConfig;
  pendingMissedCount?: number;
  unreviewedPapersCount?: number;
  onToggleSlotComplete: (dateISO: string, slotId: string) => void;
  onToggleQueuedSessionComplete?: (slotId: string) => void;
  onMarkSlotIncomplete: (dateISO: string, slotId: string, partialMinutes: number) => void;
  onUpdateSlot?: (updated: TimetableSlot) => void;
  onDeleteSlot?: (slotId: string) => void;
  onUnscheduleSlot?: (slotId: string) => void;
  onLinkSlotToSeries?: (slotId: string, seriesId: string | null) => void;
  onToggleTaskComplete?: (taskId: string) => void;
  onUpdateTask?: (updated: StudyTask) => void;
  onConvertSlotToSeries?: (slot: TimetableSlot) => void;
  onRequestSlotPicker?: (
    payload: SmartSlotPickerPayload,
    onConfirm: (suggestion: SlotSuggestion) => void,
    onConfirmBatch?: (suggestions: SlotSuggestion[]) => void,
  ) => void;
  onScheduleStandaloneSlot?: (session: TimetableSlot, sug: SlotSuggestion) => void;
  onToggleMissedCovered?: (missedId: string) => void;
  onQuickAddSlot?: (slot: TimetableSlot) => void;
  onQuickAddTask?: (task: StudyTask) => void;
  onQuickAddMissed?: (item: MissedLessonItem) => void;
  onOpenBlockerPreview: () => void;
  onOpenAbilities: () => void;
  onOpenExamCountdown?: () => void;
  onOpenLeaderboard?: () => void;
  goalsSummary?: GoalsSummary;
  onOpenGoals?: () => void;
  inspectDateRequest?: { dateISO: string; nonce: number } | null;
  onOpenWeeklyFocusSuggest?: () => void;
  onAcceptWeeklyFocusPlan?: (plan: SuggestedWeeklyTaskPlan, durationMins: number) => void;
  onGoToTimetable: () => void;
  onOpenPlannerForTask?: (taskId: string) => void;
  onOpenPlanner?: () => void;
  onOpenMissedPage?: () => void;
  onOpenPapers?: () => void;
  onOpenAutoPlanDay?: () => void;
  onOpenBounceBack?: () => void;
  onStartFocusSession?: (slot: TimetableSlot) => void;
  onRequestCutSlot?: (slot: TimetableSlot, originDateISO: string) => void;
}

const SUBJECT_CHECK_STYLE: Record<SubjectId, { checked: string; unchecked: string }> = {
  biology: {
    checked: 'border-emerald-500 bg-emerald-500 text-white shadow-[0_0_12px_rgba(16,185,129,0.42)]',
    unchecked: 'border-emerald-600/55 bg-emerald-500/10 dark:border-emerald-400/55',
  },
  physics: {
    checked: 'border-amber-500 bg-amber-500 text-white shadow-[0_0_12px_rgba(245,158,11,0.42)]',
    unchecked: 'border-amber-600/55 bg-amber-500/10 dark:border-amber-400/55',
  },
  chemistry: {
    checked: 'border-sky-500 bg-sky-500 text-white shadow-[0_0_12px_rgba(14,165,233,0.44)]',
    unchecked: 'border-sky-600/55 bg-sky-500/10 dark:border-cyan-400/55',
  },
  other: {
    checked: 'border-violet-500 bg-violet-500 text-white shadow-[0_0_12px_rgba(139,92,246,0.44)]',
    unchecked: 'border-violet-600/55 bg-violet-500/10 dark:border-violet-400/55',
  },
};

type QuickAddKind = 'session' | 'task' | 'missed';

function getTimeGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour >= 4 && hour < 12) return 'Good Morning';
  if (hour >= 12 && hour < 17) return 'Good Afternoon';
  if (hour >= 17 && hour < 22) return 'Good Evening';
  return 'Late Night Focus';
}

interface DayTelemetryResult {
  dateISO: string;
  totalSlots: number;
  doneSlots: number;
  plannedMins: number;
  slotStudiedMins: number;
  bonusPaperMins: number;
  studiedMins: number;
  classStudiedMins: number;
  selfStudiedMins: number;
  schoolStudiedMins: number;
  completionPct: number;
  perSubject: Record<SubjectId, { planned: number; done: number }>;
  topSubject: SubjectId;
  studyEarningsUsd: number;
  hasActivity: boolean;
}

const ACADEMIC_LEDGER_CATEGORIES = new Set<WealthTransaction['category']>([
  'study_earning',
  'academic_bonus',
  'fine_penalty',
]);

function buildStudyCashByDateMap(
  progression: ProgressionState,
  wealthTransactions: WealthTransaction[] = [],
): Map<string, number> {
  const historyMap = new Map<string, number>();
  for (const entry of progression?.history ?? []) {
    if (entry.tone === 'shop') continue;
    const d = toISODate(new Date(entry.timestampMs));
    historyMap.set(d, (historyMap.get(d) ?? 0) + Math.round(entry.deltaXp * 120));
  }
  const checkInMap = new Map<string, number>();
  for (const ci of Object.values(progression?.checkIns ?? {})) {
    checkInMap.set(ci.dateISO, (checkInMap.get(ci.dateISO) ?? 0) + Math.round(ci.xpDelta * 120));
  }
  const merged = new Map<string, number>(checkInMap);
  for (const [d, val] of historyMap.entries()) {
    merged.set(d, val);
  }
  const ledgerMap = new Map<string, number>();
  for (const tx of wealthTransactions) {
    if (!ACADEMIC_LEDGER_CATEGORIES.has(tx.category)) continue;
    ledgerMap.set(tx.dateISO, (ledgerMap.get(tx.dateISO) ?? 0) + tx.amountUsd);
  }
  for (const [d, val] of ledgerMap.entries()) {
    merged.set(d, val);
  }
  return merged;
}

function computeDayTelemetry(
  dateISO: string,
  slots: TimetableSlot[],
  dailyLogs: Record<string, DayCompletionLog>,
  papers: PaperEntry[],
  resolver: FridayWeekResolver,
  cashByDateMap: Map<string, number>,
): DayTelemetryResult {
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

  let totalSlots = 0;
  let doneSlots = 0;
  let plannedMins = 0;
  let slotStudiedMins = 0;
  let classStudiedMins = 0;
  let selfStudiedMins = 0;
  let schoolStudiedMins = 0;
  let bonusPaperMins = 0;

  const perSubject: Record<SubjectId, { planned: number; done: number }> = {
    biology: { planned: 0, done: 0 },
    physics: { planned: 0, done: 0 },
    chemistry: { planned: 0, done: 0 },
    other: { planned: 0, done: 0 },
  };

  const completedPaperSubjects = new Set<SubjectId>();

  for (const s of daySlots) {
    const { day1Mins } = getSlotMidnightSplitMinutes(s);
    const school = isSchoolSlot(s);
    totalSlots += 1;
    plannedMins += day1Mins;
    if (!school) {
      (perSubject[s.subject] ?? perSubject.other).planned += day1Mins;
    }

    let credited = 0;
    if (doneIds.includes(s.id)) {
      doneSlots += 1;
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
      slotStudiedMins += credited;
      if (school) {
        schoolStudiedMins += credited;
      } else {
        (perSubject[s.subject] ?? perSubject.other).done += credited;
        if (s.category === 'class') classStudiedMins += credited;
        else selfStudiedMins += credited;
      }
    }
  }

  // Carryover tail from yesterday's sessions crossing 12:00 AM into dateISO
  const prevDateISO = addDaysISO(dateISO, -1);
  const prevLog = dailyLogs[prevDateISO];
  const prevDoneIds = prevLog?.completedSlotIds ?? [];
  const prevIncIds = prevLog?.incompleteSlotIds ?? [];
  const prevLoggedMap = prevLog?.loggedMinutesBySlot ?? {};
  const carryoverSlots = getActiveSlotsForExactDate(slots, prevDateISO, resolver).filter(
    (s) => getSlotMidnightSplitMinutes(s).spansMidnight,
  );

  for (const s of carryoverSlots) {
    const { day2Mins } = getSlotMidnightSplitMinutes(s);
    const school = isSchoolSlot(s);
    plannedMins += day2Mins;
    if (!school) {
      (perSubject[s.subject] ?? perSubject.other).planned += day2Mins;
    }

    let credited = 0;
    if (prevDoneIds.includes(s.id)) {
      credited = day2Mins;
    } else if (prevIncIds.includes(s.id) && prevLoggedMap[s.id]) {
      credited = allocateSlotChronologicalMinutes(s, prevLoggedMap[s.id]).day2Credited;
    }

    if (credited > 0) {
      slotStudiedMins += credited;
      if (school) {
        schoolStudiedMins += credited;
      } else {
        (perSubject[s.subject] ?? perSubject.other).done += credited;
        if (s.category === 'class') classStudiedMins += credited;
        else selfStudiedMins += credited;
      }
    }
  }

  // Credit unscheduled Past Papers logged on this date without double-counting completed Paper classes
  for (const p of papers) {
    if (p.date !== dateISO) continue;
    if (completedPaperSubjects.has(p.subject)) continue;
    const est = p.format === 'both' ? 90 : 45;
    bonusPaperMins += est;
    selfStudiedMins += est;
    (perSubject[p.subject] ?? perSubject.other).done += est;
  }

  const studiedMins = slotStudiedMins + bonusPaperMins;
  const completionPct =
    plannedMins > 0
      ? Math.min(100, Math.round((slotStudiedMins / plannedMins) * 100))
      : studiedMins > 0
        ? 100
        : 0;

  let topSubject: SubjectId = 'biology';
  let topScore = -1;
  for (const subj of ['biology', 'physics', 'chemistry', 'other'] as SubjectId[]) {
    const score = perSubject[subj].done > 0 ? perSubject[subj].done : perSubject[subj].planned;
    if (score > topScore) {
      topScore = score;
      topSubject = subj;
    }
  }

  const studyEarningsUsd = cashByDateMap.get(dateISO) ?? 0;

  return {
    dateISO,
    totalSlots,
    doneSlots,
    plannedMins,
    slotStudiedMins,
    bonusPaperMins,
    studiedMins,
    classStudiedMins,
    selfStudiedMins,
    schoolStudiedMins,
    completionPct,
    perSubject,
    topSubject,
    studyEarningsUsd,
    hasActivity: studiedMins > 0 || plannedMins > 0 || studyEarningsUsd !== 0,
  };
}

export const DayView = memo(function DayView({
  todayISO: todayISOProp,
  slots,
  tasks,
  missedItems = [],
  papers = [],
  dailyLogs,
  activeLock,
  fridayAnchor,
  fridayOverrides,
  unitCoveredMap = {},
  progression,
  wealthTransactions = [],
  studio,
  pendingMissedCount = 0,
  unreviewedPapersCount = 0,
  onToggleSlotComplete,
  onToggleQueuedSessionComplete,
  onMarkSlotIncomplete,
  onUpdateSlot,
  onDeleteSlot,
  onUnscheduleSlot,
  onLinkSlotToSeries,
  onToggleTaskComplete,
  onUpdateTask,
  onConvertSlotToSeries,
  onRequestSlotPicker,
  onScheduleStandaloneSlot,
  onToggleMissedCovered,
  onQuickAddSlot,
  onQuickAddTask,
  onQuickAddMissed,
  onOpenBlockerPreview,
  onOpenAbilities,
  onOpenExamCountdown,
  onOpenLeaderboard,
  goalsSummary,
  onOpenGoals,
  inspectDateRequest,
  onOpenWeeklyFocusSuggest,
  onAcceptWeeklyFocusPlan,
  onGoToTimetable,
  onOpenPlannerForTask,
  onOpenPlanner,
  onOpenMissedPage,
  onOpenPapers,
  onOpenAutoPlanDay,
  onOpenBounceBack,
  onStartFocusSession,
  onRequestCutSlot,
}: DayViewProps) {
  const [clockTickMs, setClockTickMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) setClockTickMs(Date.now());
    }, 30_000);
    const onVisible = () => {
      if (!document.hidden) setClockTickMs(Date.now());
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const now = new Date(clockTickMs);
  const todayISO = todayISOProp ?? getTodayISO(now);
  const tomorrowISO = useMemo(() => addDaysISO(todayISO, 1), [todayISO]);
  const currentMinuteOfDay = now.getHours() * 60 + now.getMinutes();

  const [justCompletedId, setJustCompletedId] = useState<string | null>(null);
  const [rewardPop, setRewardPop] = useState<{ id: string; text: string } | null>(null);
  const [analysisMode, setAnalysisMode] = useState<'weekly' | 'daily'>('weekly');
  const [selectedDayOffset, setSelectedDayOffset] = useState<number>(0);
  const [deckMode, setDeckMode] = useState<'today' | 'deadlines'>('today');

  useEffect(() => {
    if (!inspectDateRequest?.dateISO) return;
    setAnalysisMode('daily');
    setSelectedDayOffset(diffDaysISO(todayISO, inspectDateRequest.dateISO));
  }, [inspectDateRequest, todayISO]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTab, setHistoryTab] = useState<'weeks' | 'days'>('weeks');
  const [recapOpen, setRecapOpen] = useState(false);
  const [heroExpanded, setHeroExpanded] = useState(false);
  const analysisContainerRef = useRef<HTMLDivElement>(null);
  const analysisTouchRef = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(null);
  const analysisSwipeRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const deckContainerRef = useRef<HTMLDivElement>(null);
  const deckTouchRef = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(null);
  const deckSwipeRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const [partialModalSlot, setPartialModalSlot] = useState<TimetableSlot | null>(null);
  const [partialMinsInput, setPartialMinsInput] = useState<number>(30);

  // Unified Session & Task Checklists (Inline Expand + Pop-up Sheet)
  const [expandedSlotIds, setExpandedSlotIds] = useState<Record<string, boolean>>({});
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, boolean>>({});
  const [inlineCheckDraft, setInlineCheckDraft] = useState<Record<string, string>>({});
  const [openInlineSubInputs, setOpenInlineSubInputs] = useState<Record<string, boolean>>({});
  const [inlineSubDraft, setInlineSubDraft] = useState<Record<string, string>>({});
  const [inspectSlotId, setInspectSlotId] = useState<string | null>(null);
  const [completedDrawerOpen, setCompletedDrawerOpen] = useState<boolean>(false);

  // Quick-Add Modal State
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickKind, setQuickKind] = useState<QuickAddKind>('session');
  const [qaSubject, setQaSubject] = useState<SubjectId>('biology');
  const [qaUnitId, setQaUnitId] = useState('');
  const [qaTitle, setQaTitle] = useState('');
  const [qaDeadline, setQaDeadline] = useState(tomorrowISO);
  const [qaImportance, setQaImportance] = useState<TaskImportance>('high');
  const [qaEstMins, setQaEstMins] = useState(45);
  const [qaMissedCat, setQaMissedCat] = useState<MissedCategory>('recording');
  const [qaSlotDate, setQaSlotDate] = useState(todayISO);
  const [qaSlotCat, setQaSlotCat] = useState<SlotCategory>('self-study');
  const [qaSessionKind, setQaSessionKind] = useState<SessionKind>('study');
  const [qaPlaybackSpeed, setQaPlaybackSpeed] = useState<1 | 1.25 | 1.5 | 2>(1.5);
  const [qaEstSlotMins, setQaEstSlotMins] = useState(60);
  const [qaSlotKind, setQaSlotKind] = useState<RegularSlotKind>('general');
  const [qaIsSchool, setQaIsSchool] = useState(false);
  const [qaStart, setQaStart] = useState('18:00');
  const [qaEnd, setQaEnd] = useState('19:00');
  const [qaHasInterval, setQaHasInterval] = useState(false);
  const [qaIntervalStart, setQaIntervalStart] = useState('18:30');
  const [qaIntervalEnd, setQaIntervalEnd] = useState('18:45');
  const [qaAutoBlock, setQaAutoBlock] = useState(true);
  const [qaChecklist, setQaChecklist] = useState<StudyChecklistItem[]>([]);
  const [qaCheckDraft, setQaCheckDraft] = useState('');
  const [qaClockTarget, setQaClockTarget] = useState<
    'start' | 'end' | 'intervalStart' | 'intervalEnd' | null
  >(null);

  const effectiveStudio = useMemo(
    () => resolveEffectiveStudio(studio, progression.currentLeague, progression),
    [studio, progression],
  );
  const activeAccent = useMemo(
    () => ACCENT_PRESETS.find((a) => a.id === effectiveStudio.accentPreset) ?? ACCENT_PRESETS[0],
    [effectiveStudio.accentPreset],
  );
  const activeRingSkin = useMemo(
    () => RING_SKINS.find((r) => r.id === effectiveStudio.ringSkin) ?? RING_SKINS[0],
    [effectiveStudio.ringSkin],
  );
  const ringStops = useMemo(
    () =>
      effectiveStudio.ringSkin === 'classic'
        ? {
            stop1: activeAccent.primaryHex,
            stop2: activeAccent.secondaryHex,
            stop3: '#34D399',
          }
        : {
            stop1: activeRingSkin.stop1,
            stop2: activeRingSkin.stop2,
            stop3: activeRingSkin.stop3,
          },
    [effectiveStudio.ringSkin, activeAccent, activeRingSkin],
  );
  const rushLive = isFocusRushActive(progression);
  const balanceRadarActive = isAbilityActive(progression, 'subject_balance_radar');

  const { rewardedTaskIds, rewardedMissedIds } = useMemo(() => {
    const doneSlotIds = new Set<string>();
    for (const log of Object.values(dailyLogs)) {
      for (const sid of log?.completedSlotIds ?? []) doneSlotIds.add(sid);
    }
    const taskIds = new Set<string>();
    const mIds = new Set<string>();
    for (const s of slots) {
      if (!doneSlotIds.has(s.id)) continue;
      if (s.linkedTaskId) taskIds.add(s.linkedTaskId);
      if (s.linkedMissedId) mIds.add(s.linkedMissedId);
    }
    return { rewardedTaskIds: taskIds, rewardedMissedIds: mIds };
  }, [dailyLogs, slots]);

  const weeklySelfStudyFocus = useMemo(
    () =>
      suggestLeastSelfStudyFocus({
        slots,
        tasks,
        missedItems,
        papers,
        unitCoveredMap,
        fridayAnchor,
        fridayOverrides,
      }),
    [slots, tasks, missedItems, papers, unitCoveredMap, fridayAnchor, fridayOverrides],
  );

  const currentWeekDays = useMemo(
    () => getWeekDaysForOffset(0, parseISODateLocal(todayISO)),
    [todayISO],
  );
  const nextWeekDays = useMemo(
    () => getWeekDaysForOffset(1, parseISODateLocal(todayISO)),
    [todayISO],
  );

  const resolverArg = useMemo(
    () =>
      fridayAnchor
        ? { anchor: fridayAnchor, overrides: fridayOverrides }
        : ('bio-week' as const),
    [fridayAnchor, fridayOverrides],
  );

  const missedPastDaysCount = useMemo(() => {
    const excusedSet = new Set(progression.excusedDateISOs ?? []);
    let missedDays = 0;
    for (let offset = -1; offset >= -7; offset -= 1) {
      const iso = addDaysISO(todayISO, offset);
      if (excusedSet.has(iso)) continue;
      const dow = getDayOfWeek(parseISODateLocal(iso));
      const log = dailyLogs[iso];
      const completed = new Set(log?.completedSlotIds ?? []);
      const hasUnlogged = slots.some((s) => {
        if (!isSlotActiveOnDate(s, resolverArg, iso)) return false;
        if ((s.specificDateISO ? s.specificDateISO !== iso : s.day !== dow)) return false;
        if (completed.has(s.id)) return false;
        if (progression.checkIns[`${iso}::${s.id}`]) return false;
        return true;
      });
      if (hasUnlogged) missedDays += 1;
    }
    return missedDays;
  }, [slots, dailyLogs, progression.checkIns, progression.excusedDateISOs, resolverArg, todayISO]);

  const currentWeekData = useMemo(
    () => getActiveSlotsForWeek(slots, currentWeekDays, resolverArg),
    [slots, currentWeekDays, resolverArg],
  );
  const nextWeekData = useMemo(
    () => getActiveSlotsForWeek(slots, nextWeekDays, resolverArg),
    [slots, nextWeekDays, resolverArg],
  );

  const todayInfo = useMemo(
    () => currentWeekDays.find((d) => d.dateISO === todayISO) ?? currentWeekDays[0],
    [currentWeekDays, todayISO],
  );
  const todaySlots = useMemo(
    () => currentWeekData.slotsByDay[todayInfo.day] ?? [],
    [currentWeekData, todayInfo.day],
  );
  const yesterdayISO = useMemo(() => addDaysISO(todayISO, -1), [todayISO]);
  const yesterdayDow = useMemo(
    () => getDayOfWeek(parseISODateLocal(yesterdayISO)),
    [yesterdayISO],
  );
  const carryoverTodaySlots = useMemo(() => {
    return getActiveSlotsForExactDate(slots, yesterdayISO, resolverArg)
      .filter((s) => toExtendedEndMinutes(s.startTime, s.endTime) > 1440)
      .sort((a, b) => toMinutes(a.endTime) - toMinutes(b.endTime));
  }, [slots, yesterdayISO, resolverArg]);

  const ydayCompletedIds = dailyLogs[yesterdayISO]?.completedSlotIds ?? [];
  const todayLog = dailyLogs[todayISO];
  const todayCompletedIds = todayLog?.completedSlotIds ?? [];
  const todayIncompleteIds = todayLog?.incompleteSlotIds ?? [];
  const todayLoggedBySlot = todayLog?.loggedMinutesBySlot ?? {};

  // Weekly Completion % & Study Time This Week
  const currentWeekTelemetry = useMemo(() => {
    let totalSlots = 0;
    let doneSlots = 0;
    let plannedMins = 0;
    let studiedMins = 0;
    let classStudiedMins = 0;
    let selfStudiedMins = 0;
    let schoolStudiedMins = 0;

    const perSubject: Record<SubjectId, { planned: number; done: number }> = {
      biology: { planned: 0, done: 0 },
      physics: { planned: 0, done: 0 },
      chemistry: { planned: 0, done: 0 },
      other: { planned: 0, done: 0 },
    };

    for (const wd of currentWeekDays) {
      const list = currentWeekData.slotsByDay[wd.day] ?? [];
      const log = dailyLogs[wd.dateISO];
      const doneIds = log?.completedSlotIds ?? [];
      const incIds = log?.incompleteSlotIds ?? [];
      const loggedMap = log?.loggedMinutesBySlot ?? {};

      for (const s of list) {
        const { day1Mins } = getSlotMidnightSplitMinutes(s);
        const school = isSchoolSlot(s);
        totalSlots += 1;
        plannedMins += day1Mins;
        if (!school) {
          (perSubject[s.subject] ?? perSubject.other).planned += day1Mins;
        }

        let credited = 0;
        if (doneIds.includes(s.id)) {
          doneSlots += 1;
          credited = day1Mins;
        } else if (incIds.includes(s.id) && loggedMap[s.id]) {
          credited = allocateSlotChronologicalMinutes(s, loggedMap[s.id]).day1Credited;
        }

        if (credited > 0) {
          studiedMins += credited;
          if (school) {
            schoolStudiedMins += credited;
          } else {
            (perSubject[s.subject] ?? perSubject.other).done += credited;
            if (s.category === 'class') classStudiedMins += credited;
            else selfStudiedMins += credited;
          }
        }
      }

      // Carryover tail from yesterday's sessions crossing 12:00 AM into wd.dateISO
      const prevISO = addDaysISO(wd.dateISO, -1);
      const prevLog = dailyLogs[prevISO];
      const prevDoneIds = prevLog?.completedSlotIds ?? [];
      const prevIncIds = prevLog?.incompleteSlotIds ?? [];
      const prevLoggedMap = prevLog?.loggedMinutesBySlot ?? {};
      const carrySlots = getActiveSlotsForExactDate(slots, prevISO, resolverArg).filter(
        (s) => getSlotMidnightSplitMinutes(s).spansMidnight,
      );

      for (const s of carrySlots) {
        const { day2Mins } = getSlotMidnightSplitMinutes(s);
        const school = isSchoolSlot(s);
        plannedMins += day2Mins;
        if (!school) {
          (perSubject[s.subject] ?? perSubject.other).planned += day2Mins;
        }

        let credited = 0;
        if (prevDoneIds.includes(s.id)) {
          credited = day2Mins;
        } else if (prevIncIds.includes(s.id) && prevLoggedMap[s.id]) {
          credited = allocateSlotChronologicalMinutes(s, prevLoggedMap[s.id]).day2Credited;
        }

        if (credited > 0) {
          studiedMins += credited;
          if (school) {
            schoolStudiedMins += credited;
          } else {
            (perSubject[s.subject] ?? perSubject.other).done += credited;
            if (s.category === 'class') classStudiedMins += credited;
            else selfStudiedMins += credited;
          }
        }
      }
    }

    const completionPct =
      plannedMins > 0
        ? Math.min(100, Math.round((studiedMins / plannedMins) * 100))
        : totalSlots > 0
          ? Math.round((doneSlots / totalSlots) * 100)
          : 0;

    let topSubject: SubjectId = 'biology';
    let topScore = -1;
    let weakestSubject: SubjectId = 'chemistry';
    let weakestMins = Number.MAX_SAFE_INTEGER;
    for (const subj of ['biology', 'physics', 'chemistry', 'other'] as SubjectId[]) {
      const score = perSubject[subj].done > 0 ? perSubject[subj].done : perSubject[subj].planned;
      if (score > topScore && (subj !== 'other' || topScore <= 0)) {
        topScore = score;
        topSubject = subj;
      }
      if (subj !== 'other' && perSubject[subj].planned < weakestMins) {
        weakestMins = perSubject[subj].planned;
        weakestSubject = subj;
      }
    }

    const subjectPlannedTotal =
      perSubject.biology.planned + perSubject.physics.planned + perSubject.chemistry.planned;
    const bioShare =
      subjectPlannedTotal > 0 ? Math.round((perSubject.biology.planned / subjectPlannedTotal) * 100) : 33;
    const phyShare =
      subjectPlannedTotal > 0 ? Math.round((perSubject.physics.planned / subjectPlannedTotal) * 100) : 33;
    const chemShare = Math.max(0, 100 - bioShare - phyShare);

    return {
      totalSlots,
      doneSlots,
      plannedMins,
      studiedMins,
      classStudiedMins,
      selfStudiedMins,
      schoolStudiedMins,
      completionPct,
      perSubject,
      topSubject,
      weakestSubject,
      shares: { biology: bioShare, physics: phyShare, chemistry: chemShare },
    };
  }, [currentWeekDays, currentWeekData, dailyLogs, resolverArg, slots]);

  // Live / Next Session Spotlight (Today + Overnight carryover from yesterday)
  const todaySpotlight = useMemo(() => {
    const yesterdayISO = addDaysISO(todayISO, -1);
    const yesterdaySlots = getActiveSlotsForExactDate(slots, yesterdayISO, resolverArg);
    const activeOvernightCarry = yesterdaySlots.find((s) => {
      const extEnd = toExtendedEndMinutes(s.startTime, s.endTime);
      return extEnd > 1440 && currentMinuteOfDay < extEnd - 1440;
    });
    if (activeOvernightCarry) {
      const start = toMinutes(activeOvernightCarry.startTime);
      const extEnd = toExtendedEndMinutes(activeOvernightCarry.startTime, activeOvernightCarry.endTime);
      const total = Math.max(1, extEnd - start);
      const elapsed = 1440 - start + currentMinuteOfDay;
      return {
        kind: 'live' as const,
        slot: activeOvernightCarry,
        elapsedPct: Math.min(100, Math.max(2, Math.round((elapsed / total) * 100))),
        minsRemaining: extEnd - 1440 - currentMinuteOfDay,
      };
    }

    const activeNow = todaySlots.find((s) => {
      const start = toMinutes(s.startTime);
      const end = toExtendedEndMinutes(s.startTime, s.endTime);
      return currentMinuteOfDay >= start && currentMinuteOfDay < end;
    });
    if (activeNow) {
      const start = toMinutes(activeNow.startTime);
      const end = toExtendedEndMinutes(activeNow.startTime, activeNow.endTime);
      const total = Math.max(1, end - start);
      return {
        kind: 'live' as const,
        slot: activeNow,
        elapsedPct: Math.min(100, Math.max(2, Math.round(((currentMinuteOfDay - start) / total) * 100))),
        minsRemaining: end - currentMinuteOfDay,
      };
    }

    const nextUp = todaySlots.find((s) => toMinutes(s.startTime) > currentMinuteOfDay);
    if (nextUp) {
      return {
        kind: 'next' as const,
        slot: nextUp,
        elapsedPct: 0,
        minsRemaining: toMinutes(nextUp.startTime) - currentMinuteOfDay,
      };
    }
    return null;
  }, [todaySlots, slots, todayISO, resolverArg, currentMinuteOfDay]);

  // Upcoming Classes Today & Tomorrow
  const upcomingClasses = useMemo(() => {
    const result: {
      slot: TimetableSlot;
      dateISO: string;
      dayLabel: string;
      isDone: boolean;
    }[] = [];

    for (const s of todaySlots) {
      if (s.category !== 'class') continue;
      const end = toExtendedEndMinutes(s.startTime, s.endTime);
      if (end <= currentMinuteOfDay) continue;
      result.push({
        slot: s,
        dateISO: todayISO,
        dayLabel: 'Today',
        isDone: todayCompletedIds.includes(s.id),
      });
    }

    const tomorrowInCurr = currentWeekDays.some((d) => d.dateISO === tomorrowISO);
    const tomorrowDow = getDayOfWeek(parseISODateLocal(tomorrowISO));
    const tomorrowSlots = tomorrowInCurr
      ? currentWeekData.slotsByDay[tomorrowDow] ?? []
      : nextWeekData.slotsByDay[tomorrowDow] ?? [];
    const tomorrowDoneIds = dailyLogs[tomorrowISO]?.completedSlotIds ?? [];

    for (const s of tomorrowSlots) {
      if (s.category !== 'class') continue;
      result.push({
        slot: s,
        dateISO: tomorrowISO,
        dayLabel: `Tomorrow (${tomorrowDow})`,
        isDone: tomorrowDoneIds.includes(s.id),
      });
    }

    return result.slice(0, 5);
  }, [
    todaySlots,
    currentMinuteOfDay,
    todayISO,
    todayCompletedIds,
    currentWeekDays,
    nextWeekDays.length,
    tomorrowISO,
    currentWeekData,
    nextWeekData,
    dailyLogs,
  ]);

  const todayRemainingSlots = useMemo(
    () => todaySlots.filter((s) => !todayCompletedIds.includes(s.id)),
    [todaySlots, todayCompletedIds],
  );

  const standaloneQueuedSessions = useMemo(
    () => slots.filter((s) => s.isUnscheduled && !s.linkedTaskId && !s.isCompleted),
    [slots],
  );

  const scheduledTaskIds = useMemo(() => {
    const ids = new Set<string>();
    for (const s of slots) {
      if (s.linkedTaskId) ids.add(s.linkedTaskId);
    }
    return ids;
  }, [slots]);

  const activeTasksSorted = useMemo(() => {
    const rank: Record<TaskImportance, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
    return [...tasks]
      .filter((t) => {
        if (t.status === 'active') {
          const dueTodayOrOverdue = Boolean(t.deadlineISO && t.deadlineISO <= todayISO);
          const createdTodayUnscheduled =
            !scheduledTaskIds.has(t.id) && t.createdAtISO === todayISO;
          return dueTodayOrOverdue || createdTodayUnscheduled;
        }
        return Boolean(t.deadlineISO === todayISO || t.createdAtISO === todayISO);
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
        const aDueToday = a.deadlineISO && a.deadlineISO <= todayISO ? 0 : 1;
        const bDueToday = b.deadlineISO && b.deadlineISO <= todayISO ? 0 : 1;
        if (aDueToday !== bDueToday) return aDueToday - bDueToday;
        const ra = rank[a.importance ?? 'medium'];
        const rb = rank[b.importance ?? 'medium'];
        return ra !== rb ? ra - rb : a.order - b.order;
      });
  }, [tasks, todayISO, scheduledTaskIds]);

  const upcomingDeadlines = useMemo(() => {
    type DeadlineEntry = {
      id: string;
      kind: 'task' | 'review' | 'missed' | 'slot';
      title: string;
      subject: SubjectId;
      deadlineISO: string;
      relativeLabel: string;
      isOverdue: boolean;
      isDueToday: boolean;
      badgeLabel: string;
      slotDateISO?: string;
    };

    const list: DeadlineEntry[] = [];
    for (const t of tasks) {
      if (t.status !== 'active' || !t.deadlineISO) continue;
      const diff = diffDaysISO(todayISO, t.deadlineISO);
      const badgeLabel =
        t.kind === 'paper-review'
          ? 'Paper Review'
          : t.kind === 'homework'
            ? 'Homework'
            : t.kind === 'missed'
              ? 'Missed Catch-Up'
              : t.unitId
                ? 'Unit Series'
                : 'Series';
      list.push({
        id: t.id,
        kind: t.kind === 'paper-review' ? 'review' : 'task',
        title: t.title,
        subject: t.subject,
        deadlineISO: t.deadlineISO,
        relativeLabel: formatDeadlineRelative(t.deadlineISO, todayISO) ?? t.deadlineISO,
        isOverdue: diff < 0,
        isDueToday: diff === 0,
        badgeLabel,
      });
    }

    for (const s of slots) {
      if (!s.deadlineISO || s.linkedTaskId || s.linkedMissedId) continue;
      if (s.isUnscheduled && s.isCompleted) continue;
      const targetDate = s.specificDateISO ?? todayISO;
      const doneOnDate = s.isUnscheduled
        ? Boolean(s.isCompleted)
        : (dailyLogs[targetDate]?.completedSlotIds ?? []).includes(s.id);
      if (doneOnDate) continue;
      const diff = diffDaysISO(todayISO, s.deadlineISO);
      const unitObj = findSyllabusUnit(s.unitId);
      list.push({
        id: s.id,
        kind: 'slot',
        title: s.title,
        subject: s.subject,
        deadlineISO: s.deadlineISO,
        relativeLabel: formatDeadlineRelative(s.deadlineISO, todayISO) ?? s.deadlineISO,
        isOverdue: diff < 0,
        isDueToday: diff === 0,
        badgeLabel: unitObj ? `${unitObj.code} · ${formatSessionKindLabel(s)}` : formatSessionKindLabel(s),
        slotDateISO: s.isUnscheduled ? undefined : targetDate,
      });
    }

    for (const m of missedItems) {
      if (m.status !== 'active' || !m.deadlineISO) continue;
      const diff = diffDaysISO(todayISO, m.deadlineISO);
      list.push({
        id: m.id,
        kind: 'missed',
        title: m.title,
        subject: m.subject,
        deadlineISO: m.deadlineISO,
        relativeLabel: formatDeadlineRelative(m.deadlineISO, todayISO) ?? m.deadlineISO,
        isOverdue: diff < 0,
        isDueToday: diff === 0,
        badgeLabel: m.category === 'recording' ? 'Missed Rec' : 'Missed HW',
      });
    }

    return list.sort((a, b) => a.deadlineISO.localeCompare(b.deadlineISO));
  }, [tasks, slots, dailyLogs, missedItems, todayISO]);

  const pastWeeks: (WeekPerformance & { selfHours: number; gradeLetter: StudyGradeLetter; gradeBadgeClass: string })[] = useMemo(() => {
    const currentMondayISO = toISODate(getMondayOfWeek(new Date()));
    const weekBuckets: Record<
      string,
      { plannedMins: number; doneMins: number; tasksDone: number; tasksTotal: number }
    > = {};

    for (const [dateISO, log] of Object.entries(dailyLogs)) {
      const monISO = toISODate(getMondayOfWeek(parseISODateLocal(dateISO)));
      if (monISO >= currentMondayISO) continue;
      if (!weekBuckets[monISO]) {
        weekBuckets[monISO] = { plannedMins: 0, doneMins: 0, tasksDone: 0, tasksTotal: 0 };
      }
      weekBuckets[monISO].plannedMins += log.plannedMinutes;
      weekBuckets[monISO].doneMins += log.completedMinutes;
      weekBuckets[monISO].tasksDone += log.tasksDone;
      weekBuckets[monISO].tasksTotal += log.tasksTotal;
    }

    return Object.entries(weekBuckets)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 8)
      .map(([weekStartISO, stats], idx) => {
        let weekSelfMins = 0;
        let marathonDays = 0;
        for (let i = 0; i < 7; i++) {
          const iso = addDaysISO(weekStartISO, i);
          const pure = computeDatePureMinutes(iso, slots, dailyLogs, papers, resolverArg);
          weekSelfMins += pure.selfMins;
          if (pure.isMarathonClassDay) marathonDays += 1;
        }
        const grade = evaluateWeeklyStudyGrade(weekSelfMins, marathonDays);
        return {
          weekStartISO,
          label: idx === 0 ? 'Last Week' : `${idx + 1} Weeks Ago`,
          range: formatWeekRange(weekStartISO),
          completionPercent:
            stats.plannedMins > 0 ? Math.round((stats.doneMins / stats.plannedMins) * 100) : 0,
          tasksDone: stats.tasksDone,
          tasksTotal: stats.tasksTotal,
          hoursCompleted: Number((stats.doneMins / 60).toFixed(1)),
          hoursPlanned: Number((stats.plannedMins / 60).toFixed(1)),
          selfHours: Number((weekSelfMins / 60).toFixed(1)),
          gradeLetter: grade.letter,
          gradeBadgeClass: grade.badgeClass,
        };
      });
  }, [dailyLogs, slots, papers, resolverArg]);

  const cashByDateMap = useMemo(
    () => buildStudyCashByDateMap(progression, wealthTransactions),
    [progression, wealthTransactions],
  );

  const selectedDateISO = useMemo(
    () => addDaysISO(todayISO, selectedDayOffset),
    [todayISO, selectedDayOffset],
  );
  const prevSelectedDateISO = useMemo(
    () => addDaysISO(selectedDateISO, -1),
    [selectedDateISO],
  );

  const selectedDayTelemetry = useMemo(
    () =>
      computeDayTelemetry(
        selectedDateISO,
        slots,
        dailyLogs,
        papers,
        resolverArg,
        cashByDateMap,
      ),
    [selectedDateISO, slots, dailyLogs, papers, resolverArg, cashByDateMap],
  );

  const prevSelectedDayTelemetry = useMemo(
    () =>
      computeDayTelemetry(
        prevSelectedDateISO,
        slots,
        dailyLogs,
        papers,
        resolverArg,
        cashByDateMap,
      ),
    [prevSelectedDateISO, slots, dailyLogs, papers, resolverArg, cashByDateMap],
  );

  const pastDays = useMemo(() => {
    const list: (DayTelemetryResult & { shortLabel: string; fullLabel: string })[] = [];
    for (let offset = 0; offset >= -14; offset--) {
      const iso = addDaysISO(todayISO, offset);
      const t = computeDayTelemetry(iso, slots, dailyLogs, papers, resolverArg, cashByDateMap);
      if (offset === 0 || t.studiedMins > 0 || t.plannedMins > 0) {
        const dt = parseISODateLocal(iso);
        list.push({
          ...t,
          shortLabel: offset === 0 ? 'Today' : offset === -1 ? 'Yday' : formatShortDateISO(iso),
          fullLabel:
            offset === 0
              ? `Today · ${formatFullDateLabel(dt)}`
              : offset === -1
                ? `Yesterday · ${formatFullDateLabel(dt)}`
                : formatFullDateLabel(dt),
        });
      }
    }
    return list;
  }, [todayISO, slots, dailyLogs, papers, resolverArg, cashByDateMap]);

  const lastWeekPct = pastWeeks[0]?.completionPercent ?? null;
  const weekTrendDelta =
    lastWeekPct !== null ? currentWeekTelemetry.completionPct - lastWeekPct : null;
  const dailyTrendDelta =
    prevSelectedDayTelemetry.plannedMins > 0 || prevSelectedDayTelemetry.studiedMins > 0
      ? selectedDayTelemetry.completionPct - prevSelectedDayTelemetry.completionPct
      : null;

  const weeklyGrindDuel = useMemo(
    () =>
      computeWeeklyGrindDuel(
        todayISO,
        slots,
        dailyLogs,
        papers,
        fridayAnchor,
        fridayOverrides,
      ),
    [todayISO, slots, dailyLogs, papers, fridayAnchor, fridayOverrides],
  );

  const weeklyStudyGrade = useMemo(
    () =>
      evaluateWeeklyStudyGrade(
        weeklyGrindDuel.thisWeekSelfMins,
        weeklyGrindDuel.marathonClassDaysCount,
      ),
    [weeklyGrindDuel.thisWeekSelfMins, weeklyGrindDuel.marathonClassDaysCount],
  );

  const dailyGrindDuel = useMemo(
    () =>
      computeDailyGrindDuel(
        selectedDateISO,
        slots,
        dailyLogs,
        papers,
        fridayAnchor,
        fridayOverrides,
      ),
    [selectedDateISO, slots, dailyLogs, papers, fridayAnchor, fridayOverrides],
  );

  const selectedDayGrade = useMemo(
    () =>
      evaluateDailyStudyGrade(
        selectedDayTelemetry.selfStudiedMins,
        selectedDayTelemetry.classStudiedMins,
      ),
    [selectedDayTelemetry.selfStudiedMins, selectedDayTelemetry.classStudiedMins],
  );

  const todayPureStats = useMemo(
    () => computeDatePureMinutes(todayISO, slots, dailyLogs, papers, resolverArg),
    [todayISO, slots, dailyLogs, papers, resolverArg],
  );
  const todayGrade = useMemo(
    () => evaluateDailyStudyGrade(todayPureStats.selfMins, todayPureStats.classMins),
    [todayPureStats],
  );

  const topRecordPreview = useMemo(() => {
    const summary = computeStudyRecords(
      todayISO,
      slots,
      dailyLogs,
      papers,
      fridayAnchor,
      fridayOverrides,
    );
    const topDay = rankDayRecords(summary.allDays, 'total')[0] ?? null;
    const topWeek = rankWeekRecords(summary.allWeeks, 'total')[0] ?? null;
    return { topDay, topWeek };
  }, [todayISO, slots, dailyLogs, papers, fridayAnchor, fridayOverrides]);

  const activeGrade = analysisMode === 'weekly' ? weeklyStudyGrade : selectedDayGrade;

  const examCountdown = useMemo(() => getExamCountdown(), []);
  const latestPaperAvg = useMemo(() => {
    if (papers.length === 0) return null;
    return Math.round(papers.reduce((acc, p) => acc + p.combinedPercent, 0) / papers.length);
  }, [papers]);

  const activeTelemetry = analysisMode === 'weekly' ? currentWeekTelemetry : selectedDayTelemetry;
  const ringRadius = 33;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedCompletionPct = Math.max(0, Math.min(100, activeTelemetry.completionPct));
  const activeRingOffset =
    ringCircumference - (clampedCompletionPct / 100) * ringCircumference;
  const cometAngle = (clampedCompletionPct / 100) * 2 * Math.PI;
  const cometX = 38 + ringRadius * Math.cos(cometAngle);
  const cometY = 38 + ringRadius * Math.sin(cometAngle);

  const resetAnalysisTransform = () => {
    const el = analysisContainerRef.current;
    if (!el) return;
    el.style.transition = 'transform 280ms cubic-bezier(0.22, 1.12, 0.36, 1)';
    el.style.transform = '';
  };

  const handleAnalysisTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    e.stopPropagation();
    if (analysisContainerRef.current) {
      analysisContainerRef.current.style.transition = 'none';
    }
    analysisTouchRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      locked: null,
    };
  };

  const handleAnalysisTouchMove = (e: ReactTouchEvent<HTMLDivElement>) => {
    const start = analysisTouchRef.current;
    if (!start || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;

    if (!start.locked) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        start.locked = 'x';
      } else if (Math.abs(dy) > 12) {
        start.locked = 'y';
      }
    }

    if (start.locked === 'x') {
      e.stopPropagation();
      const el = analysisContainerRef.current;
      if (el) {
        const atLeftEdge = analysisMode === 'weekly' && dx > 0;
        const atRightEdge = analysisMode === 'daily' && dx < 0;
        const damped = atLeftEdge || atRightEdge ? dx * 0.22 : dx * 0.5;
        const clamped = Math.max(-72, Math.min(72, damped));
        el.style.transform = `translate3d(${clamped}px, 0, 0)`;
      }
    }
  };

  const handleAnalysisTouchEnd = (e: ReactTouchEvent<HTMLDivElement>) => {
    const start = analysisTouchRef.current;
    analysisTouchRef.current = null;
    resetAnalysisTransform();
    if (!start || e.changedTouches.length !== 1) return;
    e.stopPropagation();
    if (start.locked !== 'x') return;
    const dx = e.changedTouches[0].clientX - start.x;
    if (Math.abs(dx) < 38) return;
    haptics.tick();
    setAnalysisMode(dx < 0 ? 'daily' : 'weekly');
  };

  const handleAnalysisPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    analysisSwipeRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  const handleAnalysisPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    const start = analysisSwipeRef.current;
    analysisSwipeRef.current = null;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
    haptics.tick();
    setAnalysisMode(dx < 0 ? 'daily' : 'weekly');
  };

  const resetDeckTransform = () => {
    const el = deckContainerRef.current;
    if (!el) return;
    el.style.transition = 'transform 280ms cubic-bezier(0.22, 1.12, 0.36, 1)';
    el.style.transform = '';
  };

  const handleDeckTouchStart = (e: ReactTouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) return;
    e.stopPropagation();
    if (deckContainerRef.current) {
      deckContainerRef.current.style.transition = 'none';
    }
    deckTouchRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      locked: null,
    };
  };

  const handleDeckTouchMove = (e: ReactTouchEvent<HTMLElement>) => {
    const start = deckTouchRef.current;
    if (!start || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;

    if (!start.locked) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        start.locked = 'x';
      } else if (Math.abs(dy) > 12) {
        start.locked = 'y';
      }
    }

    if (start.locked === 'x') {
      e.stopPropagation();
      const el = deckContainerRef.current;
      if (el) {
        const atLeftEdge = deckMode === 'today' && dx > 0;
        const atRightEdge = deckMode === 'deadlines' && dx < 0;
        const damped = atLeftEdge || atRightEdge ? dx * 0.22 : dx * 0.5;
        const clamped = Math.max(-72, Math.min(72, damped));
        el.style.transform = `translate3d(${clamped}px, 0, 0)`;
      }
    }
  };

  const handleDeckTouchEnd = (e: ReactTouchEvent<HTMLElement>) => {
    const start = deckTouchRef.current;
    deckTouchRef.current = null;
    resetDeckTransform();
    if (!start || e.changedTouches.length !== 1) return;
    e.stopPropagation();
    if (start.locked !== 'x') return;
    const dx = e.changedTouches[0].clientX - start.x;
    if (Math.abs(dx) < 38) return;
    haptics.tick();
    setDeckMode(dx < 0 ? 'deadlines' : 'today');
  };

  const handleDeckPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    deckSwipeRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  const handleDeckPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    const start = deckSwipeRef.current;
    deckSwipeRef.current = null;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
    haptics.tick();
    setDeckMode(dx < 0 ? 'deadlines' : 'today');
  };

  const fxTimerRef = useRef<number | null>(null);
  const rewardTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
      if (rewardTimerRef.current) window.clearTimeout(rewardTimerRef.current);
    };
  }, []);

  const triggerFxFlash = (entityId: string) => {
    setJustCompletedId(entityId);
    if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
    fxTimerRef.current = window.setTimeout(() => {
      setJustCompletedId((cur) => (cur === entityId ? null : cur));
    }, 760);
  };

  const showRewardPop = (id: string, baseUsd: number) => {
    const mult = rushLive ? 2 : 1;
    const text = formatUsdCompact(baseUsd * mult, true);
    setRewardPop({ id, text });
    if (rewardTimerRef.current) window.clearTimeout(rewardTimerRef.current);
    rewardTimerRef.current = window.setTimeout(() => {
      setRewardPop((cur) => (cur?.id === id ? null : cur));
    }, 1100);
  };

  const triggerCompleteToggle = (
    dateISO: string,
    slot: TimetableSlot,
    currentlyDone: boolean,
    anchorEl?: HTMLElement | null,
  ) => {
    if (!currentlyDone) {
      haptics.success();
      triggerFxFlash(slot.id);
      emitWaterSplashAtElement(anchorEl);
      const baseUsd = computeSlotCashPreview(slot, missedItems);
      showRewardPop(slot.id, baseUsd);
    } else {
      haptics.tick();
    }
    onToggleSlotComplete(dateISO, slot.id);
  };

  const openPartialDialog = (slot: TimetableSlot) => {
    haptics.tap();
    const full = getEffectiveDurationMinutes(slot);
    setPartialMinsInput(todayLoggedBySlot[slot.id] ?? Math.max(15, Math.round(full / 2)));
    setPartialModalSlot(slot);
  };

  const openQuickAdd = (preferredKind: QuickAddKind = 'session') => {
    haptics.tap();
    setQuickKind(preferredKind);
    setQaIsSchool(false);
    setQaSlotCat('self-study');
    setQaSessionKind('study');
    setQaPlaybackSpeed(1.5);
    setQaEstSlotMins(60);
    setQaUnitId('');
    setQaSlotKind('general');
    setQaTitle('');
    setQaChecklist([]);
    setQaCheckDraft('');
    setQaHasInterval(false);
    setQaDeadline(tomorrowISO);
    setQaSlotDate(todayISO);
    setQuickAddOpen(true);
  };

  const handleAddQaChecklistItem = () => {
    const clean = qaCheckDraft.trim();
    if (!clean) return;
    haptics.tick();
    setQaChecklist((prev) => [
      ...prev,
      { id: `chk-${Date.now()}-${prev.length}`, text: clean, done: false },
    ]);
    setQaCheckDraft('');
  };

  const handleToggleInlineSlotCheck = (slot: TimetableSlot, itemId: string) => {
    if (!onUpdateSlot) return;
    const current = slot.checklist ?? [];
    const target = current.find((c) => c.id === itemId);
    const becomingDone = target ? !target.done : false;
    if (becomingDone) {
      haptics.success();
      showRewardPop(slot.id, ACADEMIC_PAYOUTS_USD.subtaskItem);
    } else {
      haptics.tick();
    }
    onUpdateSlot({
      ...slot,
      checklist: toggleParentChecklistItem(current, itemId),
    });
  };

  const handleToggleInlineSlotSubtask = (slot: TimetableSlot, parentId: string, subId: string) => {
    if (!onUpdateSlot) return;
    const current = slot.checklist ?? [];
    const parent = current.find((c) => c.id === parentId);
    const sub = parent?.subtasks?.find((s) => s.id === subId);
    const becomingDone = sub ? !sub.done : false;
    if (becomingDone) {
      haptics.success();
      showRewardPop(slot.id, ACADEMIC_PAYOUTS_USD.subtaskItem);
    } else {
      haptics.tick();
    }
    onUpdateSlot({
      ...slot,
      checklist: toggleSubtaskItem(current, parentId, subId),
    });
  };

  const handleAddInlineSlotSubtasks = (slot: TimetableSlot, parentId: string) => {
    if (!onUpdateSlot) return;
    const key = `slot:${slot.id}::${parentId}`;
    const raw = (inlineSubDraft[key] ?? '').trim();
    if (!raw) return;
    haptics.tick();
    onUpdateSlot({
      ...slot,
      checklist: addSubtasksToParent(slot.checklist ?? [], parentId, raw),
    });
    setInlineSubDraft((prev) => ({ ...prev, [key]: '' }));
  };

  const handleRemoveInlineSlotSubtask = (slot: TimetableSlot, parentId: string, subId: string) => {
    if (!onUpdateSlot) return;
    haptics.tap();
    onUpdateSlot({
      ...slot,
      checklist: removeSubtaskFromParent(slot.checklist ?? [], parentId, subId),
    });
  };

  const handleAddInlineSlotCheck = (slot: TimetableSlot) => {
    if (!onUpdateSlot) return;
    const key = `slot:${slot.id}`;
    const clean = (inlineCheckDraft[key] ?? '').trim();
    if (!clean) return;
    haptics.tick();
    const existing = slot.checklist ?? [];
    onUpdateSlot({
      ...slot,
      checklist: [
        ...existing,
        { id: `chk-${Date.now()}-${existing.length}`, text: clean, done: false },
      ],
    });
    setInlineCheckDraft((prev) => ({ ...prev, [key]: '' }));
  };

  const handleResetInlineSlotChecks = (slot: TimetableSlot) => {
    if (!onUpdateSlot || !slot.checklist || slot.checklist.length === 0) return;
    haptics.tap();
    onUpdateSlot({
      ...slot,
      checklist: resetAllChecklistItems(slot.checklist),
    });
  };

  const handleToggleInlineTaskCheck = (task: StudyTask, itemId: string) => {
    if (!onUpdateTask) return;
    const current = task.checklist ?? [];
    const target = current.find((c) => c.id === itemId);
    const becomingDone = target ? !target.done : false;
    if (becomingDone) {
      haptics.success();
      showRewardPop(task.id, ACADEMIC_PAYOUTS_USD.subtaskItem);
    } else {
      haptics.tick();
    }
    onUpdateTask({
      ...task,
      checklist: toggleParentChecklistItem(current, itemId),
    });
  };

  const handleToggleInlineTaskSubtask = (task: StudyTask, parentId: string, subId: string) => {
    if (!onUpdateTask) return;
    const current = task.checklist ?? [];
    const parent = current.find((c) => c.id === parentId);
    const sub = parent?.subtasks?.find((s) => s.id === subId);
    const becomingDone = sub ? !sub.done : false;
    if (becomingDone) {
      haptics.success();
      showRewardPop(task.id, ACADEMIC_PAYOUTS_USD.subtaskItem);
    } else {
      haptics.tick();
    }
    onUpdateTask({
      ...task,
      checklist: toggleSubtaskItem(current, parentId, subId),
    });
  };

  const handleAddInlineTaskSubtasks = (task: StudyTask, parentId: string) => {
    if (!onUpdateTask) return;
    const key = `task:${task.id}::${parentId}`;
    const raw = (inlineSubDraft[key] ?? '').trim();
    if (!raw) return;
    haptics.tick();
    onUpdateTask({
      ...task,
      checklist: addSubtasksToParent(task.checklist ?? [], parentId, raw),
    });
    setInlineSubDraft((prev) => ({ ...prev, [key]: '' }));
  };

  const handleRemoveInlineTaskSubtask = (task: StudyTask, parentId: string, subId: string) => {
    if (!onUpdateTask) return;
    haptics.tap();
    onUpdateTask({
      ...task,
      checklist: removeSubtaskFromParent(task.checklist ?? [], parentId, subId),
    });
  };

  const handleAddInlineTaskCheck = (task: StudyTask) => {
    if (!onUpdateTask) return;
    const key = `task:${task.id}`;
    const clean = (inlineCheckDraft[key] ?? '').trim();
    if (!clean) return;
    haptics.tick();
    const existing = task.checklist ?? [];
    onUpdateTask({
      ...task,
      checklist: [
        ...existing,
        { id: `chk-${Date.now()}-${existing.length}`, text: clean, done: false },
      ],
    });
    setInlineCheckDraft((prev) => ({ ...prev, [key]: '' }));
  };

  const qaInvalidRange = getDurationMinutes(qaStart, qaEnd) <= 0;
  const qaIntervalWindow = qaHasInterval
    ? getSessionIntervalWindow({
        startTime: qaStart,
        endTime: qaEnd,
        intervalStartTime: qaIntervalStart,
        intervalEndTime: qaIntervalEnd,
      })
    : undefined;
  const qaInvalidIntervalRange = qaHasInterval && !qaInvalidRange && !qaIntervalWindow;

  const handleSubmitQuickAdd = (sessionAction: 'schedule' | 'queue' | 'auto' = 'schedule') => {
    const isSchoolQuick = quickKind === 'session' && qaSlotCat === 'class' && qaIsSchool;
    const unitObj = !isSchoolQuick ? findSyllabusUnit(qaUnitId) : undefined;
    const effectiveTitle =
      qaTitle.trim() ||
      (isSchoolQuick
        ? 'School'
        : unitObj
          ? `${unitObj.code}: ${unitObj.title}`
          : '');
    if (!effectiveTitle) return;
    haptics.success();

    if (quickKind === 'task' && onQuickAddTask) {
      onQuickAddTask({
        id: `task-qa-${Date.now()}`,
        title: effectiveTitle,
        subject: qaSubject,
        unitId: qaUnitId || undefined,
        kind: 'task',
        defaultSessionMins: qaEstMins,
        deadlineISO: qaDeadline || undefined,
        importance: qaImportance,
        checklist: qaChecklist,
        notes: 'Added via Home Quick-Add',
        status: 'active',
        order: tasks.length,
        createdAtISO: todayISO,
        autoBlockDefault: true,
      });
    } else if (quickKind === 'missed' && onQuickAddMissed) {
      onQuickAddMissed({
        id: `missed-qa-${Date.now()}`,
        category: qaMissedCat,
        subject: qaSubject,
        unitId: qaUnitId || undefined,
        title: effectiveTitle,
        notes: 'Added via Home Quick-Add',
        estimatedMins: qaEstMins,
        playbackSpeed: qaMissedCat === 'recording' ? 1.5 : undefined,
        deadlineISO: qaDeadline || undefined,
        importance: qaImportance,
        status: 'active',
        autoBlockDefault: true,
        createdAtISO: todayISO,
      });
    } else if (quickKind === 'session' && onQuickAddSlot) {
      const effectiveCategory: SlotCategory = isSchoolQuick
        ? 'class'
        : SESSION_KIND_META[qaSessionKind].category;
      const effectiveKind: SessionKind = isSchoolQuick ? 'live' : qaSessionKind;
      const baseSession: TimetableSlot = {
        id: `slot-qa-${Date.now()}`,
        day: 'Mon',
        startTime: qaStart,
        endTime: qaEnd,
        category: effectiveCategory,
        sessionKind: effectiveKind,
        playbackSpeed: !isSchoolQuick && effectiveKind === 'recording' ? qaPlaybackSpeed : undefined,
        subject: isSchoolQuick ? 'biology' : qaSubject,
        classPresetId: isSchoolQuick ? 'school-day' : undefined,
        isSchool: isSchoolQuick ? true : undefined,
        unitId: !isSchoolQuick && qaUnitId ? qaUnitId : undefined,
        taskKind: effectiveCategory === 'self-study' ? qaSlotKind : undefined,
        checklist: !isSchoolQuick && qaChecklist.length > 0 ? qaChecklist : undefined,
        title: effectiveTitle,
        subtitle: isSchoolQuick
          ? 'School · Unlocked (+$1,500)'
          : formatSessionKindLabel({
              title: effectiveTitle,
              subtitle: '',
              category: effectiveCategory,
              sessionKind: effectiveKind,
              playbackSpeed: qaPlaybackSpeed,
            }),
        autoBlock: isSchoolQuick ? false : qaAutoBlock,
        mode: isSchoolQuick ? 'physical' : 'online',
        travelBeforeMins: 0,
        travelAfterMins: 0,
      };

      if (sessionAction === 'queue' && !isSchoolQuick) {
        onQuickAddSlot({
          ...baseSession,
          isUnscheduled: true,
          plannedDurationMins: qaEstSlotMins,
          startTime: '18:00',
          endTime: minutesToHHMM((18 * 60 + qaEstSlotMins) % 1440),
        });
      } else if (sessionAction === 'auto' && !isSchoolQuick && onRequestSlotPicker) {
        setQuickAddOpen(false);
        onRequestSlotPicker(
          {
            title: effectiveTitle,
            subject: baseSession.subject,
            durationMins: qaEstSlotMins,
            autoBlockDefault: baseSession.autoBlock,
            badgeLabel: `${(SUBJECT_META[baseSession.subject] ?? SUBJECT_META.other).name} · ${formatSessionKindLabel(baseSession)}`,
            initialMode: 'auto',
          },
          (sug) => {
            onQuickAddSlot({
              ...baseSession,
              isUnscheduled: false,
              day: sug.day,
              specificDateISO: sug.dateISO ?? todayISO,
              startTime: sug.startTime,
              endTime: sug.endTime,
              autoBlock: sug.autoBlock,
              plannedDurationMins: getDurationMinutes(sug.startTime, sug.endTime),
            });
          },
        );
        return;
      } else {
        if (qaInvalidRange || (!isSchoolQuick && qaInvalidIntervalRange)) return;
        const targetDate = qaSlotDate || todayISO;
        const dow = getDayOfWeek(parseISODateLocal(targetDate));
        const ivStart = !isSchoolQuick && qaHasInterval && qaIntervalWindow ? qaIntervalStart : undefined;
        const ivEnd = !isSchoolQuick && qaHasInterval && qaIntervalWindow ? qaIntervalEnd : undefined;
        onQuickAddSlot({
          ...baseSession,
          isUnscheduled: false,
          day: dow,
          specificDateISO: targetDate,
          intervalStartTime: ivStart,
          intervalEndTime: ivEnd,
          allowOvernight:
            toExtendedEndMinutes(qaStart, qaEnd) > 1440 ? true : undefined,
          plannedDurationMins: getEffectiveDurationMinutes({
            startTime: qaStart,
            endTime: qaEnd,
            intervalStartTime: ivStart,
            intervalEndTime: ivEnd,
          }),
        });
      }
    }

    setQuickAddOpen(false);
  };

  const todayUncheckedTasksCount = activeTasksSorted.filter((t) => t.status === 'active').length;
  const carryoverRemainingCount = carryoverTodaySlots.filter(
    (s) => !ydayCompletedIds.includes(s.id),
  ).length;
  const todayRemainingTotal =
    todayRemainingSlots.length + carryoverRemainingCount + todayUncheckedTasksCount;
  const todayAllCount = todaySlots.length + carryoverTodaySlots.length + activeTasksSorted.length;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-6 lg:pt-6">
      {/* Refined Header: Greeting, Date, Exam Chip, Day Builder, Bounce-Back & Quick Add */}
      <div className="animate-card-cascade flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h1 className="heading-balance text-xl font-bold tracking-tight text-[#07142B] dark:text-white sm:text-2xl">
            {getTimeGreeting(now)}
          </h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#0B234A]/72 dark:text-sky-200/75">
            <span>{formatFullDateLabel(now)}</span>
            {onOpenExamCountdown && (
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  onOpenExamCountdown();
                }}
                className="ios-glass-control tactile-press inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-blue-700 dark:text-cyan-300"
              >
                <CrystalHourglassIcon className="h-3.5 w-3.5" />
                <span className="tabular-nums">{examCountdown.days}d to A/L</span>
                <ChevronRight className="h-3 w-3 opacity-75" />
              </button>
            )}
            {onOpenLeaderboard && (
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  onOpenLeaderboard();
                }}
                className="ios-glass-control tactile-press inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300"
              >
                <Trophy className="h-3.5 w-3.5" />
                <span>Leaderboard</span>
                <ChevronRight className="h-3 w-3 opacity-75" />
              </button>
            )}
            {onOpenGoals && (
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  onOpenGoals();
                }}
                className="ios-glass-control tactile-press inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
              >
                <Target className="h-3.5 w-3.5" />
                <span>Goals</span>
                {goalsSummary && goalsSummary.claimableCount > 0 ? (
                  <span className="tabular-nums rounded-full bg-amber-500 px-1.5 text-[9.5px] font-extrabold text-[#1F1200]">
                    {goalsSummary.claimableCount}
                  </span>
                ) : goalsSummary && goalsSummary.activeCount > 0 ? (
                  <span className="tabular-nums opacity-75">
                    {goalsSummary.activeCount}
                  </span>
                ) : null}
                <ChevronRight className="h-3 w-3 opacity-75" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                setRecapOpen(true);
              }}
              className="ios-glass-control tactile-press inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-sky-700 dark:text-cyan-300"
            >
              <FileBarChart2 className="h-3.5 w-3.5" />
              <span>Recap</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenBounceBack && (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onOpenBounceBack();
              }}
              title="Bounce-Back Reset"
              aria-label="Open Bounce-Back Reset"
              className={`ios-glass-control tactile-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold whitespace-nowrap ${
                missedPastDaysCount >= 2
                  ? 'border border-emerald-400/50 text-emerald-700 dark:text-emerald-300'
                  : 'text-[#0B234A]/80 dark:text-sky-200'
              }`}
            >
              <HeartHandshake className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Bounce-Back</span>
            </button>
          )}
          {onOpenAutoPlanDay && (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onOpenAutoPlanDay();
              }}
              className="ios-glass-control ios-glass-prism-rim tactile-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-sky-700 whitespace-nowrap dark:text-cyan-200"
            >
              <CrystalWandIcon className="h-4 w-4" />
              <span>Day Builder</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openQuickAdd('session')}
            className="studio-accent-bg tactile-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white whitespace-nowrap shadow-md"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Quick Add</span>
          </button>
        </div>
      </div>

      {onOpenBounceBack && missedPastDaysCount >= 2 && (
        <div className="ios-glass mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-[24px] border border-emerald-400/45 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/18 text-emerald-700 dark:text-emerald-300">
              <HeartHandshake className="h-4 w-4" />
            </span>
            <p className="min-w-0 text-xs text-[#07142B] dark:text-sky-100">
              <span className="font-bold">Away for {missedPastDaysCount} days?</span>{' '}
              <span className="text-[#0B234A]/75 dark:text-sky-200/80">
                Keep your streak &amp; waive past penalties cleanly.
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onOpenBounceBack();
            }}
            className="tactile-press inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 text-xs font-semibold text-white shadow-sm whitespace-nowrap dark:bg-emerald-500"
          >
            <span>Bounce-Back Reset</span>
          </button>
        </div>
      )}

      {/* Compact Focus Glance Header (single sleek progress arc, expands full Hero on tap) */}
      {(() => {
        const glanceTotal = todaySlots.length;
        const glanceDone = todaySlots.filter((s) => todayCompletedIds.includes(s.id)).length;
        const glanceLeft = Math.max(0, glanceTotal - glanceDone);
        const glancePct = glanceTotal > 0 ? Math.round((glanceDone / glanceTotal) * 100) : 0;
        const glanceCirc = 2 * Math.PI * 16;
        const glanceOffset = glanceCirc * (1 - glancePct / 100);
        const pendingSorted = todaySlots
          .filter((s) => !todayCompletedIds.includes(s.id))
          .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
        const liveSlot = pendingSorted.find((s) => {
          const st = toMinutes(s.startTime);
          const en = toExtendedEndMinutes(s.startTime, s.endTime);
          return currentMinuteOfDay >= st && currentMinuteOfDay < en;
        });
        const upcomingSlot = pendingSorted.find((s) => toMinutes(s.startTime) > currentMinuteOfDay);
        let nextLabel = 'All clear today';
        let nextSub = `${glanceDone} done`;
        if (liveSlot) {
          const rem = Math.max(1, toExtendedEndMinutes(liveSlot.startTime, liveSlot.endTime) - currentMinuteOfDay);
          nextLabel = `Live · ${liveSlot.title}`;
          nextSub = `${formatDuration(rem)} left`;
        } else if (upcomingSlot) {
          const wait = Math.max(1, toMinutes(upcomingSlot.startTime) - currentMinuteOfDay);
          nextLabel = upcomingSlot.title;
          nextSub = `In ${formatDuration(wait)} · ${formatTime12h(upcomingSlot.startTime)}`;
        } else if (glanceLeft > 0) {
          nextLabel = `${glanceLeft} left to wrap up`;
          nextSub = `${glanceDone}/${glanceTotal} done`;
        }

        return (
          <button
            type="button"
            onClick={() => {
              haptics.tick();
              setHeroExpanded((v) => !v);
            }}
            aria-expanded={heroExpanded}
            className="ios-glass-strong tactile-press mt-3.5 flex w-full items-center justify-between gap-3 rounded-full px-3.5 py-2.5 text-left"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
                <svg viewBox="0 0 40 40" className="h-full w-full -rotate-90" aria-hidden="true">
                  <circle
                    cx="20"
                    cy="20"
                    r="16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3.5"
                    className="text-[#0B234A]/14 dark:text-white/15"
                  />
                  <circle
                    cx="20"
                    cy="20"
                    r="16"
                    fill="none"
                    stroke={ringStops.stop2}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={glanceCirc}
                    strokeDashoffset={glanceOffset}
                    className="transition-[stroke-dashoffset] duration-500"
                  />
                </svg>
                <span className="tabular-nums absolute text-[10px] font-extrabold text-[#07142B] dark:text-white">
                  {glancePct}%
                </span>
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#07142B] dark:text-white">
                  {nextLabel}
                </p>
                <p className="tabular-nums truncate text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                  {nextSub} · {glanceDone} done / {glanceLeft} left
                </p>
              </div>
            </div>
            <span className="ios-glass-control inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sky-700 dark:text-cyan-300">
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  heroExpanded ? 'rotate-180' : ''
                }`}
              />
            </span>
          </button>
        );
      })()}

      {/* Row 1: Expandable Swipeable Weekly <-> Daily Analysis & Productivity Summary */}
      {heroExpanded && (
      <div
        ref={analysisContainerRef}
        data-no-tab-swipe="true"
        onTouchStart={handleAnalysisTouchStart}
        onTouchMove={handleAnalysisTouchMove}
        onTouchEnd={handleAnalysisTouchEnd}
        onTouchCancel={handleAnalysisTouchEnd}
        onPointerDown={handleAnalysisPointerDown}
        onPointerUp={handleAnalysisPointerUp}
        onPointerCancel={() => {
          analysisSwipeRef.current = null;
        }}
        className="animate-panel-in mt-3 grid touch-pan-y grid-cols-1 items-stretch gap-4 lg:grid-cols-12"
      >
        <section className="atelier-stage relative flex flex-col justify-between gap-4 rounded-[38px] p-5 sm:p-6 lg:col-span-7">
          {justCompletedId && effectiveStudio.completionFx === 'aurora' && (
            <span
              aria-hidden="true"
              className="animate-crystal-sweep pointer-events-none absolute inset-y-0 left-0 w-1/2 opacity-80"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, var(--studio-accent-2) 50%, transparent 100%)',
              }}
            />
          )}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-4">
              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                {justCompletedId && effectiveStudio.completionFx === 'ripple' && (
                  <span
                    aria-hidden="true"
                    className="animate-fx-ripple pointer-events-none absolute -inset-1 rounded-full border-2"
                    style={{ borderColor: 'var(--studio-accent-2)' }}
                  />
                )}
                {justCompletedId && effectiveStudio.completionFx === 'burst' && (
                  <span
                    aria-hidden="true"
                    className="animate-fx-burst pointer-events-none absolute -inset-2 rounded-full border-2 border-dashed"
                    style={{
                      borderColor: 'var(--studio-accent-2)',
                      boxShadow: '0 0 22px var(--studio-accent-glow)',
                    }}
                  />
                )}
                <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90" aria-hidden="true">
                  <defs>
                    <linearGradient id="dashWeekRing" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor={ringStops.stop1} />
                      <stop offset="55%" stopColor={ringStops.stop2} />
                      <stop offset="100%" stopColor={ringStops.stop3} />
                    </linearGradient>
                    <clipPath id="heroWaterCircleClip">
                      <circle cx="38" cy="38" r="27.5" />
                    </clipPath>
                  </defs>
                  <g clipPath="url(#heroWaterCircleClip)" transform="rotate(90 38 38)">
                    <g
                      style={{
                        transform: `translateY(${
                          clampedCompletionPct <= 0
                            ? 60
                            : ((100 - clampedCompletionPct) / 100) * 55
                        }px)`,
                        transition: 'transform 640ms var(--ease-water-glide)',
                      }}
                    >
                      <path
                        className="water-meniscus-drift"
                        d="M 0 11 Q 19 7, 38 11 T 76 11 Q 95 7, 114 11 T 152 11 L 152 80 L 0 80 Z"
                        fill={ringStops.stop2}
                        fillOpacity="0.22"
                      />
                      <path
                        className="water-meniscus-drift"
                        style={{ animationDuration: '6.2s', animationDirection: 'reverse' }}
                        d="M 0 13 Q 19 16, 38 13 T 76 13 Q 95 16, 114 13 T 152 13 L 152 80 L 0 80 Z"
                        fill={ringStops.stop3}
                        fillOpacity="0.16"
                      />
                    </g>
                  </g>
                  {activeRingSkin.dashed && (
                    <circle
                      cx="38"
                      cy="38"
                      r={ringRadius - 5.5}
                      fill="none"
                      stroke={ringStops.stop2}
                      strokeOpacity="0.45"
                      strokeWidth="1.6"
                      strokeDasharray="4 4"
                    />
                  )}
                  <circle
                    cx="38"
                    cy="38"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6"
                    className="text-[#0B234A]/14 dark:text-white/15"
                  />
                  <circle
                    cx="38"
                    cy="38"
                    r={ringRadius}
                    fill="none"
                    stroke="url(#dashWeekRing)"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={activeRingOffset}
                    className="transition-[stroke-dashoffset] duration-600 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  />
                  {clampedCompletionPct > 0 && (
                    <>
                      <circle
                        cx={cometX}
                        cy={cometY}
                        r="5.5"
                        fill={ringStops.stop3}
                        fillOpacity="0.34"
                        className="animate-beacon"
                        style={{ transformOrigin: `${cometX}px ${cometY}px` }}
                      />
                      <circle
                        cx={cometX}
                        cy={cometY}
                        r="3"
                        fill="#FFFFFF"
                        stroke={ringStops.stop2}
                        strokeWidth="1.5"
                      />
                    </>
                  )}
                </svg>
                <RollingNumber
                  value={activeTelemetry.completionPct}
                  suffix="%"
                  durationMs={460}
                  className="tabular-nums absolute text-lg font-extrabold text-[#07142B] dark:text-white"
                />
              </div>

              <div
                key={`${analysisMode}-${analysisMode === 'daily' ? selectedDateISO : 'week'}`}
                className="animate-panel-in min-w-0"
              >
                {analysisMode === 'weekly' ? (
                  <p className="atelier-eyebrow text-sky-700 dark:text-cyan-300">
                    Kithnuka · {formatWeekRange(currentWeekDays[0].dateISO)}
                  </p>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={selectedDayOffset <= -30}
                      onClick={() => {
                        haptics.tick();
                        setSelectedDayOffset((d) => Math.max(-30, d - 1));
                      }}
                      aria-label="Previous day analysis"
                      className="tactile-press inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/75 bg-white/60 text-sky-800 shadow-sm disabled:opacity-35 dark:border-white/15 dark:bg-white/12 dark:text-cyan-200"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <p className="atelier-eyebrow text-sky-700 dark:text-cyan-300">
                      {selectedDayOffset === 0
                        ? `Today · ${formatShortDateISO(selectedDateISO)}`
                        : selectedDayOffset === -1
                          ? `Yesterday · ${formatShortDateISO(selectedDateISO)}`
                          : formatFullDateLabel(parseISODateLocal(selectedDateISO))}
                    </p>
                    <button
                      type="button"
                      disabled={selectedDayOffset >= 0}
                      onClick={() => {
                        haptics.tick();
                        setSelectedDayOffset((d) => Math.min(0, d + 1));
                      }}
                      aria-label="Next day analysis"
                      className="tactile-press inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/75 bg-white/60 text-sky-800 shadow-sm disabled:opacity-35 dark:border-white/15 dark:bg-white/12 dark:text-cyan-200"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <h2 className="tabular-nums mt-1 text-2xl font-extrabold tracking-tight text-[#07142B] dark:text-white sm:text-[28px]">
                  <RollingNumber
                    value={activeTelemetry.studiedMins}
                    durationMs={460}
                    format={(mins) =>
                      mins > 0 ? `${formatDuration(mins)} studied` : '0m studied'
                    }
                  />
                </h2>
                <p className="tabular-nums mt-0.5 text-xs text-[#0B234A]/72 dark:text-sky-100/75">
                  {activeTelemetry.doneSlots}/{activeTelemetry.totalSlots} slots done ·{' '}
                  {activeTelemetry.plannedMins > 0
                    ? `${formatDuration(activeTelemetry.plannedMins)} planned`
                    : 'No slots planned'}
                  {analysisMode === 'daily' && selectedDayTelemetry.bonusPaperMins > 0
                    ? ` · +${formatDuration(selectedDayTelemetry.bonusPaperMins)} paper`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div
                title={activeGrade.contextNote}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-xs font-extrabold ${activeGrade.badgeClass}`}
              >
                <Trophy className="h-3.5 w-3.5 shrink-0" />
                <span>{activeGrade.letter}</span>
                <span className="text-[10.5px] font-semibold opacity-80">· {activeGrade.title}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onOpenAbilities();
                }}
                className="atelier-stage-subtle tactile-press inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[11px] font-bold text-[#07142B] dark:text-white"
              >
                <Flame className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                <RollingNumber
                  value={progression.streakDays}
                  suffix="d Streak"
                  durationMs={460}
                  className="tabular-nums"
                />
                {progression.streakDays > 0 && (
                  <>
                    <span className="opacity-45">·</span>
                    <span className="tabular-nums text-emerald-700 dark:text-emerald-300">
                      +{Math.min(30, progression.streakDays * 3)}% Bonus
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onOpenBlockerPreview();
                }}
                className={`atelier-stage-subtle tactile-press inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold ${
                  rushLive || activeLock.active
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-[#0B234A] dark:text-sky-100'
                }`}
              >
                {rushLive ? <Zap className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                <span>
                  {rushLive
                    ? '2× Overtime Live'
                    : activeLock.active
                      ? `Locked · ${activeLock.untilTimeLabel}`
                      : 'Shield'}
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#0B234A]/10 pt-3 text-[11px] dark:border-white/12">
            <span className="font-medium text-[#0B234A]/72 dark:text-sky-100/72">
              {activeGrade.contextNote}
            </span>
            <span className="tabular-nums font-bold text-sky-700 dark:text-cyan-300">
              {activeGrade.nextLetter
                ? `${formatDuration(activeGrade.minsToNext)} to Grade ${activeGrade.nextLetter}`
                : 'Top Grade S Reached'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-[#0B234A]/10 pt-3 sm:grid-cols-2 dark:border-white/12">
            <div className="atelier-stage-subtle rounded-[24px] px-3.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold">
                <span className="text-[#0B234A]/72 dark:text-sky-100/75">Subject Balance</span>
                <span className="tabular-nums text-sky-700 dark:text-cyan-300">
                  Classes {activeTelemetry.classStudiedMins > 0 ? formatDuration(activeTelemetry.classStudiedMins) : '0m'} · Study{' '}
                  {activeTelemetry.selfStudiedMins > 0 ? formatDuration(activeTelemetry.selfStudiedMins) : '0m'}
                </span>
              </div>
              <div className="liquid-fill-wave mt-2 flex h-2 overflow-hidden rounded-full bg-[#0B234A]/10 dark:bg-white/12">
                <div
                  style={{
                    width: `${
                      activeTelemetry.studiedMins > 0
                        ? Math.round(
                            (activeTelemetry.classStudiedMins / activeTelemetry.studiedMins) * 100,
                          )
                        : 50
                    }%`,
                  }}
                  className="liquid-bar h-full bg-blue-500 dark:bg-blue-400"
                />
                <div
                  style={{
                    width: `${
                      activeTelemetry.studiedMins > 0
                        ? Math.round(
                            (activeTelemetry.selfStudiedMins / activeTelemetry.studiedMins) * 100,
                          )
                        : 50
                    }%`,
                  }}
                  className="liquid-bar h-full bg-cyan-500 dark:bg-cyan-300"
                />
                {activeTelemetry.schoolStudiedMins > 0 && (
                  <div
                    style={{
                      width: `${Math.max(
                        6,
                        Math.round(
                          (activeTelemetry.schoolStudiedMins / activeTelemetry.studiedMins) * 100,
                        ),
                      )}%`,
                    }}
                    className="liquid-bar school-bar-gradient h-full"
                  />
                )}
              </div>
              {activeTelemetry.schoolStudiedMins > 0 && (
                <div className="mt-1.5 flex items-center justify-between text-[10.5px] font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                    <span className="school-bar-gradient inline-block h-2 w-2 rounded-full" />
                    <span>School Hours</span>
                  </span>
                  <span className="tabular-nums font-bold text-amber-700 dark:text-amber-300">
                    {formatDuration(activeTelemetry.schoolStudiedMins)}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              {(['biology', 'physics', 'chemistry', 'other'] as SubjectId[])
                .filter(
                  (subj) =>
                    subj !== 'other' ||
                    activeTelemetry.perSubject.other.planned > 0 ||
                    activeTelemetry.perSubject.other.done > 0,
                )
                .map((subj) => {
                const meta = SUBJECT_META[subj];
                const stat = activeTelemetry.perSubject[subj];
                const pct =
                  stat.planned > 0
                    ? Math.min(100, Math.round((stat.done / stat.planned) * 100))
                    : stat.done > 0
                      ? 100
                      : 0;
                return (
                  <div key={subj} className="flex items-center gap-2 text-[11px]">
                    <span className="w-10 shrink-0 font-bold text-[#07142B] dark:text-white">{meta.short}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#0B234A]/10 dark:bg-white/14">
                      <div
                        style={{ width: `${pct}%` }}
                        className={`liquid-bar h-full rounded-full ${meta.bar}`}
                      />
                    </div>
                    <span className="tabular-nums w-20 text-right text-[#0B234A]/72 dark:text-sky-100/75">
                      {stat.planned > 0
                        ? `${stat.done > 0 ? formatDuration(stat.done) : '0m'}/${formatDuration(stat.planned)}`
                        : stat.done > 0
                          ? formatDuration(stat.done)
                          : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pager dots only (swipe left/right between Weekly & Daily analysis) */}
          <div className="flex items-center justify-center gap-1 pt-0.5">
            {(['weekly', 'daily'] as const).map((mode) => {
              const isSelected = analysisMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-label={mode === 'weekly' ? 'Weekly analysis' : 'Daily analysis'}
                  aria-pressed={isSelected}
                  onClick={() => {
                    haptics.tick();
                    setAnalysisMode(mode);
                  }}
                  className="tactile-press flex min-h-[28px] items-center justify-center px-1.5"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                      isSelected
                        ? 'w-6 bg-sky-600 dark:bg-cyan-300'
                        : 'w-1.5 bg-[#0B234A]/22 dark:bg-white/25'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </section>

        {/* Weekly / Daily Productivity Summary + Grind Duel + History Modal Trigger */}
        <section className="atelier-panel flex flex-col justify-between rounded-[34px] p-5 lg:col-span-5">
          <div
            key={analysisMode === 'weekly' ? 'summary-weekly' : `summary-daily-${selectedDateISO}`}
            className="animate-panel-in flex flex-1 flex-col justify-between gap-3"
          >
          {analysisMode === 'weekly' ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
                  <h2 className="text-sm font-semibold text-[#07142B] dark:text-white">
                    This Week
                  </h2>
                </div>
                {weekTrendDelta !== null && (
                  <span
                    className={`tabular-nums rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                      weekTrendDelta >= 0
                        ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                        : 'bg-orange-500/18 text-orange-700 dark:text-orange-300'
                    }`}
                  >
                    {weekTrendDelta >= 0 ? `+${weekTrendDelta}%` : `${weekTrendDelta}%`} vs last wk
                  </span>
                )}
              </div>

              {/* Weekly Grind Duel: Beat Last Week (Self-Study Only) */}
              <div
                className={`ios-glass-tile rounded-[22px] border p-3 ${
                  weeklyGrindDuel.beaten
                    ? 'border-emerald-400/65'
                    : 'border-cyan-400/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#07142B] dark:text-white">
                    <Swords className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
                    <span>Beat Last Week Grind</span>
                  </span>
                  <span
                    className={`tabular-nums inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      weeklyGrindDuel.beaten
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'bg-blue-500/15 text-blue-700 dark:text-cyan-300'
                    }`}
                  >
                    <span>
                      {weeklyGrindDuel.beaten
                        ? `Won ${formatUsdCompact(ACADEMIC_PAYOUTS_USD.beatLastWeek, true)}`
                        : formatUsdCompact(ACADEMIC_PAYOUTS_USD.beatLastWeek, true)}
                    </span>
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-blue-950/12 dark:bg-white/12">
                    <div
                      style={{ width: `${weeklyGrindDuel.progressPct}%` }}
                      className={`liquid-bar liquid-fill-wave h-full rounded-full ${
                        weeklyGrindDuel.beaten
                          ? 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                          : 'bg-gradient-to-r from-blue-600 to-cyan-400'
                      }`}
                    />
                  </div>
                  <span className="tabular-nums text-[10.5px] font-bold text-[#07142B] dark:text-sky-100">
                    {weeklyGrindDuel.thisWeekSelfMins > 0
                      ? formatDuration(weeklyGrindDuel.thisWeekSelfMins)
                      : '0m'}{' '}
                    / {formatDuration(weeklyGrindDuel.targetMins)}
                  </span>
                </div>
                <p className="mt-1 text-[10.5px] text-[#0B234A]/72 dark:text-sky-200/75">
                  {weeklyGrindDuel.beaten
                    ? `Ahead by ${formatDuration(weeklyGrindDuel.minsAhead)} vs last week (self-study only)`
                    : `${formatDuration(weeklyGrindDuel.minsRemaining)} pure self-study needed to edge out last week`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="ios-glass-tile rounded-[22px] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/70">
                    Top Subject
                  </p>
                  <p className={`mt-1 text-sm font-bold ${(SUBJECT_META[currentWeekTelemetry.topSubject] ?? SUBJECT_META.other).text}`}>
                    {(SUBJECT_META[currentWeekTelemetry.topSubject] ?? SUBJECT_META.other).name}
                  </p>
                  <p className="tabular-nums text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                    {formatDuration(currentWeekTelemetry.perSubject[currentWeekTelemetry.topSubject]?.planned ?? 0)} this week
                  </p>
                </div>

                <div className="ios-glass-tile rounded-[22px] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/70">
                    Today Progress
                  </p>
                  <p className="tabular-nums mt-1 text-sm font-bold text-[#07142B] dark:text-white">
                    {todayCompletedIds.length}/{todaySlots.length} slots
                  </p>
                  <p className="tabular-nums text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                    {todayRemainingSlots.length} left today
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onOpenMissedPage?.();
                  }}
                  className="ios-glass-tile rounded-[22px] p-3 text-left transition-transform duration-100 active:scale-[0.98]"
                >
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-300">
                    <PlaySquare className="h-3 w-3" />
                    <span>Missed Backlog</span>
                  </p>
                  <p className="tabular-nums mt-1 text-sm font-bold text-[#07142B] dark:text-white">
                    {pendingMissedCount} pending
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onOpenPapers?.();
                  }}
                  className="ios-glass-tile rounded-[22px] p-3 text-left transition-transform duration-100 active:scale-[0.98]"
                >
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-sky-600 dark:text-cyan-300">
                    <FileBarChart2 className="h-3 w-3" />
                    <span>Paper Reviews</span>
                  </p>
                  <p className="tabular-nums mt-1 text-sm font-bold text-[#07142B] dark:text-white">
                    {unreviewedPapersCount > 0
                      ? `${unreviewedPapersCount} to review`
                      : latestPaperAvg !== null
                        ? `${latestPaperAvg}% avg`
                        : 'All clear'}
                  </p>
                </button>
              </div>

              <div className="ios-glass-control flex flex-wrap items-center justify-between gap-2 rounded-[18px] px-3.5 py-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#07142B] dark:text-white">
                  <Activity className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                  <span>Balance</span>
                </span>
                {balanceRadarActive ? (
                  <span className="tabular-nums font-semibold text-[#0B234A]/80 dark:text-sky-100/85">
                    Bio {currentWeekTelemetry.shares.biology}% · Phy {currentWeekTelemetry.shares.physics}% · Chem{' '}
                    {currentWeekTelemetry.shares.chemistry}% · Focus:{' '}
                    <strong className={(SUBJECT_META[currentWeekTelemetry.weakestSubject] ?? SUBJECT_META.other).text}>
                      {(SUBJECT_META[currentWeekTelemetry.weakestSubject] ?? SUBJECT_META.other).short}
                    </strong>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      onOpenAbilities();
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Market Operator →</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-2">
                {onOpenLeaderboard && (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      onOpenLeaderboard();
                    }}
                    className="ios-glass-control flex min-h-[38px] items-center justify-between gap-2 rounded-full border border-amber-400/45 px-4 text-xs font-semibold text-amber-800 transition-transform duration-100 active:scale-[0.98] dark:text-amber-200"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <span className="truncate">Best Day &amp; Week Leaderboard</span>
                    </span>
                    <span className="tabular-nums inline-flex shrink-0 items-center gap-1 text-[10.5px] font-bold opacity-85">
                      {topRecordPreview.topWeek
                        ? `Best Wk ${formatDuration(topRecordPreview.topWeek.metricMins)}`
                        : 'Open'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                )}

                {onOpenGoals && (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      onOpenGoals();
                    }}
                    className="ios-glass-control flex min-h-[38px] items-center justify-between gap-2 rounded-full border border-emerald-400/45 px-4 text-xs font-semibold text-emerald-800 transition-transform duration-100 active:scale-[0.98] dark:text-emerald-200"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <Target className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      <span className="truncate">Goals &amp; Targets</span>
                    </span>
                    <span className="tabular-nums inline-flex shrink-0 items-center gap-1 text-[10.5px] font-bold opacity-85">
                      {goalsSummary && goalsSummary.claimableCount > 0
                        ? `${goalsSummary.claimableCount} Claimable`
                        : goalsSummary && goalsSummary.activeCount > 0
                          ? `${goalsSummary.activeCount} Active${typeof goalsSummary.topPct === 'number' ? ` · ${goalsSummary.topPct}%` : ''}`
                          : 'Set Goal'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setHistoryTab('weeks');
                    setHistoryOpen(true);
                  }}
                  className="ios-glass-control flex min-h-[38px] items-center justify-between rounded-full px-4 text-xs font-semibold text-blue-700 transition-transform duration-100 active:scale-[0.98] dark:text-cyan-300"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5" />
                    <span>Past Weeks &amp; Grades History ({pastWeeks.length})</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
                  <h2 className="text-sm font-semibold text-[#07142B] dark:text-white">
                    Today&apos;s Breakdown
                  </h2>
                </div>
                {dailyTrendDelta !== null && (
                  <span
                    className={`tabular-nums rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                      dailyTrendDelta >= 0
                        ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                        : 'bg-orange-500/18 text-orange-700 dark:text-orange-300'
                    }`}
                  >
                    {dailyTrendDelta >= 0 ? `+${dailyTrendDelta}%` : `${dailyTrendDelta}%`} vs prev day
                  </span>
                )}
              </div>

              {/* Daily Grind Duel: Beat Yesterday (Self-Study Only, Class-Marathon Fair) */}
              <div
                className={`ios-glass-tile rounded-[22px] border p-3 ${
                  dailyGrindDuel.beaten
                    ? 'border-emerald-400/65'
                    : 'border-cyan-400/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#07142B] dark:text-white">
                    <Swords className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
                    <span>Beat {dailyGrindDuel.baselineLabel}</span>
                  </span>
                  <span
                    className={`tabular-nums inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      dailyGrindDuel.beaten
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'bg-blue-500/15 text-blue-700 dark:text-cyan-300'
                    }`}
                  >
                    <span>
                      {dailyGrindDuel.beaten
                        ? `Won ${formatUsdCompact(ACADEMIC_PAYOUTS_USD.beatYesterday, true)}`
                        : formatUsdCompact(ACADEMIC_PAYOUTS_USD.beatYesterday, true)}
                    </span>
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-blue-950/12 dark:bg-white/12">
                    <div
                      style={{ width: `${dailyGrindDuel.progressPct}%` }}
                      className={`liquid-bar liquid-fill-wave h-full rounded-full ${
                        dailyGrindDuel.beaten
                          ? 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                          : 'bg-gradient-to-r from-blue-600 to-cyan-400'
                      }`}
                    />
                  </div>
                  <span className="tabular-nums text-[10.5px] font-bold text-[#07142B] dark:text-sky-100">
                    {dailyGrindDuel.currentMins > 0
                      ? formatDuration(dailyGrindDuel.currentMins)
                      : '0m'}{' '}
                    / {formatDuration(dailyGrindDuel.targetMins)}
                  </span>
                </div>
                <p className="mt-1 text-[10.5px] text-[#0B234A]/72 dark:text-sky-200/75">
                  {dailyGrindDuel.beaten
                    ? `Ahead by ${formatDuration(dailyGrindDuel.minsAhead)} pure self-study!`
                    : `${formatDuration(dailyGrindDuel.minsRemaining)} pure self-study needed to win today`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="ios-glass-tile rounded-[22px] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/70">
                    Top Subject
                  </p>
                  <p className={`mt-1 text-sm font-bold ${(SUBJECT_META[selectedDayTelemetry.topSubject] ?? SUBJECT_META.other).text}`}>
                    {selectedDayTelemetry.studiedMins > 0 || selectedDayTelemetry.plannedMins > 0
                      ? (SUBJECT_META[selectedDayTelemetry.topSubject] ?? SUBJECT_META.other).name
                      : 'Rest / Open'}
                  </p>
                  <p className="tabular-nums text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                    {(selectedDayTelemetry.perSubject[selectedDayTelemetry.topSubject]?.done ?? 0) > 0
                      ? `${formatDuration(selectedDayTelemetry.perSubject[selectedDayTelemetry.topSubject]?.done ?? 0)} studied`
                      : (selectedDayTelemetry.perSubject[selectedDayTelemetry.topSubject]?.planned ?? 0) > 0
                        ? `${formatDuration(selectedDayTelemetry.perSubject[selectedDayTelemetry.topSubject]?.planned ?? 0)} planned`
                        : 'No study logged'}
                  </p>
                </div>

                <div className="ios-glass-tile rounded-[22px] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/70">
                    Day Study Earnings
                  </p>
                  <p
                    className={`tabular-nums mt-1 text-sm font-bold ${
                      selectedDayTelemetry.studyEarningsUsd >= 0
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-orange-700 dark:text-orange-300'
                    }`}
                  >
                    {formatUsdCompact(selectedDayTelemetry.studyEarningsUsd, true)}
                  </p>
                  <p className="tabular-nums text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                    {Math.max(0, selectedDayTelemetry.totalSlots - selectedDayTelemetry.doneSlots)} slots left
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onOpenMissedPage?.();
                  }}
                  className="ios-glass-tile rounded-[22px] p-3 text-left transition-transform duration-100 active:scale-[0.98]"
                >
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-300">
                    <PlaySquare className="h-3 w-3" />
                    <span>Missed Backlog</span>
                  </p>
                  <p className="tabular-nums mt-1 text-sm font-bold text-[#07142B] dark:text-white">
                    {pendingMissedCount} pending
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onOpenPapers?.();
                  }}
                  className="ios-glass-tile rounded-[22px] p-3 text-left transition-transform duration-100 active:scale-[0.98]"
                >
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-sky-600 dark:text-cyan-300">
                    <FileBarChart2 className="h-3 w-3" />
                    <span>Paper Reviews</span>
                  </p>
                  <p className="tabular-nums mt-1 text-sm font-bold text-[#07142B] dark:text-white">
                    {unreviewedPapersCount > 0
                      ? `${unreviewedPapersCount} to review`
                      : latestPaperAvg !== null
                        ? `${latestPaperAvg}% avg`
                        : 'All clear'}
                  </p>
                </button>
              </div>

              <div className="flex flex-col gap-2">
                {onOpenLeaderboard && (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      onOpenLeaderboard();
                    }}
                    className="ios-glass-control flex min-h-[38px] items-center justify-between gap-2 rounded-full border border-amber-400/45 px-4 text-xs font-semibold text-amber-800 transition-transform duration-100 active:scale-[0.98] dark:text-amber-200"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <span className="truncate">Best Day &amp; Week Leaderboard</span>
                    </span>
                    <span className="tabular-nums inline-flex shrink-0 items-center gap-1 text-[10.5px] font-bold opacity-85">
                      {topRecordPreview.topDay
                        ? `Best Day ${formatDuration(topRecordPreview.topDay.metricMins)}`
                        : 'Open'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                )}

                {onOpenGoals && (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      onOpenGoals();
                    }}
                    className="ios-glass-control flex min-h-[38px] items-center justify-between gap-2 rounded-full border border-emerald-400/45 px-4 text-xs font-semibold text-emerald-800 transition-transform duration-100 active:scale-[0.98] dark:text-emerald-200"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <Target className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      <span className="truncate">Goals &amp; Targets</span>
                    </span>
                    <span className="tabular-nums inline-flex shrink-0 items-center gap-1 text-[10.5px] font-bold opacity-85">
                      {goalsSummary && goalsSummary.claimableCount > 0
                        ? `${goalsSummary.claimableCount} Claimable`
                        : goalsSummary && goalsSummary.activeCount > 0
                          ? `${goalsSummary.activeCount} Active${typeof goalsSummary.topPct === 'number' ? ` · ${goalsSummary.topPct}%` : ''}`
                          : 'Set Goal'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setHistoryTab('days');
                    setHistoryOpen(true);
                  }}
                  className="ios-glass-control flex min-h-[38px] items-center justify-between rounded-full px-4 text-xs font-semibold text-blue-700 transition-transform duration-100 active:scale-[0.98] dark:text-cyan-300"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5" />
                    <span>Past Days &amp; Grades History ({pastDays.length})</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          )}
          </div>
        </section>
      </div>
      )}

      {/* Row 2: Swipeable Today's Complete Checklist <-> Upcoming Deadlines */}
      <section
        ref={deckContainerRef}
        data-no-tab-swipe="true"
        onTouchStart={handleDeckTouchStart}
        onTouchMove={handleDeckTouchMove}
        onTouchEnd={handleDeckTouchEnd}
        onTouchCancel={handleDeckTouchEnd}
        onPointerDown={handleDeckPointerDown}
        onPointerUp={handleDeckPointerUp}
        onPointerCancel={() => {
          deckSwipeRef.current = null;
        }}
        className="ios-glass animate-card-cascade mt-4 touch-pan-y rounded-[34px] p-5"
        style={{ '--stagger-i': 2 } as React.CSSProperties}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <LiquidSegmentedControl
            options={[
              { id: 'today', label: `Today (${todayRemainingTotal}/${todayAllCount})` },
              { id: 'deadlines', label: `Deadlines (${upcomingDeadlines.length})` },
            ]}
            value={deckMode}
            onChange={(val) => setDeckMode(val)}
            size="md"
            className="min-w-[230px]"
          />

          <div className="flex items-center gap-1.5">
            {(['today', 'deadlines'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-label={m === 'today' ? "View today's checklist" : 'View upcoming deadlines'}
                onClick={() => {
                  haptics.tick();
                  setDeckMode(m);
                }}
                className="flex min-h-[28px] items-center px-1"
              >
                <span
                  className={`block h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                    deckMode === m
                      ? 'w-5 studio-accent-bar'
                      : 'w-1.5 bg-blue-600/25 dark:bg-sky-200/25'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        <div key={deckMode} className="animate-panel-in mt-3.5">
          {deckMode === 'today' ? (
            <div>
              <div className="space-y-2">
                {todayAllCount === 0 && standaloneQueuedSessions.length === 0 ? (
                  <div className="ios-glass-control flex flex-col items-center justify-center gap-2 rounded-[24px] px-4 py-7 text-center">
                    <div className="empty-float-breathe flex h-10 w-10 items-center justify-center rounded-full bg-blue-500/12 text-blue-600 dark:bg-cyan-400/15 dark:text-cyan-300">
                      <Calendar className="h-5 w-5" />
                    </div>
                    <p className="text-xs font-semibold text-[#07142B] dark:text-white">
                      No sessions scheduled today
                    </p>
                  </div>
                ) : (
                  <>
                    {(() => {
                      const sortedToday = [...todaySlots].sort(
                        (a, b) => toMinutes(a.startTime) - toMinutes(b.startTime),
                      );
                      const activeCarryoverSlots = carryoverTodaySlots.filter(
                        (s) => !ydayCompletedIds.includes(s.id),
                      );
                      const completedCarryoverSlots = carryoverTodaySlots.filter((s) =>
                        ydayCompletedIds.includes(s.id),
                      );
                      const activeTodaySlots = sortedToday.filter(
                        (s) => !todayCompletedIds.includes(s.id),
                      );
                      const completedTodaySlots = sortedToday.filter((s) =>
                        todayCompletedIds.includes(s.id),
                      );
                      const completedAllCount = completedTodaySlots.length + completedCarryoverSlots.length;
                      const completedMinsTotal =
                        completedTodaySlots.reduce(
                          (sum, s) => sum + getSlotMidnightSplitMinutes(s).day1Mins,
                          0,
                        ) +
                        completedCarryoverSlots.reduce(
                          (sum, s) => sum + getSlotMidnightSplitMinutes(s).day2Mins,
                          0,
                        );
                      const nextQueuedCandidate =
                        standaloneQueuedSessions[0] ??
                        slots.find((s) => s.isUnscheduled && !s.isCompleted) ??
                        null;

                      let nowBarInserted = false;
                      const renderNowBar = (keySuffix: string) => (
                        <div
                          key={`now-spine-${keySuffix}`}
                          className="relative flex items-center gap-2 py-0.5 pl-1"
                        >
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.95)]" />
                          <span className="tabular-nums rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-700 dark:bg-cyan-400/20 dark:text-cyan-200">
                            Now · {formatTime12h(minutesToHHMM(currentMinuteOfDay))}
                          </span>
                          <div className="h-[1.5px] flex-1 bg-gradient-to-r from-cyan-400/80 to-transparent" />
                        </div>
                      );

                      const renderSlotCard = (
                        slot: TimetableSlot,
                        slotIdx: number,
                        isDone: boolean,
                        carryoverFromISO?: string,
                      ) => {
                        const targetDateISO = carryoverFromISO ?? todayISO;
                        const isCarryover = Boolean(carryoverFromISO);
                        const targetIncompleteIds = isCarryover
                          ? (dailyLogs[targetDateISO]?.incompleteSlotIds ?? [])
                          : todayIncompleteIds;
                        const targetLoggedBySlot = isCarryover
                          ? (dailyLogs[targetDateISO]?.loggedMinutesBySlot ?? {})
                          : todayLoggedBySlot;
                        const isInc = targetIncompleteIds.includes(slot.id);
                        const meta = getSlotVisualMeta(slot);
                        const checkCls = getSlotCheckStyle(slot, isDone);
                        const schoolSlot = isSchoolSlot(slot);
                        const kindGlyph = getSessionIconGlyph(slot, effectiveStudio);
                        const linkedTask = slot.linkedTaskId
                          ? tasks.find((t) => t.id === slot.linkedTaskId)
                          : undefined;
                        const seriesDayNum = linkedTask
                          ? slot.seriesOrder ??
                            slot.seriesDayIndex ??
                            Math.max(
                              1,
                              slots
                                .filter((s) => s.linkedTaskId === linkedTask.id)
                                .sort(
                                  (a, b) =>
                                    (a.seriesOrder ?? a.seriesDayIndex ?? 999) -
                                    (b.seriesOrder ?? b.seriesDayIndex ?? 999),
                                )
                                .findIndex((s) => s.id === slot.id) + 1,
                            )
                          : undefined;
                        const seriesTotalDays = linkedTask
                          ? Math.max(1, linkedTask.plannedDays ?? 1, seriesDayNum ?? 1)
                          : undefined;

                        const kindLabel = formatSessionKindLabel(slot);
                        const slotChecks = slot.checklist ?? [];
                        const { total: slotChecksTotal, done: slotChecksDone } =
                          countChecklistProgress(slotChecks);
                        const slotUnit = findSyllabusUnit(slot.unitId);
                        const isExpanded = Boolean(expandedSlotIds[slot.id]);
                        const inlineKey = `slot:${slot.id}`;
                        const iv = getSessionIntervalWindow(slot);
                        const spanMins = getDurationMinutes(slot.startTime, slot.endTime);
                        const effMins = getEffectiveDurationMinutes(slot);

                        const contentNode = (
                          <>
                            <div className="flex items-center gap-1.5">
                              <span
                                className="inline-block h-3 w-1 shrink-0 rounded-full"
                                style={{ backgroundColor: slot.accentColorOverride || meta.accentHex }}
                              />
                              <span className="inline-flex shrink-0 items-center" aria-hidden="true">
                                <CustomGlyphIcon
                                  glyph={schoolSlot ? 'school' : kindGlyph}
                                  fallbackKind={schoolSlot ? 'school' : resolveSlotSessionKind(slot)}
                                  className="h-3.5 w-3.5"
                                />
                              </span>
                              <p
                                className={`truncate text-xs font-semibold text-[#07142B] dark:text-white ${
                                  isDone ? 'line-through opacity-75' : ''
                                }`}
                              >
                                {slot.title}
                              </p>
                            </div>
                            <p className="mt-0.5 truncate text-[10.5px] text-[#0B234A]/72 dark:text-sky-100/75">
                              <span className={`font-bold ${meta.text}`}>{meta.short}</span>
                              {!schoolSlot && (
                                <>
                                  {' · '}
                                  <span className="font-semibold text-blue-700 dark:text-cyan-300">
                                    {kindLabel}
                                  </span>
                                </>
                              )}
                              {linkedTask && seriesDayNum && seriesTotalDays
                                ? ` · ${linkedTask.title} (S${seriesDayNum}/${seriesTotalDays})`
                                : ''}
                              {!linkedTask && slot.taskKind && slot.taskKind !== 'general'
                                ? ` · ${
                                    slot.taskKind === 'homework'
                                      ? 'HW'
                                      : slot.taskKind === 'unit-covering'
                                        ? 'Unit'
                                        : 'Missed'
                                  }`
                                : ''}
                              {slotUnit ? ` · ${slotUnit.code}` : ''}
                              {' · '}
                              <span className="tabular-nums">
                                {isCarryover
                                  ? `12:00 AM – ${formatTime12h(slot.endTime)} (From ${yesterdayDow} ${formatTime12h(slot.startTime)})`
                                  : toExtendedEndMinutes(slot.startTime, slot.endTime) > 1440
                                    ? `${formatTime12h(slot.startTime)} – 12:00 AM (+1d ends ${formatTime12h(slot.endTime)})`
                                    : `${formatTime12h(slot.startTime)} – ${formatTime12h(slot.endTime)}`}
                              </span>
                              {slotChecksTotal > 0
                                ? ` · ${slotChecksDone}/${slotChecksTotal} checks`
                                : ''}
                              {isInc &&
                                !isDone &&
                                ` · Split (${formatDuration(targetLoggedBySlot[slot.id] ?? 0)})`}
                            </p>
                            {iv && (effectiveStudio.showBreakIntervals ?? true) && (
                              <div className="break-interval-hatch mt-1.5 flex items-center justify-between rounded-lg border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
                                <span className="inline-flex items-center gap-1">
                                  <Coffee className="h-3 w-3" />
                                  Break {formatDuration(iv.durationMins)}
                                </span>
                                <span className="tabular-nums opacity-85">
                                  Booked {formatDuration(spanMins)} · Eff {formatDuration(effMins)}
                                </span>
                              </div>
                            )}
                            {!schoolSlot && slotChecksTotal > 0 && (
                              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-blue-500/15 dark:bg-sky-300/15">
                                <div
                                  className={`liquid-bar h-full rounded-full ${meta.bar}`}
                                  style={{
                                    width: `${Math.round((slotChecksDone / slotChecksTotal) * 100)}%`,
                                  }}
                                />
                              </div>
                            )}
                          </>
                        );

                        return (
                          <SwipeableSessionRow
                            key={`${isCarryover ? 'carry-slot' : 'today-slot'}-${slot.id}`}
                            isDone={isDone}
                            disabled={isExpanded}
                            onSwipeComplete={() =>
                              triggerCompleteToggle(targetDateISO, slot, isDone)
                            }
                            onSwipeQueue={
                              !schoolSlot && onUnscheduleSlot && !isDone
                                ? () => onUnscheduleSlot(slot.id)
                                : undefined
                            }
                          >
                          <div
                            className={`animate-card-cascade relative overflow-hidden rounded-[22px] border px-3.5 py-2.5 transition-opacity ${
                              getSlotGlassClass(slot)
                            } ${slot.isRescueSlot && !isDone ? 'border-dashed border-rose-500/55' : ''} ${
                              isDone ? 'opacity-65' : 'opacity-100'
                            }`}
                            style={{ '--stagger-i': slotIdx } as React.CSSProperties}
                          >
                            <div className="flex items-center justify-between gap-2.5">
                              <button
                                type="button"
                                onClick={(e) =>
                                  triggerCompleteToggle(targetDateISO, slot, isDone, e.currentTarget)
                                }
                                aria-label={
                                  isDone ? `Unmark ${slot.title}` : `Complete ${slot.title}`
                                }
                                className={`tactile-press relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors before:absolute before:-inset-2 before:content-[''] ${checkCls}`}
                              >
                                {isDone && (
                                  <Check className="animate-check-pop h-3.5 w-3.5 stroke-[3]" />
                                )}
                              </button>

                              {!schoolSlot ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    haptics.tap();
                                    setInspectSlotId(slot.id);
                                  }}
                                  className="min-w-0 flex-1 text-left"
                                >
                                  {contentNode}
                                </button>
                              ) : (
                                <div className="min-w-0 flex-1">{contentNode}</div>
                              )}

                              <div className="flex shrink-0 items-center gap-1.5">
                                {rewardPop?.id === slot.id ? (
                                  <span className="animate-xp-float shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                                    {rewardPop.text}
                                  </span>
                                ) : (
                                  <>
                                    {!isDone && !schoolSlot && onStartFocusSession && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          haptics.tap();
                                          onStartFocusSession(slot);
                                        }}
                                        aria-label={`Focus on ${slot.title}`}
                                        className="tactile-press inline-flex h-8 items-center gap-1 rounded-full bg-blue-600 px-2.5 text-[10.5px] font-semibold text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]"
                                      >
                                        <Play className="h-2.5 w-2.5 fill-current" />
                                        <span className="hidden sm:inline">Focus</span>
                                      </button>
                                    )}
                                    {linkedTask && onOpenPlannerForTask && (
                                      <button
                                        type="button"
                                        onClick={() => onOpenPlannerForTask(linkedTask.id)}
                                        title={`Open ${linkedTask.title} Series`}
                                        aria-label={`Open series ${linkedTask.title}`}
                                        className="ios-glass-control tactile-press inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[10.5px] font-semibold text-blue-700 dark:text-cyan-300"
                                      >
                                        <Layers className="h-3 w-3" />
                                        <span className="hidden sm:inline">Series</span>
                                      </button>
                                    )}
                                    {!schoolSlot && onUpdateSlot && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          haptics.tick();
                                          setExpandedSlotIds((prev) => ({
                                            ...prev,
                                            [slot.id]: !prev[slot.id],
                                          }));
                                        }}
                                        aria-label={`Toggle checkboxes for ${slot.title}`}
                                        title="Inline Checkboxes"
                                        className={`ios-glass-control tactile-press inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[10.5px] font-semibold text-[#0B234A]/80 dark:text-sky-100 ${
                                          isExpanded ? 'ring-1 ring-blue-500/45 dark:ring-cyan-300/45' : ''
                                        }`}
                                      >
                                        <ListChecks className="h-3.5 w-3.5" />
                                        {slotChecksTotal > 0 && (
                                          <span className="tabular-nums">
                                            {slotChecksDone}/{slotChecksTotal}
                                          </span>
                                        )}
                                        <ChevronDown
                                          className={`h-3 w-3 transition-transform duration-150 ${
                                            isExpanded ? 'rotate-180' : ''
                                          }`}
                                        />
                                      </button>
                                    )}
                                    {!isDone ? (
                                      <button
                                        type="button"
                                        onClick={() => openPartialDialog(slot)}
                                        aria-label={`Log partial minutes for ${slot.title}`}
                                        title="Log partial minutes"
                                        className="ios-glass-control tactile-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#0B234A]/75 dark:text-sky-200"
                                      >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                      </button>
                                    ) : (
                                      <span className="shrink-0 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                                        Done
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>

                            {!schoolSlot && isExpanded && onUpdateSlot && (
                              <div className="animate-panel-in mt-2.5 space-y-1.5 border-t border-white/30 pt-2.5 dark:border-sky-300/15">
                                {slotChecks.length > 0 ? (
                                  slotChecks.map((item) => {
                                    const subs = item.subtasks ?? [];
                                    const subDone = subs.filter((s) => s.done).length;
                                    const subKey = `slot:${slot.id}::${item.id}`;
                                    const subInputOpen = Boolean(openInlineSubInputs[subKey]);
                                    return (
                                      <div
                                        key={item.id}
                                        className="ios-glass-control rounded-[16px] px-3 py-1.5"
                                      >
                                        <div className="flex min-h-[34px] items-center justify-between gap-2">
                                          <button
                                            type="button"
                                            onClick={() => handleToggleInlineSlotCheck(slot, item.id)}
                                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                                          >
                                            <span
                                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                                item.done
                                                  ? 'border-emerald-500 bg-emerald-500 text-white'
                                                  : 'border-blue-500/45 bg-white/40 dark:border-cyan-300/45 dark:bg-white/5'
                                              }`}
                                            >
                                              {item.done && <Check className="animate-check-pop h-3 w-3 stroke-[3]" />}
                                            </span>
                                            <span
                                              className={`flex-1 truncate text-xs ${
                                                item.done
                                                  ? 'line-through opacity-60'
                                                  : 'font-semibold text-[#07142B] dark:text-white'
                                              }`}
                                            >
                                              {item.text}
                                            </span>
                                          </button>
                                          <div className="flex shrink-0 items-center gap-1">
                                            {subs.length > 0 && (
                                              <span className="tabular-nums text-[10px] font-bold text-blue-700 dark:text-cyan-300">
                                                {subDone}/{subs.length}
                                              </span>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setOpenInlineSubInputs((prev) => ({
                                                  ...prev,
                                                  [subKey]: !prev[subKey],
                                                }))
                                              }
                                              className="inline-flex h-6 items-center gap-0.5 rounded-full px-1.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-500/15 dark:text-cyan-300"
                                            >
                                              <Plus className="h-2.5 w-2.5" />
                                              <span>Sub</span>
                                            </button>
                                          </div>
                                        </div>

                                        {subs.length > 0 && (
                                          <div className="mt-1.5 ml-2 space-y-1 border-l-2 border-blue-500/25 pl-2.5 dark:border-cyan-400/25">
                                            {subs.map((sub) => (
                                              <div key={sub.id} className="flex min-h-[28px] items-center justify-between gap-1.5 rounded-lg bg-white/30 px-2 py-0.5 dark:bg-sky-950/30">
                                                <button
                                                  type="button"
                                                  onClick={() => handleToggleInlineSlotSubtask(slot, item.id, sub.id)}
                                                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                                >
                                                  <span
                                                    className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors ${
                                                      sub.done
                                                        ? 'border-emerald-500 bg-emerald-500 text-white'
                                                        : 'border-blue-500/45 bg-white/40 dark:border-cyan-300/45 dark:bg-white/5'
                                                    }`}
                                                  >
                                                    {sub.done && <Check className="animate-check-pop h-2.5 w-2.5 stroke-[3]" />}
                                                  </span>
                                                  <span
                                                    className={`truncate text-[11px] ${
                                                      sub.done
                                                        ? 'line-through opacity-60'
                                                        : 'text-[#07142B] dark:text-white'
                                                    }`}
                                                  >
                                                    {sub.text}
                                                  </span>
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => handleRemoveInlineSlotSubtask(slot, item.id, sub.id)}
                                                  aria-label={`Remove ${sub.text}`}
                                                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#0B234A]/50 hover:text-orange-600 dark:text-sky-200/50"
                                                >
                                                  <X className="h-2.5 w-2.5" />
                                                </button>
                                              </div>
                                            ))}
                                          </div>
                                        )}

                                        {subInputOpen && (
                                          <div className="mt-1.5 ml-2 flex items-center gap-1 border-l-2 border-blue-500/25 pl-2.5 dark:border-cyan-400/25">
                                            <input
                                              type="text"
                                              value={inlineSubDraft[subKey] ?? ''}
                                              onChange={(e) =>
                                                setInlineSubDraft((prev) => ({
                                                  ...prev,
                                                  [subKey]: e.target.value,
                                                }))
                                              }
                                              onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                  e.preventDefault();
                                                  handleAddInlineSlotSubtasks(slot, item.id);
                                                }
                                              }}
                                              placeholder="Q1-Q9 or Q1, Q2..."
                                              className="ios-glass-tile min-h-[28px] flex-1 rounded-full px-2.5 text-[10.5px] placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                                            />
                                            <button
                                              type="button"
                                              disabled={!(inlineSubDraft[subKey] ?? '').trim()}
                                              onClick={() => handleAddInlineSlotSubtasks(slot, item.id)}
                                              className="inline-flex h-7 shrink-0 items-center rounded-full bg-blue-600 px-2.5 text-[10px] font-semibold text-white disabled:opacity-40"
                                            >
                                              Add
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })
                                ) : (
                                  <p className="px-1 text-[11px] text-[#0B234A]/65 dark:text-sky-200/70">
                                    No checkboxes yet — add items below or tap the session to edit.
                                  </p>
                                )}

                                <div className="flex items-center gap-1.5 pt-0.5">
                                  <input
                                    type="text"
                                    value={inlineCheckDraft[inlineKey] ?? ''}
                                    onChange={(e) =>
                                      setInlineCheckDraft((prev) => ({
                                        ...prev,
                                        [inlineKey]: e.target.value,
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleAddInlineSlotCheck(slot);
                                      }
                                    }}
                                    placeholder="Add quick checkbox..."
                                    className="ios-glass-control min-h-[36px] flex-1 rounded-full px-3 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                                  />
                                  <button
                                    type="button"
                                    disabled={!(inlineCheckDraft[inlineKey] ?? '').trim()}
                                    onClick={() => handleAddInlineSlotCheck(slot)}
                                    aria-label="Add checkbox item"
                                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white disabled:opacity-40 dark:bg-blue-500"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                  {slotChecksDone > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => handleResetInlineSlotChecks(slot)}
                                      title="Reset checks manually"
                                      aria-label="Reset checkboxes"
                                      className="ios-glass-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-blue-700 dark:text-cyan-300"
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                          </SwipeableSessionRow>
                        );
                      };

                      const timelineNodes: React.ReactNode[] = [];
                      activeCarryoverSlots.forEach((slot, idx) => {
                        timelineNodes.push(renderSlotCard(slot, idx, false, yesterdayISO));
                      });
                      activeTodaySlots.forEach((slot, idx) => {
                        const sStart = toMinutes(slot.startTime);
                        if (!nowBarInserted && currentMinuteOfDay <= sStart) {
                          nowBarInserted = true;
                          timelineNodes.push(renderNowBar(`before-${slot.id}`));
                        }
                        if (idx > 0) {
                          const prevSlot = activeTodaySlots[idx - 1];
                          const prevEnd = toMinutes(prevSlot.startTime) + Math.max(15, getDurationMinutes(prevSlot.startTime, prevSlot.endTime));
                          const gapMins = sStart - prevEnd;
                          if (gapMins >= 30 && onRequestSlotPicker) {
                            const gapStartStr = minutesToHHMM(prevEnd);
                            const gapEndStr = minutesToHHMM(sStart);
                            timelineNodes.push(
                              <div
                                key={`gap-${prevSlot.id}-${slot.id}`}
                                className="flex items-center justify-between gap-2 rounded-[16px] border border-dashed border-blue-500/30 bg-blue-500/5 px-3 py-1.5 text-[11px] dark:border-cyan-400/25 dark:bg-cyan-400/5"
                              >
                                <span className="tabular-nums font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                                  Open gap · {formatTime12h(gapStartStr)}–{formatTime12h(gapEndStr)} ({formatDuration(gapMins)})
                                </span>
                                {nextQueuedCandidate && onScheduleStandaloneSlot ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      haptics.tap();
                                      onRequestSlotPicker(
                                        {
                                          title: nextQueuedCandidate.title,
                                          subject: nextQueuedCandidate.subject,
                                          durationMins: Math.min(gapMins, nextQueuedCandidate.plannedDurationMins || 60),
                                          deadlineISO: nextQueuedCandidate.deadlineISO,
                                          importance: nextQueuedCandidate.importance,
                                          autoBlockDefault: nextQueuedCandidate.autoBlock,
                                          prefillDateISO: todayISO,
                                          prefillStartTime: gapStartStr,
                                          prefillEndTime: gapEndStr,
                                          initialMode: 'manual',
                                        },
                                        (sug) => onScheduleStandaloneSlot(nextQueuedCandidate, sug),
                                      );
                                    }}
                                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-600/15 px-2.5 py-1 text-[10px] font-bold text-blue-700 hover:bg-blue-600/25 dark:bg-cyan-400/18 dark:text-cyan-200"
                                  >
                                    <Plus className="h-3 w-3" />
                                    <span>Schedule from queue</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      haptics.tap();
                                      setQaStart(gapStartStr);
                                      setQaEnd(gapEndStr);
                                      setQuickKind('session');
                                      setQuickAddOpen(true);
                                    }}
                                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-600/15 px-2.5 py-1 text-[10px] font-bold text-blue-700 hover:bg-blue-600/25 dark:bg-cyan-400/18 dark:text-cyan-200"
                                  >
                                    <Plus className="h-3 w-3" />
                                    <span>Fill gap</span>
                                  </button>
                                )}
                              </div>,
                            );
                          }
                        }
                        timelineNodes.push(
                          renderSlotCard(slot, activeCarryoverSlots.length + idx, false),
                        );
                      });

                      if (
                        !nowBarInserted &&
                        (activeTodaySlots.length > 0 || activeCarryoverSlots.length > 0)
                      ) {
                        timelineNodes.push(renderNowBar('end'));
                      }

                      return (
                        <>
                          {(activeTodaySlots.length > 0 || activeCarryoverSlots.length > 0) && (
                            <div className="relative flex gap-2.5">
                              {/* Slim Vertical Time-of-Day Mini Timeline Rail */}
                              <div
                                aria-hidden="true"
                                className="relative my-1 w-2 shrink-0 overflow-visible rounded-full bg-[#0B234A]/10 dark:bg-white/10"
                              >
                                {sortedToday.map((s) => {
                                  const stPct = Math.max(0, Math.min(100, (toMinutes(s.startTime) / 1440) * 100));
                                  const enMin = Math.min(1440, toExtendedEndMinutes(s.startTime, s.endTime));
                                  const hPct = Math.max(2.5, ((enMin - toMinutes(s.startTime)) / 1440) * 100);
                                  const sColor =
                                    s.subject === 'biology'
                                      ? 'bg-emerald-500'
                                      : s.subject === 'physics'
                                        ? 'bg-amber-500'
                                        : s.subject === 'chemistry'
                                          ? 'bg-sky-500'
                                          : 'bg-violet-500';
                                  const sDone = todayCompletedIds.includes(s.id);
                                  return (
                                    <span
                                      key={`rail-${s.id}`}
                                      style={{ top: `${stPct}%`, height: `${Math.min(100 - stPct, hPct)}%` }}
                                      className={`absolute inset-x-0 rounded-full ${sColor} ${
                                        sDone ? 'opacity-35' : 'opacity-85'
                                      }`}
                                    />
                                  );
                                })}
                                <span
                                  style={{ top: `${Math.max(0, Math.min(98, (currentMinuteOfDay / 1440) * 100))}%` }}
                                  className="absolute left-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.95)] dark:border-[#04143B]"
                                />
                              </div>

                              <div className="min-w-0 flex-1 space-y-2">
                                {timelineNodes}
                              </div>
                            </div>
                          )}

                          {completedAllCount > 0 && (
                            <div className="pt-2">
                              <button
                                type="button"
                                onClick={() => {
                                  haptics.tick();
                                  setCompletedDrawerOpen((v) => !v);
                                }}
                                className="ios-glass-control flex min-h-[36px] w-full items-center justify-between rounded-full px-3.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>
                                    {completedAllCount} done · {formatDuration(completedMinsTotal)}
                                  </span>
                                </span>
                                <ChevronDown
                                  className={`h-3.5 w-3.5 transition-transform duration-150 ${
                                    completedDrawerOpen ? 'rotate-180' : ''
                                  }`}
                                />
                              </button>
                              {completedDrawerOpen && (
                                <div className="mt-2 space-y-2">
                                  {completedCarryoverSlots.map((slot, cIdx) =>
                                    renderSlotCard(slot, cIdx, true, yesterdayISO),
                                  )}
                                  {completedTodaySlots.map((slot, cIdx) =>
                                    renderSlotCard(
                                      slot,
                                      completedCarryoverSlots.length + cIdx,
                                      true,
                                    ),
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      );
                    })()}

                    {/* Queued Standalone Sessions (Unscheduled Pool) */}
                    {standaloneQueuedSessions.length > 0 && (
                      <div className="pt-2">
                        <div className="mb-1.5 flex items-center justify-between px-1">
                          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                            <Inbox className="h-3 w-3" />
                            <span>Queued Sessions ({standaloneQueuedSessions.length})</span>
                          </span>
                          <span className="text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                            Complete anytime or assign a slot
                          </span>
                        </div>
                        <div className="space-y-2">
                          {standaloneQueuedSessions.map((session, qIdx) => {
                            const meta = getSlotVisualMeta(session);
                            const checkCls = getSlotCheckStyle(session, false);
                            const kindLabel = formatSessionKindLabel(session);
                            const dur = Math.max(
                              15,
                              session.plannedDurationMins ??
                                getEffectiveDurationMinutes(session),
                            );
                            const slotChecks = session.checklist ?? [];
                            const { total: slotChecksTotal, done: slotChecksDone } =
                              countChecklistProgress(slotChecks);
                            const slotUnit = findSyllabusUnit(session.unitId);
                            const isExpanded = Boolean(expandedSlotIds[session.id]);
                            const inlineKey = `slot:${session.id}`;
                            return (
                              <div
                                key={`queued-sess-${session.id}`}
                                className={`animate-card-cascade rounded-[22px] border px-3.5 py-2.5 ${getSlotGlassClass(session)}`}
                                style={{ '--stagger-i': qIdx } as React.CSSProperties}
                              >
                                <div className="flex items-center justify-between gap-2.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      haptics.success();
                                      triggerFxFlash(session.id);
                                      emitWaterSplashAtElement(e.currentTarget);
                                      onToggleQueuedSessionComplete?.(session.id);
                                    }}
                                    aria-label={`Complete queued ${session.title}`}
                                    className={`tactile-press relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors before:absolute before:-inset-2 before:content-[''] ${checkCls}`}
                                  />

                                  <button
                                    type="button"
                                    onClick={() => {
                                      haptics.tap();
                                      setInspectSlotId(session.id);
                                    }}
                                    className="min-w-0 flex-1 text-left"
                                  >
                                    <p className="truncate text-xs font-semibold text-[#07142B] dark:text-white">
                                      {session.title}
                                    </p>
                                    <p className="truncate text-[10.5px] text-[#0B234A]/72 dark:text-sky-100/75">
                                      <span className={`font-bold ${meta.text}`}>{meta.short}</span>
                                      {' · '}
                                      <span className="font-semibold text-cyan-700 dark:text-cyan-300">
                                        {kindLabel}
                                      </span>
                                      {slotUnit ? ` · ${slotUnit.code}` : ''}
                                      {' · '}
                                      <span className="tabular-nums">{formatDuration(dur)}</span>
                                      {slotChecksTotal > 0
                                        ? ` · ${slotChecksDone}/${slotChecksTotal} checks`
                                        : ''}
                                    </p>
                                  </button>

                                  <div className="flex shrink-0 items-center gap-1.5">
                                    {onUpdateSlot && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          haptics.tick();
                                          setExpandedSlotIds((prev) => ({
                                            ...prev,
                                            [session.id]: !prev[session.id],
                                          }));
                                        }}
                                        aria-label={`Toggle checkboxes for ${session.title}`}
                                        className={`ios-glass-control tactile-press inline-flex h-8 items-center gap-1 rounded-full px-2 text-[10.5px] font-semibold text-[#0B234A]/80 dark:text-sky-100 ${
                                          isExpanded ? 'ring-1 ring-blue-500/45 dark:ring-cyan-300/45' : ''
                                        }`}
                                      >
                                        <ListChecks className="h-3.5 w-3.5" />
                                        {slotChecksTotal > 0 && (
                                          <span className="tabular-nums">
                                            {slotChecksDone}/{slotChecksTotal}
                                          </span>
                                        )}
                                      </button>
                                    )}
                                    {onRequestSlotPicker && onScheduleStandaloneSlot && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          haptics.tap();
                                          onRequestSlotPicker(
                                            {
                                              title: session.title,
                                              subject: session.subject,
                                              durationMins: dur,
                                              deadlineISO: session.deadlineISO,
                                              importance: session.importance,
                                              autoBlockDefault: session.autoBlock,
                                              badgeLabel: `${meta.name} · ${kindLabel}`,
                                              initialMode: 'auto',
                                              targetSessionId: session.id,
                                            },
                                            (sug) => onScheduleStandaloneSlot(session, sug),
                                          );
                                        }}
                                        className="inline-flex h-8 items-center gap-1 rounded-full bg-blue-600 px-2.5 text-[10.5px] font-semibold text-white shadow-sm dark:bg-blue-500 whitespace-nowrap"
                                      >
                                        <CalendarPlus className="h-3 w-3" />
                                        <span>Slot</span>
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {isExpanded && onUpdateSlot && (
                                  <div className="animate-panel-in mt-2.5 space-y-1.5 border-t border-white/30 pt-2.5 dark:border-sky-300/15">
                                    {slotChecks.map((item) => {
                                      const subs = item.subtasks ?? [];
                                      const subDone = subs.filter((s) => s.done).length;
                                      const subKey = `slot:${session.id}::${item.id}`;
                                      const subInputOpen = Boolean(openInlineSubInputs[subKey]);
                                      return (
                                        <div key={item.id} className="ios-glass-control rounded-[16px] px-3 py-1.5">
                                          <div className="flex min-h-[34px] items-center justify-between gap-2">
                                            <button
                                              type="button"
                                              onClick={() => handleToggleInlineSlotCheck(session, item.id)}
                                              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                                            >
                                              <span
                                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                                  item.done
                                                    ? 'border-emerald-500 bg-emerald-500 text-white'
                                                    : 'border-blue-500/45 bg-white/40 dark:border-cyan-300/45 dark:bg-white/5'
                                                }`}
                                              >
                                                {item.done && <Check className="animate-check-pop h-3 w-3 stroke-[3]" />}
                                              </span>
                                              <span
                                                className={`flex-1 truncate text-xs ${
                                                  item.done
                                                    ? 'line-through opacity-60'
                                                    : 'font-semibold text-[#07142B] dark:text-white'
                                                }`}
                                              >
                                                {item.text}
                                              </span>
                                            </button>
                                            <div className="flex shrink-0 items-center gap-1">
                                              {subs.length > 0 && (
                                                <span className="tabular-nums text-[10px] font-bold text-blue-700 dark:text-cyan-300">
                                                  {subDone}/{subs.length}
                                                </span>
                                              )}
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setOpenInlineSubInputs((prev) => ({
                                                    ...prev,
                                                    [subKey]: !prev[subKey],
                                                  }))
                                                }
                                                className="inline-flex h-6 items-center gap-0.5 rounded-full px-1.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-500/15 dark:text-cyan-300"
                                              >
                                                <Plus className="h-2.5 w-2.5" />
                                                <span>Sub</span>
                                              </button>
                                            </div>
                                          </div>
                                          {subs.length > 0 && (
                                            <div className="mt-1.5 ml-2 space-y-1 border-l-2 border-blue-500/25 pl-2.5 dark:border-cyan-400/25">
                                              {subs.map((sub) => (
                                                <div key={sub.id} className="flex min-h-[28px] items-center justify-between gap-1.5 rounded-lg bg-white/30 px-2 py-0.5 dark:bg-sky-950/30">
                                                  <button
                                                    type="button"
                                                    onClick={() => handleToggleInlineSlotSubtask(session, item.id, sub.id)}
                                                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                                  >
                                                    <span
                                                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors ${
                                                        sub.done
                                                          ? 'border-emerald-500 bg-emerald-500 text-white'
                                                          : 'border-blue-500/45 bg-white/40 dark:border-cyan-300/45 dark:bg-white/5'
                                                      }`}
                                                    >
                                                      {sub.done && <Check className="animate-check-pop h-2.5 w-2.5 stroke-[3]" />}
                                                    </span>
                                                    <span
                                                      className={`truncate text-[11px] ${
                                                        sub.done
                                                          ? 'line-through opacity-60'
                                                          : 'text-[#07142B] dark:text-white'
                                                      }`}
                                                    >
                                                      {sub.text}
                                                    </span>
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => handleRemoveInlineSlotSubtask(session, item.id, sub.id)}
                                                    aria-label={`Remove ${sub.text}`}
                                                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#0B234A]/50 hover:text-orange-600 dark:text-sky-200/50"
                                                  >
                                                    <X className="h-2.5 w-2.5" />
                                                  </button>
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                          {subInputOpen && (
                                            <div className="mt-1.5 ml-2 flex items-center gap-1 border-l-2 border-blue-500/25 pl-2.5 dark:border-cyan-400/25">
                                              <input
                                                type="text"
                                                value={inlineSubDraft[subKey] ?? ''}
                                                onChange={(e) =>
                                                  setInlineSubDraft((prev) => ({
                                                    ...prev,
                                                    [subKey]: e.target.value,
                                                  }))
                                                }
                                                onKeyDown={(e) => {
                                                  if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    handleAddInlineSlotSubtasks(session, item.id);
                                                  }
                                                }}
                                                placeholder="Q1-Q9 or Q1, Q2..."
                                                className="ios-glass-tile min-h-[28px] flex-1 rounded-full px-2.5 text-[10.5px] placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                                              />
                                              <button
                                                type="button"
                                                disabled={!(inlineSubDraft[subKey] ?? '').trim()}
                                                onClick={() => handleAddInlineSlotSubtasks(session, item.id)}
                                                className="inline-flex h-7 shrink-0 items-center rounded-full bg-blue-600 px-2.5 text-[10px] font-semibold text-white disabled:opacity-40"
                                              >
                                                Add
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                    <div className="flex items-center gap-1.5 pt-0.5">
                                      <input
                                        type="text"
                                        value={inlineCheckDraft[inlineKey] ?? ''}
                                        onChange={(e) =>
                                          setInlineCheckDraft((prev) => ({
                                            ...prev,
                                            [inlineKey]: e.target.value,
                                          }))
                                        }
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleAddInlineSlotCheck(session);
                                          }
                                        }}
                                        placeholder="Add quick checkbox..."
                                        className="ios-glass-control min-h-[36px] flex-1 rounded-full px-3 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                                      />
                                      <button
                                        type="button"
                                        disabled={!(inlineCheckDraft[inlineKey] ?? '').trim()}
                                        onClick={() => handleAddInlineSlotCheck(session)}
                                        aria-label="Add checkbox item"
                                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white disabled:opacity-40 dark:bg-blue-500"
                                      >
                                        <Plus className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {activeTasksSorted.map((task, tIdx) => {
                      const isDone = task.status === 'completed';
                      const meta = SUBJECT_META[task.subject] ?? SUBJECT_META.other;
                      const checkStyle = SUBJECT_CHECK_STYLE[task.subject] ?? SUBJECT_CHECK_STYLE.other;
                      const dueRel = formatDeadlineRelative(task.deadlineISO, todayISO);
                      const taskChecks = task.checklist ?? [];
                      const { total: taskChecksTotal, done: taskChecksDone } =
                        countChecklistProgress(taskChecks);
                      const taskUnit = findSyllabusUnit(task.unitId);
                      const isTaskExpanded = Boolean(expandedTaskIds[task.id]);
                      const inlineTaskKey = `task:${task.id}`;
                      return (
                        <div
                          key={`today-task-${task.id}`}
                          className={`animate-card-cascade ios-glass-tile rounded-[22px] px-3.5 py-2.5 transition-opacity ${
                            isDone ? 'opacity-65' : 'opacity-100'
                          }`}
                          style={{ '--stagger-i': tIdx } as React.CSSProperties}
                        >
                          <div className="flex items-center justify-between gap-2.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                if (!isDone) {
                                  haptics.success();
                                  triggerFxFlash(task.id);
                                  emitWaterSplashAtElement(e.currentTarget);
                                  const cash = rewardedTaskIds.has(task.id)
                                    ? 3_000
                                    : Math.max(
                                        2_500,
                                        computeSelfStudyEarningsForSession(0, Math.max(30, task.defaultSessionMins)),
                                      );
                                  showRewardPop(task.id, cash);
                                } else {
                                  haptics.tick();
                                }
                                onToggleTaskComplete?.(task.id);
                              }}
                              aria-label={
                                isDone
                                  ? `Reopen task ${task.title}`
                                  : `Mark task ${task.title} complete`
                              }
                              className={`tactile-press relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors before:absolute before:-inset-2 before:content-[''] ${
                                isDone ? checkStyle.checked : checkStyle.unchecked
                              }`}
                            >
                              {isDone && (
                                <Check className="animate-check-pop h-3.5 w-3.5 stroke-[3]" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => onOpenPlannerForTask?.(task.id)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <p
                                className={`truncate text-xs font-semibold text-[#07142B] dark:text-white ${
                                  isDone ? 'line-through opacity-75' : ''
                                }`}
                              >
                                {task.title}
                              </p>
                              <p className="truncate text-[10.5px] text-[#0B234A]/70 dark:text-sky-200/75">
                                <span className={`font-bold ${meta.text}`}>{meta.short}</span> ·{' '}
                                {task.kind === 'paper-review'
                                  ? 'Paper Review'
                                  : task.kind === 'homework'
                                    ? 'Homework'
                                    : task.kind === 'missed'
                                      ? 'Missed Catch-Up'
                                      : `${Math.max(1, task.plannedDays ?? 1)}d Series`}
                                {taskUnit ? ` · ${taskUnit.code}` : ''}
                                {taskChecksTotal > 0
                                  ? ` · ${taskChecksDone}/${taskChecksTotal} checks`
                                  : ''}
                                {dueRel ? ` · ${dueRel}` : ''}
                              </p>
                            </button>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {rewardPop?.id === task.id ? (
                                <span className="animate-xp-float shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                                  {rewardPop.text}
                                </span>
                              ) : (
                                <>
                                  {onUpdateTask && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        haptics.tick();
                                        setExpandedTaskIds((prev) => ({
                                          ...prev,
                                          [task.id]: !prev[task.id],
                                        }));
                                      }}
                                      aria-label={`Toggle checkboxes for ${task.title}`}
                                      className={`ios-glass-control tactile-press inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[10.5px] font-semibold text-[#0B234A]/80 dark:text-sky-100 ${
                                        isTaskExpanded ? 'ring-1 ring-blue-500/45 dark:ring-cyan-300/45' : ''
                                      }`}
                                    >
                                      <ListChecks className="h-3.5 w-3.5" />
                                      {taskChecksTotal > 0 && (
                                        <span className="tabular-nums">
                                          {taskChecksDone}/{taskChecksTotal}
                                        </span>
                                      )}
                                      <ChevronDown
                                        className={`h-3 w-3 transition-transform duration-150 ${
                                          isTaskExpanded ? 'rotate-180' : ''
                                        }`}
                                      />
                                    </button>
                                  )}
                                  <span className="tabular-nums shrink-0 text-[10.5px] font-semibold text-[#0B234A]/68 dark:text-sky-200/75">
                                    {formatDuration(task.defaultSessionMins)}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {isTaskExpanded && onUpdateTask && (
                            <div className="animate-panel-in mt-2.5 space-y-1.5 border-t border-white/30 pt-2.5 dark:border-sky-300/15">
                              {taskChecks.length > 0 ? (
                                taskChecks.map((item) => {
                                  const subs = item.subtasks ?? [];
                                  const subDone = subs.filter((s) => s.done).length;
                                  const subKey = `task:${task.id}::${item.id}`;
                                  const subInputOpen = Boolean(openInlineSubInputs[subKey]);
                                  return (
                                    <div key={item.id} className="ios-glass-control rounded-[16px] px-3 py-1.5">
                                      <div className="flex min-h-[34px] items-center justify-between gap-2">
                                        <button
                                          type="button"
                                          onClick={() => handleToggleInlineTaskCheck(task, item.id)}
                                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                                        >
                                          <span
                                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                              item.done
                                                ? 'border-emerald-500 bg-emerald-500 text-white'
                                                : 'border-blue-500/45 bg-white/40 dark:border-cyan-300/45 dark:bg-white/5'
                                            }`}
                                          >
                                            {item.done && <Check className="animate-check-pop h-3 w-3 stroke-[3]" />}
                                          </span>
                                          <span
                                            className={`flex-1 truncate text-xs ${
                                              item.done
                                                ? 'line-through opacity-60'
                                                : 'font-semibold text-[#07142B] dark:text-white'
                                            }`}
                                          >
                                            {item.text}
                                          </span>
                                        </button>
                                        <div className="flex shrink-0 items-center gap-1">
                                          {subs.length > 0 && (
                                            <span className="tabular-nums text-[10px] font-bold text-blue-700 dark:text-cyan-300">
                                              {subDone}/{subs.length}
                                            </span>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setOpenInlineSubInputs((prev) => ({
                                                ...prev,
                                                [subKey]: !prev[subKey],
                                              }))
                                            }
                                            className="inline-flex h-6 items-center gap-0.5 rounded-full px-1.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-500/15 dark:text-cyan-300"
                                          >
                                            <Plus className="h-2.5 w-2.5" />
                                            <span>Sub</span>
                                          </button>
                                        </div>
                                      </div>
                                      {subs.length > 0 && (
                                        <div className="mt-1.5 ml-2 space-y-1 border-l-2 border-blue-500/25 pl-2.5 dark:border-cyan-400/25">
                                          {subs.map((sub) => (
                                            <div key={sub.id} className="flex min-h-[28px] items-center justify-between gap-1.5 rounded-lg bg-white/30 px-2 py-0.5 dark:bg-sky-950/30">
                                              <button
                                                type="button"
                                                onClick={() => handleToggleInlineTaskSubtask(task, item.id, sub.id)}
                                                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                              >
                                                <span
                                                  className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors ${
                                                    sub.done
                                                      ? 'border-emerald-500 bg-emerald-500 text-white'
                                                      : 'border-blue-500/45 bg-white/40 dark:border-cyan-300/45 dark:bg-white/5'
                                                  }`}
                                                >
                                                  {sub.done && <Check className="animate-check-pop h-2.5 w-2.5 stroke-[3]" />}
                                                </span>
                                                <span
                                                  className={`truncate text-[11px] ${
                                                    sub.done
                                                      ? 'line-through opacity-60'
                                                      : 'text-[#07142B] dark:text-white'
                                                  }`}
                                                >
                                                  {sub.text}
                                                </span>
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleRemoveInlineTaskSubtask(task, item.id, sub.id)}
                                                aria-label={`Remove ${sub.text}`}
                                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#0B234A]/50 hover:text-orange-600 dark:text-sky-200/50"
                                              >
                                                <X className="h-2.5 w-2.5" />
                                              </button>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                      {subInputOpen && (
                                        <div className="mt-1.5 ml-2 flex items-center gap-1 border-l-2 border-blue-500/25 pl-2.5 dark:border-cyan-400/25">
                                          <input
                                            type="text"
                                            value={inlineSubDraft[subKey] ?? ''}
                                            onChange={(e) =>
                                              setInlineSubDraft((prev) => ({
                                                ...prev,
                                                [subKey]: e.target.value,
                                              }))
                                            }
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleAddInlineTaskSubtasks(task, item.id);
                                              }
                                            }}
                                            placeholder="Q1-Q9 or Q1, Q2..."
                                            className="ios-glass-tile min-h-[28px] flex-1 rounded-full px-2.5 text-[10.5px] placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                                          />
                                          <button
                                            type="button"
                                            disabled={!(inlineSubDraft[subKey] ?? '').trim()}
                                            onClick={() => handleAddInlineTaskSubtasks(task, item.id)}
                                            className="inline-flex h-7 shrink-0 items-center rounded-full bg-blue-600 px-2.5 text-[10px] font-semibold text-white disabled:opacity-40"
                                          >
                                            Add
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })
                              ) : (
                                <p className="px-1 text-[11px] text-[#0B234A]/65 dark:text-sky-200/70">
                                  Add sub-task checkboxes right here or open in Planner.
                                </p>
                              )}

                              <div className="flex items-center gap-1.5 pt-0.5">
                                <input
                                  type="text"
                                  value={inlineCheckDraft[inlineTaskKey] ?? ''}
                                  onChange={(e) =>
                                    setInlineCheckDraft((prev) => ({
                                      ...prev,
                                      [inlineTaskKey]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleAddInlineTaskCheck(task);
                                    }
                                  }}
                                  placeholder="Add quick checkbox..."
                                  className="ios-glass-control min-h-[36px] flex-1 rounded-full px-3 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                                />
                                <button
                                  type="button"
                                  disabled={!(inlineCheckDraft[inlineTaskKey] ?? '').trim()}
                                  onClick={() => handleAddInlineTaskCheck(task)}
                                  aria-label="Add checkbox item"
                                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white disabled:opacity-40 dark:bg-blue-500"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-white/30 pt-3 text-xs dark:border-sky-300/15">
                <button
                  type="button"
                  onClick={() => onOpenPlanner?.()}
                  className="font-semibold text-blue-700 hover:underline dark:text-cyan-300"
                >
                  Open Planner →
                </button>
                <button
                  type="button"
                  onClick={() => openQuickAdd('task')}
                  className="inline-flex items-center gap-1 font-semibold text-[#0B234A]/75 dark:text-sky-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Task</span>
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div className="space-y-2">
                {upcomingDeadlines.length === 0 ? (
                  <div className="ios-glass-control rounded-[22px] px-4 py-6 text-center text-xs text-[#0B234A]/72 dark:text-sky-200/75">
                    No deadlines queued. Add a due date in Quick Add, Planner, or Missed.
                  </div>
                ) : (
                  upcomingDeadlines.map((dl, dlIdx) => {
                    const meta = SUBJECT_META[dl.subject] ?? SUBJECT_META.other;
                    const checkStyle = SUBJECT_CHECK_STYLE[dl.subject] ?? SUBJECT_CHECK_STYLE.other;
                    return (
                      <div
                        key={`dl-${dl.kind}-${dl.id}`}
                        className="animate-card-cascade ios-glass-tile flex items-center justify-between gap-2.5 rounded-[22px] px-3.5 py-2.5"
                        style={{ '--stagger-i': dlIdx } as React.CSSProperties}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            haptics.success();
                            triggerFxFlash(dl.id);
                            emitWaterSplashAtElement(e.currentTarget);
                            if (dl.kind === 'missed') {
                              const item = missedItems.find((m) => m.id === dl.id);
                              const cash = !item
                                ? 2_500
                                : rewardedMissedIds.has(item.id)
                                  ? 2_500
                                  : item.category === 'recording'
                                    ? Math.max(
                                        ACADEMIC_PAYOUTS_USD.missedRecordingPer30m,
                                        Math.round(
                                          (Math.max(15, item.estimatedMins) / 30) *
                                            ACADEMIC_PAYOUTS_USD.missedRecordingPer30m,
                                        ),
                                      )
                                    : Math.max(2_500, Math.round((Math.max(15, item.estimatedMins) / 30) * 2_500));
                              showRewardPop(dl.id, cash);
                              onToggleMissedCovered?.(dl.id);
                            } else if (dl.kind === 'slot') {
                              const s = slots.find((sl) => sl.id === dl.id);
                              const cash = s ? computeSlotCashPreview(s, missedItems) : 5_000;
                              showRewardPop(dl.id, cash);
                              onToggleSlotComplete(dl.slotDateISO ?? todayISO, dl.id);
                            } else {
                              const t = tasks.find((tk) => tk.id === dl.id);
                              const cash = !t
                                ? 2_500
                                : rewardedTaskIds.has(t.id)
                                  ? 3_000
                                  : Math.max(
                                      2_500,
                                      computeSelfStudyEarningsForSession(0, Math.max(30, t.defaultSessionMins)),
                                    );
                              showRewardPop(dl.id, cash);
                              onToggleTaskComplete?.(dl.id);
                            }
                          }}
                          aria-label={`Mark deadline ${dl.title} done`}
                          className={`tactile-press relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors before:absolute before:-inset-2 before:content-[''] ${checkStyle.unchecked}`}
                        />

                        <button
                          type="button"
                          onClick={() => {
                            if (dl.kind === 'missed') onOpenMissedPage?.();
                            else if (dl.kind === 'slot') setInspectSlotId(dl.id);
                            else onOpenPlannerForTask?.(dl.id);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="truncate text-xs font-semibold text-[#07142B] dark:text-white">
                            {dl.title}
                          </p>
                          <p className="truncate text-[10.5px] text-[#0B234A]/70 dark:text-sky-200/75">
                            <span className={`font-bold ${meta.text}`}>{meta.short}</span> ·{' '}
                            {dl.badgeLabel}
                          </p>
                        </button>

                        <span
                          className={`tabular-nums shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                            dl.isOverdue
                              ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                              : dl.isDueToday
                                ? 'bg-orange-500/20 text-orange-700 dark:text-orange-300'
                                : 'bg-blue-500/15 text-blue-700 dark:bg-sky-400/20 dark:text-cyan-200'
                          }`}
                        >
                          {dl.relativeLabel}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-white/30 pt-3 text-xs dark:border-sky-300/15">
                <button
                  type="button"
                  onClick={() => onOpenMissedPage?.()}
                  className="font-semibold text-orange-700 hover:underline dark:text-orange-300"
                >
                  View Missed Queue →
                </button>
                <button
                  type="button"
                  onClick={() => openQuickAdd('missed')}
                  className="inline-flex items-center gap-1 font-semibold text-[#0B234A]/75 dark:text-sky-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Missed</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Compact Row 3: Live Session / Upcoming Classes + Next Self-Study Focus */}
      <div
        className="animate-card-cascade mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12"
        style={{ '--stagger-i': 3 } as React.CSSProperties}
      >
        <section className="atelier-panel rounded-[34px] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
              <h2 className="text-sm font-semibold text-[#07142B] dark:text-white">
                Up Next
              </h2>
            </div>
            <button
              type="button"
              onClick={onGoToTimetable}
              className="text-xs font-semibold text-blue-700 hover:underline dark:text-cyan-300"
            >
              Timetable →
            </button>
          </div>

          {todaySpotlight && (
            <div
              className={`relative mt-3 overflow-hidden rounded-[24px] border px-4 py-3 ${
                getSlotGlassClass(todaySpotlight.slot)
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className={`font-bold ${getSlotVisualMeta(todaySpotlight.slot).text}`}>
                      {getSlotVisualMeta(todaySpotlight.slot).name}
                    </span>
                    <span className="opacity-45">·</span>
                    <span className="font-semibold text-blue-700 dark:text-cyan-300">
                      {todaySpotlight.kind === 'live'
                        ? `Happening Now · ${formatDuration(todaySpotlight.minsRemaining)} left`
                        : `Up Next in ${formatDuration(todaySpotlight.minsRemaining)}`}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-sm font-bold text-[#07142B] dark:text-white">
                    {todaySpotlight.slot.title}
                  </p>
                  <p className="truncate text-[11px] text-[#0B234A]/75 dark:text-sky-100/80">
                    {formatTime12h(todaySpotlight.slot.startTime)} –{' '}
                    {formatTime12h(todaySpotlight.slot.endTime)}
                    {(() => {
                      const iv = getSessionIntervalWindow(todaySpotlight.slot);
                      return iv
                        ? ` · Break ${formatTime12h(iv.startTime)}–${formatTime12h(iv.endTime)}`
                        : '';
                    })()}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) =>
                    triggerCompleteToggle(
                      todayISO,
                      todaySpotlight.slot,
                      todayCompletedIds.includes(todaySpotlight.slot.id),
                      e.currentTarget,
                    )
                  }
                  className={`tactile-press inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold ${
                    todayCompletedIds.includes(todaySpotlight.slot.id)
                      ? 'bg-emerald-600 text-white'
                      : 'bg-blue-600 text-white dark:bg-blue-500'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {todayCompletedIds.includes(todaySpotlight.slot.id) ? 'Done' : 'Complete'}
                  </span>
                </button>
              </div>

              {todaySpotlight.kind === 'live' && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-blue-950/12 dark:bg-white/15">
                  <div
                    style={{ width: `${todaySpotlight.elapsedPct}%` }}
                    className="liquid-bar liquid-fill-wave h-full rounded-full bg-gradient-to-r from-blue-600 via-cyan-400 to-emerald-400"
                  />
                </div>
              )}
            </div>
          )}

          <div className="mt-3 space-y-2">
            {upcomingClasses.length === 0 ? (
              <div className="ios-glass-control flex items-center justify-between gap-3 rounded-[20px] px-4 py-2.5 text-xs">
                <span className="text-[#0B234A]/72 dark:text-sky-200/75">
                  No remaining classes today or tomorrow.
                </span>
                <button
                  type="button"
                  onClick={() => openQuickAdd('session')}
                  className="font-semibold text-blue-700 dark:text-cyan-300"
                >
                  + Add Session
                </button>
              </div>
            ) : (
              upcomingClasses.slice(0, 3).map((item, ucIdx) => {
                const meta = getSlotVisualMeta(item.slot);
                const school = isSchoolSlot(item.slot);
                const checkCls = getSlotCheckStyle(item.slot, item.isDone);
                return (
                  <div
                    key={`${item.dateISO}-${item.slot.id}`}
                    className={`animate-card-cascade relative flex items-center justify-between gap-3 overflow-hidden rounded-[22px] border px-3.5 py-2 ${
                      getSlotGlassClass(item.slot)
                    } ${item.isDone ? 'opacity-65' : 'opacity-100'}`}
                    style={{ '--stagger-i': ucIdx } as React.CSSProperties}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={(e) =>
                          triggerCompleteToggle(item.dateISO, item.slot, item.isDone, e.currentTarget)
                        }
                        aria-label={`Mark ${item.slot.title} complete`}
                        className={`tactile-press relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors before:absolute before:-inset-2 before:content-[''] ${checkCls}`}
                      >
                        {item.isDone && <Check className="animate-check-pop h-3 w-3 stroke-[3]" />}
                      </button>

                      <div className="min-w-0">
                        <p
                          className={`truncate text-xs font-bold text-[#07142B] dark:text-white ${
                            item.isDone ? 'line-through opacity-75' : ''
                          }`}
                        >
                          {item.slot.title}
                        </p>
                        <p className="truncate text-[10.5px] text-[#0B234A]/72 dark:text-sky-100/75">
                          <span className={`font-semibold ${meta.text}`}>{meta.short}</span> ·{' '}
                          {item.dayLabel} ·{' '}
                          {school
                            ? 'Unlocked · +$1,500'
                            : item.slot.mode === 'physical'
                              ? 'Physical'
                              : 'Online'}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-xs font-semibold text-[#07142B] dark:text-white">
                        {formatTime12h(item.slot.startTime)}
                      </p>
                      <p className="text-[10px] text-[#0B234A]/65 dark:text-sky-200/70">
                        {formatDuration(getEffectiveDurationMinutes(item.slot))}
                        {getSessionIntervalWindow(item.slot) ? ' · brk' : ''}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Next Self-Study Focus Card */}
        <section
          className={`flex flex-col justify-between rounded-[34px] border p-5 lg:col-span-5 ${
            SUBJECT_GLASS_CARD[weeklySelfStudyFocus.recommendedSubject] ?? SUBJECT_GLASS_CARD.other
          }`}
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#07142B] dark:text-white">
                <Compass className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
                <span>Next Self-Study Focus</span>
              </span>
              <span className="tabular-nums text-[10.5px] text-[#0B234A]/72 dark:text-sky-200/75">
                {weeklySelfStudyFocus.selfStudyRankings
                  .map(
                    (r) =>
                      `${(SUBJECT_META[r.subject] ?? SUBJECT_META.other).short} ${r.selfStudyMins > 0 ? formatDuration(r.selfStudyMins) : '0m'}`,
                  )
                  .join(' · ')}
              </span>
            </div>

            <p className="mt-3 text-base font-bold text-[#07142B] dark:text-white">
              <span className={(SUBJECT_META[weeklySelfStudyFocus.recommendedSubject] ?? SUBJECT_META.other).text}>
                {(SUBJECT_META[weeklySelfStudyFocus.recommendedSubject] ?? SUBJECT_META.other).name}
              </span>
              {' · '}
              {weeklySelfStudyFocus.primaryTask.title}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#0B234A]/78 dark:text-sky-100/80">
              {weeklySelfStudyFocus.reason}
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {onOpenWeeklyFocusSuggest && (
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  onOpenWeeklyFocusSuggest();
                }}
                className="ios-glass-control tactile-press min-h-[38px] rounded-full px-3.5 text-xs font-semibold text-[#07142B] dark:text-sky-100"
              >
                Options
              </button>
            )}
            {onAcceptWeeklyFocusPlan && (
              <button
                type="button"
                onClick={() => {
                  haptics.success();
                  onAcceptWeeklyFocusPlan(
                    weeklySelfStudyFocus.primaryTask,
                    weeklySelfStudyFocus.primaryTask.durationMins,
                  );
                }}
                className="tactile-press inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 text-xs font-semibold text-white shadow-sm dark:bg-blue-500"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Schedule ({formatDuration(weeklySelfStudyFocus.primaryTask.durationMins)})</span>
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Compact Past Weeks & Past Days History Modal */}
      <CrystalSheet
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        maxWidthClass="max-w-lg"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-blue-700 dark:text-cyan-300">
              {historyTab === 'weeks' ? 'Weekly Progress Archive' : 'Daily Progress Archive'}
            </p>
            <h2 className="text-lg font-semibold text-[#07142B] dark:text-white">
              {historyTab === 'weeks' ? 'Past Weeks History' : 'Past Days History'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setHistoryOpen(false)}
            aria-label="Close history modal"
            className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full text-[#07142B] dark:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <LiquidSegmentedControl
          options={[
            { id: 'weeks', label: `Past Weeks (${pastWeeks.length})` },
            { id: 'days', label: `Past Days (${pastDays.length})` },
          ]}
          value={historyTab}
          onChange={(val) => setHistoryTab(val)}
          size="md"
          className="mt-3"
        />

        {historyTab === 'weeks' ? (
          pastWeeks.length === 0 ? (
            <div className="ios-glass-control mt-4 rounded-[24px] px-5 py-8 text-center text-xs text-[#0B234A]/75 dark:text-sky-200/75">
              No past weeks recorded yet. Completed sessions roll into weekly stats every Monday.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="ios-glass-control grid grid-cols-4 gap-3 rounded-[24px] p-4">
                {[...pastWeeks]
                  .slice(0, 4)
                  .reverse()
                  .map((wk) => (
                    <div key={wk.weekStartISO} className="flex flex-col items-center gap-1.5">
                      <span className="tabular-nums text-xs font-bold text-[#07142B] dark:text-white">
                        {wk.completionPercent}%
                      </span>
                      <div className="flex h-24 w-full items-end rounded-[16px] bg-blue-500/15 p-1 dark:bg-sky-400/18">
                        <div
                          className="w-full rounded-[12px] bg-gradient-to-t from-blue-600 to-cyan-400"
                          style={{ height: `${Math.max(8, wk.completionPercent)}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-[#0B234A]/70 dark:text-sky-200/75">
                        {wk.range.split('–')[0].trim()}
                      </span>
                    </div>
                  ))}
              </div>

              <div className="space-y-2">
                {pastWeeks.map((wk) => (
                  <div
                    key={wk.weekStartISO}
                    className="ios-glass-control flex items-center justify-between gap-3 rounded-[22px] px-4 py-3"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#07142B] dark:text-white">
                        {wk.label} · {wk.range}
                      </p>
                      <p className="tabular-nums text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                        {wk.tasksDone}/{wk.tasksTotal} tasks · {wk.selfHours}h self-study · {wk.hoursCompleted}h / {wk.hoursPlanned}h total
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${wk.gradeBadgeClass}`}
                      >
                        {wk.gradeLetter}
                      </span>
                      <span className="tabular-nums text-base font-bold text-blue-700 dark:text-cyan-300">
                        {wk.completionPercent}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        ) : pastDays.length === 0 ? (
          <div className="ios-glass-control mt-4 rounded-[24px] px-5 py-8 text-center text-xs text-[#0B234A]/75 dark:text-sky-200/75">
            No daily study activity recorded yet.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="ios-glass-control grid grid-cols-5 gap-2 rounded-[24px] p-4">
              {[...pastDays]
                .slice(0, 5)
                .reverse()
                .map((d) => (
                  <div key={d.dateISO} className="flex flex-col items-center gap-1.5">
                    <span className="tabular-nums text-xs font-bold text-[#07142B] dark:text-white">
                      {d.completionPct}%
                    </span>
                    <div className="flex h-24 w-full items-end rounded-[14px] bg-blue-500/15 p-1 dark:bg-sky-400/18">
                      <div
                        className="w-full rounded-[10px] bg-gradient-to-t from-blue-600 to-cyan-400"
                        style={{ height: `${Math.max(8, d.completionPct)}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-[#0B234A]/70 dark:text-sky-200/75">
                      {d.shortLabel}
                    </span>
                  </div>
                ))}
            </div>

            <div className="space-y-2">
              {pastDays.map((d) => {
                const dayGrade = evaluateDailyStudyGrade(d.selfStudiedMins, d.classStudiedMins);
                return (
                  <button
                    key={d.dateISO}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setSelectedDayOffset(diffDaysISO(todayISO, d.dateISO));
                      setAnalysisMode('daily');
                      setHistoryOpen(false);
                    }}
                    className="ios-glass-control flex w-full items-center justify-between gap-3 rounded-[22px] px-4 py-3 text-left transition-transform duration-100 active:scale-[0.98]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#07142B] dark:text-white">
                        {d.fullLabel}
                      </p>
                      <p className="tabular-nums text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                        {d.doneSlots}/{d.totalSlots} slots · Self {d.selfStudiedMins > 0 ? formatDuration(d.selfStudiedMins) : '0m'}
                        {d.classStudiedMins > 0 ? ` · Class ${formatDuration(d.classStudiedMins)}` : ''}
                        {d.studyEarningsUsd !== 0 ? ` · ${formatUsdCompact(d.studyEarningsUsd, true)}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${dayGrade.badgeClass}`}
                      >
                        {dayGrade.letter}
                      </span>
                      <span className="tabular-nums text-base font-bold text-blue-700 dark:text-cyan-300">
                        {d.completionPct}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </CrystalSheet>

      {/* Quick-Add Sheet */}
      <CrystalSheet open={quickAddOpen} onClose={() => setQuickAddOpen(false)} maxWidthClass="max-w-lg">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#0B234A]/70 dark:text-sky-200/75">Fast Capture from Home</p>
            <h2 className="text-lg font-semibold text-[#07142B] dark:text-white">Quick Add</h2>
          </div>
          <button
            type="button"
            onClick={() => setQuickAddOpen(false)}
            aria-label="Close Quick Add"
            className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full text-[#07142B] dark:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="ios-glass-control mt-3.5 grid grid-cols-3 gap-1 rounded-full p-1">
          {(
            [
              { id: 'session', label: 'Add Session' },
              { id: 'task', label: 'Quick Series' },
              { id: 'missed', label: 'Log Missed' },
            ] as { id: QuickAddKind; label: string }[]
          ).map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => {
                haptics.tick();
                setQuickKind(k.id);
              }}
              className={`min-h-[34px] rounded-full text-xs font-semibold transition-colors ${
                quickKind === k.id
                  ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                  : 'text-[#0B234A]/75 dark:text-sky-200/80'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        {!(quickKind === 'session' && qaSlotCat === 'class' && qaIsSchool) && (
          <div className="ios-glass-control mt-3 grid grid-cols-4 gap-1 rounded-full p-1">
            {(['biology', 'physics', 'chemistry', 'other'] as SubjectId[]).map((subj) => {
              const meta = SUBJECT_META[subj];
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setQaSubject(subj);
                    setQaUnitId('');
                  }}
                  className={`min-h-[34px] rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                    qaSubject === subj ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500' : meta.text
                  }`}
                >
                  {subj === 'other' ? meta.name : meta.short}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-3 space-y-3">
          {quickKind === 'session' ? (
            <>
              {/* Two-Tier Category Group: Self-Study vs Class */}
              <div className="ios-glass-control grid grid-cols-2 gap-1 rounded-full p-1">
                {(
                  [
                    { id: 'self-study', label: 'Self-Study' },
                    { id: 'class', label: 'Class' },
                  ] as { id: SlotCategory; label: string }[]
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setQaSlotCat(c.id);
                      if (c.id === 'class') {
                        if (!CLASS_SESSION_KINDS.includes(qaSessionKind)) {
                          setQaSessionKind('live');
                        }
                      } else {
                        setQaIsSchool(false);
                        if (!SELF_STUDY_SESSION_KINDS.includes(qaSessionKind)) {
                          setQaSessionKind('study');
                        }
                      }
                    }}
                    className={`min-h-[34px] rounded-full text-xs font-semibold transition-colors ${
                      qaSlotCat === c.id
                        ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                        : 'text-[#0B234A]/75 dark:text-sky-200/80'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              {qaSlotCat === 'class' ? (
                <div className="space-y-2">
                  <div className="ios-glass-control grid grid-cols-4 gap-1 rounded-full p-1">
                    {CLASS_SESSION_KINDS.map((kind) => {
                      const active = !qaIsSchool && qaSessionKind === kind;
                      return (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            setQaIsSchool(false);
                            setQaSessionKind(kind);
                            if (qaTitle === 'School') setQaTitle('');
                          }}
                          className={`min-h-[32px] rounded-full text-[11px] font-semibold transition-colors ${
                            active
                              ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                              : 'text-[#0B234A]/75 dark:text-sky-200/80'
                          }`}
                        >
                          {SESSION_KIND_META[kind].short}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        setQaIsSchool(true);
                        setQaAutoBlock(false);
                        if (!qaTitle.trim()) setQaTitle('School');
                      }}
                      className={`min-h-[32px] rounded-full text-[11px] font-semibold ${
                        qaIsSchool
                          ? 'school-bar-gradient text-white shadow-sm'
                          : SCHOOL_VISUAL_META.text
                      }`}
                    >
                      School
                    </button>
                  </div>

                  {!qaIsSchool && qaSessionKind === 'recording' && (
                    <div className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3.5 py-1.5">
                      <span className="text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                        Playback Speed
                      </span>
                      <div className="flex items-center gap-1">
                        {([1, 1.25, 1.5, 2] as const).map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => {
                              haptics.tick();
                              setQaPlaybackSpeed(spd);
                            }}
                            className={`tabular-nums min-h-[28px] rounded-full px-2.5 text-[11px] font-semibold ${
                              qaPlaybackSpeed === spd
                                ? 'bg-blue-600 text-white dark:bg-blue-500'
                                : 'text-[#0B234A]/75 dark:text-sky-200/80'
                            }`}
                          >
                            {spd}×
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="ios-glass-control grid grid-cols-3 gap-1 rounded-[18px] p-1">
                    {SELF_STUDY_SESSION_KINDS.map((kind) => {
                      const active = qaSessionKind === kind;
                      return (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            setQaSessionKind(kind);
                          }}
                          className={`min-h-[32px] rounded-full text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                              : 'text-[#0B234A]/75 dark:text-sky-200/80'
                          }`}
                        >
                          {SESSION_KIND_META[kind].label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="ios-glass-control grid grid-cols-4 gap-1 rounded-full p-1">
                    {(
                      [
                        { id: 'general', label: 'General' },
                        { id: 'unit-covering', label: 'Unit' },
                        { id: 'homework', label: 'Homework' },
                        { id: 'missed', label: 'Missed' },
                      ] as { id: RegularSlotKind; label: string }[]
                    ).map((k) => (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setQaSlotKind(k.id);
                        }}
                        className={`min-h-[30px] rounded-full text-[11px] font-semibold transition-colors ${
                          qaSlotKind === k.id
                            ? 'bg-blue-600 text-white dark:bg-blue-500'
                            : 'text-[#0B234A]/75 dark:text-sky-200/80'
                        }`}
                      >
                        {k.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <input
                type="text"
                value={qaTitle}
                onChange={(e) => setQaTitle(e.target.value)}
                placeholder={
                  qaSlotCat === 'class' && qaIsSchool
                    ? 'School (or custom label)'
                    : 'Session name (e.g., Unit 05 Organic Mechanisms, Past Paper...)'
                }
                className="ios-glass-control w-full rounded-[22px] px-4 py-3 text-sm text-[#07142B] placeholder:text-[#0B234A]/45 focus:outline-none dark:text-white dark:placeholder:text-sky-200/45"
              />

              {!(qaSlotCat === 'class' && qaIsSchool) && (SYLLABUS_UNITS[qaSubject] ?? []).length > 0 && (
                <select
                  value={qaUnitId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setQaUnitId(val);
                    if (val && !qaTitle.trim()) {
                      const u = findSyllabusUnit(val);
                      if (u) setQaTitle(`${u.code}: ${u.title}`);
                    }
                  }}
                  className="ios-glass-control min-h-[40px] w-full rounded-full px-4 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                >
                  <option value="" className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white">
                    Unit
                  </option>
                  {(SYLLABUS_UNITS[qaSubject] ?? []).map((u) => (
                    <option
                      key={u.id}
                      value={u.id}
                      className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                    >
                      {u.code}: {u.title}
                    </option>
                  ))}
                </select>
              )}

              {!(qaSlotCat === 'class' && qaIsSchool) && (
                <div>
                  <p className="mb-1 text-[10.5px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    Duration (Queue / Auto-Slot)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SUGGEST_SESSION_CHIPS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setQaEstSlotMins(m);
                          setQaEnd(minutesToHHMM((toMinutes(qaStart) + m) % 1440));
                        }}
                        className={`tabular-nums min-h-[30px] rounded-full px-3 text-[11px] font-semibold ${
                          qaEstSlotMins === m
                            ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                            : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100'
                        }`}
                      >
                        {formatDuration(m)}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-[10.5px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                      Custom:
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={23}
                      value={Math.floor(qaEstSlotMins / 60)}
                      onChange={(e) => {
                        const h = Math.max(0, Math.min(23, Number(e.target.value) || 0));
                        const total = Math.max(15, h * 60 + (qaEstSlotMins % 60));
                        setQaEstSlotMins(total);
                        setQaEnd(minutesToHHMM((toMinutes(qaStart) + total) % 1440));
                      }}
                      className="ios-glass-control tabular-nums min-h-[32px] w-14 rounded-full px-2.5 text-center text-xs font-bold focus:outline-none"
                    />
                    <span className="text-[11px] opacity-70">h</span>
                    <input
                      type="number"
                      min={0}
                      max={55}
                      step={5}
                      value={qaEstSlotMins % 60}
                      onChange={(e) => {
                        const m = Math.max(0, Math.min(59, Number(e.target.value) || 0));
                        const total = Math.max(15, Math.floor(qaEstSlotMins / 60) * 60 + m);
                        setQaEstSlotMins(total);
                        setQaEnd(minutesToHHMM((toMinutes(qaStart) + total) % 1440));
                      }}
                      className="ios-glass-control tabular-nums min-h-[32px] w-14 rounded-full px-2.5 text-center text-xs font-bold focus:outline-none"
                    />
                    <span className="text-[11px] opacity-70">m</span>
                  </div>
                </div>
              )}

              <div className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-4 py-2.5">
                <span className="text-xs font-semibold text-[#07142B] dark:text-white">Date (for Direct Schedule)</span>
                <input
                  type="date"
                  value={qaSlotDate}
                  onChange={(e) => setQaSlotDate(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-blue-700 focus:outline-none dark:text-cyan-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setQaClockTarget('start')}
                  className="ios-glass-control tabular-nums flex min-h-[42px] items-center justify-between rounded-full px-3.5 text-xs font-semibold text-[#07142B] dark:text-white"
                >
                  <span>Start: {formatTime12h(qaStart)}</span>
                  <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                </button>
                <button
                  type="button"
                  onClick={() => setQaClockTarget('end')}
                  className="ios-glass-control tabular-nums flex min-h-[42px] items-center justify-between rounded-full px-3.5 text-xs font-semibold text-[#07142B] dark:text-white"
                >
                  <span>End: {formatTime12h(qaEnd)}</span>
                  <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                </button>
              </div>

              {qaInvalidRange && (
                <p className="text-xs font-medium text-orange-600 dark:text-orange-300">
                  End time must be after start time for Direct Schedule.
                </p>
              )}

              {!qaInvalidRange && toExtendedEndMinutes(qaStart, qaEnd) > 1440 && (
                <p className="tabular-nums text-[11px] font-semibold text-blue-700 dark:text-cyan-300">
                  Spans 2 days · {formatTime12h(qaStart)}–12:00 AM today &amp; 12:00 AM–
                  {formatTime12h(qaEnd)} tomorrow ({formatDuration(getDurationMinutes(qaStart, qaEnd))})
                </p>
              )}

              {!qaInvalidRange && !(qaSlotCat === 'class' && qaIsSchool) && getDurationMinutes(qaStart, qaEnd) >= 20 && (
                <div className="ios-glass-control rounded-[22px] px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-2">
                      <Coffee className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-cyan-300" />
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="text-xs font-medium text-[#07142B] dark:text-white">
                          Interval / Break
                        </span>
                        <InfoTip
                          title="Interval / Break"
                          text="Not counted toward study hours, and your phone stays unlocked during the break window."
                        />
                      </div>
                    </div>
                    <LiquidSwitch
                      checked={qaHasInterval}
                      onToggle={() => {
                        const next = !qaHasInterval;
                        if (next) {
                          const ok = getSessionIntervalWindow({
                            startTime: qaStart,
                            endTime: qaEnd,
                            intervalStartTime: qaIntervalStart,
                            intervalEndTime: qaIntervalEnd,
                          });
                          if (!ok) {
                            const defIv = computeDefaultIntervalWindow(qaStart, qaEnd);
                            setQaIntervalStart(defIv.intervalStartTime);
                            setQaIntervalEnd(defIv.intervalEndTime);
                          }
                        }
                        setQaHasInterval(next);
                      }}
                      ariaLabel="Toggle Quick Add Interval"
                    />
                  </div>
                  {qaHasInterval && (
                    <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-white/25 pt-2.5 dark:border-sky-300/15">
                      <button
                        type="button"
                        onClick={() => setQaClockTarget('intervalStart')}
                        className="ios-glass-tile tabular-nums flex min-h-[38px] items-center justify-between rounded-full px-3 text-[11px] font-semibold text-[#07142B] dark:text-white"
                      >
                        <span>Break: {formatTime12h(qaIntervalStart)}</span>
                        <Clock className="h-3 w-3 text-sky-600 dark:text-cyan-300" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setQaClockTarget('intervalEnd')}
                        className="ios-glass-tile tabular-nums flex min-h-[38px] items-center justify-between rounded-full px-3 text-[11px] font-semibold text-[#07142B] dark:text-white"
                      >
                        <span>To: {formatTime12h(qaIntervalEnd)}</span>
                        <Clock className="h-3 w-3 text-sky-600 dark:text-cyan-300" />
                      </button>
                      {qaInvalidIntervalRange && (
                        <p className="col-span-2 text-[10.5px] font-medium text-orange-600 dark:text-orange-300">
                          Break must fit cleanly inside {formatTime12h(qaStart)} – {formatTime12h(qaEnd)}.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {!(qaSlotCat === 'class' && qaIsSchool) && (
                <div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={qaCheckDraft}
                      onChange={(e) => setQaCheckDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddQaChecklistItem();
                        }
                      }}
                      placeholder="Add checkbox item..."
                      className="ios-glass-control min-h-[38px] flex-1 rounded-full px-3.5 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                    />
                    <button
                      type="button"
                      onClick={handleAddQaChecklistItem}
                      disabled={!qaCheckDraft.trim()}
                      className="ios-glass-control min-h-[38px] rounded-full px-3.5 text-xs font-semibold disabled:opacity-40"
                    >
                      Add
                    </button>
                  </div>
                  {qaChecklist.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {qaChecklist.map((item) => (
                        <div
                          key={item.id}
                          className="ios-glass-control flex items-center justify-between rounded-full px-3 py-1.5 text-xs"
                        >
                          <span className="truncate">{item.text}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setQaChecklist((prev) => prev.filter((c) => c.id !== item.id))
                            }
                            aria-label="Remove checkbox"
                            className="ml-2 text-orange-600 dark:text-orange-300"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {qaSlotCat === 'class' && qaIsSchool ? (
                <div className="ios-glass-school flex items-center justify-between rounded-full border px-4 py-2.5 text-xs font-semibold">
                  <span>Phone stays unlocked during School</span>
                  <span className="tabular-nums opacity-85">+$1,500 flat</span>
                </div>
              ) : (
                <div className="ios-glass-control flex items-center justify-between rounded-full px-4 py-2.5">
                  <span className="text-xs font-medium text-[#07142B] dark:text-white">
                    Auto-Lock Phone
                  </span>
                  <LiquidSwitch
                    checked={qaAutoBlock}
                    onToggle={() => setQaAutoBlock((v) => !v)}
                    ariaLabel="Toggle Quick Add Auto Lock"
                    activeColorClass="bg-emerald-500"
                  />
                </div>
              )}
            </>
          ) : (
            <>
              <input
                type="text"
                value={qaTitle}
                onChange={(e) => setQaTitle(e.target.value)}
                placeholder={
                  quickKind === 'task'
                    ? 'Series name (e.g., Unit 05 Genetics)'
                    : 'Missed lesson / homework title'
                }
                className="ios-glass-control w-full rounded-[22px] px-4 py-3 text-sm text-[#07142B] placeholder:text-[#0B234A]/45 focus:outline-none dark:text-white dark:placeholder:text-sky-200/45"
              />
              {(SYLLABUS_UNITS[qaSubject] ?? []).length > 0 && (
                <select
                  value={qaUnitId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setQaUnitId(val);
                    if (val && !qaTitle.trim()) {
                      const u = findSyllabusUnit(val);
                      if (u) setQaTitle(`${u.code}: ${u.title}`);
                    }
                  }}
                  className="ios-glass-control min-h-[40px] w-full rounded-full px-4 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                >
                  <option value="" className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white">
                    Unit
                  </option>
                  {(SYLLABUS_UNITS[qaSubject] ?? []).map((u) => (
                    <option
                      key={u.id}
                      value={u.id}
                      className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                    >
                      {u.code}: {u.title}
                    </option>
                  ))}
                </select>
              )}
              {quickKind === 'missed' && (
                <div className="ios-glass-control grid grid-cols-2 gap-1 rounded-full p-1">
                  {(
                    [
                      { id: 'recording', label: 'Class Recording' },
                      { id: 'homework', label: 'Homework' },
                    ] as { id: MissedCategory; label: string }[]
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setQaMissedCat(c.id)}
                      className={`min-h-[32px] rounded-full text-xs font-semibold ${
                        qaMissedCat === c.id
                          ? 'bg-orange-500 text-white'
                          : 'text-[#0B234A]/75 dark:text-sky-200/80'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              )}

              {quickKind === 'task' && (
                <div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={qaCheckDraft}
                      onChange={(e) => setQaCheckDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddQaChecklistItem();
                        }
                      }}
                      placeholder="Add checkbox item..."
                      className="ios-glass-control min-h-[38px] flex-1 rounded-full px-3.5 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                    />
                    <button
                      type="button"
                      onClick={handleAddQaChecklistItem}
                      disabled={!qaCheckDraft.trim()}
                      className="ios-glass-control min-h-[38px] rounded-full px-3.5 text-xs font-semibold disabled:opacity-40"
                    >
                      Add
                    </button>
                  </div>
                  {qaChecklist.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {qaChecklist.map((item) => (
                        <div
                          key={item.id}
                          className="ios-glass-control flex items-center justify-between rounded-full px-3 py-1.5 text-xs"
                        >
                          <span className="truncate">{item.text}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setQaChecklist((prev) => prev.filter((c) => c.id !== item.id))
                            }
                            aria-label="Remove checkbox"
                            className="ml-2 text-orange-600 dark:text-orange-300"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3.5 py-2">
                  <span className="text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                    Due
                  </span>
                  <input
                    type="date"
                    value={qaDeadline}
                    onChange={(e) => setQaDeadline(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-blue-700 focus:outline-none dark:text-cyan-300"
                  />
                </div>

                <div className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3.5 py-2">
                  <span className="text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                    Mins
                  </span>
                  <select
                    value={qaEstMins}
                    onChange={(e) => setQaEstMins(Number(e.target.value))}
                    className="bg-transparent text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                  >
                    {SUGGEST_SESSION_CHIPS.map((m) => (
                      <option
                        key={m}
                        value={m}
                        className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                      >
                        {formatDuration(m)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="ios-glass-control grid grid-cols-4 gap-1 rounded-full p-1">
                {(['low', 'medium', 'high', 'urgent'] as TaskImportance[]).map((imp) => (
                  <button
                    key={imp}
                    type="button"
                    onClick={() => setQaImportance(imp)}
                    className={`min-h-[30px] rounded-full text-[11px] font-semibold capitalize ${
                      qaImportance === imp
                        ? imp === 'urgent'
                          ? 'bg-rose-600 text-white'
                          : imp === 'high'
                            ? 'bg-orange-500 text-white'
                            : 'bg-blue-600 text-white'
                        : 'text-[#0B234A]/75 dark:text-sky-200/80'
                    }`}
                  >
                    {imp}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="text-[#0B234A]/70 dark:text-sky-200/75">
                  Completion Payout
                </span>
                <span className="tabular-nums">
                  {formatUsdCompact(
                    quickKind === 'missed'
                      ? qaMissedCat === 'recording'
                        ? Math.max(
                            ACADEMIC_PAYOUTS_USD.missedRecordingPer30m,
                            Math.round(
                              (Math.max(15, Math.round(qaEstMins / 1.5)) / 30) *
                                ACADEMIC_PAYOUTS_USD.missedRecordingPer30m,
                            ),
                          )
                        : Math.max(2_500, Math.round((Math.max(15, qaEstMins) / 30) * 2_500))
                      : Math.max(2_500, computeSelfStudyEarningsForSession(0, Math.max(30, qaEstMins))),
                    true,
                  )}
                </span>
              </div>
            </>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          {onOpenPapers && (
            <button
              type="button"
              onClick={() => {
                setQuickAddOpen(false);
                onOpenPapers();
              }}
              className="ios-glass-control min-h-[44px] rounded-full px-3.5 text-xs font-semibold text-sky-700 dark:text-cyan-300 whitespace-nowrap"
            >
              Log Paper →
            </button>
          )}
          {quickKind === 'session' ? (
            <>
              {!(qaSlotCat === 'class' && qaIsSchool) && (
                <button
                  type="button"
                  disabled={!qaTitle.trim() && !qaUnitId}
                  onClick={() => handleSubmitQuickAdd('queue')}
                  className="ios-glass-control min-h-[44px] flex-1 rounded-full px-3 text-xs font-semibold text-cyan-700 disabled:opacity-45 dark:text-cyan-300 whitespace-nowrap"
                >
                  Queue
                </button>
              )}
              {!(qaSlotCat === 'class' && qaIsSchool) && onRequestSlotPicker && (
                <button
                  type="button"
                  disabled={!qaTitle.trim() && !qaUnitId}
                  onClick={() => handleSubmitQuickAdd('auto')}
                  className="ios-glass-control min-h-[44px] flex-1 rounded-full px-3 text-xs font-semibold text-blue-700 disabled:opacity-45 dark:text-sky-100 whitespace-nowrap"
                >
                  Auto Slot
                </button>
              )}
              <button
                type="button"
                disabled={
                  (!qaTitle.trim() && !qaUnitId && !(qaSlotCat === 'class' && qaIsSchool)) ||
                  qaInvalidRange ||
                  (!(qaSlotCat === 'class' && qaIsSchool) && qaInvalidIntervalRange)
                }
                onClick={() => handleSubmitQuickAdd('schedule')}
                className="min-h-[44px] flex-1 rounded-full bg-blue-600 px-3.5 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 transition-transform duration-100 active:scale-[0.98] disabled:opacity-45 dark:bg-blue-500 whitespace-nowrap"
              >
                Schedule
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={!qaTitle.trim() && !qaUnitId}
              onClick={() => handleSubmitQuickAdd('schedule')}
              className="min-h-[44px] flex-1 rounded-full bg-blue-600 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 transition-transform duration-100 active:scale-[0.98] disabled:opacity-45 dark:bg-blue-500"
            >
              Save {quickKind === 'task' ? 'Series' : 'Missed Item'}
            </button>
          )}
        </div>
      </CrystalSheet>

      <GlassTimePicker
        open={qaClockTarget !== null}
        label={
          qaClockTarget === 'start'
            ? 'Slot Start Time'
            : qaClockTarget === 'end'
              ? 'Slot End Time'
              : qaClockTarget === 'intervalStart'
                ? 'Interval Start Time'
                : 'Interval End Time'
        }
        value={
          qaClockTarget === 'start'
            ? qaStart
            : qaClockTarget === 'end'
              ? qaEnd
              : qaClockTarget === 'intervalStart'
                ? qaIntervalStart
                : qaIntervalEnd
        }
        onChange={(val) => {
          if (qaClockTarget === 'start') setQaStart(val);
          else if (qaClockTarget === 'end') setQaEnd(val);
          else if (qaClockTarget === 'intervalStart') setQaIntervalStart(val);
          else setQaIntervalEnd(val);
        }}
        onClose={() => setQaClockTarget(null)}
      />

      {/* Partial Completion Sheet */}
      <CrystalSheet
        open={partialModalSlot !== null}
        onClose={() => setPartialModalSlot(null)}
        maxWidthClass="max-w-md"
      >
        {partialModalSlot && (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#0B234A]/70 dark:text-sky-200/75">
                  Log Completed Minutes (No Penalty)
                </p>
                <h3 className="mt-0.5 text-lg font-semibold">{partialModalSlot.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPartialModalSlot(null)}
                aria-label="Close incomplete sheet"
                className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <Clock className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
              <input
                type="range"
                min={0}
                max={getEffectiveDurationMinutes(partialModalSlot)}
                step={5}
                value={partialMinsInput}
                onChange={(e) => setPartialMinsInput(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
              <span className="tabular-nums min-w-[54px] text-right text-sm font-bold">
                {formatDuration(partialMinsInput)}
              </span>
            </div>

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setPartialModalSlot(null)}
                className="ios-glass-control min-h-[46px] rounded-full px-5 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onMarkSlotIncomplete(todayISO, partialModalSlot.id, partialMinsInput);
                  const linkedId = partialModalSlot.linkedTaskId;
                  setPartialModalSlot(null);
                  if (linkedId && onOpenPlannerForTask) {
                    onOpenPlannerForTask(linkedId);
                  }
                }}
                className="min-h-[46px] flex-1 rounded-full bg-blue-600 text-xs font-semibold text-white shadow-lg dark:bg-blue-500"
              >
                Save Progress
              </button>
            </div>
          </>
        )}
      </CrystalSheet>
      {(() => {
        const inspectSlot = inspectSlotId
          ? slots.find((s) => s.id === inspectSlotId) ?? null
          : null;
        if (!inspectSlot || !onUpdateSlot) return null;
        const targetDate = inspectSlot.specificDateISO ?? todayISO;
        const isDone = inspectSlot.isUnscheduled
          ? Boolean(inspectSlot.isCompleted)
          : (dailyLogs[targetDate]?.completedSlotIds ?? []).includes(inspectSlot.id);
        const cashRewardUsd = computeSlotCashPreview(inspectSlot, missedItems);
        const dur = Math.max(
          15,
          inspectSlot.plannedDurationMins ??
            getEffectiveDurationMinutes(inspectSlot),
        );
        return (
          <RegularSlotDetailSheet
            slot={inspectSlot}
            allSlots={slots}
            tasks={tasks}
            dateISO={targetDate}
            isCompleted={isDone}
            cashRewardUsd={cashRewardUsd}
            onClose={() => setInspectSlotId(null)}
            onToggleComplete={() => {
              if (inspectSlot.isUnscheduled) {
                haptics.success();
                onToggleQueuedSessionComplete?.(inspectSlot.id);
              } else {
                triggerCompleteToggle(targetDate, inspectSlot, isDone);
              }
            }}
            onUpdateSlot={onUpdateSlot}
            onDeleteSlot={onDeleteSlot}
            onUnscheduleSlot={onUnscheduleSlot}
            onLinkSlotToSeries={onLinkSlotToSeries}
            onScheduleSlot={
              inspectSlot.isUnscheduled && onRequestSlotPicker && onScheduleStandaloneSlot
                ? (sess) => {
                    setInspectSlotId(null);
                    onRequestSlotPicker(
                      {
                        title: sess.title,
                        subject: sess.subject,
                        durationMins: dur,
                        deadlineISO: sess.deadlineISO,
                        importance: sess.importance,
                        autoBlockDefault: sess.autoBlock,
                        badgeLabel: `${(SUBJECT_META[sess.subject] ?? SUBJECT_META.other).name} · ${formatSessionKindLabel(sess)}`,
                        initialMode: 'auto',
                        targetSessionId: sess.id,
                      },
                      (sug) => onScheduleStandaloneSlot(sess, sug),
                    );
                  }
                : undefined
            }
            onConvertToSeries={onConvertSlotToSeries}
            onOpenTimetable={onGoToTimetable}
            onStartFocusSession={onStartFocusSession}
            onCutSlot={
              onRequestCutSlot
                ? (s, d) => {
                    setInspectSlotId(null);
                    onRequestCutSlot(s, d);
                  }
                : undefined
            }
          />
        );
      })()}

      <WeeklyRecapModal
        open={recapOpen}
        onClose={() => setRecapOpen(false)}
        slots={slots}
        dailyLogs={dailyLogs}
        streakDays={progression.streakDays}
      />
    </div>
  );
});
