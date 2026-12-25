import {
  ArrowDown,
  ArrowLeft,
  ArrowRightLeft,
  ArrowUp,
  Award,
  BookmarkPlus,
  CalendarClock,
  CalendarOff,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Flame,
  GitMerge,
  GripVertical,
  Info,
  Link2,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Sparkles,
  Swords,
  Trash2,
  Unlink,
  X,
  Zap,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CLASS_SESSION_KINDS,
  IMPORTANCE_META,
  SELF_STUDY_SESSION_KINDS,
  SESSION_KIND_META,
  SUBJECT_META,
  SYLLABUS_UNITS,
  findSyllabusUnit,
  formatSessionKindLabel,
  isSchoolSlot,
  resolveSlotSessionKind,
} from '../data/previewData';
import {
  AppearanceStudioConfig,
  CheckedItemTreatment,
  DayCompletionLog,
  MissedLessonItem,
  SeriesChecklistStyle,
  SeriesRecurrencePattern,
  SeriesRingStyle,
  SeriesSeason,
  SessionKind,
  SlotCategory,
  StudyChecklistItem,
  StudyTask,
  SubjectId,
  TaskImportance,
  TimetableSlot,
} from '../types';
import { addDaysISO, formatDeadlineRelative, formatShortDateISO } from '../utils/dateUtils';
import {
  addSubtasksToParent,
  countChecklistProgress,
  moveChecklistTaskBetweenLists,
  moveSubtaskBetweenLists,
  removeSubtaskFromParent,
  resetAllChecklistItems,
  toggleParentChecklistItem,
  toggleSubtaskItem,
} from '../utils/checklistUtils';
import { formatUsdCompact, formatUsdFull, useCurrencySync } from '../utils/exchangeRate';
import { haptics } from '../utils/haptics';
import {
  ACADEMIC_PAYOUTS_USD,
  computeSelfStudyEarningsForSession,
  computeSlotCashPreview,
} from '../utils/wealthEngine';
import {
  buildCompressedCatchUpSessions,
  distributeBacklogEvenly,
  evaluateSeriesMomentum,
  getUnfinishedDependencyBlockers,
} from '../utils/seriesAnalytics';
import { minutesToHHMM } from '../utils/schedulerEngine';
import {
  formatDuration,
  formatTime12h,
  getDurationMinutes,
  getEffectiveDurationMinutes,
  toMinutes,
} from '../utils/timeUtils';
import {
  CUSTOM_SERIES_GLYPH_OPTIONS,
  CUSTOM_SESSION_GLYPH_OPTIONS,
  CrystalBoltIcon,
  CrystalFlameIcon,
  CrystalLockIcon,
  CustomGlyphIcon,
  SubjectCrystalIcon,
} from './CrystalIcons';
import {
  CrystalSheet,
  InfoTip,
  LiquidAccordion,
  LiquidSegmentedControl,
  LiquidSwitch,
  useBodyScrollLock,
} from './FluidControls';
import {
  CHECKED_TREATMENT_OPTIONS,
  CHECKLIST_STYLE_OPTIONS,
  SeriesCheckButton,
  SeriesRing,
  SeriesShareCardModal,
  StatusPill,
  UnifiedStatusKind,
  getSessionIconGlyph,
} from './SeriesSessionPrimitives';
import { SwipeableSessionRow } from './SwipeableSessionRow';
import { SeriesCalendarCard } from './SeriesCalendarCard';
import {
  buildSeasonSlotLabelMap,
  getSortedSeasons,
} from '../utils/seasonUtils';

export type LinkedSlotStatus = 'completed' | 'partial' | 'overdue' | 'upcoming' | 'queued';

export interface LinkedSlotTimelineEntry {
  slot: TimetableSlot;
  dateISO: string;
  durationMins: number;
  loggedMins: number;
  status: LinkedSlotStatus;
  isUpNext: boolean;
}

export interface UnitPlanOverlayStats {
  timeline: LinkedSlotTimelineEntry[];
  completedCount: number;
  incompleteCount: number;
  overdueCount: number;
  upcomingCount: number;
  loggedMinutes: number;
  scheduledMinutes: number;
}

interface UnitPlanOverlayProps {
  task: StudyTask | null;
  stats: UnitPlanOverlayStats | null;
  allSlots?: TimetableSlot[];
  missedItems: MissedLessonItem[];
  todayISO: string;
  unitCoveredMap: Record<string, boolean>;
  alreadySlotRewarded: boolean;
  rushActive?: boolean;
  studio?: AppearanceStudioConfig;
  dailyLogs?: Record<string, DayCompletionLog>;
  onClose: () => void;
  onUpdateTask: (task: StudyTask) => void;
  onDeleteTask: (taskId: string) => void;
  onAddSlot?: (slot: TimetableSlot) => void;
  onUpdateSlot?: (slot: TimetableSlot) => void;
  onUnscheduleSlot?: (slotId: string) => void;
  onUnscheduleSlots?: (slotIds: string[]) => void;
  onLinkSlotToSeries?: (slotId: string, seriesId: string | null) => void;
  onSuggestSlot: (task: StudyTask, seriesOrder?: number, targetSession?: TimetableSlot) => void;
  onManualSlot?: (
    task: StudyTask,
    seriesOrder?: number,
    targetSession?: TimetableSlot,
    prefillDateISO?: string,
  ) => void;
  onSuggestAllOpenDays?: (task: StudyTask, openSessionOrders: number[]) => void;
  onRescheduleAllSessions?: (
    task: StudyTask,
    sessionOrders: number[],
    ignoreSlotIds: string[],
  ) => void;
  onToggleLinkedSlotComplete: (slot: TimetableSlot) => void;
  onOpenPartialModal: (slot: TimetableSlot, currentLoggedMins: number) => void;
  onDeleteLinkedSlot: (slotId: string) => void;
  onToggleUnitCovered: (unitId: string) => void;
  onOpenFocusRush?: () => void;
  onPushUndo?: (label: string) => void;
  onStartFocusSession?: (slot: TimetableSlot) => void;
  onSaveAsTemplate?: (task: StudyTask, sessions: TimetableSlot[]) => void;
  onCreateWrapUpRescueSeries?: (task: StudyTask, unfinishedChecklist: StudyChecklistItem[]) => void;
}

const SESSION_DURATION_QUICK = [30, 45, 60, 90, 120, 180, 240, 300];
const SPEED_OPTIONS: Array<1 | 1.25 | 1.5 | 2> = [1, 1.25, 1.5, 2];
const SERIES_COLOR_SWATCHES = [
  '#10B981',
  '#0EA5E9',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#F43F5E',
  '#F59E0B',
  '#14B8A6',
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(14,165,233,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return `rgba(14,165,233,${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getCheckedLabelClass(treatment: CheckedItemTreatment, done: boolean): string {
  if (!done) return 'font-bold';
  switch (treatment) {
    case 'dim':
      return 'opacity-45';
    case 'strike-dim':
      return 'line-through opacity-35';
    case 'tint':
      return 'font-semibold';
    case 'collapse-done':
    case 'move-done':
    case 'strike':
    default:
      return 'line-through opacity-55';
  }
}

const SUBJECT_STAGE_THEME: Record<
  SubjectId,
  {
    orbA: string;
    orbB: string;
    ringGrad: [string, string, string];
    ctaGrad: string;
    accentText: string;
    glowBorder: string;
    quote: string;
  }
> = {
  biology: {
    orbA: 'radial-gradient(circle, rgba(16,185,129,0.34) 0%, rgba(34,211,238,0.12) 52%, transparent 76%)',
    orbB: 'radial-gradient(circle, rgba(52,211,153,0.26) 0%, rgba(6,182,212,0.10) 52%, transparent 76%)',
    ringGrad: ['#10B981', '#34D399', '#22D3EE'],
    ctaGrad: 'from-emerald-600 via-teal-600 to-cyan-500 shadow-emerald-600/30',
    accentText: 'text-emerald-700 dark:text-emerald-300',
    glowBorder: 'border-emerald-400/55 dark:border-emerald-400/40',
    quote: 'One focused session at a time locks in lasting Biology mastery.',
  },
  chemistry: {
    orbA: 'radial-gradient(circle, rgba(2,132,199,0.38) 0%, rgba(34,211,238,0.15) 52%, transparent 76%)',
    orbB: 'radial-gradient(circle, rgba(14,165,233,0.28) 0%, rgba(16,185,129,0.10) 52%, transparent 76%)',
    ringGrad: ['#0284C7', '#0EA5E9', '#22D3EE'],
    ctaGrad: 'from-sky-600 via-cyan-600 to-teal-500 shadow-sky-600/30',
    accentText: 'text-sky-700 dark:text-cyan-300',
    glowBorder: 'border-sky-400/55 dark:border-cyan-400/40',
    quote: 'Sharp sequential sessions turn tough equations into automatic marks.',
  },
  physics: {
    orbA: 'radial-gradient(circle, rgba(245,158,11,0.36) 0%, rgba(249,115,22,0.14) 52%, transparent 76%)',
    orbB: 'radial-gradient(circle, rgba(251,146,60,0.26) 0%, rgba(251,191,36,0.12) 52%, transparent 76%)',
    ringGrad: ['#EA580C', '#F59E0B', '#FBBF24'],
    ctaGrad: 'from-amber-500 via-orange-500 to-amber-600 shadow-amber-500/30',
    accentText: 'text-amber-700 dark:text-amber-300',
    glowBorder: 'border-amber-400/55 dark:border-amber-400/40',
    quote: 'Build momentum session by session—speed follows clarity.',
  },
  other: {
    orbA: 'radial-gradient(circle, rgba(139,92,246,0.36) 0%, rgba(168,85,247,0.14) 52%, transparent 76%)',
    orbB: 'radial-gradient(circle, rgba(167,139,250,0.26) 0%, rgba(56,189,248,0.12) 52%, transparent 76%)',
    ringGrad: ['#7C3AED', '#8B5CF6', '#C084FC'],
    ctaGrad: 'from-violet-600 via-purple-600 to-fuchsia-500 shadow-violet-600/30',
    accentText: 'text-violet-700 dark:text-violet-300',
    glowBorder: 'border-violet-400/55 dark:border-violet-400/40',
    quote: 'Every connected session sharpens momentum across your week.',
  },
};

function getSeriesTypeLabel(task: StudyTask): string {
  if (task.kind === 'homework') {
    return task.sourceClassTitle ? `Homework · ${task.sourceClassTitle}` : 'Homework Series';
  }
  if (task.kind === 'missed') return 'Catch-Up Cover Series';
  if (task.kind === 'paper-review') return 'Paper Review Series';
  if (task.kind === 'revision-loop') {
    if (task.cycleWeekISO) {
      const endISO = task.deadlineISO ?? addDaysISO(task.cycleWeekISO, 6);
      return `1-Wk Recall (${formatShortDateISO(task.cycleWeekISO)}–${formatShortDateISO(endISO)})`;
    }
    return '1-Wk Recall Cadence';
  }
  return 'Study Series';
}

export const UnitPlanOverlay = memo(function UnitPlanOverlay({
  task,
  stats,
  allSlots = [],
  missedItems,
  todayISO,
  unitCoveredMap,
  alreadySlotRewarded,
  rushActive = false,
  studio,
  dailyLogs = {},
  onClose,
  onUpdateTask,
  onDeleteTask,
  onAddSlot,
  onUpdateSlot,
  onUnscheduleSlot,
  onUnscheduleSlots,
  onLinkSlotToSeries,
  onSuggestSlot,
  onManualSlot,
  onSuggestAllOpenDays,
  onRescheduleAllSessions,
  onToggleLinkedSlotComplete,
  onOpenPartialModal,
  onDeleteLinkedSlot,
  onToggleUnitCovered,
  onOpenFocusRush,
  onPushUndo,
  onStartFocusSession,
  onSaveAsTemplate,
  onCreateWrapUpRescueSeries,
}: UnitPlanOverlayProps) {
  useCurrencySync();
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [sessionCheckDrafts, setSessionCheckDrafts] = useState<Record<string, string>>({});
  const [generalDraft, setGeneralDraft] = useState('');
  const [lowerTab, setLowerTab] = useState<'notes' | 'settings'>('notes');
  const [sessionsViewMode, setSessionsViewMode] = useState<'list' | 'calendar'>('list');
  const [flashSubId, setFlashSubId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmUnscheduleAll, setConfirmUnscheduleAll] = useState(false);
  const [linkPickerOpen, setLinkPickerOpen] = useState(false);
  const [linkSearch, setLinkSearch] = useState('');

  // v5.9.9 Studio States
  const [stickyMini, setStickyMini] = useState(false);
  const [dragDismissY, setDragDismissY] = useState(0);
  const dragStartYRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [taglineEditing, setTaglineEditing] = useState(false);
  const [taglineDraft, setTaglineDraft] = useState('');
  const [catchUpPreviewOpen, setCatchUpPreviewOpen] = useState(false);
  const [doneBacklogExpanded, setDoneBacklogExpanded] = useState(false);
  const [assignBacklogItem, setAssignBacklogItem] = useState<StudyChecklistItem | null>(null);
  const [inferCompleteSlot, setInferCompleteSlot] = useState<TimetableSlot | null>(null);
  const [prereqWarningPrompt, setPrereqWarningPrompt] = useState<{
    slot: TimetableSlot;
    blockers: TimetableSlot[];
    action: 'complete' | 'focus';
  } | null>(null);
  const [railTooltip, setRailTooltip] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [shareVictoryOpen, setShareVictoryOpen] = useState(false);
  const [wrapUpPromptOpen, setWrapUpPromptOpen] = useState(false);
  const [draggingSessionId, setDraggingSessionId] = useState<string | null>(null);
  const [dockScheduleMenuOpen, setDockScheduleMenuOpen] = useState(false);
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});
  const [openSubtaskInputs, setOpenSubtaskInputs] = useState<Record<string, boolean>>({});
  const [draggingChecklistItem, setDraggingChecklistItem] = useState<
    | { kind: 'task'; sourceSlotId: string; taskId: string; label: string }
    | { kind: 'subtask'; sourceSlotId: string; parentId: string; subId: string; label: string }
    | null
  >(null);
  const [dragPointerPos, setDragPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [dropTargetSlotId, setDropTargetSlotId] = useState<string | null>(null);
  const [moveChecklistTarget, setMoveChecklistTarget] = useState<
    | { kind: 'task'; sourceSlotId: string; taskId: string; label: string }
    | { kind: 'subtask'; sourceSlotId: string; parentId: string; subId: string; label: string }
    | null
  >(null);
  const [expandedDoneSlots, setExpandedDoneSlots] = useState<Record<string, boolean>>({});
  const [previewCheckDone, setPreviewCheckDone] = useState(true);

  // Optional Seasons states (v8.1.0)
  const [collapsedSeasonIds, setCollapsedSeasonIds] = useState<Record<string, boolean>>({});
  const [seasonInfoId, setSeasonInfoId] = useState<string | null>(null);
  const [seasonDeleteTarget, setSeasonDeleteTarget] = useState<SeriesSeason | null>(null);

  const isOpen = Boolean(task && stats);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const linkPickerOpenRef = useRef(linkPickerOpen);
  linkPickerOpenRef.current = linkPickerOpen;
  const timeoutsRef = useRef<number[]>([]);

  const scheduleTimeout = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timeoutsRef.current = timeoutsRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timeoutsRef.current.push(id);
    return id;
  };

  useEffect(() => {
    return () => {
      for (const id of timeoutsRef.current) {
        window.clearTimeout(id);
      }
      timeoutsRef.current = [];
    };
  }, []);

  useEffect(() => {
    setConfirmDelete(false);
    setSessionCheckDrafts({});
    setGeneralDraft('');
    setLowerTab('notes');
    setLinkPickerOpen(false);
    setLinkSearch('');
    setStickyMini(false);
    setDragDismissY(0);
    setEmojiPickerOpen(false);
    setTaglineEditing(false);
    setTaglineDraft(task?.tagline ?? '');
    setCatchUpPreviewOpen(false);
    setAssignBacklogItem(null);
    setInferCompleteSlot(null);
    setPrereqWarningPrompt(null);
    setSyncNotice(null);
    setDockScheduleMenuOpen(false);
    setSubtaskDrafts({});
    setOpenSubtaskInputs({});
    setDraggingChecklistItem(null);
    setDragPointerPos(null);
    setDropTargetSlotId(null);
    setMoveChecklistTarget(null);
  }, [task?.id]);

  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (linkPickerOpenRef.current) setLinkPickerOpen(false);
        else onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const computed = useMemo(() => {
    if (!task || !stats) return null;

    const subj = SUBJECT_META[task.subject] ?? SUBJECT_META.other;
    const stageTheme = SUBJECT_STAGE_THEME[task.subject] ?? SUBJECT_STAGE_THEME.other;
    const unit = findSyllabusUnit(task.unitId);
    const imp = IMPORTANCE_META[task.importance ?? 'medium'] ?? IMPORTANCE_META.medium;
    const deadlineLabel = formatDeadlineRelative(task.deadlineISO, todayISO);
    const unitCovered = unit ? Boolean(unitCoveredMap[unit.id]) : false;

    const entryBySlotId = new Map<string, LinkedSlotTimelineEntry>();
    for (const e of stats.timeline) {
      entryBySlotId.set(e.slot.id, e);
    }

    const rawConnected = allSlots
      .filter((s) => s.linkedTaskId === task.id)
      .sort((a, b) => {
        const oa = a.seriesOrder ?? a.seriesDayIndex ?? 999;
        const ob = b.seriesOrder ?? b.seriesDayIndex ?? 999;
        if (oa !== ob) return oa - ob;
        return (a.specificDateISO ?? '9999-12-31').localeCompare(
          b.specificDateISO ?? '9999-12-31',
        );
      });

    const sessionSource =
      rawConnected.length > 0 ? rawConnected : stats.timeline.map((t) => t.slot);

    const sessions = sessionSource.map((slot, idx) => {
      const orderNum = slot.seriesOrder ?? slot.seriesDayIndex ?? idx + 1;
      const entry = entryBySlotId.get(slot.id) ?? null;
      const items = slot.checklist ?? [];
      const prog = countChecklistProgress(items);
      const doneCount = prog.done;
      const totalCheckCount = prog.total;
      const isQueued = Boolean(slot.isUnscheduled);
      const isDone = isQueued ? Boolean(slot.isCompleted) : entry?.status === 'completed';
      const durationMins = Math.max(
        15,
        isQueued && slot.plannedDurationMins
          ? slot.plannedDurationMins
          : getEffectiveDurationMinutes(slot),
      );
      const sessionKind = resolveSlotSessionKind(slot);
      const blockers = getUnfinishedDependencyBlockers(slot, sessionSource, dailyLogs);
      return {
        slot,
        orderNum,
        entry,
        items,
        doneCount,
        totalCheckCount,
        isQueued,
        isDone,
        durationMins,
        sessionKind,
        blockers,
      };
    });

    const totalSessions = sessions.length;
    const completedSessionsCount = sessions.filter((s) => s.isDone).length;
    const unscheduledSessionOrders = sessions
      .filter((s) => s.isQueued && !s.isDone)
      .map((s) => s.orderNum);
    const unfinishedSessions = sessions.filter((s) => !s.isDone);
    const unfinishedSessionOrders = unfinishedSessions.map((s) => s.orderNum);
    const scheduledUnfinishedSlotIds = unfinishedSessions
      .filter((s) => !s.isQueued)
      .map((s) => s.slot.id);

    const taskChecklist = task.checklist ?? [];
    const sessionDoneSub = sessions.reduce((acc, s) => acc + s.doneCount, 0);
    const sessionTotalSub = sessions.reduce((acc, s) => acc + s.totalCheckCount, 0);
    const backlogProg = countChecklistProgress(taskChecklist);
    const backlogDone = backlogProg.done;
    const backlogTotal = backlogProg.total;
    const doneSub = sessionDoneSub + backlogDone;
    const totalSub = sessionTotalSub + backlogTotal;
    const remainingSub = Math.max(0, totalSub - doneSub);

    const totalWorkUnits = totalSessions + totalSub;
    const doneWorkUnits = completedSessionsCount + doneSub;
    const overallPct =
      task.status === 'completed'
        ? 100
        : totalWorkUnits > 0
          ? Math.round((doneWorkUnits / totalWorkUnits) * 100)
          : 0;

    const momentum = evaluateSeriesMomentum({
      task,
      sessions: sessionSource,
      dailyLogs,
      todayISO,
    });

    let remainingSlotsUsd = 0;
    for (const s of sessions) {
      if (!s.isDone) {
        const cash = computeSlotCashPreview(s.slot, missedItems);
        remainingSlotsUsd += rushActive ? cash * 2 : cash;
      }
    }

    const wrapBaseUsd =
      alreadySlotRewarded || completedSessionsCount > 0
        ? 3_000
        : Math.max(2_500, computeSelfStudyEarningsForSession(0, Math.max(30, task.defaultSessionMins)));
    const wrapUsd = task.status === 'active' ? (rushActive ? wrapBaseUsd * 2 : wrapBaseUsd) : 0;
    const checklistUsdLeft =
      remainingSub * ACADEMIC_PAYOUTS_USD.subtaskItem * (rushActive ? 2 : 1);
    const unitUsdLeft =
      unit && !unitCovered ? ACADEMIC_PAYOUTS_USD.syllabusUnit * (rushActive ? 2 : 1) : 0;
    const totalUsdAvailable = remainingSlotsUsd + wrapUsd + checklistUsdLeft + unitUsdLeft;

    const upNextSession = sessions.find((s) => !s.isDone) ?? sessions[0] ?? null;
    const firstQueuedSession = sessions.find((s) => s.isQueued && !s.isDone) ?? null;

    let momentumHook = stageTheme.quote;
    if (task.status === 'completed') {
      momentumHook = `Series completed cleanly · ${formatDuration(stats.loggedMinutes)} deep focus banked.`;
    } else if (totalSessions > 0 && completedSessionsCount === totalSessions) {
      momentumHook = `All ${totalSessions} sessions checked off — wrap up to claim ${formatUsdCompact(wrapUsd, true)}!`;
    } else if (upNextSession) {
      momentumHook = `Next: S${upNextSession.orderNum} · ${upNextSession.slot.title} (${formatSessionKindLabel(upNextSession.slot)})`;
    }

    const linkableStandalone = allSlots.filter(
      (s) => !s.linkedTaskId && !isSchoolSlot(s),
    );

    const catchUpChunks = buildCompressedCatchUpSessions({
      task,
      remainingSessions: sessions.filter((s) => !s.isDone).map((s) => s.slot),
      todayISO,
    });

    const isOverduePostMortem = Boolean(
      task.deadlineISO &&
        task.deadlineISO < todayISO &&
        task.status === 'active' &&
        !task.postMortemHandled,
    );

    return {
      subj,
      stageTheme,
      unit,
      imp,
      deadlineLabel,
      unitCovered,
      sessions,
      totalSessions,
      completedSessionsCount,
      unscheduledSessionOrders,
      unfinishedSessionOrders,
      scheduledUnfinishedSlotIds,
      doneSub,
      totalSub,
      overallPct,
      wrapUsd,
      totalUsdAvailable,
      upNextSession,
      firstQueuedSession,
      momentumHook,
      linkableStandalone,
      momentum,
      catchUpChunks,
      isOverduePostMortem,
    };
  }, [
    task,
    stats,
    allSlots,
    missedItems,
    todayISO,
    unitCoveredMap,
    alreadySlotRewarded,
    rushActive,
    dailyLogs,
  ]);

  useEffect(() => {
    if (computed?.upNextSession) {
      setSelectedSessionId(computed.upNextSession.slot.id);
    } else {
      setSelectedSessionId(null);
    }
    setCollapsedSeasonIds({});
    setSeasonInfoId(null);
    setSeasonDeleteTarget(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id]);

  if (!task || !stats || !computed || typeof document === 'undefined') return null;

  const selectedSession =
    selectedSessionId
      ? computed.sessions.find((s) => s.slot.id === selectedSessionId) ?? null
      : null;

  const seasons = getSortedSeasons(task);
  const hasSeasons = seasons.length > 0;
  const seasonLabelMap = buildSeasonSlotLabelMap(
    task,
    computed.sessions.map((s) => s.slot),
  );
  const seasonById = new Map<string, SeriesSeason>();
  seasons.forEach((sn) => seasonById.set(sn.id, sn));
  const seasonIndexMap = new Map<string, number>();
  seasons.forEach((sn, i) => seasonIndexMap.set(sn.id, i + 1));

  const targetScheduleSession =
    selectedSession && selectedSession.isQueued && !selectedSession.isDone
      ? selectedSession
      : computed.firstQueuedSession;

  const customColor = task.colorTheme || null;
  const customCtaStyle = customColor
    ? {
        backgroundImage: `linear-gradient(135deg, ${customColor}, ${hexToRgba(customColor, 0.82)})`,
        boxShadow: `0 8px 22px ${hexToRgba(customColor, 0.36)}, inset 0 1.5px 0 rgba(255,255,255,0.45)`,
      }
    : undefined;

  const activeRingStyle: SeriesRingStyle =
    task.ringStyle ?? studio?.defaultRingStyle ?? 'donut';
  const activeChecklistStyle: SeriesChecklistStyle =
    task.checklistStyle ?? studio?.defaultChecklistStyle ?? 'circle';
  const activeCheckedTreatment: CheckedItemTreatment =
    task.checkedTreatment ?? studio?.defaultCheckedTreatment ?? 'strike';
  const seriesAccentHex = task.colorTheme || computed.subj.accentHex;

  const handleSafeCompleteSession = (slot: TimetableSlot, blockers: TimetableSlot[]) => {
    if (blockers.length > 0 && !computed.sessions.find((s) => s.slot.id === slot.id)?.isDone) {
      haptics.tap();
      setPrereqWarningPrompt({ slot, blockers, action: 'complete' });
      return;
    }
    haptics.success();
    onToggleLinkedSlotComplete(slot);
  };

  const handleSafeFocusSession = (slot: TimetableSlot, blockers: TimetableSlot[]) => {
    if (!onStartFocusSession) return;
    if (blockers.length > 0) {
      haptics.tap();
      setPrereqWarningPrompt({ slot, blockers, action: 'focus' });
      return;
    }
    haptics.tap();
    onStartFocusSession(slot);
  };

  const handleAddSessionChecklistItem = (slot: TimetableSlot) => {
    if (!onUpdateSlot) return;
    const draft = (sessionCheckDrafts[slot.id] ?? '').trim();
    if (!draft) return;
    haptics.tick();
    const existing = slot.checklist ?? [];
    onUpdateSlot({
      ...slot,
      checklist: [
        ...existing,
        {
          id: `chk-${Date.now()}-${existing.length}`,
          text: draft,
          done: false,
        },
      ],
    });
    setSessionCheckDrafts((prev) => ({ ...prev, [slot.id]: '' }));
  };

  const handleToggleSessionChecklistItem = (
    slot: TimetableSlot,
    itemId: string,
    currentlyDone: boolean,
  ) => {
    if (!onUpdateSlot) return;
    haptics.tick();
    if (!currentlyDone) {
      setFlashSubId(itemId);
      scheduleTimeout(() => setFlashSubId(null), 700);
    }
    const nextChecklist = toggleParentChecklistItem(slot.checklist ?? [], itemId);
    onUpdateSlot({
      ...slot,
      checklist: nextChecklist,
    });
    const prog = countChecklistProgress(nextChecklist);
    const sessionObj = computed.sessions.find((s) => s.slot.id === slot.id);
    if (
      !currentlyDone &&
      prog.total > 0 &&
      prog.done === prog.total &&
      sessionObj &&
      !sessionObj.isDone
    ) {
      setInferCompleteSlot(slot);
    }
  };

  const handleToggleSubtask = (
    slot: TimetableSlot,
    parentId: string,
    subId: string,
    currentlyDone: boolean,
  ) => {
    if (!onUpdateSlot) return;
    haptics.tick();
    if (!currentlyDone) {
      setFlashSubId(subId);
      scheduleTimeout(() => setFlashSubId(null), 700);
    }
    const nextChecklist = toggleSubtaskItem(slot.checklist ?? [], parentId, subId);
    onUpdateSlot({
      ...slot,
      checklist: nextChecklist,
    });
    const prog = countChecklistProgress(nextChecklist);
    const sessionObj = computed.sessions.find((s) => s.slot.id === slot.id);
    if (
      !currentlyDone &&
      prog.total > 0 &&
      prog.done === prog.total &&
      sessionObj &&
      !sessionObj.isDone
    ) {
      setInferCompleteSlot(slot);
    }
  };

  const handleAddSubtasks = (slot: TimetableSlot, parentId: string) => {
    if (!onUpdateSlot) return;
    const key = `${slot.id}::${parentId}`;
    const raw = (subtaskDrafts[key] ?? '').trim();
    if (!raw) return;
    haptics.tick();
    const nextChecklist = addSubtasksToParent(slot.checklist ?? [], parentId, raw);
    onUpdateSlot({ ...slot, checklist: nextChecklist });
    setSubtaskDrafts((prev) => ({ ...prev, [key]: '' }));
  };

  const handleRemoveSubtask = (slot: TimetableSlot, parentId: string, subId: string) => {
    if (!onUpdateSlot) return;
    haptics.tap();
    onUpdateSlot({
      ...slot,
      checklist: removeSubtaskFromParent(slot.checklist ?? [], parentId, subId),
    });
  };

  const handleExecuteMoveToSession = (
    dragItem: NonNullable<typeof draggingChecklistItem>,
    targetSlotId: string,
  ) => {
    if (!onUpdateSlot || dragItem.sourceSlotId === targetSlotId) return;
    const sourceSession = computed.sessions.find((s) => s.slot.id === dragItem.sourceSlotId);
    const targetSession = computed.sessions.find((s) => s.slot.id === targetSlotId);
    if (!sourceSession || !targetSession) return;

    onPushUndo?.(`Move "${dragItem.label}" to S${targetSession.orderNum}`);

    if (dragItem.kind === 'task') {
      const { nextSource, nextTarget, moved } = moveChecklistTaskBetweenLists(
        sourceSession.slot.checklist ?? [],
        targetSession.slot.checklist ?? [],
        dragItem.taskId,
      );
      if (!moved) return;
      onUpdateSlot({ ...sourceSession.slot, checklist: nextSource });
      onUpdateSlot({ ...targetSession.slot, checklist: nextTarget });
    } else {
      const { nextSource, nextTarget, movedSub } = moveSubtaskBetweenLists(
        sourceSession.slot.checklist ?? [],
        targetSession.slot.checklist ?? [],
        dragItem.parentId,
        dragItem.subId,
      );
      if (!movedSub) return;
      onUpdateSlot({ ...sourceSession.slot, checklist: nextSource });
      onUpdateSlot({ ...targetSession.slot, checklist: nextTarget });
    }

    haptics.success();
    setSelectedSessionId(targetSlotId);
    setSyncNotice(`Moved "${dragItem.label}" → S${targetSession.orderNum} (${targetSession.slot.title})`);
    scheduleTimeout(() => setSyncNotice(null), 3200);
  };

  const resolveDropSessionIdAtPoint = (clientX: number, clientY: number): string | null => {
    if (typeof document !== 'undefined') {
      const hits = document.elementsFromPoint(clientX, clientY);
      for (const el of hits) {
        const dropEl = (el as HTMLElement).closest?.('[data-drop-session-id]') as HTMLElement | null;
        if (dropEl?.dataset?.dropSessionId) {
          return dropEl.dataset.dropSessionId;
        }
      }
    }
    for (const s of computed.sessions) {
      const el = cardRefs.current[s.slot.id];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom) {
        return s.slot.id;
      }
    }
    return null;
  };

  const handleResetSessionChecks = (slot: TimetableSlot) => {
    if (!onUpdateSlot) return;
    const list = slot.checklist ?? [];
    if (list.length === 0) return;
    haptics.tap();
    onUpdateSlot({
      ...slot,
      checklist: resetAllChecklistItems(list),
    });
  };

  const handleChangeSessionKind = (slot: TimetableSlot, nextKind: SessionKind) => {
    if (!onUpdateSlot) return;
    haptics.tick();
    const nextCategory: SlotCategory = (SESSION_KIND_META[nextKind] ?? SESSION_KIND_META.study).category;
    onUpdateSlot({
      ...slot,
      category: nextCategory,
      sessionKind: nextKind,
      playbackSpeed: nextKind === 'recording' ? (slot.playbackSpeed ?? 1.25) : undefined,
    });
  };

  const handleChangeSessionDuration = (slot: TimetableSlot, mins: number) => {
    if (!onUpdateSlot) return;
    const cleanMins = Math.max(15, mins);
    haptics.tick();
    if (slot.isUnscheduled) {
      onUpdateSlot({ ...slot, plannedDurationMins: cleanMins });
    } else {
      const startM = toMinutes(slot.startTime);
      const endTotal = startM + cleanMins;
      const wrappedEnd = endTotal % 1440;
      onUpdateSlot({
        ...slot,
        endTime: minutesToHHMM(wrappedEnd === 0 ? 0 : wrappedEnd),
        plannedDurationMins: cleanMins,
        allowOvernight: endTotal > 1440 ? true : slot.allowOvernight,
      });
    }
  };

  const handleAddMixedSession = (
    presetKind: SessionKind,
    customDur?: number,
    titleOverride?: string,
    targetSeasonId?: string,
  ) => {
    if (!onAddSlot) return;
    haptics.tick();
    const nextIdx = computed.totalSessions + 1;
    const dur = Math.max(15, customDur ?? task.defaultSessionMins ?? 60);
    const kindMeta = SESSION_KIND_META[presetKind];
    const startMins = toMinutes('18:00');
    const endTotal = startMins + dur;
    const newId = `session-${task.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const prevSlot = computed.sessions[computed.sessions.length - 1]?.slot;
    const resolvedSeasonId = targetSeasonId || (hasSeasons ? seasons[seasons.length - 1].id : undefined);
    const targetSeason = resolvedSeasonId ? seasonById.get(resolvedSeasonId) : undefined;
    const seasonExistingCount = resolvedSeasonId
      ? computed.sessions.filter((s) => s.slot.seasonId === resolvedSeasonId).length
      : 0;
    const seasonNextNum = seasonExistingCount + 1;
    const seasonNumLabel = resolvedSeasonId ? seasonIndexMap.get(resolvedSeasonId) : undefined;
    const newSession: TimetableSlot = {
      id: newId,
      day: 'Mon',
      startTime: '18:00',
      endTime: minutesToHHMM(endTotal % 1440),
      category: kindMeta.category,
      sessionKind: presetKind,
      playbackSpeed: presetKind === 'recording' ? 1.25 : undefined,
      subject: task.subject,
      unitId: targetSeason?.unitId || task.unitId,
      taskKind: task.kind === 'homework' ? 'homework' : task.kind === 'missed' ? 'missed' : 'unit-covering',
      title:
        titleOverride ||
        (resolvedSeasonId && seasonNumLabel
          ? `${kindMeta.short} · Session ${seasonNextNum}`
          : `${kindMeta.short} · Session ${nextIdx}`),
      subtitle:
        resolvedSeasonId && targetSeason
          ? `${targetSeason.title} · Session ${seasonNextNum}`
          : `${task.title} · S${nextIdx}`,
      autoBlock: task.autoBlockDefault,
      mode: 'online',
      travelBeforeMins: 0,
      travelAfterMins: 0,
      linkedTaskId: task.id,
      seasonId: resolvedSeasonId,
      seriesDayIndex: nextIdx,
      seriesOrder: nextIdx,
      isUnscheduled: true,
      plannedDurationMins: dur,
      importance: task.importance,
      deadlineISO: task.deadlineISO,
      dependsOn: prevSlot ? [prevSlot.id] : undefined,
      allowOvernight: endTotal > 1440,
    };
    onAddSlot(newSession);
    onUpdateTask({ ...task, plannedDays: nextIdx });
    if (resolvedSeasonId && collapsedSeasonIds[resolvedSeasonId]) {
      setCollapsedSeasonIds((prev) => ({ ...prev, [resolvedSeasonId]: false }));
    }
    setSelectedSessionId(newId);
    return newId;
  };

  // Optional Seasons Management (v8.1.0)
  const handleAddSeason = () => {
    haptics.success();
    const nextOrder = seasons.length > 0 ? Math.max(...seasons.map((s) => s.order)) + 1 : 1;
    const newSeason: SeriesSeason = {
      id: `season-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: `Season ${nextOrder}`,
      unitId: task.unitId || undefined,
      order: nextOrder,
    };
    const nextSeasons = [...seasons, newSeason];
    onUpdateTask({ ...task, seasons: nextSeasons });
    // First time enabling seasons on an existing flat series: tuck existing sessions into Season 1
    if (seasons.length === 0 && onUpdateSlot) {
      computed.sessions.forEach((s) => {
        if (!s.slot.seasonId) {
          onUpdateSlot({ ...s.slot, seasonId: newSeason.id });
        }
      });
    }
    setSyncNotice(`Added ${newSeason.title}`);
    scheduleTimeout(() => setSyncNotice(null), 2600);
  };

  const handleUpdateSeason = (updated: SeriesSeason) => {
    const nextSeasons = seasons.map((sn) => (sn.id === updated.id ? updated : sn));
    onUpdateTask({ ...task, seasons: nextSeasons });
  };

  const handleDeleteSeasonKeepSessions = (season: SeriesSeason) => {
    onPushUndo?.(`Remove ${season.title} (keep sessions)`);
    haptics.tap();
    if (onUpdateSlot) {
      computed.sessions.forEach((s) => {
        if (s.slot.seasonId === season.id) {
          onUpdateSlot({ ...s.slot, seasonId: undefined });
        }
      });
    }
    const remaining = seasons
      .filter((sn) => sn.id !== season.id)
      .map((sn, i) => ({ ...sn, order: i + 1 }));
    onUpdateTask({
      ...task,
      seasons: remaining.length > 0 ? remaining : undefined,
    });
    setSeasonDeleteTarget(null);
    if (seasonInfoId === season.id) setSeasonInfoId(null);
  };

  const handleDeleteSeasonWithSessions = (season: SeriesSeason) => {
    onPushUndo?.(`Delete ${season.title} & its sessions`);
    haptics.tap();
    const doomed = computed.sessions.filter((s) => s.slot.seasonId === season.id);
    doomed.forEach((s) => onDeleteLinkedSlot(s.slot.id));
    const remaining = seasons
      .filter((sn) => sn.id !== season.id)
      .map((sn, i) => ({ ...sn, order: i + 1 }));
    const nextCount = Math.max(1, computed.totalSessions - doomed.length);
    onUpdateTask({
      ...task,
      seasons: remaining.length > 0 ? remaining : undefined,
      plannedDays: nextCount,
    });
    setSeasonDeleteTarget(null);
    if (seasonInfoId === season.id) setSeasonInfoId(null);
  };

  const handleMoveSessionToSeason = (slot: TimetableSlot, nextSeasonId: string | undefined) => {
    if (!onUpdateSlot) return;
    haptics.tick();
    const targetSeason = nextSeasonId ? seasonById.get(nextSeasonId) : undefined;
    onUpdateSlot({
      ...slot,
      seasonId: nextSeasonId,
      unitId: targetSeason?.unitId || slot.unitId,
    });
  };

  // Mixed-Mode Chemistry Solution: 1-tap Recording → Revision → Questions chained pipeline
  const handleAddCoverPipeline = () => {
    if (!onAddSlot) return;
    onPushUndo?.('Add Cover Pipeline (Rec → Rev → Qs)');
    haptics.success();
    const baseIdx = computed.totalSessions;
    const baseTs = Date.now();
    const prevId = computed.sessions[computed.sessions.length - 1]?.slot.id;
    const idRec = `session-${task.id}-${baseTs}-rec`;
    const idRev = `session-${task.id}-${baseTs}-rev`;
    const idQs = `session-${task.id}-${baseTs}-qs`;

    const mkSlot = (
      id: string,
      ord: number,
      kind: SessionKind,
      dur: number,
      title: string,
      dep?: string,
    ): TimetableSlot => ({
      id,
      day: 'Mon',
      startTime: '18:00',
      endTime: minutesToHHMM((18 * 60 + dur) % 1440),
      category: SESSION_KIND_META[kind].category,
      sessionKind: kind,
      playbackSpeed: kind === 'recording' ? 1.25 : undefined,
      subject: task.subject,
      unitId: task.unitId,
      taskKind: task.kind === 'missed' ? 'missed' : 'unit-covering',
      title,
      subtitle: `${task.title} · S${ord}`,
      autoBlock: task.autoBlockDefault,
      mode: 'online',
      travelBeforeMins: 0,
      travelAfterMins: 0,
      linkedTaskId: task.id,
      seriesDayIndex: ord,
      seriesOrder: ord,
      isUnscheduled: true,
      plannedDurationMins: dur,
      importance: task.importance,
      deadlineISO: task.deadlineISO,
      dependsOn: dep ? [dep] : undefined,
    });

    onAddSlot(mkSlot(idRec, baseIdx + 1, 'recording', Math.max(60, task.defaultSessionMins || 90), `${task.title} · Recording`, prevId));
    onAddSlot(mkSlot(idRev, baseIdx + 2, 'revision', 45, `${task.title} · Revision Summary`, idRec));
    onAddSlot(mkSlot(idQs, baseIdx + 3, 'questions', 60, `${task.title} · Practice Questions`, idRev));
    onUpdateTask({ ...task, plannedDays: baseIdx + 3 });
    setSelectedSessionId(idRec);
  };

  // #6 Smart Session Fusion (merge session idx with idx + 1)
  const handleFuseWithNext = (idx: number) => {
    if (!onUpdateSlot || idx >= computed.sessions.length - 1) return;
    onPushUndo?.(`Fuse S${idx + 1} & S${idx + 2}`);
    haptics.success();
    const cur = computed.sessions[idx];
    const nxt = computed.sessions[idx + 1];
    const combinedDur = cur.durationMins + nxt.durationMins;
    const combinedChecklist = [...(cur.slot.checklist ?? []), ...(nxt.slot.checklist ?? [])];
    const curStart = toMinutes(cur.slot.startTime);
    const combinedEnd = curStart + combinedDur;

    onUpdateSlot({
      ...cur.slot,
      title: `${cur.slot.title} + ${nxt.slot.title}`,
      plannedDurationMins: combinedDur,
      endTime: cur.slot.isUnscheduled ? cur.slot.endTime : minutesToHHMM(combinedEnd % 1440),
      allowOvernight: combinedEnd > 1440,
      checklist: combinedChecklist.length > 0 ? combinedChecklist : undefined,
      notes: [cur.slot.notes, nxt.slot.notes].filter(Boolean).join(' · ') || undefined,
    });
    onDeleteLinkedSlot(nxt.slot.id);
    // Renumber remaining after idx + 1
    for (let i = idx + 2; i < computed.sessions.length; i++) {
      const s = computed.sessions[i].slot;
      onUpdateSlot({ ...s, seriesOrder: i, seriesDayIndex: i });
    }
    onUpdateTask({ ...task, plannedDays: Math.max(1, computed.totalSessions - 1) });
  };

  // #6 Smart Session Split (creates half follow-on session)
  const handleSplitSession = (idx: number) => {
    if (!onAddSlot || !onUpdateSlot) return;
    const cur = computed.sessions[idx];
    if (cur.durationMins < 30) return;
    onPushUndo?.(`Split S${idx + 1} into two halves`);
    haptics.success();
    const firstHalf = Math.max(15, Math.floor(cur.durationMins / 2 / 15) * 15);
    const secondHalf = Math.max(15, cur.durationMins - firstHalf);

    onUpdateSlot({
      ...cur.slot,
      plannedDurationMins: firstHalf,
      endTime: cur.slot.isUnscheduled
        ? cur.slot.endTime
        : minutesToHHMM((toMinutes(cur.slot.startTime) + firstHalf) % 1440),
    });

    // Bump subsequent order indices
    for (let i = idx + 1; i < computed.sessions.length; i++) {
      const s = computed.sessions[i].slot;
      onUpdateSlot({ ...s, seriesOrder: i + 2, seriesDayIndex: i + 2 });
    }

    const followId = `session-${task.id}-split-${Date.now()}`;
    onAddSlot({
      ...cur.slot,
      id: followId,
      title: `${cur.slot.title} (+Half)`,
      isUnscheduled: true,
      isCompleted: false,
      plannedDurationMins: secondHalf,
      seriesOrder: idx + 2,
      seriesDayIndex: idx + 2,
      dependsOn: [cur.slot.id],
      checklist: undefined,
    });
    onUpdateTask({ ...task, plannedDays: computed.totalSessions + 1 });
  };

  const handleApplyCatchUpCompression = () => {
    if (!onUpdateSlot || computed.catchUpChunks.length === 0) return;
    onPushUndo?.('Apply Catch-Up Mode Compression');
    haptics.success();
    // Apply compressed durations and merge leftovers cleanly
    const chunkIds = new Set(computed.catchUpChunks.map((c) => c.id));
    const remaining = computed.sessions.filter((s) => !s.isDone);
    const mergedChecks: Record<string, StudyChecklistItem[]> = {};
    let currentChunkId = computed.catchUpChunks[0].id;
    for (const r of remaining) {
      if (chunkIds.has(r.slot.id)) {
        currentChunkId = r.slot.id;
        mergedChecks[currentChunkId] = [...(r.slot.checklist ?? [])];
      } else {
        mergedChecks[currentChunkId] = [
          ...(mergedChecks[currentChunkId] ?? []),
          ...(r.slot.checklist ?? []),
        ];
        onDeleteLinkedSlot(r.slot.id);
      }
    }
    computed.catchUpChunks.forEach((chunk) => {
      const orig = remaining.find((s) => s.slot.id === chunk.id)?.slot;
      if (!orig) return;
      onUpdateSlot({
        ...orig,
        title: chunk.title,
        plannedDurationMins: chunk.compressedMins,
        checklist: mergedChecks[chunk.id]?.length ? mergedChecks[chunk.id] : orig.checklist,
      });
    });
    setCatchUpPreviewOpen(false);
    setSyncNotice('Catch-Up Mode compressed remaining sessions to hit your deadline.');
    scheduleTimeout(() => setSyncNotice(null), 4000);
  };

  const handleMoveSessionOrder = (currentIndex: number, delta: -1 | 1) => {
    if (!onUpdateSlot) return;
    const swapIndex = currentIndex + delta;
    if (swapIndex < 0 || swapIndex >= computed.sessions.length) return;
    const a = computed.sessions[currentIndex]?.slot;
    const b = computed.sessions[swapIndex]?.slot;
    if (!a || !b) return;
    haptics.tick();
    const orderA = currentIndex + 1;
    const orderB = swapIndex + 1;
    onUpdateSlot({ ...a, seriesOrder: orderB, seriesDayIndex: orderB });
    onUpdateSlot({ ...b, seriesOrder: orderA, seriesDayIndex: orderA });
  };

  const handleSessionPointerMoveReorder = (clientY: number) => {
    if (!draggingSessionId || !onUpdateSlot) return;
    const currentIdx = computed.sessions.findIndex((s) => s.slot.id === draggingSessionId);
    if (currentIdx < 0) return;
    for (let i = 0; i < computed.sessions.length; i++) {
      if (i === currentIdx) continue;
      const candId = computed.sessions[i].slot.id;
      const el = cardRefs.current[candId];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if ((i < currentIdx && clientY < midY) || (i > currentIdx && clientY > midY)) {
        handleMoveSessionOrder(currentIdx, i < currentIdx ? -1 : 1);
        break;
      }
    }
  };

  const handleRemoveSessionFromSeries = (slot: TimetableSlot) => {
    onPushUndo?.(`Remove ${slot.title}`);
    haptics.tap();
    onDeleteLinkedSlot(slot.id);
    const nextCount = Math.max(0, computed.totalSessions - 1);
    onUpdateTask({ ...task, plannedDays: Math.max(1, nextCount) });
  };

  // #8 Metadata Sync Layer
  const handleSyncMetadataField = (
    updatedTask: StudyTask,
    label: string,
    syncChanges: Partial<TimetableSlot>,
  ) => {
    onPushUndo?.(`Sync ${label} across sessions`);
    onUpdateTask(updatedTask);
    if (onUpdateSlot) {
      let count = 0;
      computed.sessions.forEach((s) => {
        if (!s.isDone && !s.slot.metadataLocked) {
          onUpdateSlot({ ...s.slot, ...syncChanges });
          count += 1;
        }
      });
      if (count > 0) {
        setSyncNotice(`Synced ${label} to ${count} open session${count === 1 ? '' : 's'} (use Undo to revert).`);
        scheduleTimeout(() => setSyncNotice(null), 4000);
      }
    }
  };

  const handleAddGeneralTask = () => {
    const clean = generalDraft.trim();
    if (!clean) return;
    haptics.tick();
    onUpdateTask({
      ...task,
      checklist: [
        ...(task.checklist ?? []),
        {
          id: `chk-${Date.now()}`,
          text: clean,
          done: false,
        },
      ],
    });
    setGeneralDraft('');
  };

  const handlePullFromUnit = () => {
    const unitName = computed.unit ? `${computed.unit.code}: ${computed.unit.title}` : task.title;
    haptics.success();
    const base = Date.now();
    const prompts: StudyChecklistItem[] = [
      { id: `chk-${base}-1`, text: `Key definitions & mechanisms (${unitName})`, done: false },
      { id: `chk-${base}-2`, text: `Common exam pitfalls & derivations`, done: false },
      { id: `chk-${base}-3`, text: `Solve past structured questions for ${computed.unit?.code || 'topic'}`, done: false },
    ];
    onUpdateTask({
      ...task,
      checklist: [...(task.checklist ?? []), ...prompts],
    });
  };

  const handleDistributeBacklog = (mode: 'count' | 'minutes') => {
    if (!onUpdateSlot) return;
    const backlog = task.checklist ?? [];
    const targets = computed.sessions.filter((s) => !s.isDone).map((s) => s.slot);
    if (targets.length === 0 || backlog.every((c) => c.done)) return;
    onPushUndo?.(`Distribute backlog by ${mode}`);
    haptics.success();
    const { assignments, remainingBacklog } = distributeBacklogEvenly({
      backlog,
      targetSessions: targets,
      mode,
    });
    targets.forEach((slot) => {
      const added = assignments[slot.id] ?? [];
      if (added.length > 0) {
        onUpdateSlot({
          ...slot,
          checklist: [...(slot.checklist ?? []), ...added],
        });
      }
    });
    onUpdateTask({ ...task, checklist: remainingBacklog });
  };

  const handleToggleGeneralItem = (itemId: string, currentlyDone: boolean) => {
    haptics.tick();
    if (!currentlyDone) {
      setFlashSubId(itemId);
      scheduleTimeout(() => setFlashSubId(null), 700);
    }
    onUpdateTask({
      ...task,
      checklist: (task.checklist ?? []).map((c) => (c.id === itemId ? { ...c, done: !c.done } : c)),
    });
  };

  const handleAttemptCompleteSeries = () => {
    if (task.status === 'active') {
      const openList = (task.checklist ?? []).filter((c) => !c.done);
      if (openList.length > 0 && onCreateWrapUpRescueSeries && !wrapUpPromptOpen) {
        haptics.tap();
        setWrapUpPromptOpen(true);
        return;
      }
    }
    haptics.success();
    onUpdateTask({
      ...task,
      status: task.status === 'active' ? 'completed' : 'active',
    });
    if (task.status === 'active') {
      setShareVictoryOpen(true);
    }
  };

  const filteredLinkable = computed.linkableStandalone.filter((s) => {
    const q = linkSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (s.title ?? '').toLowerCase().includes(q) ||
      (SUBJECT_META[s.subject] ?? SUBJECT_META.other).name.toLowerCase().includes(q) ||
      formatSessionKindLabel(s).toLowerCase().includes(q)
    );
  });

  const openBacklog = (task.checklist ?? []).filter((c) => !c.done);
  const doneBacklog = (task.checklist ?? []).filter((c) => c.done);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${task.title} series view`}
      onPointerMove={(e) => {
        if (draggingSessionId) handleSessionPointerMoveReorder(e.clientY);
        if (draggingChecklistItem) {
          setDragPointerPos({ x: e.clientX, y: e.clientY });
          const hoveredId = resolveDropSessionIdAtPoint(e.clientX, e.clientY);
          setDropTargetSlotId(
            hoveredId && hoveredId !== draggingChecklistItem.sourceSlotId ? hoveredId : null,
          );
          const scroller = scrollContainerRef.current;
          if (scroller) {
            const rect = scroller.getBoundingClientRect();
            if (e.clientY < rect.top + 80) scroller.scrollTop -= 14;
            else if (e.clientY > rect.bottom - 90) scroller.scrollTop += 14;
          }
        }
      }}
      onPointerUp={() => {
        if (draggingSessionId) setDraggingSessionId(null);
        if (draggingChecklistItem) {
          if (dropTargetSlotId && dropTargetSlotId !== draggingChecklistItem.sourceSlotId) {
            handleExecuteMoveToSession(draggingChecklistItem, dropTargetSlotId);
          }
          setDraggingChecklistItem(null);
          setDragPointerPos(null);
          setDropTargetSlotId(null);
        }
      }}
      onPointerCancel={() => {
        if (draggingSessionId) setDraggingSessionId(null);
        if (draggingChecklistItem) {
          setDraggingChecklistItem(null);
          setDragPointerPos(null);
          setDropTargetSlotId(null);
        }
      }}
      style={{
        transform: dragDismissY > 0 ? `translateY(${dragDismissY}px)` : undefined,
        transition: dragDismissY === 0 ? 'transform 220ms cubic-bezier(0.22,1,0.36,1)' : 'none',
      }}
      className="animate-overlay-in fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#E4F1FF] text-[#07142B] dark:bg-[#020612] dark:text-white"
    >
      {/* Ambient Subject Prism Atmosphere (#19) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="animate-orb-a absolute -left-24 -top-24 h-96 w-96 rounded-full opacity-90 transition-all duration-500"
          style={{
            background: customColor
              ? `radial-gradient(circle, ${hexToRgba(customColor, 0.42)} 0%, ${hexToRgba(customColor, 0.16)} 52%, transparent 76%)`
              : computed.stageTheme.orbA,
          }}
        />
        <div
          className="animate-orb-b absolute -bottom-24 -right-24 h-[26rem] w-[26rem] rounded-full opacity-90 transition-all duration-500"
          style={{
            background: customColor
              ? `radial-gradient(circle, ${hexToRgba(customColor, 0.34)} 0%, ${hexToRgba(customColor, 0.12)} 52%, transparent 76%)`
              : computed.stageTheme.orbB,
          }}
        />
        <div className="arctic-grid-bg absolute inset-0 opacity-50" />
      </div>

      {/* Slim Drag-Down Handle + Sticky Top Bar (#19) */}
      <header
        onPointerDown={(e) => {
          if ((e.target as HTMLElement | null)?.closest('button, a, input, select, textarea')) return;
          dragStartYRef.current = e.clientY;
        }}
        onPointerMove={(e) => {
          if (dragStartYRef.current !== null) {
            const dy = e.clientY - dragStartYRef.current;
            if (dy > 8) setDragDismissY(Math.min(180, dy));
          }
        }}
        onPointerUp={() => {
          if (dragDismissY > 92) {
            haptics.tap();
            onClose();
          } else {
            setDragDismissY(0);
          }
          dragStartYRef.current = null;
        }}
        onPointerCancel={() => {
          dragStartYRef.current = null;
          setDragDismissY(0);
        }}
        className="ios-glass-topbar relative z-20 shrink-0 px-4 py-2 sm:px-6"
      >
        <div className="mx-auto mb-1 h-1 w-9 rounded-full bg-[#0B234A]/20 dark:bg-white/20 sm:hidden" />
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onClose();
            }}
            className="ios-glass-control tactile-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>

          {stickyMini ? (
            <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
              <SeriesRing
                size={28}
                ringStyle="donut"
                mini
                sessionPct={computed.overallPct}
                completedSessions={computed.completedSessionsCount}
                totalSessions={computed.totalSessions}
                accentHex={seriesAccentHex}
              />
              <span className="truncate text-xs font-bold">{task.title}</span>
              <span
                className={`tabular-nums text-[11px] font-bold ${customColor ? '' : 'text-blue-700 dark:text-cyan-300'}`}
                style={customColor ? { color: customColor } : undefined}
              >
                {computed.overallPct}%
              </span>
            </div>
          ) : (
            <div className="flex min-w-0 flex-1 items-center justify-center gap-2 text-xs font-bold">
              <SubjectCrystalIcon subject={task.subject} className="h-4 w-4 shrink-0" />
              <span className={`truncate ${computed.subj.text}`}>
                {computed.subj.name} · {getSeriesTypeLabel(task)}
              </span>
              {rushActive && (
                <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-extrabold text-amber-600 dark:text-amber-300">
                  <Zap className="h-3 w-3 fill-current" />
                  2×
                </span>
              )}
            </div>
          )}

          {task.status === 'completed' ? (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                setShareVictoryOpen(true);
              }}
              className="tactile-press inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-full bg-amber-500/20 px-3 text-xs font-bold text-amber-700 dark:text-amber-300 whitespace-nowrap"
            >
              <Award className="h-3.5 w-3.5" />
              <span>Share Card</span>
            </button>
          ) : targetScheduleSession ? (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onSuggestSlot(task, targetScheduleSession.orderNum, targetScheduleSession.slot);
              }}
              className={`tactile-press inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r px-3.5 text-xs font-bold text-white shadow-md whitespace-nowrap ${customColor ? '' : computed.stageTheme.ctaGrad}`}
              style={customCtaStyle}
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>Schedule S{targetScheduleSession.orderNum}</span>
            </button>
          ) : (
            <div className="w-16 shrink-0" />
          )}
        </div>
      </header>

      <div
        ref={scrollContainerRef}
        onScroll={(e) => {
          const st = e.currentTarget.scrollTop;
          if (st > 165 && !stickyMini) setStickyMini(true);
          else if (st <= 145 && stickyMini) setStickyMini(false);
        }}
        className="sheet-scroll relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="mx-auto max-w-4xl space-y-4 px-4 pb-36 pt-4 sm:px-6">
          {syncNotice && (
            <div className="rounded-[20px] border border-cyan-500/35 bg-cyan-500/12 px-4 py-2 text-xs font-semibold text-blue-800 dark:text-cyan-200">
              {syncNotice}
            </div>
          )}

          {/* Post-Mortem Overdue Deadline Prompt (#2) */}
          {computed.isOverduePostMortem && (
            <div className="rounded-[24px] border border-rose-500/45 bg-rose-500/12 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-rose-700 dark:text-rose-200">
                    Deadline passed ({formatShortDateISO(task.deadlineISO!)}) · {computed.sessions.filter((s) => !s.isDone).length} sessions remaining
                  </p>
                  <p className="text-[11px] text-[#0B234A]/75 dark:text-sky-200/80">
                    Choose how to recover cleanly—no silent misses.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      const nextDead = addDaysISO(todayISO, 3);
                      handleSyncMetadataField(
                        { ...task, deadlineISO: nextDead, postMortemHandled: true },
                        'Rescheduled +3d Deadline',
                        { deadlineISO: nextDead },
                      );
                    }}
                    className="rounded-full bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white"
                  >
                    +3 Days
                  </button>
                  {onCreateWrapUpRescueSeries && (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        const leftover = openBacklog;
                        onUpdateTask({ ...task, status: 'completed', postMortemHandled: true });
                        onCreateWrapUpRescueSeries(task, leftover);
                      }}
                      className="ios-glass-control rounded-full px-3 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-200"
                    >
                      Split Rescue
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onUpdateTask({ ...task, status: 'completed', postMortemHandled: true });
                    }}
                    className="ios-glass-control rounded-full px-3 py-1.5 text-[11px] font-semibold"
                  >
                    Archive Done
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 1. HERO SERIES CARD (#1, #16, #17, #22) */}
          <section
            className={`ios-glass-hero ios-glass-prism-rim relative overflow-hidden rounded-[32px] border p-5 transition-all duration-300 sm:p-6 ${customColor ? '' : computed.stageTheme.glowBorder}`}
            style={
              customColor
                ? {
                    borderColor: hexToRgba(customColor, 0.52),
                    boxShadow: `0 18px 44px -18px ${hexToRgba(customColor, 0.45)}, inset 0 1px 0 rgba(255,255,255,0.55)`,
                    backgroundImage: `radial-gradient(circle at 12% 10%, ${hexToRgba(customColor, 0.22)} 0%, transparent 56%)`,
                  }
                : undefined
            }
          >
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
              <div className="flex shrink-0 flex-col items-center gap-2">
                <SeriesRing
                  size={126}
                  ringStyle={activeRingStyle}
                  sessionPct={computed.momentum.sessionPct}
                  checklistPct={computed.momentum.checklistPct}
                  completedSessions={computed.completedSessionsCount}
                  totalSessions={computed.totalSessions}
                  centerTitle={`${computed.overallPct}%`}
                  centerSub={`S${Math.min(computed.totalSessions, computed.completedSessionsCount + (computed.completedSessionsCount < computed.totalSessions ? 1 : 0))} of ${computed.totalSessions}`}
                  statusLine={computed.momentum.paceLabel}
                  accentHex={seriesAccentHex}
                  secondaryHex={customColor ? hexToRgba(customColor, 0.55) : computed.stageTheme.ringGrad[2]}
                  showIdleShimmer={task.status === 'active'}
                />

                {/* Ring Variant Micro-Switcher (#30) */}
                <div className="flex items-center gap-1 rounded-full bg-white/35 p-0.5 dark:bg-sky-950/45">
                  {(['donut', 'segmented', 'bar', 'ticks'] as SeriesRingStyle[]).map((styleOpt) => {
                    const isActive = activeRingStyle === styleOpt;
                    return (
                      <button
                        key={styleOpt}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          onUpdateTask({ ...task, ringStyle: styleOpt });
                        }}
                        className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold capitalize transition-colors ${
                          isActive
                            ? customColor
                              ? 'text-white shadow-sm'
                              : 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                            : 'text-[#0B234A]/65 dark:text-sky-200/70'
                        }`}
                        style={isActive && customColor ? { backgroundColor: customColor } : undefined}
                      >
                        {styleOpt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Hero Title, Icon, Tagline, Rarity & Momentum Engine (#1, #13, #22) */}
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs font-semibold sm:justify-start">
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${computed.momentum.rarityColorClass}`}>
                    {computed.momentum.rarity}
                  </span>
                  {computed.momentum.streakCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      <CrystalFlameIcon className="h-3 w-3 shrink-0" />
                      <span>{computed.momentum.streakCount} streak</span>
                    </span>
                  )}
                  {computed.momentum.tMinusLabel && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        computed.momentum.tMinusTone === 'red'
                          ? 'bg-rose-500/20 text-rose-700 dark:text-rose-200'
                          : computed.momentum.tMinusTone === 'amber'
                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-200'
                            : 'bg-blue-500/15 text-blue-700 dark:text-cyan-200'
                      }`}
                    >
                      {computed.momentum.tMinusLabel}
                    </span>
                  )}
                  {computed.totalUsdAvailable > 0 && (
                    <span className="tabular-nums inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      <Sparkles className="h-3 w-3" />{formatUsdCompact(computed.totalUsdAvailable, true)}
                    </span>
                  )}
                </div>

                <div className="mt-1.5 flex items-center justify-center gap-2 sm:justify-start">
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setEmojiPickerOpen((v) => !v);
                    }}
                    title="Change Series Icon"
                    className="ios-glass-control flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl transition-transform active:scale-90"
                  >
                    <CustomGlyphIcon
                      glyph={task.iconEmoji ?? 'glyph:target'}
                      fallbackKind="study"
                      className="h-5 w-5"
                    />
                  </button>
                  <h1 className="heading-balance font-brand text-xl font-bold tracking-tight text-[#07142B] dark:text-white sm:text-2xl">
                    {task.title}
                  </h1>
                </div>

                {emojiPickerOpen && (
                  <div className="mt-2 inline-flex flex-wrap items-center gap-1 rounded-2xl border border-white/40 bg-white/60 p-1.5 dark:border-sky-300/20 dark:bg-sky-950/75">
                    {CUSTOM_SERIES_GLYPH_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.label}
                        onClick={() => {
                          haptics.tick();
                          onUpdateTask({ ...task, iconEmoji: opt.id });
                          setEmojiPickerOpen(false);
                        }}
                        className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors hover:bg-blue-500/15 ${
                          task.iconEmoji === opt.id ? 'bg-blue-500/20 ring-1 ring-blue-500/60' : ''
                        }`}
                      >
                        <CustomGlyphIcon glyph={opt.id} fallbackKind="study" className="h-4.5 w-4.5" />
                      </button>
                    ))}
                  </div>
                )}

                {/* Tagline (#22) */}
                {taglineEditing ? (
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={taglineDraft}
                      onChange={(e) => setTaglineDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          onUpdateTask({ ...task, tagline: taglineDraft.trim() || undefined });
                          setTaglineEditing(false);
                        }
                      }}
                      placeholder="e.g., Get Chem Unit 4 to green by Sunday"
                      className="ios-glass-control min-h-[34px] flex-1 rounded-full px-3 text-xs focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateTask({ ...task, tagline: taglineDraft.trim() || undefined });
                        setTaglineEditing(false);
                      }}
                      className="rounded-full bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setTaglineDraft(task.tagline ?? '');
                      setTaglineEditing(true);
                    }}
                    className="mt-1 inline-block text-xs italic text-[#0B234A]/70 hover:underline dark:text-sky-200/75"
                  >
                    {task.tagline || '+ Add a one-line focus tagline...'}
                  </button>
                )}

                {computed.unit && (
                  <p className={`mt-1 text-xs font-semibold ${computed.stageTheme.accentText}`}>
                    {computed.unit.code}: {computed.unit.title}
                  </p>
                )}

                {/* Momentum Engine Live Forecast + 4-Week Sparkline (#1) */}
                <div className="mt-3 rounded-2xl border border-white/35 bg-white/30 px-3 py-2.5 dark:border-sky-300/15 dark:bg-sky-950/35">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <Flame className="h-3.5 w-3.5 text-amber-500" />
                      <span className="font-semibold">
                        {computed.momentum.projectedFinishISO
                          ? `Projected finish ${formatShortDateISO(computed.momentum.projectedFinishISO)}`
                          : computed.momentum.paceLabel}
                      </span>
                      {computed.momentum.daysVsDeadline !== null && (
                        <span
                          className={`font-bold ${
                            computed.momentum.daysVsDeadline <= 0
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-rose-600 dark:text-rose-300'
                          }`}
                        >
                          ({computed.momentum.paceLabel})
                        </span>
                      )}
                    </div>

                    {/* 4-Week Velocity Sparkline */}
                    <div className="flex items-end gap-1" title="Sessions/week (last 4 weeks)">
                      {computed.momentum.weeklyVelocity.map((v, wIdx) => {
                        const maxV = Math.max(1, ...computed.momentum.weeklyVelocity);
                        const hPct = Math.max(18, Math.round((v / maxV) * 100));
                        return (
                          <span
                            key={wIdx}
                            className="inline-block w-1.5 rounded-full bg-blue-600/80 dark:bg-cyan-400/85"
                            style={{ height: `${Math.round((hPct / 100) * 16)}px` }}
                          />
                        );
                      })}
                      <span className="tabular-nums ml-1 text-[10px] font-bold text-[#0B234A]/70 dark:text-sky-200/75">
                        {computed.momentum.avgSessionsPerWeek}/wk
                      </span>
                    </div>
                  </div>

                  {/* Summary Metrics + Catch-Up Mode CTA */}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/30 pt-2 text-[11px] dark:border-sky-300/12">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span>
                        Studied <b className="tabular-nums">{formatDuration(stats.loggedMinutes)}</b>
                      </span>
                      <span>
                        Booked <b className="tabular-nums">{formatDuration(stats.scheduledMinutes)}</b>
                      </span>
                      <span>
                        Checks <b className="tabular-nums">{computed.doneSub}/{computed.totalSub}</b>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {computed.momentum.paceStatus === 'behind' &&
                        computed.catchUpChunks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              haptics.tap();
                              setCatchUpPreviewOpen((v) => !v);
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-800 dark:text-amber-200"
                          >
                            <CrystalBoltIcon className="h-3 w-3 shrink-0" />
                            <span>Catch-Up Mode</span>
                          </button>
                        )}
                      {onOpenFocusRush && task.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => {
                            haptics.tap();
                            onOpenFocusRush();
                          }}
                          className="inline-flex items-center gap-0.5 font-bold text-amber-700 hover:underline dark:text-amber-300"
                        >
                          <Zap className="h-3 w-3" />
                          <span>{rushActive ? '2× Overtime' : 'Overtime Mode'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {catchUpPreviewOpen && computed.catchUpChunks.length > 0 && (
                    <div className="mt-2 space-y-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-amber-800 dark:text-amber-200">
                          Compressed Catch-Up Plan ({computed.catchUpChunks.length} blocks before deadline)
                        </span>
                        <button
                          type="button"
                          onClick={handleApplyCatchUpCompression}
                          className="rounded-full bg-amber-500 px-3 py-1 text-[10.5px] font-bold text-white"
                        >
                          Apply Plan
                        </button>
                      </div>
                      {computed.catchUpChunks.map((c) => (
                        <p key={c.id} className="truncate opacity-85">
                          • {c.title} · {formatDuration(c.compressedMins)}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Journey Strip Connected Path (#17) */}
            {computed.sessions.length > 0 && (
              <div className="mt-4 border-t border-white/35 pt-3.5 dark:border-sky-300/15">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                  <span>Journey Strip</span>
                  <span className="tabular-nums">
                    {computed.completedSessionsCount} of {computed.totalSessions} complete
                  </span>
                </div>

                {railTooltip && (
                  <p className="mt-1 rounded-full bg-blue-600/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-blue-800 dark:text-cyan-200">
                    {railTooltip}
                  </p>
                )}

                <div className="mt-2.5 flex snap-x items-center overflow-x-auto pb-1.5 no-scrollbar">
                  {computed.sessions.map((s, sIdx) => {
                    const isSelected = selectedSession?.slot.id === s.slot.id;
                    const isPrereqLocked = !s.isDone && s.blockers.length > 0;
                    const isUpNextNode = !s.isDone && computed.upNextSession?.slot.id === s.slot.id;
                    const isRescueNode = Boolean(s.slot.isRescueSlot);

                    const nodeTone = s.isDone
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : isPrereqLocked
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : isUpNextNode
                          ? 'border-amber-400 bg-amber-400/25 text-amber-800 ring-2 ring-amber-400/60 dark:text-amber-200'
                          : isRescueNode
                            ? 'border-dashed border-rose-500 bg-rose-500/12 text-rose-700 dark:text-rose-200'
                            : 'border-blue-500/45 bg-white/50 text-[#07142B] dark:border-sky-300/35 dark:bg-sky-950/50 dark:text-sky-100';

                    return (
                      <div key={`journey-${s.slot.id}`} className="flex shrink-0 snap-start items-center">
                        <button
                          type="button"
                          data-drop-session-id={s.slot.id}
                          onClick={() => {
                            haptics.tick();
                            setSelectedSessionId(s.slot.id);
                            cardRefs.current[s.slot.id]?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'center',
                            });
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setRailTooltip(
                              `S${s.orderNum}: ${s.slot.title} (${formatDuration(s.durationMins)})`,
                            );
                            scheduleTimeout(() => setRailTooltip(null), 2600);
                          }}
                          className={`tactile-press flex h-9 items-center gap-1 rounded-full border px-2.5 text-[11px] font-bold transition-transform ${nodeTone} ${
                            isSelected ? 'scale-105 ring-2 ring-blue-500 dark:ring-cyan-300' : ''
                          } ${
                            dropTargetSlotId === s.slot.id
                              ? 'scale-110 ring-2 ring-cyan-400 bg-cyan-500/25'
                              : draggingChecklistItem && draggingChecklistItem.sourceSlotId !== s.slot.id
                                ? 'border-dashed border-cyan-400/75'
                                : ''
                          }`}
                        >
                          {s.isDone ? (
                            <Check className="h-3 w-3 stroke-[3]" />
                          ) : isPrereqLocked ? (
                            <Lock className="h-3 w-3" />
                          ) : isRescueNode ? (
                            <Swords className="h-3 w-3" />
                          ) : null}
                          <span>S{s.orderNum}</span>
                        </button>
                        {sIdx < computed.sessions.length - 1 && (
                          <div
                            className={`h-0.5 w-4 shrink-0 rounded-full ${
                              s.isDone
                                ? 'bg-emerald-500'
                                : 'bg-[#0B234A]/18 dark:bg-sky-300/20'
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* 2. CONNECTED SESSIONS LIST */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-bold tracking-tight text-[#07142B] dark:text-white">
                  {hasSeasons
                    ? `${seasons.length} Seasons · ${computed.totalSessions} Sessions`
                    : `Sessions (${computed.totalSessions})`}
                </h2>
                <InfoTip
                  title={hasSeasons ? 'Seasons & Sessions' : 'Sessions'}
                  text={
                    hasSeasons
                      ? 'Tap a season to collapse or expand it. Session numbering resets to Session 1 inside each season. Use the info icon next to a season to edit its name, goal, unit, or color.'
                      : 'Mix Recordings, Revision, and Questions freely. Drag the grip handles to reorder sessions, or tap + Season to group them.'
                  }
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddSeason}
                  className="ios-glass-control tactile-press inline-flex min-h-[36px] items-center gap-1 rounded-full px-3 text-xs font-semibold text-[#07142B] dark:text-sky-100 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Season</span>
                </button>

                <LiquidSegmentedControl
                  options={[
                    { id: 'list', label: 'List' },
                    { id: 'calendar', label: 'Calendar' },
                  ]}
                  value={sessionsViewMode}
                  onChange={(val) => setSessionsViewMode(val)}
                  size="sm"
                  className="min-w-[144px]"
                  activeClassName="bg-blue-600 shadow-sm dark:bg-blue-500"
                />

                {task.status === 'active' &&
                  onSuggestAllOpenDays &&
                  computed.unscheduledSessionOrders.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        onSuggestAllOpenDays(task, computed.unscheduledSessionOrders);
                      }}
                      className="ios-glass-control tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-blue-700 dark:text-cyan-300 whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Auto-Fit {computed.unscheduledSessionOrders.length} Queued</span>
                    </button>
                  )}

                {task.status === 'active' &&
                  onRescheduleAllSessions &&
                  computed.scheduledUnfinishedSlotIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        setConfirmUnscheduleAll(false);
                        onRescheduleAllSessions(
                          task,
                          computed.unfinishedSessionOrders,
                          computed.scheduledUnfinishedSlotIds,
                        );
                      }}
                      className="ios-glass-control tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-sky-700 dark:text-cyan-200 whitespace-nowrap"
                    >
                      <CalendarClock className="h-3.5 w-3.5" />
                      <span>Reschedule</span>
                    </button>
                  )}

                {task.status === 'active' &&
                  (onUnscheduleSlots || onUnscheduleSlot) &&
                  computed.scheduledUnfinishedSlotIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        setConfirmUnscheduleAll((v) => !v);
                      }}
                      className="ios-glass-control tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap"
                    >
                      <CalendarOff className="h-3.5 w-3.5" />
                      <span>Unschedule All</span>
                    </button>
                  )}
              </div>
            </div>

            {confirmUnscheduleAll && computed.scheduledUnfinishedSlotIds.length > 0 && (
              <div className="ios-glass-strong animate-panel-in flex flex-wrap items-center justify-between gap-2.5 rounded-[22px] border border-amber-500/35 px-4 py-3">
                <p className="text-xs font-semibold text-[#07142B] dark:text-amber-100">
                  Move all {computed.scheduledUnfinishedSlotIds.length} scheduled session
                  {computed.scheduledUnfinishedSlotIds.length === 1 ? '' : 's'} back to the queue?
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setConfirmUnscheduleAll(false);
                    }}
                    className="ios-glass-control tactile-press min-h-[34px] rounded-full px-3.5 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      const ids = computed.scheduledUnfinishedSlotIds;
                      setConfirmUnscheduleAll(false);
                      if (onUnscheduleSlots) {
                        onUnscheduleSlots(ids);
                      } else if (onUnscheduleSlot) {
                        onPushUndo?.(`Unscheduled ${ids.length} sessions`);
                        ids.forEach((id) => onUnscheduleSlot(id));
                      }
                    }}
                    className="tactile-press min-h-[34px] rounded-full bg-amber-500 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-amber-600"
                  >
                    Unschedule {computed.scheduledUnfinishedSlotIds.length}
                  </button>
                </div>
              </div>
            )}

            {sessionsViewMode === 'calendar' ? (
              <SeriesCalendarCard
                task={task}
                sessions={computed.sessions.map((sObj) => {
                  const sInfo = seasonLabelMap.get(sObj.slot.id);
                  return {
                    slot: sObj.slot,
                    orderNum: sObj.orderNum,
                    dateISO: sObj.entry?.dateISO ?? sObj.slot.specificDateISO,
                    durationMins: sObj.durationMins,
                    loggedMins: sObj.entry?.loggedMins ?? 0,
                    isQueued: sObj.isQueued,
                    isDone: sObj.isDone,
                    status: sObj.isDone
                      ? 'completed'
                      : sObj.entry?.status === 'partial'
                        ? 'partial'
                        : sObj.entry?.status === 'overdue'
                          ? 'overdue'
                          : sObj.isQueued
                            ? 'queued'
                            : 'upcoming',
                    seasonId: sInfo?.season.id,
                    seasonNumber: sInfo?.seasonNumber,
                    seasonTitle: sInfo?.season.title,
                    seasonSessionIndex: sInfo?.seasonSessionIndex,
                    seasonColor: sInfo?.season.colorTheme || seriesAccentHex,
                  };
                })}
                todayISO={todayISO}
                accentHex={seriesAccentHex}
                onSelectSessionInList={(slotId) => {
                  const hit = computed.sessions.find((s) => s.slot.id === slotId);
                  if (hit?.slot.seasonId && collapsedSeasonIds[hit.slot.seasonId]) {
                    setCollapsedSeasonIds((prev) => ({ ...prev, [hit.slot.seasonId!]: false }));
                  }
                  setSessionsViewMode('list');
                  setSelectedSessionId(slotId);
                  scheduleTimeout(() => {
                    cardRefs.current[slotId]?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'center',
                    });
                  }, 120);
                }}
                onStartFocusSession={onStartFocusSession}
                onOpenPartialModal={onOpenPartialModal}
                onUnscheduleSlot={onUnscheduleSlot}
                onSuggestSlot={onSuggestSlot}
                onManualSlot={onManualSlot}
              />
            ) : (() => {
              const renderSessionCard = (
                sObj: (typeof computed.sessions)[number],
                idx: number,
                seasonDisplayNum?: number,
              ) => {
                const {
                  slot,
                  orderNum,
                  entry,
                  items,
                  doneCount,
                  totalCheckCount,
                  isQueued,
                  isDone,
                  durationMins,
                  sessionKind,
                  blockers,
                } = sObj;
                const isSelected = selectedSession?.slot.id === slot.id;
                const isPartial = entry?.status === 'partial';
                const isOverdue = entry?.status === 'overdue';
                const isLockedByPrereq = !isDone && blockers.length > 0;
                const slotCashUsd = computeSlotCashPreview(slot, missedItems);
                const cashPreview = rushActive ? slotCashUsd * 2 : slotCashUsd;
                const kindMeta = SESSION_KIND_META[sessionKind] ?? SESSION_KIND_META.study;
                const isClassCat = slot.category === 'class';
                const customHours = Math.floor(durationMins / 60);
                const customMins = durationMins % 60;
                const kindAccentMap: Record<SessionKind, string> = {
                  live: '#2563EB',
                  recording: '#0EA5E9',
                  discussion: '#8B5CF6',
                  study: '#10B981',
                  revision: '#14B8A6',
                  questions: '#F59E0B',
                };
                const accentBarColor =
                  slot.accentColorOverride || task.colorTheme || kindAccentMap[sessionKind];

                const pillStatus: UnifiedStatusKind = isDone
                  ? 'completed'
                  : slot.isRescueSlot
                    ? 'rescue'
                    : isPartial
                      ? 'partial'
                      : isOverdue
                        ? 'overdue'
                        : isLockedByPrereq
                          ? 'locked'
                          : isQueued
                            ? 'queued'
                            : 'upcoming';

                const cardSurface = isDone
                  ? 'border-emerald-400/50 bg-emerald-500/10 dark:border-emerald-400/30 dark:bg-emerald-500/12'
                  : isSelected
                    ? 'border-blue-400/65 bg-white/55 shadow-md dark:border-cyan-300/45 dark:bg-sky-950/55'
                    : 'border-white/55 bg-white/38 dark:border-sky-300/18 dark:bg-sky-950/32';

                const isDropHovered = dropTargetSlotId === slot.id;
                return (
                  <div
                    key={`session-card-${slot.id}`}
                    data-drop-session-id={slot.id}
                    ref={(el) => {
                      cardRefs.current[slot.id] = el;
                    }}
                    className={`ios-glass relative overflow-hidden rounded-[26px] border transition-colors ${cardSurface} ${
                      draggingSessionId === slot.id ? 'ring-2 ring-cyan-400 scale-[1.01]' : ''
                    } ${
                      isDropHovered
                        ? 'ring-2 ring-cyan-400 border-dashed bg-cyan-500/15 scale-[1.01]'
                        : draggingChecklistItem && draggingChecklistItem.sourceSlotId !== slot.id
                          ? 'border-dashed border-cyan-400/60'
                          : ''
                    }`}
                  >
                    {isDropHovered && draggingChecklistItem && (
                      <div className="pointer-events-none absolute right-3 top-2 z-20 rounded-full bg-cyan-500 px-2.5 py-0.5 text-[10px] font-bold text-[#04143B] shadow-md">
                        Drop into S{orderNum}
                      </div>
                    )}
                    {/* Left Kind Accent Bar (#18) */}
                    <div
                      className="absolute bottom-2 left-0 top-2 w-1 rounded-r-full"
                      style={{ backgroundColor: accentBarColor }}
                    />

                    {/* Session Card Header (Swipe right = Done/Undo, left = Queue) */}
                    <SwipeableSessionRow
                      isDone={isDone}
                      disabled={isSelected || Boolean(draggingSessionId) || Boolean(draggingChecklistItem)}
                      onSwipeComplete={() => handleSafeCompleteSession(slot, blockers)}
                      onSwipeQueue={
                        !isDone && !isQueued && onUnscheduleSlot
                          ? () => onUnscheduleSlot(slot.id)
                          : undefined
                      }
                      className="rounded-none"
                    >
                    <div className="space-y-2.5 p-3.5 pl-4 sm:p-4 sm:pl-5">
                      {/* Row 1: Identity + Status + Expand Chevron */}
                      <div className="flex items-center gap-2">
                        {computed.sessions.length > 1 && (
                          <div
                            onPointerDown={() => {
                              haptics.tick();
                              setDraggingSessionId(slot.id);
                            }}
                            title="Drag to reorder"
                            className="flex h-8 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-[#0B234A]/45 active:cursor-grabbing dark:text-sky-200/45"
                          >
                            <GripVertical className="h-4 w-4" />
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => handleSafeCompleteSession(slot, blockers)}
                          aria-label={isDone ? `Unmark ${slot.title}` : `Complete ${slot.title}`}
                          className={`tactile-press relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold transition-colors before:absolute before:-inset-1.5 before:content-[''] ${
                            isDone
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : isOverdue
                                ? 'border-orange-500 bg-orange-500/20 text-orange-700 dark:text-orange-200'
                                : isSelected
                                  ? 'border-blue-500 bg-blue-600 text-white dark:border-cyan-300 dark:bg-cyan-400 dark:text-[#04143B]'
                                  : 'border-blue-500/35 bg-white/40 text-[#07142B] dark:border-sky-300/30 dark:bg-sky-950/40 dark:text-white'
                          }`}
                        >
                          {isDone ? (
                            <Check className="h-4 w-4 stroke-[3]" />
                          ) : seasonDisplayNum !== undefined ? (
                            seasonDisplayNum
                          ) : (
                            `S${orderNum}`
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            setSelectedSessionId((prev) => (prev === slot.id ? null : slot.id));
                          }}
                          aria-expanded={isSelected}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex shrink-0 items-center" aria-hidden="true">
                              <CustomGlyphIcon
                                glyph={getSessionIconGlyph(slot, studio)}
                                fallbackKind={resolveSlotSessionKind(slot)}
                                className="h-4 w-4"
                              />
                            </span>
                            <p
                              className={`truncate text-sm font-bold text-[#07142B] dark:text-white ${
                                isDone ? 'line-through opacity-75' : ''
                              }`}
                            >
                              {slot.title}
                            </p>
                          </div>

                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#0B234A]/72 dark:text-sky-200/75">
                            {seasonDisplayNum !== undefined && (
                              <>
                                <span
                                  className="font-bold"
                                  style={{ color: accentBarColor }}
                                >
                                  Session {seasonDisplayNum}
                                </span>
                                <span className="opacity-35">·</span>
                              </>
                            )}
                            <span className={`font-bold ${kindMeta.badgeText}`}>
                              {formatSessionKindLabel(slot)}
                            </span>
                            <span className="opacity-35">·</span>
                            <span className="tabular-nums font-semibold">
                              {formatDuration(durationMins)}
                            </span>
                            {totalCheckCount > 0 && (
                              <>
                                <span className="opacity-35">·</span>
                                <span className="tabular-nums font-semibold">
                                  {doneCount}/{totalCheckCount} checks
                                </span>
                              </>
                            )}
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <StatusPill status={pillStatus} compact />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              haptics.tick();
                              setSelectedSessionId((prev) => (prev === slot.id ? null : slot.id));
                            }}
                            aria-expanded={isSelected}
                            aria-label={isSelected ? `Collapse ${slot.title}` : `Expand ${slot.title}`}
                            title={isSelected ? 'Collapse session' : 'Expand session'}
                            className="ios-glass-control tactile-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#0B234A]/75 dark:text-sky-200/85"
                          >
                            {isSelected ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Row 2: Schedule info + Progress bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pl-1">
                        <div className="min-w-0 text-[11px]">
                          {!isQueued && entry ? (
                            <span className="tabular-nums font-semibold text-blue-700 dark:text-cyan-300">
                              {entry.slot.day} {formatShortDateISO(entry.dateISO)} ·{' '}
                              {formatTime12h(entry.slot.startTime)}
                              {isPartial ? ` (${formatDuration(entry.loggedMins)})` : ''}
                            </span>
                          ) : (
                            <span className="font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                              Unscheduled · {formatUsdCompact(cashPreview, true)}
                            </span>
                          )}
                          {isSelected && (
                            <span className="ml-2 rounded-full bg-blue-600/15 px-2 py-0.5 text-[9.5px] font-bold text-blue-700 dark:text-cyan-300">
                              Target for →
                            </span>
                          )}
                        </div>

                        {totalCheckCount > 0 && !isSelected && (
                          <div className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-blue-950/10 dark:bg-sky-200/15">
                            <div
                              className="h-full rounded-full transition-[width]"
                              style={{
                                width: `${Math.round((doneCount / totalCheckCount) * 100)}%`,
                                backgroundColor: accentBarColor,
                              }}
                            />
                          </div>
                        )}
                      </div>

                      {/* Row 3: Dedicated Quick Actions Bar (never squeezes title) */}
                      {!isDone && task.status === 'active' && (
                        <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-white/30 pt-2 dark:border-sky-300/12">
                          {onStartFocusSession && (
                            <button
                              type="button"
                              onClick={() => handleSafeFocusSession(slot, blockers)}
                              title="Focus this session now"
                              className="tactile-press mr-auto inline-flex min-h-[32px] items-center gap-1 rounded-full bg-blue-600 px-3 text-[11px] font-bold text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]"
                            >
                              <Play className="h-3 w-3 fill-current" />
                              <span>Focus</span>
                            </button>
                          )}

                          {!isQueued ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  haptics.tap();
                                  onOpenPartialModal(
                                    slot,
                                    entry?.loggedMins || Math.round(durationMins / 2),
                                  );
                                }}
                                title="Log partial minutes"
                                className="tactile-press inline-flex min-h-[32px] items-center gap-1 rounded-full bg-amber-500/15 px-2.5 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Partial</span>
                              </button>
                              {onUnscheduleSlot && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    haptics.tap();
                                    onUnscheduleSlot(slot.id);
                                  }}
                                  className="ios-glass-control tactile-press inline-flex min-h-[32px] items-center rounded-full px-2.5 text-[10.5px] font-semibold"
                                >
                                  Unschedule
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              {onManualSlot && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    haptics.tap();
                                    onManualSlot(task, orderNum, slot);
                                  }}
                                  className="ios-glass-control tactile-press inline-flex min-h-[32px] items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold"
                                >
                                  <Clock className="h-3 w-3" />
                                  <span>Manual</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  haptics.tap();
                                  onSuggestSlot(task, orderNum, slot);
                                }}
                                className={`tactile-press inline-flex min-h-[32px] items-center gap-1 rounded-full bg-gradient-to-r px-3 text-[11px] font-semibold text-white shadow-sm ${computed.stageTheme.ctaGrad}`}
                              >
                                <CalendarPlus className="h-3 w-3" />
                                <span>Auto</span>
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                    </SwipeableSessionRow>

                    {/* Expanded Full Session Editor */}
                    <LiquidAccordion open={isSelected}>
                      <div className="space-y-3 border-t border-white/35 px-4 pb-4 pt-3 pl-5 dark:border-sky-300/15">
                        {isLockedByPrereq && (
                          <div className="flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/12 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                            <CrystalLockIcon className="h-3.5 w-3.5 shrink-0" />
                            <span>Prerequisite: Complete {blockers.map((b) => b.title).join(', ')} first for best flow.</span>
                          </div>
                        )}

                        {/* Session Name */}
                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                            Session Name
                          </label>
                          <input
                            type="text"
                            value={slot.title}
                            disabled={!onUpdateSlot}
                            onChange={(e) => onUpdateSlot?.({ ...slot, title: e.target.value })}
                            placeholder="e.g., Lec 04 Recording, Revision Notes, Q1–Q10..."
                            className="ios-glass-control mt-1 min-h-[40px] w-full rounded-full px-4 text-xs font-semibold focus:outline-none"
                          />
                        </div>

                        {/* Two-Tier Category Selector (now with Revision inside Self-Study!) */}
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                              Main Mode
                            </label>
                            <div className="ios-glass-control mt-1 grid grid-cols-2 gap-1 rounded-full p-1">
                              <button
                                type="button"
                                onClick={() =>
                                  handleChangeSessionKind(slot, isClassCat ? sessionKind : 'live')
                                }
                                className={`min-h-[34px] rounded-full text-xs font-semibold transition-colors ${
                                  isClassCat
                                    ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                                    : 'text-[#0B234A]/75 dark:text-sky-200/80'
                                }`}
                              >
                                Class
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleChangeSessionKind(slot, !isClassCat ? sessionKind : 'study')
                                }
                                className={`min-h-[34px] rounded-full text-xs font-semibold transition-colors ${
                                  !isClassCat
                                    ? 'bg-emerald-600 text-white shadow-sm dark:bg-emerald-500'
                                    : 'text-[#0B234A]/75 dark:text-sky-200/80'
                                }`}
                              >
                                Self-Study
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                              {isClassCat ? 'Class Format' : 'Study Focus (Study / Revision / Qs)'}
                            </label>
                            <div className="ios-glass-control mt-1 grid grid-cols-3 gap-1 rounded-full p-1">
                              {(isClassCat ? CLASS_SESSION_KINDS : SELF_STUDY_SESSION_KINDS).map(
                                (k) => {
                                  const meta = SESSION_KIND_META[k];
                                  const active = sessionKind === k;
                                  return (
                                    <button
                                      key={k}
                                      type="button"
                                      onClick={() => handleChangeSessionKind(slot, k)}
                                      className={`min-h-[34px] rounded-full px-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                        active
                                          ? meta.pillActive
                                          : 'text-[#0B234A]/75 dark:text-sky-200/80'
                                      }`}
                                    >
                                      {meta.short}
                                    </button>
                                  );
                                },
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Playback Speed for Recordings */}
                        {sessionKind === 'recording' && (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                              Playback Speed
                            </span>
                            <div className="ios-glass-control grid grid-cols-4 gap-1 rounded-full p-1">
                              {SPEED_OPTIONS.map((sp) => (
                                <button
                                  key={sp}
                                  type="button"
                                  onClick={() => {
                                    haptics.tick();
                                    onUpdateSlot?.({ ...slot, playbackSpeed: sp });
                                  }}
                                  className={`tabular-nums min-h-[30px] rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                                    (slot.playbackSpeed ?? 1) === sp
                                      ? 'bg-sky-600 text-white shadow-sm dark:bg-cyan-500'
                                      : 'text-[#0B234A]/75 dark:text-sky-200/80'
                                  }`}
                                >
                                  {sp}×
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Uncapped Duration (up to 5h+ chips + custom H/M inputs) */}
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                              Duration (No Upper Cap)
                            </label>
                            <div className="flex items-center gap-1.5 text-xs font-bold">
                              <input
                                type="number"
                                min={0}
                                value={customHours}
                                onChange={(e) => {
                                  const h = Math.max(0, Math.round(Number(e.target.value) || 0));
                                  handleChangeSessionDuration(slot, Math.max(15, h * 60 + customMins));
                                }}
                                aria-label="Hours"
                                className="ios-glass-control tabular-nums min-h-[32px] w-14 rounded-full px-2 text-center text-xs focus:outline-none"
                              />
                              <span>h</span>
                              <input
                                type="number"
                                min={0}
                                max={59}
                                step={15}
                                value={customMins}
                                onChange={(e) => {
                                  const m = Math.max(0, Math.min(59, Math.round(Number(e.target.value) || 0)));
                                  handleChangeSessionDuration(slot, Math.max(15, customHours * 60 + m));
                                }}
                                aria-label="Minutes"
                                className="ios-glass-control tabular-nums min-h-[32px] w-14 rounded-full px-2 text-center text-xs focus:outline-none"
                              />
                              <span>m</span>
                            </div>
                          </div>
                          <div className="ios-glass-control grid grid-cols-4 gap-1 rounded-2xl p-1 sm:grid-cols-8">
                            {SESSION_DURATION_QUICK.map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => handleChangeSessionDuration(slot, m)}
                                className={`tabular-nums min-h-[30px] rounded-full text-[10.5px] font-semibold transition-colors ${
                                  durationMins === m
                                    ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                                    : 'text-[#0B234A]/75 dark:text-sky-200/80'
                                }`}
                              >
                                {formatDuration(m)}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Auto-Lock + Metadata Lock + Prerequisite Dependency */}
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div className="ios-glass-control flex min-h-[40px] items-center justify-between rounded-full px-3.5 text-xs font-medium">
                            <span className="inline-flex items-center gap-1.5">
                              <Lock className="h-3.5 w-3.5 text-emerald-500" />
                              <span>Auto-Lock Phone</span>
                            </span>
                            <LiquidSwitch
                              checked={slot.autoBlock}
                              onToggle={() =>
                                onUpdateSlot?.({ ...slot, autoBlock: !slot.autoBlock })
                              }
                              ariaLabel="Toggle Auto-Lock Phone"
                              activeColorClass="bg-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.45)]"
                            />
                          </div>

                          <div className="ios-glass-control flex min-h-[40px] items-center justify-between rounded-full px-3.5 text-xs font-medium">
                            <span title="Prevent series edits from overwriting this session">
                              Lock Session Metadata
                            </span>
                            <LiquidSwitch
                              checked={Boolean(slot.metadataLocked)}
                              onToggle={() =>
                                onUpdateSlot?.({ ...slot, metadataLocked: !slot.metadataLocked })
                              }
                              ariaLabel="Toggle Metadata Lock"
                            />
                          </div>
                        </div>

                        {/* Prerequisite + Per-Session Custom Icon / Accent (#5, #33) */}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const prevId = computed.sessions[idx - 1].slot.id;
                                const hasDep = (slot.dependsOn ?? []).includes(prevId);
                                onUpdateSlot?.({
                                  ...slot,
                                  dependsOn: hasDep ? undefined : [prevId],
                                });
                              }}
                              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold ${
                                (slot.dependsOn?.length ?? 0) > 0
                                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                                  : 'ios-glass-control text-[#0B234A]/75 dark:text-sky-200/80'
                              }`}
                            >
                              {(slot.dependsOn?.length ?? 0) > 0 ? (
                                <>
                                  <CrystalLockIcon className="h-3 w-3 shrink-0" />
                                  <span>Depends on S{idx}</span>
                                </>
                              ) : (
                                `+ Require S${idx} First`
                              )}
                            </button>
                          )}

                          <div className="flex flex-wrap items-center gap-1">
                            {CUSTOM_SESSION_GLYPH_OPTIONS.filter(Boolean).map((ic) => (
                              <button
                                key={ic}
                                type="button"
                                onClick={() =>
                                  onUpdateSlot?.({
                                    ...slot,
                                    iconOverride: slot.iconOverride === ic ? undefined : ic,
                                  })
                                }
                                className={`flex h-7 w-7 items-center justify-center rounded-full ${
                                  slot.iconOverride === ic
                                    ? 'bg-blue-600/25 ring-1 ring-blue-500'
                                    : 'opacity-75 hover:opacity-100'
                                }`}
                              >
                                <CustomGlyphIcon glyph={ic} fallbackKind="study" className="h-4 w-4" />
                              </button>
                            ))}
                            {SERIES_COLOR_SWATCHES.slice(0, 4).map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() =>
                                  onUpdateSlot?.({
                                    ...slot,
                                    accentColorOverride:
                                      slot.accentColorOverride === hex ? undefined : hex,
                                  })
                                }
                                className={`h-4 w-4 rounded-full border ${
                                  slot.accentColorOverride === hex
                                    ? 'scale-110 border-white ring-2 ring-blue-500'
                                    : 'border-white/50'
                                }`}
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        </div>

                        {/* Session Tasks & Nested Sub-tasks (drag-to-move between sessions) */}
                        <div className="space-y-2 border-t border-white/30 pt-2.5 dark:border-sky-300/15">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                            <span className="inline-flex items-center gap-1.5">
                              <span>Tasks &amp; Sub-tasks</span>
                              <InfoTip
                                title="Tasks & Sub-tasks"
                                text="Drag the grip handle on any task or sub-task to move it directly into another session."
                              />
                            </span>
                            <div className="flex items-center gap-2">
                              {doneCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleResetSessionChecks(slot)}
                                  className="text-blue-700 hover:underline dark:text-cyan-300"
                                >
                                  Reset Checks
                                </button>
                              )}
                              <span className="tabular-nums text-emerald-700 dark:text-emerald-300">
                                +{formatUsdFull(ACADEMIC_PAYOUTS_USD.subtaskItem)} each
                              </span>
                            </div>
                          </div>

                          {items.length > 0 ? (() => {
                            const doneSlotItems = items.filter((i) => i.done);
                            const openSlotItems = items.filter((i) => !i.done);
                            const orderedItems =
                              activeCheckedTreatment === 'move-done'
                                ? [...openSlotItems, ...doneSlotItems]
                                : activeCheckedTreatment === 'collapse-done' && !expandedDoneSlots[slot.id]
                                  ? openSlotItems
                                  : items;
                            const hiddenDoneCount =
                              activeCheckedTreatment === 'collapse-done' && !expandedDoneSlots[slot.id]
                                ? doneSlotItems.length
                                : 0;

                            return (
                            <div className="space-y-2">
                              {orderedItems.map((item) => {
                                const subtasks = item.subtasks ?? [];
                                const subDoneCount = subtasks.filter((st) => st.done).length;
                                const subInputKey = `${slot.id}::${item.id}`;
                                const subInputVisible =
                                  Boolean(openSubtaskInputs[subInputKey]) || subtasks.length > 0;
                                const isDraggingParent =
                                  draggingChecklistItem?.kind === 'task' &&
                                  draggingChecklistItem.sourceSlotId === slot.id &&
                                  draggingChecklistItem.taskId === item.id;
                                const isTintedDone = item.done && activeCheckedTreatment === 'tint';

                                return (
                                  <div
                                    key={item.id}
                                    className={`ios-glass-control relative overflow-hidden rounded-[20px] px-3 py-2 transition-all ${
                                      isDraggingParent ? 'opacity-45 ring-1 ring-cyan-400' : ''
                                    }`}
                                    style={
                                      isTintedDone
                                        ? {
                                            backgroundColor: hexToRgba(accentBarColor, 0.16),
                                            borderColor: hexToRgba(accentBarColor, 0.42),
                                          }
                                        : undefined
                                    }
                                  >
                                    {flashSubId === item.id && (
                                      <span
                                        aria-hidden="true"
                                        className="animate-glint-pass pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-emerald-300/45 to-transparent"
                                      />
                                    )}
                                    <div className="flex items-center justify-between gap-1.5">
                                      <div className="flex min-h-[34px] min-w-0 flex-1 items-center gap-2">
                                        {computed.sessions.length > 1 && onUpdateSlot && (
                                          <div
                                            onPointerDown={(e) => {
                                              e.stopPropagation();
                                              haptics.tick();
                                              setDraggingChecklistItem({
                                                kind: 'task',
                                                sourceSlotId: slot.id,
                                                taskId: item.id,
                                                label: item.text,
                                              });
                                              setDragPointerPos({ x: e.clientX, y: e.clientY });
                                            }}
                                            title="Drag task to another session"
                                            className="flex h-7 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-[#0B234A]/45 hover:text-[#07142B] active:cursor-grabbing dark:text-sky-200/50 dark:hover:text-white"
                                          >
                                            <GripVertical className="h-3.5 w-3.5" />
                                          </div>
                                        )}
                                        <SeriesCheckButton
                                          done={item.done}
                                          styleType={activeChecklistStyle}
                                          accentHex={accentBarColor}
                                          onClick={() =>
                                            handleToggleSessionChecklistItem(slot, item.id, item.done)
                                          }
                                          ariaLabel={`Toggle ${item.text}`}
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleToggleSessionChecklistItem(slot, item.id, item.done)
                                          }
                                          className="min-w-0 flex-1 text-left"
                                        >
                                          <span
                                            className={`block truncate text-xs transition-all ${getCheckedLabelClass(
                                              activeCheckedTreatment,
                                              item.done,
                                            )}`}
                                            style={isTintedDone ? { color: accentBarColor } : undefined}
                                          >
                                            {item.text}
                                          </span>
                                        </button>
                                        {subtasks.length > 0 && (
                                          <span className="tabular-nums shrink-0 text-[10.5px] font-bold text-blue-700 dark:text-cyan-300">
                                            {subDoneCount}/{subtasks.length}
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex shrink-0 items-center gap-0.5">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setOpenSubtaskInputs((prev) => ({
                                              ...prev,
                                              [subInputKey]: !prev[subInputKey],
                                            }))
                                          }
                                          title="Add sub-tasks (e.g. Q1-Q9)"
                                          className="inline-flex h-7 items-center gap-0.5 rounded-full px-2 text-[10px] font-semibold text-blue-700 hover:bg-blue-500/15 dark:text-cyan-300"
                                        >
                                          <Plus className="h-3 w-3" />
                                          <span>Sub</span>
                                        </button>
                                        {computed.sessions.length > 1 && onUpdateSlot && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setMoveChecklistTarget({
                                                kind: 'task',
                                                sourceSlotId: slot.id,
                                                taskId: item.id,
                                                label: item.text,
                                              })
                                            }
                                            title="Move task to another session"
                                            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#0B234A]/55 hover:bg-blue-500/15 hover:text-blue-700 dark:text-sky-200/60 dark:hover:text-cyan-300"
                                          >
                                            <ArrowRightLeft className="h-3 w-3" />
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onUpdateSlot?.({
                                              ...slot,
                                              checklist: items.filter((c) => c.id !== item.id),
                                            })
                                          }
                                          aria-label="Remove task"
                                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#0B234A]/50 hover:text-amber-600 dark:text-sky-200/50"
                                        >
                                          <X className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </div>

                                    {/* Nested Sub-tasks */}
                                    {subtasks.length > 0 && (
                                      <div className="mt-2 space-y-1 border-l-2 border-blue-500/25 pl-3 ml-2 dark:border-cyan-400/25">
                                        {subtasks.map((sub) => {
                                          const isDraggingSub =
                                            draggingChecklistItem?.kind === 'subtask' &&
                                            draggingChecklistItem.sourceSlotId === slot.id &&
                                            draggingChecklistItem.subId === sub.id;
                                          return (
                                            <div
                                              key={sub.id}
                                              className={`relative flex min-h-[32px] items-center justify-between gap-1.5 rounded-xl bg-white/35 px-2 py-1 dark:bg-sky-950/35 ${
                                                isDraggingSub ? 'opacity-45 ring-1 ring-cyan-400' : ''
                                              }`}
                                            >
                                              {flashSubId === sub.id && (
                                                <span
                                                  aria-hidden="true"
                                                  className="animate-glint-pass pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-emerald-300/45 to-transparent"
                                                />
                                              )}
                                              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                                                {computed.sessions.length > 1 && onUpdateSlot && (
                                                  <div
                                                    onPointerDown={(e) => {
                                                      e.stopPropagation();
                                                      haptics.tick();
                                                      setDraggingChecklistItem({
                                                        kind: 'subtask',
                                                        sourceSlotId: slot.id,
                                                        parentId: item.id,
                                                        subId: sub.id,
                                                        label: `${item.text} → ${sub.text}`,
                                                      });
                                                      setDragPointerPos({ x: e.clientX, y: e.clientY });
                                                    }}
                                                    title="Drag sub-task to another session"
                                                    className="flex h-6 w-4 shrink-0 cursor-grab touch-none items-center justify-center rounded text-[#0B234A]/45 active:cursor-grabbing dark:text-sky-200/50"
                                                  >
                                                    <GripVertical className="h-3 w-3" />
                                                  </div>
                                                )}
                                                <SeriesCheckButton
                                                  done={sub.done}
                                                  styleType={activeChecklistStyle}
                                                  accentHex={accentBarColor}
                                                  onClick={() =>
                                                    handleToggleSubtask(slot, item.id, sub.id, sub.done)
                                                  }
                                                  ariaLabel={`Toggle ${sub.text}`}
                                                />
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleToggleSubtask(slot, item.id, sub.id, sub.done)
                                                  }
                                                  className="min-w-0 flex-1 text-left"
                                                >
                                                  <span
                                                    className={`block truncate text-[11.5px] transition-all ${
                                                      sub.done
                                                        ? getCheckedLabelClass(activeCheckedTreatment, true)
                                                        : 'font-medium'
                                                    }`}
                                                    style={
                                                      sub.done && activeCheckedTreatment === 'tint'
                                                        ? { color: accentBarColor }
                                                        : undefined
                                                    }
                                                  >
                                                    {sub.text}
                                                  </span>
                                                </button>
                                              </div>
                                              <div className="flex shrink-0 items-center gap-0.5">
                                                {computed.sessions.length > 1 && onUpdateSlot && (
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      setMoveChecklistTarget({
                                                        kind: 'subtask',
                                                        sourceSlotId: slot.id,
                                                        parentId: item.id,
                                                        subId: sub.id,
                                                        label: `${item.text} → ${sub.text}`,
                                                      })
                                                    }
                                                    title="Move sub-task to another session"
                                                    className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#0B234A]/50 hover:text-blue-700 dark:text-sky-200/55 dark:hover:text-cyan-300"
                                                  >
                                                    <ArrowRightLeft className="h-2.5 w-2.5" />
                                                  </button>
                                                )}
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleRemoveSubtask(slot, item.id, sub.id)
                                                  }
                                                  aria-label={`Remove ${sub.text}`}
                                                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#0B234A]/45 hover:text-amber-600 dark:text-sky-200/50"
                                                >
                                                  <X className="h-3 w-3" />
                                                </button>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}

                                    {/* Add sub-task input (supports ranges like Q1-Q9 or single items) */}
                                    {subInputVisible && (
                                      <div className="mt-2 flex gap-1.5 pl-4">
                                        <input
                                          type="text"
                                          value={subtaskDrafts[subInputKey] ?? ''}
                                          onChange={(e) =>
                                            setSubtaskDrafts((prev) => ({
                                              ...prev,
                                              [subInputKey]: e.target.value,
                                            }))
                                          }
                                          onKeyDown={(e) => {
                                            if (
                                              e.key === 'Enter' &&
                                              (subtaskDrafts[subInputKey] ?? '').trim()
                                            ) {
                                              e.preventDefault();
                                              handleAddSubtasks(slot, item.id);
                                            }
                                          }}
                                          placeholder="Add sub-task or range (e.g., Q1-Q9 or Q1)..."
                                          className="ios-glass-control min-h-[34px] flex-1 rounded-full px-3 text-[11px] placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => handleAddSubtasks(slot, item.id)}
                                          disabled={!(subtaskDrafts[subInputKey] ?? '').trim()}
                                          className="ios-glass-control tactile-press min-h-[34px] rounded-full px-3 text-[11px] font-semibold disabled:opacity-45"
                                        >
                                          + Sub
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                              {activeCheckedTreatment === 'collapse-done' && doneSlotItems.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    haptics.tick();
                                    setExpandedDoneSlots((prev) => ({
                                      ...prev,
                                      [slot.id]: !prev[slot.id],
                                    }));
                                  }}
                                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors hover:bg-white/30"
                                  style={{ color: accentBarColor }}
                                >
                                  {expandedDoneSlots[slot.id] ? (
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  ) : (
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  )}
                                  <span>
                                    {expandedDoneSlots[slot.id]
                                      ? `Hide ${doneSlotItems.length} completed`
                                      : `Show ${hiddenDoneCount} completed`}
                                  </span>
                                </button>
                              )}
                            </div>
                            );
                          })() : (
                            <p className="text-xs text-[#0B234A]/65 dark:text-sky-200/70">
                              No tasks in this session yet.
                            </p>
                          )}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={sessionCheckDrafts[slot.id] ?? ''}
                              onChange={(e) =>
                                setSessionCheckDrafts((prev) => ({
                                  ...prev,
                                  [slot.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && (sessionCheckDrafts[slot.id] ?? '').trim()) {
                                  e.preventDefault();
                                  handleAddSessionChecklistItem(slot);
                                }
                              }}
                              placeholder="Add task inside this session (e.g., 1-9 questions physics)..."
                              className="ios-glass-control min-h-[40px] flex-1 rounded-full px-4 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddSessionChecklistItem(slot)}
                              disabled={!(sessionCheckDrafts[slot.id] ?? '').trim()}
                              className="ios-glass-control tactile-press min-h-[40px] rounded-full px-4 text-xs font-semibold disabled:opacity-45"
                            >
                              + Add Task
                            </button>
                          </div>
                        </div>

                        {/* Session Notes */}
                        <input
                          type="text"
                          value={slot.notes ?? ''}
                          onChange={(e) =>
                            onUpdateSlot?.({
                              ...slot,
                              notes: e.target.value || undefined,
                            })
                          }
                          placeholder="Session notes (e.g., timestamps, tute pages, weak spots)..."
                          className="ios-glass-control min-h-[38px] w-full rounded-full px-4 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                        />

                        {/* Optional Season Move Picker */}
                        {hasSeasons && onUpdateSlot && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#0B234A]/55 dark:text-sky-200/60">
                              Season:
                            </span>
                            {seasons.map((sn) => {
                              const active = slot.seasonId === sn.id;
                              const snColor = sn.colorTheme || seriesAccentHex;
                              return (
                                <button
                                  key={`mv-sn-${sn.id}`}
                                  type="button"
                                  onClick={() => handleMoveSessionToSeason(slot, sn.id)}
                                  style={active ? { backgroundColor: snColor } : undefined}
                                  className={`min-h-[28px] rounded-full px-2.5 text-[10.5px] font-bold transition-colors ${
                                    active
                                      ? 'text-white shadow-sm'
                                      : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100'
                                  }`}
                                >
                                  {sn.title}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Reorder / Fuse / Split / Detach / Remove Controls (#6) */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {computed.sessions.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveSessionOrder(idx, -1)}
                                  className="ios-glass-control inline-flex h-8 w-8 items-center justify-center rounded-full disabled:opacity-35"
                                  title="Move session up"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === computed.sessions.length - 1}
                                  onClick={() => handleMoveSessionOrder(idx, 1)}
                                  className="ios-glass-control inline-flex h-8 w-8 items-center justify-center rounded-full disabled:opacity-35"
                                  title="Move session down"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                            {idx < computed.sessions.length - 1 && onUpdateSlot && (
                              <button
                                type="button"
                                onClick={() => handleFuseWithNext(idx)}
                                className="ios-glass-control inline-flex min-h-[32px] items-center gap-1 rounded-full px-2.5 text-[10.5px] font-semibold"
                              >
                                <GitMerge className="h-3 w-3" />
                                <span>Fuse Next</span>
                              </button>
                            )}
                            {durationMins >= 30 && onAddSlot && (
                              <button
                                type="button"
                                onClick={() => handleSplitSession(idx)}
                                className="ios-glass-control inline-flex min-h-[32px] items-center gap-1 rounded-full px-2.5 text-[10.5px] font-semibold"
                              >
                                <Scissors className="h-3 w-3" />
                                <span>Split ½</span>
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {onLinkSlotToSeries && (
                              <button
                                type="button"
                                onClick={() => {
                                  haptics.tap();
                                  onLinkSlotToSeries(slot.id, null);
                                }}
                                className="ios-glass-control tactile-press inline-flex min-h-[32px] items-center gap-1 rounded-full px-2.5 text-[10.5px] font-semibold"
                              >
                                <Unlink className="h-3 w-3" />
                                <span>Detach</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveSessionFromSeries(slot)}
                              className="ios-glass-control tactile-press inline-flex min-h-[32px] items-center gap-1 rounded-full px-2.5 text-[10.5px] font-semibold text-orange-600 dark:text-orange-300"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Remove</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </LiquidAccordion>
                  </div>
                );
              };

              if (!hasSeasons) {
                return (
                  <div className="space-y-2.5">
                    {computed.sessions.map((sObj, idx) => renderSessionCard(sObj, idx))}
                  </div>
                );
              }

              const unassignedSessions = computed.sessions
                .map((sObj, idx) => ({ sObj, idx }))
                .filter(({ sObj }) => !sObj.slot.seasonId || !seasonById.has(sObj.slot.seasonId));

              return (
                <div className="space-y-3">
                  {seasons.map((season, sArrIdx) => {
                    const seasonColor = season.colorTheme || seriesAccentHex;
                    const seasonSessions = computed.sessions
                      .map((sObj, idx) => ({ sObj, idx }))
                      .filter(({ sObj }) => sObj.slot.seasonId === season.id);
                    const doneCnt = seasonSessions.filter(({ sObj }) => sObj.isDone).length;
                    const queuedOrders = seasonSessions
                      .filter(({ sObj }) => sObj.isQueued && !sObj.isDone)
                      .map(({ sObj }) => sObj.orderNum);
                    const pct =
                      seasonSessions.length > 0
                        ? Math.round((doneCnt / seasonSessions.length) * 100)
                        : 0;
                    const isCollapsed = Boolean(collapsedSeasonIds[season.id]);
                    const focusedUnit = season.unitId ? findSyllabusUnit(season.unitId) : null;

                    return (
                      <div
                        key={season.id}
                        className="ios-glass overflow-hidden rounded-[28px] border shadow-sm"
                        style={{
                          borderColor: hexToRgba(seasonColor, 0.36),
                        }}
                      >
                        {/* Collapsible Season Header */}
                        <div className="flex items-center gap-2 p-3 sm:p-3.5">
                          <button
                            type="button"
                            onClick={() => {
                              haptics.tick();
                              setCollapsedSeasonIds((prev) => ({
                                ...prev,
                                [season.id]: !prev[season.id],
                              }));
                            }}
                            aria-expanded={!isCollapsed}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <span
                              className="h-8 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: seasonColor }}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-sm font-extrabold tracking-tight text-[#07142B] dark:text-white">
                                  {season.title}
                                </span>
                                {focusedUnit && (
                                  <span
                                    className="rounded-full px-2 py-0.5 text-[9.5px] font-bold"
                                    style={{
                                      backgroundColor: hexToRgba(seasonColor, 0.16),
                                      color: seasonColor,
                                    }}
                                  >
                                    {focusedUnit.code}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex items-center gap-2">
                                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#0B234A]/10 dark:bg-white/15">
                                  <div
                                    className="h-full rounded-full transition-all duration-300"
                                    style={{
                                      width: `${pct}%`,
                                      backgroundColor: pct === 100 ? '#10B981' : seasonColor,
                                    }}
                                  />
                                </div>
                                <span className="tabular-nums text-[10.5px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                                  {seasonSessions.length === 0
                                    ? 'No sessions yet'
                                    : `${doneCnt}/${seasonSessions.length} done${
                                        queuedOrders.length > 0 ? ` · ${queuedOrders.length} queued` : ''
                                      }`}
                                </span>
                              </div>
                            </div>
                          </button>

                          {/* Info Button next to Season */}
                          <button
                            type="button"
                            onClick={() => {
                              haptics.tick();
                              setSeasonInfoId(season.id);
                            }}
                            aria-label={`${season.title} details`}
                            title="Season details & settings"
                            className="ios-glass-control tactile-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#0B234A]/80 dark:text-sky-100"
                          >
                            <Info className="h-4 w-4" />
                          </button>

                          {/* Collapse / Expand Chevron */}
                          <button
                            type="button"
                            onClick={() => {
                              haptics.tick();
                              setCollapsedSeasonIds((prev) => ({
                                ...prev,
                                [season.id]: !prev[season.id],
                              }));
                            }}
                            aria-label={isCollapsed ? `Expand ${season.title}` : `Collapse ${season.title}`}
                            className="ios-glass-control tactile-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#0B234A]/75 dark:text-sky-200/80"
                          >
                            {isCollapsed ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronUp className="h-4 w-4" />
                            )}
                          </button>
                        </div>

                        <LiquidAccordion open={!isCollapsed}>
                          <div className="space-y-2.5 border-t border-white/40 px-2.5 pb-3 pt-2.5 dark:border-sky-300/15 sm:px-3">
                            {seasonSessions.length === 0 ? (
                              <p className="rounded-2xl border border-dashed border-[#0B234A]/18 px-3 py-3 text-center text-xs text-[#0B234A]/65 dark:border-sky-300/20 dark:text-sky-200/70">
                                Empty season — tap “+ Session” below to add Session 1 to Season {sArrIdx + 1}.
                              </p>
                            ) : (
                              seasonSessions.map(({ sObj, idx }, localIdx) =>
                                renderSessionCard(sObj, idx, localIdx + 1),
                              )
                            )}

                            {/* Season Footer Actions */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {onAddSlot && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAddMixedSession(
                                      'study',
                                      task.defaultSessionMins || 60,
                                      undefined,
                                      season.id,
                                    )
                                  }
                                  className="ios-glass-control tactile-press inline-flex min-h-[34px] items-center gap-1 rounded-full px-3 text-[11px] font-semibold"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  <span>Add Session {seasonSessions.length + 1}</span>
                                </button>
                              )}
                              {task.status === 'active' &&
                                onSuggestAllOpenDays &&
                                queuedOrders.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      haptics.tap();
                                      if (queuedOrders.length === 1) {
                                        const one = seasonSessions.find(
                                          ({ sObj }) => sObj.orderNum === queuedOrders[0],
                                        )?.sObj;
                                        onSuggestSlot(task, queuedOrders[0], one?.slot);
                                      } else {
                                        onSuggestAllOpenDays(task, queuedOrders);
                                      }
                                    }}
                                    className="ios-glass-control tactile-press inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold text-blue-700 dark:text-cyan-300"
                                  >
                                    <Sparkles className="h-3 w-3" />
                                    <span>
                                      Auto-Fit {queuedOrders.length} in {season.title}
                                    </span>
                                  </button>
                                )}
                            </div>
                          </div>
                        </LiquidAccordion>
                      </div>
                    );
                  })}

                  {/* Unassigned Sessions (if any exist without a seasonId) */}
                  {unassignedSessions.length > 0 && (
                    <div className="ios-glass rounded-[26px] border border-dashed border-[#0B234A]/25 p-3 dark:border-sky-300/25">
                      <p className="mb-2 px-1 text-xs font-bold text-[#0B234A]/70 dark:text-sky-200/75">
                        Unassigned Sessions ({unassignedSessions.length})
                      </p>
                      <div className="space-y-2.5">
                        {unassignedSessions.map(({ sObj, idx }) => renderSessionCard(sObj, idx))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Mixed-Mode Chemistry Quick-Add Strip (#Solution for adding Revision/Study/Questions inside any Series) */}
            {onAddSlot && (
              <div className="ios-glass rounded-[24px] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#0B234A]/75 dark:text-sky-200/80">
                    + Quick Add Mixed Session
                  </span>
                  <button
                    type="button"
                    onClick={handleAddCoverPipeline}
                    className="rounded-full bg-gradient-to-r from-sky-600 to-teal-500 px-3 py-1 text-[10.5px] font-bold text-white shadow-sm"
                  >
                    + Cover Pipeline (Rec → Rev → Qs)
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(
                    [
                      { k: 'recording', lbl: '+ Recording', dur: 120 },
                      { k: 'revision', lbl: '+ Revision', dur: 45 },
                      { k: 'study', lbl: '+ Study', dur: 60 },
                      { k: 'questions', lbl: '+ Questions', dur: 60 },
                      { k: 'discussion', lbl: '+ Discussion', dur: 45 },
                      { k: 'live', lbl: '+ Live Class', dur: 90 },
                    ] as Array<{ k: SessionKind; lbl: string; dur: number }>
                  ).map((item) => (
                    <button
                      key={item.k}
                      type="button"
                      onClick={() => handleAddMixedSession(item.k, item.dur)}
                      className="ios-glass-control tactile-press inline-flex min-h-[34px] items-center gap-1 rounded-full px-3 text-[11px] font-semibold"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{item.lbl.replace('+ ', '')}</span>
                    </button>
                  ))}
                  {onLinkSlotToSeries && computed.linkableStandalone.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        setLinkPickerOpen(true);
                      }}
                      className="ios-glass-control tactile-press inline-flex min-h-[34px] items-center gap-1 rounded-full px-3 text-[11px] font-semibold text-blue-700 dark:text-cyan-300"
                    >
                      <Link2 className="h-3 w-3" />
                      <span>Link Existing ({computed.linkableStandalone.length})</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* 3. SECONDARY SECTION (Notes & Backlog | Series Details) */}
          <section className="ios-glass rounded-[28px] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <LiquidSegmentedControl
                options={[
                  { id: 'notes', label: 'Notes & Backlog' },
                  { id: 'settings', label: 'Series Details' },
                ]}
                value={lowerTab}
                onChange={(val) => setLowerTab(val)}
                size="md"
                className="min-w-[230px]"
              />

              {computed.unit && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.success();
                    onToggleUnitCovered(computed.unit!.id);
                  }}
                  className={`tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap ${
                    computed.unitCovered
                      ? 'bg-emerald-500 text-white'
                      : 'ios-glass-control text-blue-700 dark:text-cyan-300'
                  }`}
                >
                  {computed.unitCovered ? (
                    <>
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                      <span>{computed.unit.code} Covered</span>
                    </>
                  ) : (
                    <>
                      <Award className="h-3.5 w-3.5" />
                      <span>Mark {computed.unit.code} Covered</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {lowerTab === 'notes' ? (
              <div className="mt-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                    Series Backlog ({openBacklog.length} open)
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handlePullFromUnit}
                      className="ios-glass-control rounded-full px-2.5 py-1 text-[10.5px] font-semibold text-blue-700 dark:text-cyan-300"
                    >
                      + Pull from Unit
                    </button>
                    {openBacklog.length > 0 && computed.sessions.some((s) => !s.isDone) && onUpdateSlot && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDistributeBacklog('count')}
                          className="ios-glass-control rounded-full px-2.5 py-1 text-[10.5px] font-semibold"
                        >
                          Distribute (Count)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDistributeBacklog('minutes')}
                          className="ios-glass-control rounded-full px-2.5 py-1 text-[10.5px] font-semibold"
                        >
                          Distribute (Mins)
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {openBacklog.length === 0 && doneBacklog.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-[#0B234A]/20 px-4 py-3 text-center text-xs text-[#0B234A]/65 dark:border-sky-300/20 dark:text-sky-200/70">
                    Backlog clear — add unscheduled topics below or tap “Pull from Unit”.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {openBacklog.map((item) => (
                      <div
                        key={item.id}
                        className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3.5 py-1.5"
                      >
                        <div className="flex min-h-[34px] min-w-0 flex-1 items-center gap-2.5">
                          <SeriesCheckButton
                            done={item.done}
                            styleType={activeChecklistStyle}
                            accentHex={seriesAccentHex}
                            onClick={() => handleToggleGeneralItem(item.id, item.done)}
                            ariaLabel={`Toggle ${item.text}`}
                          />
                          <button
                            type="button"
                            onClick={() => handleToggleGeneralItem(item.id, item.done)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <span className="block truncate text-xs font-medium">{item.text}</span>
                          </button>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {computed.sessions.length > 0 && onUpdateSlot && (
                            <button
                              type="button"
                              onClick={() => {
                                haptics.tick();
                                setAssignBacklogItem(item);
                              }}
                              className="rounded-full bg-blue-500/15 px-2.5 py-1 text-[10.5px] font-bold text-blue-700 dark:text-cyan-300 whitespace-nowrap"
                            >
                              → S#
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTask({
                                ...task,
                                checklist: (task.checklist ?? []).filter((c) => c.id !== item.id),
                              })
                            }
                            aria-label="Remove item"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#0B234A]/50 hover:text-amber-600 dark:text-sky-200/50"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}

                    {doneBacklog.length > 0 && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            setDoneBacklogExpanded((v) => !v);
                          }}
                          aria-expanded={doneBacklogExpanded}
                          className="inline-flex items-center gap-1 rounded-full px-1.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                        >
                          {doneBacklogExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                          <span>Done ({doneBacklog.length})</span>
                        </button>
                        {doneBacklogExpanded && (
                          <div className="mt-1.5 space-y-1">
                            {doneBacklog.map((item) => (
                              <div
                                key={item.id}
                                className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3.5 py-1 opacity-60"
                              >
                                <button
                                  type="button"
                                  onClick={() => handleToggleGeneralItem(item.id, item.done)}
                                  className="flex min-h-[30px] flex-1 items-center gap-2 text-left text-xs line-through"
                                >
                                  <Check className="h-3 w-3 text-emerald-500" />
                                  <span className="truncate">{item.text}</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={generalDraft}
                    onChange={(e) => setGeneralDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && generalDraft.trim()) {
                        e.preventDefault();
                        handleAddGeneralTask();
                      }
                    }}
                    placeholder="Add series backlog sub-topic..."
                    className="ios-glass-control min-h-[40px] flex-1 rounded-full px-4 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                  />
                  <button
                    type="button"
                    onClick={handleAddGeneralTask}
                    disabled={!generalDraft.trim()}
                    className="ios-glass-control tactile-press min-h-[40px] rounded-full px-4 text-xs font-semibold disabled:opacity-45"
                  >
                    Add
                  </button>
                </div>

                <textarea
                  rows={3}
                  value={task.notes}
                  onChange={(e) => onUpdateTask({ ...task, notes: e.target.value })}
                  placeholder="Series study notes, syllabus goals, or key references..."
                  className="ios-glass-control w-full rounded-[22px] px-4 py-3 text-xs focus:outline-none"
                />
              </div>
            ) : (
              <div className="mt-3.5 space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                    Series Name
                  </label>
                  <input
                    type="text"
                    value={task.title}
                    onChange={(e) => onUpdateTask({ ...task, title: e.target.value })}
                    className="ios-glass-control mt-1 min-h-[42px] w-full rounded-full px-4 text-xs font-semibold focus:outline-none"
                  />
                </div>

                {/* Custom Series Theme Swatch & Checklist Style (#31, #32) */}
                <div className="space-y-3.5">
                  <div className="rounded-[22px] border border-white/40 bg-white/25 p-3.5 dark:border-sky-300/15 dark:bg-sky-950/25">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="block text-[11.5px] font-bold text-[#07142B] dark:text-white">
                          Series Accent Color
                        </label>
                        <p className="text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                          Styles card glow, progress bars, rings, buttons &amp; checkmarks
                        </p>
                      </div>
                      {task.colorTheme && (
                        <button
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            onUpdateTask({ ...task, colorTheme: undefined });
                          }}
                          className="ios-glass-control rounded-full px-2.5 py-1 text-[10.5px] font-semibold text-[#0B234A]/80 dark:text-sky-100"
                        >
                          Use Subject Color
                        </button>
                      )}
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {SERIES_COLOR_SWATCHES.map((hex) => {
                        const selected = task.colorTheme?.toLowerCase() === hex.toLowerCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => {
                              haptics.tick();
                              onUpdateTask({
                                ...task,
                                colorTheme: selected ? undefined : hex,
                              });
                            }}
                            aria-label={`Set series color ${hex}`}
                            className={`relative h-8 w-8 rounded-full border-2 transition-transform duration-150 active:scale-90 ${
                              selected ? 'scale-110 border-white shadow-md' : 'border-white/55'
                            }`}
                            style={{
                              backgroundColor: hex,
                              boxShadow: selected
                                ? `0 0 0 2px ${hex}, 0 6px 14px ${hexToRgba(hex, 0.45)}`
                                : undefined,
                            }}
                          >
                            {selected && (
                              <Check className="mx-auto h-3.5 w-3.5 stroke-[3] text-white" />
                            )}
                          </button>
                        );
                      })}
                      <label
                        title="Pick any custom color"
                        className="ios-glass-control relative flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[10.5px] font-bold"
                      >
                        <span
                          className="h-4 w-4 rounded-full border border-white/70"
                          style={{ backgroundColor: seriesAccentHex }}
                        />
                        <span>Custom</span>
                        <input
                          type="color"
                          value={seriesAccentHex}
                          onChange={(e) =>
                            onUpdateTask({ ...task, colorTheme: e.target.value })
                          }
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-[22px] border border-white/40 bg-white/25 p-3.5 dark:border-sky-300/15 dark:bg-sky-950/25">
                    <div>
                      <label className="block text-[11.5px] font-bold text-[#07142B] dark:text-white">
                        Checklist Glyph Style
                      </label>
                      <div className="mt-2 grid grid-cols-4 gap-1.5">
                        {CHECKLIST_STYLE_OPTIONS.map((opt) => {
                          const active = activeChecklistStyle === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                haptics.tick();
                                onUpdateTask({ ...task, checklistStyle: opt.id });
                              }}
                              className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-[18px] border px-1 py-1.5 text-[10px] font-bold transition-all active:scale-95 ${
                                active
                                  ? 'bg-white/65 shadow-sm dark:bg-sky-950/65'
                                  : 'border-white/35 bg-white/20 text-[#0B234A]/75 dark:border-sky-300/15 dark:bg-sky-950/20 dark:text-sky-200/75'
                              }`}
                              style={
                                active
                                  ? {
                                      borderColor: hexToRgba(seriesAccentHex, 0.7),
                                      color: seriesAccentHex,
                                      boxShadow: `0 4px 12px ${hexToRgba(seriesAccentHex, 0.22)}`,
                                    }
                                  : undefined
                              }
                            >
                              <span className="pointer-events-none flex items-center justify-center">
                                <SeriesCheckButton
                                  done={active}
                                  styleType={opt.id}
                                  accentHex={seriesAccentHex}
                                  size="sm"
                                  onClick={() => {}}
                                />
                              </span>
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11.5px] font-bold text-[#07142B] dark:text-white">
                        When Checked Off
                      </label>
                      <div className="mt-2 grid grid-cols-3 gap-1.5">
                        {CHECKED_TREATMENT_OPTIONS.map((opt) => {
                          const active = activeCheckedTreatment === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                haptics.tick();
                                onUpdateTask({ ...task, checkedTreatment: opt.id });
                              }}
                              className={`min-h-[34px] rounded-full border px-2 text-[10.5px] font-bold transition-all active:scale-95 ${
                                active
                                  ? 'border-transparent text-white shadow-sm'
                                  : 'border-white/40 bg-white/25 text-[#0B234A]/80 dark:border-sky-300/15 dark:bg-sky-950/25 dark:text-sky-200/80'
                              }`}
                              style={active ? { backgroundColor: seriesAccentHex } : undefined}
                            >
                              {opt.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Interactive Live Preview */}
                    <div
                      className="flex items-center justify-between gap-2 rounded-[18px] border border-white/40 bg-white/35 px-3 py-2 transition-all dark:border-sky-300/15 dark:bg-sky-950/35"
                      style={
                        previewCheckDone && activeCheckedTreatment === 'tint'
                          ? {
                              backgroundColor: hexToRgba(seriesAccentHex, 0.16),
                              borderColor: hexToRgba(seriesAccentHex, 0.45),
                            }
                          : undefined
                      }
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <SeriesCheckButton
                          done={previewCheckDone}
                          styleType={activeChecklistStyle}
                          accentHex={seriesAccentHex}
                          onClick={() => {
                            haptics.tick();
                            setPreviewCheckDone((v) => !v);
                          }}
                          ariaLabel="Toggle live checklist preview"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            setPreviewCheckDone((v) => !v);
                          }}
                          className="min-w-0 text-left"
                        >
                          <span
                            className={`block truncate text-xs transition-all ${getCheckedLabelClass(
                              activeCheckedTreatment,
                              previewCheckDone,
                            )}`}
                            style={
                              previewCheckDone && activeCheckedTreatment === 'tint'
                                ? { color: seriesAccentHex }
                                : undefined
                            }
                          >
                            Live preview — tap to test
                          </span>
                        </button>
                      </div>
                      <span className="shrink-0 text-[9.5px] font-bold uppercase tracking-wide opacity-55">
                        Preview
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                      Series Focus
                    </label>
                    <div className="ios-glass-control mt-1 grid grid-cols-3 gap-1 rounded-full p-1">
                      {(
                        [
                          { id: 'task', label: 'Unit / Topic' },
                          { id: 'homework', label: 'Homework' },
                          { id: 'missed', label: 'Catch-Up' },
                        ] as const
                      ).map((opt) => {
                        const active =
                          opt.id === 'task'
                            ? task.kind !== 'homework' && task.kind !== 'missed'
                            : task.kind === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              haptics.tick();
                              onUpdateTask({ ...task, kind: opt.id });
                            }}
                            className={`min-h-[32px] rounded-full text-[11px] font-semibold transition-colors ${
                              active
                                ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                                : 'text-[#0B234A]/75 dark:text-sky-200/80'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {(SYLLABUS_UNITS[task.subject] ?? []).length > 0 && (
                    <div>
                      <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                        Syllabus Unit
                      </label>
                      <select
                        value={task.unitId ?? ''}
                        onChange={(e) =>
                          onUpdateTask({ ...task, unitId: e.target.value || undefined })
                        }
                        className="ios-glass-control mt-1 min-h-[42px] w-full rounded-full px-3.5 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                      >
                        <option value="" className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white">
                          No Syllabus Unit
                        </option>
                        {(SYLLABUS_UNITS[task.subject] ?? []).map((u) => (
                          <option
                            key={u.id}
                            value={u.id}
                            className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                          >
                            {u.code}: {u.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Deadline with Live Sync Propagation (#8) */}
                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                      Deadline (Syncs to Unlocked Sessions)
                    </label>
                    {task.deadlineISO && (
                      <button
                        type="button"
                        onClick={() =>
                          handleSyncMetadataField(
                            { ...task, deadlineISO: undefined },
                            'Cleared Deadline',
                            { deadlineISO: undefined },
                          )
                        }
                        className="text-[11px] font-semibold text-orange-600 dark:text-orange-300"
                      >
                        Set No Deadline
                      </button>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleSyncMetadataField(
                          { ...task, deadlineISO: addDaysISO(todayISO, 3) },
                          'Deadline (+3d)',
                          { deadlineISO: addDaysISO(todayISO, 3) },
                        )
                      }
                      className="ios-glass-control min-h-[34px] rounded-full px-3 text-[11px] font-semibold"
                    >
                      3 Days
                    </button>
                    <input
                      type="date"
                      value={task.deadlineISO ?? ''}
                      min={todayISO}
                      onChange={(e) => {
                        const val = e.target.value || undefined;
                        handleSyncMetadataField(
                          { ...task, deadlineISO: val },
                          'Deadline',
                          { deadlineISO: val },
                        );
                      }}
                      className="ios-glass-control tabular-nums min-h-[36px] flex-1 rounded-full px-3 text-xs font-semibold focus:outline-none"
                    />
                  </div>
                </div>

                {/* Recurring Cadence (#4) & Target Mins */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                      {task.kind === 'revision-loop' ? 'Weekly Revival Cadence' : 'Recurring Cadence'}
                    </label>
                    <select
                      value={task.recurrencePattern ?? 'none'}
                      onChange={(e) =>
                        onUpdateTask({
                          ...task,
                          recurrencePattern: e.target.value as SeriesRecurrencePattern,
                        })
                      }
                      className="ios-glass-control mt-1 min-h-[40px] w-full rounded-full px-3.5 text-xs font-semibold"
                    >
                      <option value="none">
                        {task.kind === 'revision-loop' ? 'One-Off Cycle (Ends after 7d)' : 'One-off Series'}
                      </option>
                      <option value="weekly">
                        {task.kind === 'revision-loop' ? 'Auto-Revive Weekly (4 passes/wk)' : 'Clone Weekly'}
                      </option>
                      <option value="biweekly">
                        {task.kind === 'revision-loop' ? 'Auto-Revive Biweekly' : 'Clone Biweekly'}
                      </option>
                      <option value="week-a">
                        {task.kind === 'revision-loop' ? 'Auto-Revive Week A (Bio+Chem)' : 'Sync Week A (Bio+Chem)'}
                      </option>
                      <option value="week-b">
                        {task.kind === 'revision-loop' ? 'Auto-Revive Week B (Chem-Only)' : 'Sync Week B (Chem-Only)'}
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                      Priority
                    </label>
                    <div className="ios-glass-control mt-1 grid grid-cols-4 gap-1 rounded-full p-1">
                      {(['low', 'medium', 'high', 'urgent'] as TaskImportance[]).map((impKey) => (
                        <button
                          key={impKey}
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            handleSyncMetadataField(
                              { ...task, importance: impKey },
                              'Priority',
                              { importance: impKey },
                            );
                          }}
                          className={`min-h-[32px] rounded-full text-[10.5px] font-semibold transition-colors ${
                            (task.importance ?? 'medium') === impKey
                              ? IMPORTANCE_META[impKey].activeClass
                              : IMPORTANCE_META[impKey].text
                          }`}
                        >
                          {IMPORTANCE_META[impKey].short}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {onSaveAsTemplate && (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.success();
                      onSaveAsTemplate(
                        task,
                        computed.sessions.map((s) => s.slot),
                      );
                      setSyncNotice('Saved series layout to "My Templates".');
                      scheduleTimeout(() => setSyncNotice(null), 3500);
                    }}
                    className="ios-glass-control tactile-press inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full text-xs font-semibold text-blue-700 dark:text-cyan-300"
                  >
                    <BookmarkPlus className="h-4 w-4" />
                    <span>Save Series Layout as Template</span>
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Backlog → Session Bottom-Sheet Picker (#21) */}
      <CrystalSheet
        open={assignBacklogItem !== null}
        onClose={() => setAssignBacklogItem(null)}
        zIndexClass="z-[72]"
        maxWidthClass="max-w-sm"
      >
        {assignBacklogItem && (
          <>
            <h3 className="text-base font-bold">Move Item into Session</h3>
            <p className="mt-0.5 truncate text-xs text-[#0B234A]/70 dark:text-sky-200/75">
              {assignBacklogItem.text}
            </p>
            <div className="mt-3 space-y-1.5">
              {computed.sessions.map((s) => (
                <button
                  key={`pick-s-${s.slot.id}`}
                  type="button"
                  onClick={() => {
                    if (!onUpdateSlot) return;
                    haptics.success();
                    onUpdateSlot({
                      ...s.slot,
                      checklist: [...(s.slot.checklist ?? []), assignBacklogItem],
                    });
                    onUpdateTask({
                      ...task,
                      checklist: (task.checklist ?? []).filter((c) => c.id !== assignBacklogItem.id),
                    });
                    setAssignBacklogItem(null);
                    setSelectedSessionId(s.slot.id);
                  }}
                  className="ios-glass-control flex min-h-[44px] w-full items-center justify-between rounded-2xl px-3.5 text-xs font-semibold"
                >
                  <span className="truncate">
                    S{s.orderNum} · {s.slot.title}
                  </span>
                  <span className="shrink-0 text-blue-700 dark:text-cyan-300">+ Assign</span>
                </button>
              ))}
            </div>
          </>
        )}
      </CrystalSheet>

      {/* Move Task / Sub-task Between Sessions Picker Sheet */}
      <CrystalSheet
        open={moveChecklistTarget !== null}
        onClose={() => setMoveChecklistTarget(null)}
        zIndexClass="z-[72]"
        maxWidthClass="max-w-sm"
      >
        {moveChecklistTarget && (
          <>
            <h3 className="text-base font-bold">Move to Another Session</h3>
            <p className="mt-0.5 truncate text-xs text-[#0B234A]/70 dark:text-sky-200/75">
              {moveChecklistTarget.label}
            </p>
            <div className="mt-3 space-y-1.5">
              {computed.sessions
                .filter((s) => s.slot.id !== moveChecklistTarget.sourceSlotId)
                .map((s) => (
                  <button
                    key={`move-to-${s.slot.id}`}
                    type="button"
                    onClick={() => {
                      handleExecuteMoveToSession(moveChecklistTarget, s.slot.id);
                      setMoveChecklistTarget(null);
                    }}
                    className="ios-glass-control flex min-h-[44px] w-full items-center justify-between rounded-2xl px-3.5 text-xs font-semibold"
                  >
                    <span className="truncate">
                      S{s.orderNum} · {s.slot.title}
                    </span>
                    <span className="shrink-0 text-blue-700 dark:text-cyan-300">Move →</span>
                  </button>
                ))}
            </div>
          </>
        )}
      </CrystalSheet>

      {/* Season Info & Settings Sheet (v8.1.0) */}
      <CrystalSheet
        open={seasonInfoId !== null && Boolean(seasonById.get(seasonInfoId))}
        onClose={() => setSeasonInfoId(null)}
        zIndexClass="z-[74]"
        maxWidthClass="max-w-sm"
      >
        {(() => {
          const activeSeason = seasonInfoId ? seasonById.get(seasonInfoId) : undefined;
          if (!activeSeason) return null;
          const sColor = activeSeason.colorTheme || seriesAccentHex;
          const sSessions = computed.sessions.filter((s) => s.slot.seasonId === activeSeason.id);
          const sTotal = sSessions.length;
          const sDone = sSessions.filter((s) => s.isDone).length;
          const sQueued = sSessions.filter((s) => s.isQueued && !s.isDone).length;
          const sScheduled = sTotal - sQueued;
          const sPlannedMins = sSessions.reduce((acc, s) => acc + s.durationMins, 0);
          const sLoggedMins = sSessions.reduce(
            (acc, s) => acc + (s.isDone ? s.durationMins : s.entry?.loggedMins ?? 0),
            0,
          );
          const sDates = sSessions
            .map((s) => s.entry?.dateISO ?? s.slot.specificDateISO)
            .filter((d): d is string => Boolean(d))
            .sort();
          const sPct = sTotal > 0 ? Math.round((sDone / sTotal) * 100) : 0;
          const subjectUnits = SYLLABUS_UNITS[task.subject] ?? [];
          const sQueuedOrders = sSessions
            .filter((s) => s.isQueued && !s.isDone)
            .map((s) => s.orderNum);

          return (
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: sColor }}
                    />
                    <h3 className="truncate text-base font-extrabold text-[#07142B] dark:text-white">
                      {activeSeason.title}
                    </h3>
                  </div>
                  <p className="mt-0.5 text-[11px] font-medium text-[#0B234A]/68 dark:text-sky-200/72">
                    Season details, focused unit &amp; progress
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSeasonInfoId(null)}
                  aria-label="Close season info"
                  className="ios-glass-control inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Season Stats Grid */}
              <div className="grid grid-cols-2 gap-2">
                <div className="ios-glass-control rounded-2xl p-2.5 text-center">
                  <p className="tabular-nums text-lg font-extrabold" style={{ color: sColor }}>
                    {sTotal}
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#0B234A]/60 dark:text-sky-200/65">
                    Sessions ({sDone} done)
                  </p>
                </div>
                <div className="ios-glass-control rounded-2xl p-2.5 text-center">
                  <p className="tabular-nums text-lg font-extrabold text-[#07142B] dark:text-white">
                    {sScheduled}/{sTotal}
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#0B234A]/60 dark:text-sky-200/65">
                    Scheduled ({sQueued} queued)
                  </p>
                </div>
                <div className="ios-glass-control rounded-2xl p-2.5 text-center">
                  <p className="tabular-nums text-sm font-extrabold text-[#07142B] dark:text-white">
                    {formatDuration(sPlannedMins)}
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#0B234A]/60 dark:text-sky-200/65">
                    Planned Time
                  </p>
                </div>
                <div className="ios-glass-control rounded-2xl p-2.5 text-center">
                  <p className="tabular-nums text-sm font-extrabold text-emerald-600 dark:text-emerald-300">
                    {formatDuration(sLoggedMins)} ({sPct}%)
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#0B234A]/60 dark:text-sky-200/65">
                    Completed
                  </p>
                </div>
              </div>

              {/* Date Range */}
              <div className="ios-glass-control flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                  Date Span
                </span>
                <span className="tabular-nums font-bold text-[#07142B] dark:text-white">
                  {sDates.length === 0
                    ? 'Not scheduled yet'
                    : sDates[0] === sDates[sDates.length - 1]
                      ? formatShortDateISO(sDates[0])
                      : `${formatShortDateISO(sDates[0])} → ${formatShortDateISO(sDates[sDates.length - 1])}`}
                </span>
              </div>

              {/* Editable Title & Focus Goal */}
              <div className="space-y-2">
                <div>
                  <label className="block text-[10.5px] font-bold uppercase tracking-wide text-[#0B234A]/60 dark:text-sky-200/65">
                    Season Title
                  </label>
                  <input
                    type="text"
                    value={activeSeason.title}
                    onChange={(e) =>
                      handleUpdateSeason({ ...activeSeason, title: e.target.value })
                    }
                    className="ios-glass-control mt-1 min-h-[38px] w-full rounded-full px-3.5 text-xs font-semibold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold uppercase tracking-wide text-[#0B234A]/60 dark:text-sky-200/65">
                    Focus Goal
                  </label>
                  <input
                    type="text"
                    value={activeSeason.subtitle ?? ''}
                    onChange={(e) =>
                      handleUpdateSeason({
                        ...activeSeason,
                        subtitle: e.target.value || undefined,
                      })
                    }
                    placeholder="Goal for this season..."
                    className="ios-glass-control mt-1 min-h-[38px] w-full rounded-full px-3.5 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold uppercase tracking-wide text-[#0B234A]/60 dark:text-sky-200/65">
                    Focused Unit
                  </label>
                  <select
                    value={activeSeason.unitId ?? ''}
                    onChange={(e) =>
                      handleUpdateSeason({
                        ...activeSeason,
                        unitId: e.target.value || undefined,
                      })
                    }
                    className="ios-glass-control mt-1 min-h-[38px] w-full rounded-full px-3.5 text-xs font-semibold focus:outline-none"
                  >
                    <option value="">No specific unit</option>
                    {subjectUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.code} · {u.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold uppercase tracking-wide text-[#0B234A]/60 dark:text-sky-200/65">
                    Season Color
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {SERIES_COLOR_SWATCHES.map((hex) => {
                      const picked = (activeSeason.colorTheme || seriesAccentHex) === hex;
                      return (
                        <button
                          key={`sn-clr-${hex}`}
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            handleUpdateSeason({ ...activeSeason, colorTheme: hex });
                          }}
                          style={{ backgroundColor: hex }}
                          aria-label={`Set season color ${hex}`}
                          className={`h-7 w-7 rounded-full transition-transform ${
                            picked ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-slate-900/20' : ''
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {task.status === 'active' &&
                  onSuggestAllOpenDays &&
                  sQueuedOrders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        setSeasonInfoId(null);
                        if (sQueuedOrders.length === 1) {
                          const one = sSessions.find((x) => x.orderNum === sQueuedOrders[0]);
                          onSuggestSlot(task, sQueuedOrders[0], one?.slot);
                        } else {
                          onSuggestAllOpenDays(task, sQueuedOrders);
                        }
                      }}
                      className="tactile-press inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full bg-blue-600 px-3.5 text-xs font-bold text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Auto-Fit {sQueuedOrders.length}</span>
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setSeasonDeleteTarget(activeSeason);
                  }}
                  className="tactile-press inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full bg-rose-500/15 px-3.5 text-xs font-bold text-rose-700 dark:bg-rose-500/22 dark:text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Season</span>
                </button>
              </div>
            </div>
          );
        })()}
      </CrystalSheet>

      {/* Delete Season Confirmation Sheet (v8.1.0) */}
      <CrystalSheet
        open={seasonDeleteTarget !== null}
        onClose={() => setSeasonDeleteTarget(null)}
        zIndexClass="z-[78]"
        maxWidthClass="max-w-sm"
      >
        {seasonDeleteTarget && (() => {
          const count = computed.sessions.filter(
            (s) => s.slot.seasonId === seasonDeleteTarget.id,
          ).length;
          return (
            <div className="space-y-3">
              <h3 className="text-base font-extrabold text-[#07142B] dark:text-white">
                Delete {seasonDeleteTarget.title}?
              </h3>
              <p className="text-xs leading-relaxed text-[#0B234A]/75 dark:text-sky-200/80">
                {count > 0
                  ? `This season has ${count} session${count === 1 ? '' : 's'}. Do you want to delete those sessions too, or keep them in the normal series & sessions structure?`
                  : 'This season is empty and will be removed.'}
              </p>
              <div className="space-y-2 pt-1">
                {count > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleDeleteSeasonWithSessions(seasonDeleteTarget)}
                      className="tactile-press flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-full bg-rose-600 px-4 text-xs font-bold text-white shadow-sm"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Yes, Delete Season &amp; {count} Session{count === 1 ? '' : 's'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSeasonKeepSessions(seasonDeleteTarget)}
                      className="ios-glass-control tactile-press flex min-h-[42px] w-full items-center justify-center rounded-full px-4 text-xs font-bold text-[#07142B] dark:text-white"
                    >
                      No, Keep Sessions (Normal Structure)
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleDeleteSeasonKeepSessions(seasonDeleteTarget)}
                    className="tactile-press flex min-h-[42px] w-full items-center justify-center rounded-full bg-rose-600 px-4 text-xs font-bold text-white shadow-sm"
                  >
                    Delete Empty Season
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSeasonDeleteTarget(null)}
                  className="flex min-h-[38px] w-full items-center justify-center rounded-full text-xs font-semibold text-[#0B234A]/65 dark:text-sky-200/70"
                >
                  Cancel
                </button>
              </div>
            </div>
          );
        })()}
      </CrystalSheet>

      {/* Floating Drag Ghost Pill when dragging task/subtask */}
      {draggingChecklistItem && dragPointerPos && (
        <div
          aria-hidden="true"
          style={{
            left: `${dragPointerPos.x + 12}px`,
            top: `${dragPointerPos.y - 22}px`,
          }}
          className="pointer-events-none fixed z-[80] max-w-[230px] truncate rounded-full border border-cyan-300 bg-blue-600/95 px-3 py-1.5 text-xs font-bold text-white shadow-2xl dark:bg-cyan-400 dark:text-[#04143B]"
        >
          {draggingChecklistItem.label}
        </div>
      )}

      {/* Completion Inference Confirm Sheet (#7) */}
      <CrystalSheet
        open={inferCompleteSlot !== null}
        onClose={() => setInferCompleteSlot(null)}
        zIndexClass="z-[73]"
        maxWidthClass="max-w-sm"
      >
        {inferCompleteSlot && (
          <>
            <h3 className="text-base font-bold">All Session Checkboxes Done!</h3>
            <p className="mt-1 text-xs text-[#0B234A]/75 dark:text-sky-200/80">
              Every item inside <b>{inferCompleteSlot.title}</b> is checked off. Mark this session complete now?
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setInferCompleteSlot(null)}
                className="ios-glass-control min-h-[42px] flex-1 rounded-full text-xs font-semibold"
              >
                Keep Open
              </button>
              <button
                type="button"
                onClick={() => {
                  haptics.success();
                  onToggleLinkedSlotComplete(inferCompleteSlot);
                  setInferCompleteSlot(null);
                }}
                className="min-h-[42px] flex-1 rounded-full bg-emerald-600 text-xs font-bold text-white"
              >
                Mark Complete
              </button>
            </div>
          </>
        )}
      </CrystalSheet>

      {/* Soft Dependency Warning Confirm Sheet (#5) */}
      <CrystalSheet
        open={prereqWarningPrompt !== null}
        onClose={() => setPrereqWarningPrompt(null)}
        zIndexClass="z-[73]"
        maxWidthClass="max-w-sm"
      >
        {prereqWarningPrompt && (
          <>
            <h3 className="text-base font-bold">Prerequisite Not Done Yet</h3>
            <p className="mt-1 text-xs text-[#0B234A]/75 dark:text-sky-200/80">
              {prereqWarningPrompt.blockers.map((b) => b.title).join(', ')} isn&apos;t completed yet. Are you sure you want to continue with <b>{prereqWarningPrompt.slot.title}</b>?
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setPrereqWarningPrompt(null)}
                className="ios-glass-control min-h-[42px] flex-1 rounded-full text-xs font-semibold"
              >
                Wait
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = prereqWarningPrompt;
                  setPrereqWarningPrompt(null);
                  if (target.action === 'complete') {
                    haptics.success();
                    onToggleLinkedSlotComplete(target.slot);
                  } else {
                    onStartFocusSession?.(target.slot);
                  }
                }}
                className="min-h-[42px] flex-1 rounded-full bg-amber-500 text-xs font-bold text-white"
              >
                Continue Anyway
              </button>
            </div>
          </>
        )}
      </CrystalSheet>

      {/* Wrap-Up Rescue Backlog Flow Confirm (#7) */}
      <CrystalSheet
        open={wrapUpPromptOpen}
        onClose={() => setWrapUpPromptOpen(false)}
        zIndexClass="z-[74]"
        maxWidthClass="max-w-sm"
      >
        <h3 className="text-base font-bold">Unfinished Backlog Left</h3>
        <p className="mt-1 text-xs text-[#0B234A]/75 dark:text-sky-200/80">
          You have {openBacklog.length} open backlog item{openBacklog.length === 1 ? '' : 's'}. Flow them into a clean &ldquo;{task.title} Wrap-up&rdquo; rescue Series?
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              setWrapUpPromptOpen(false);
              haptics.success();
              onCreateWrapUpRescueSeries?.(task, openBacklog);
              onUpdateTask({ ...task, status: 'completed' });
              setShareVictoryOpen(true);
            }}
            className="min-h-[44px] rounded-full bg-blue-600 text-xs font-bold text-white"
          >
            Complete &amp; Create Wrap-Up Rescue
          </button>
          <button
            type="button"
            onClick={() => {
              setWrapUpPromptOpen(false);
              haptics.success();
              onUpdateTask({ ...task, status: 'completed' });
              setShareVictoryOpen(true);
            }}
            className="ios-glass-control min-h-[42px] rounded-full text-xs font-semibold"
          >
            Just Complete Series
          </button>
        </div>
      </CrystalSheet>

      {/* Link Existing Standalone Session Sheet */}
      <CrystalSheet
        open={linkPickerOpen}
        onClose={() => setLinkPickerOpen(false)}
        zIndexClass="z-[70]"
        maxWidthClass="max-w-md"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold">Link Existing Session</h3>
            <p className="text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
              Connect a standalone session into {task.title}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLinkPickerOpen(false)}
            aria-label="Close link picker"
            className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <input
          type="text"
          value={linkSearch}
          onChange={(e) => setLinkSearch(e.target.value)}
          placeholder="Search sessions..."
          className="ios-glass-control mt-3 min-h-[42px] w-full rounded-full px-4 text-xs focus:outline-none"
        />

        <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
          {filteredLinkable.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#0B234A]/65 dark:text-sky-200/70">
              No standalone sessions match.
            </p>
          ) : (
            filteredLinkable.map((cand) => {
              const sMeta = SUBJECT_META[cand.subject] ?? SUBJECT_META.other;
              return (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => {
                    haptics.success();
                    onLinkSlotToSeries?.(cand.id, task.id);
                    setLinkPickerOpen(false);
                    setSelectedSessionId(cand.id);
                  }}
                  className="ios-glass-control tactile-press flex min-h-[48px] w-full items-center justify-between gap-2 rounded-[20px] px-3.5 py-2 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[#07142B] dark:text-white">
                      {cand.title}
                    </p>
                    <p className="truncate text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                      <span className={`font-semibold ${sMeta.text}`}>{sMeta.short}</span>
                      {' · '}
                      {formatSessionKindLabel(cand)}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-bold text-blue-700 dark:text-cyan-300">
                    + Link
                  </span>
                </button>
              );
            })
          )}
        </div>
      </CrystalSheet>

      {/* Shareable Series Completion Victory Card (#13) */}
      <SeriesShareCardModal
        open={shareVictoryOpen}
        task={task}
        sessionsCompleted={computed.completedSessionsCount}
        totalSessions={computed.totalSessions}
        totalMinutes={Math.max(stats.loggedMinutes, computed.momentum.completedMinutes)}
        cashEarnedUsd={computed.wrapUsd}
        rarity={computed.momentum.rarity}
        streakCount={computed.momentum.streakCount}
        onClose={() => setShareVictoryOpen(false)}
      />

      {/* Refined Fixed Glass Pinned Bottom Dock (#20) — Stays Fixed While Scrolling */}
      <div
        className="pointer-events-none fixed inset-x-3 z-30"
        style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        {dockScheduleMenuOpen && targetScheduleSession && (
          <div className="ios-glass-dock pointer-events-auto mx-auto mb-2 flex max-w-xs items-center justify-end gap-2 rounded-full p-1.5 shadow-xl">
            {onManualSlot && (
              <button
                type="button"
                onClick={() => {
                  setDockScheduleMenuOpen(false);
                  onManualSlot(task, targetScheduleSession.orderNum, targetScheduleSession.slot);
                }}
                className="ios-glass-control min-h-[38px] flex-1 rounded-full px-3 text-xs font-bold"
              >
                Manual Pick
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDockScheduleMenuOpen(false);
                onSuggestSlot(task, targetScheduleSession.orderNum, targetScheduleSession.slot);
              }}
              className={`min-h-[38px] flex-1 rounded-full px-3 text-xs font-bold text-white ${customColor ? '' : 'bg-blue-600'}`}
              style={customColor ? { backgroundColor: customColor } : undefined}
            >
              Auto Suggest
            </button>
          </div>
        )}

        <div className="ios-glass-dock ios-glass-prism-rim pointer-events-auto mx-auto flex max-w-2xl items-center gap-2 rounded-full p-2 shadow-2xl">
          <button
            type="button"
            onClick={() => {
              if (!confirmDelete) {
                haptics.tick();
                setConfirmDelete(true);
                scheduleTimeout(() => setConfirmDelete(false), 3000);
                return;
              }
              haptics.tap();
              onDeleteTask(task.id);
              onClose();
            }}
            aria-label={confirmDelete ? 'Confirm delete series' : 'Delete series'}
            className={`tactile-press inline-flex h-[46px] shrink-0 items-center justify-center gap-1 rounded-full transition-colors ${
              confirmDelete
                ? 'bg-amber-600 px-3 text-[11px] font-bold text-white shadow-md'
                : 'ios-glass-control w-[46px] text-amber-700 dark:text-amber-300'
            }`}
          >
            <Trash2 className="h-4 w-4 shrink-0" />
            {confirmDelete && <span className="whitespace-nowrap">Confirm?</span>}
          </button>

          {task.status === 'active' && targetScheduleSession && (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                setDockScheduleMenuOpen((v) => !v);
              }}
              className={`tactile-press inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r px-4 text-xs font-bold text-white shadow-lg whitespace-nowrap ${customColor ? '' : computed.stageTheme.ctaGrad}`}
              style={customCtaStyle}
            >
              <CalendarPlus className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {(() => {
                  const info = seasonLabelMap.get(targetScheduleSession.slot.id);
                  const lbl = info
                    ? `S${info.seasonNumber} · Session ${info.seasonSessionIndex}`
                    : `S${targetScheduleSession.orderNum}`;
                  return `Schedule ${lbl} · ${formatDuration(targetScheduleSession.durationMins)}`;
                })()}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleAttemptCompleteSeries}
            className={`tactile-press inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold shadow-lg whitespace-nowrap ${
              task.status === 'active'
                ? targetScheduleSession
                  ? 'bg-emerald-600 text-white shadow-emerald-600/25 dark:bg-emerald-500'
                  : 'flex-1 bg-emerald-600 text-white shadow-emerald-600/25 dark:bg-emerald-500'
                : 'ios-glass-control flex-1 text-[#07142B] dark:text-white'
            }`}
          >
            {task.status === 'active' ? (
              <>
                <Check className="h-4 w-4 stroke-[2.5]" />
                <span>Complete{computed.wrapUsd > 0 ? ` (${formatUsdCompact(computed.wrapUsd, true)})` : ''}</span>
              </>
            ) : (
              <>
                <RotateCcw className="h-4 w-4" />
                <span>Reopen Series</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
});
