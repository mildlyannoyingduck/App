import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarPlus,
  Check,
  ClipboardList,
  Clock,
  FileText,
  GripVertical,
  Inbox,
  Layers,
  Lock,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { CSSProperties, memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  IMPORTANCE_META,
  SESSION_KIND_META,
  SUBJECT_GLASS_CARD,
  SUBJECT_META,
  SYLLABUS_UNITS,
  findSyllabusUnit,
  formatSessionKindLabel,
  getSlotGlassClass,
  getSlotVisualMeta,
  resolveSlotSessionKind,
} from '../data/previewData';
import {
  AppearanceStudioConfig,
  CoreSubjectId,
  DayCompletionLog,
  FridayAnchor,
  FridayWeekMode,
  FridayWeekOverrides,
  ManagedClassEntry,
  MissedLessonItem,
  SeriesRecurrencePattern,
  SeriesTemplate,
  SessionKind,
  SlotSuggestion,
  StudyChecklistItem,
  StudyTask,
  SubjectId,
  TaskImportance,
  TimetableSlot,
} from '../types';
import {
  addDaysISO,
  formatDeadlineRelative,
  formatShortDateISO,
  getDayOfWeek,
  getTodayISO,
  getWeekDaysForOffset,
  parseISODateLocal,
} from '../utils/dateUtils';
import { countChecklistProgress } from '../utils/checklistUtils';
import { formatUsdCompact } from '../utils/exchangeRate';
import { haptics } from '../utils/haptics';
import { minutesToHHMM } from '../utils/schedulerEngine';
import { computeSelfStudyEarningsForSession, computeSlotCashPreview } from '../utils/wealthEngine';
import { evaluateSeriesMomentum, getSubjectMasteryTier } from '../utils/seriesAnalytics';
import {
  BUILTIN_SERIES_TEMPLATES,
  applyTemplateVariables,
  buildTemplateFromSeries,
} from '../utils/seriesTemplates';
import { buildDefaultSeasons } from '../utils/seasonUtils';
import { formatDuration, formatTime12h, getDurationMinutes, getEffectiveDurationMinutes, toMinutes } from '../utils/timeUtils';
import {
  CrystalBoltIcon,
  CrystalFlameIcon,
  CrystalMedalIcon,
  CrystalStarIcon,
  CustomGlyphIcon,
} from './CrystalIcons';
import { ClassesSectionPanel } from './ClassesSectionPanel';
import { CrystalSheet, InfoTip, LiquidSegmentedControl, LiquidSwitch } from './FluidControls';
import { RegularSlotDetailSheet } from './RegularSlotDetailSheet';
import { SeriesRing } from './SeriesSessionPrimitives';
import { SmartSlotPickerPayload } from './SmartSlotPickerSheet';
import {
  LinkedSlotTimelineEntry,
  UnitPlanOverlay,
  UnitPlanOverlayStats,
} from './UnitPlanOverlay';

interface PlannerViewProps {
  tasks: StudyTask[];
  missedItems: MissedLessonItem[];
  slots: TimetableSlot[];
  dailyLogs: Record<string, DayCompletionLog>;
  fridayWeekMode?: FridayWeekMode;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  unitCoveredMap: Record<string, boolean>;
  focusRushActive?: boolean;
  focusedTaskId: string | null;
  onClearFocusedTask: () => void;
  onAddTask: (task: StudyTask) => void;
  onUpdateTask: (task: StudyTask) => void;
  onDeleteTask: (taskId: string) => void;
  onReorderTasks: (orderedIds: string[]) => void;
  onAddSlot?: (slot: TimetableSlot) => void;
  onUpdateSlot?: (slot: TimetableSlot) => void;
  onDeleteSlot?: (slotId: string) => void;
  onUnscheduleSlot?: (slotId: string) => void;
  onUnscheduleSlots?: (slotIds: string[]) => void;
  onLinkSlotToSeries?: (slotId: string, seriesId: string | null) => void;
  onApproveSuggestedSlot: (task: StudyTask, suggestion: SlotSuggestion) => void;
  onApproveSuggestedSlotsBatch?: (task: StudyTask, suggestions: SlotSuggestion[]) => void;
  onRequestSlotPicker: (
    payload: SmartSlotPickerPayload,
    onConfirm: (suggestion: SlotSuggestion) => void,
    onConfirmBatch?: (suggestions: SlotSuggestion[]) => void,
  ) => void;
  onToggleLinkedSlotComplete: (slot: TimetableSlot) => void;
  onMarkLinkedSlotIncomplete: (slot: TimetableSlot, partialMinutes: number) => void;
  onDeleteLinkedSlot: (slotId: string) => void;
  onToggleUnitCovered: (unitId: string) => void;
  onOpenWeeklyFocusSuggest: () => void;
  onOpenFocusRush?: () => void;
  studio?: AppearanceStudioConfig;
  userTemplates?: SeriesTemplate[];
  onSaveUserTemplate?: (template: SeriesTemplate) => void;
  onDeleteUserTemplate?: (templateId: string) => void;
  onPushUndo?: (label: string) => void;
  onStartFocusSession?: (slot: TimetableSlot) => void;
  onCreateWrapUpRescueSeries?: (task: StudyTask, unfinishedChecklist: StudyChecklistItem[]) => void;
  managedClasses?: ManagedClassEntry[];
  savedTutors?: string[];
  onAddManagedClass?: (
    entry: ManagedClassEntry,
    syncToTimetable: boolean,
    openReviseAfterSave?: boolean,
  ) => void;
  onUpdateManagedClass?: (
    entry: ManagedClassEntry,
    syncToTimetable: boolean,
    openReviseAfterSave?: boolean,
  ) => void;
  onDeleteManagedClass?: (entryId: string, removeLinkedSlots: boolean) => void;
  onSyncClassFixtures?: (entry: ManagedClassEntry) => void;
  onPlanClassReviseLoop?: (entry: ManagedClassEntry, fixtureId?: string) => void;
  onAddSavedTutor?: (name: string) => void;
  onDeleteSavedTutor?: (name: string) => void;
}

type PlannerMode = 'queue' | 'units';
type TaskFilterTab = 'active' | 'classes' | 'standalone' | 'homework' | 'needs-slot' | 'completed';

const SUBJECT_ACTIVE_RING: Record<SubjectId, string> = {
  biology: 'ring-2 ring-emerald-400/80 dark:ring-emerald-300/75',
  physics: 'ring-2 ring-orange-400/80 dark:ring-orange-300/75',
  chemistry: 'ring-2 ring-blue-500/80 dark:ring-cyan-300/75',
  other: 'ring-2 ring-violet-400/80 dark:ring-violet-300/75',
};

const SUBJECT_COMPLETE_RING: Record<SubjectId, { checked: string; unchecked: string }> = {
  biology: {
    checked: 'border-emerald-500 bg-emerald-500 text-white shadow-[0_0_10px_rgba(16,185,129,0.4)]',
    unchecked: 'border-emerald-600/55 bg-emerald-500/10 text-transparent dark:border-emerald-400/55',
  },
  physics: {
    checked: 'border-orange-500 bg-orange-500 text-white shadow-[0_0_10px_rgba(249,115,22,0.4)]',
    unchecked: 'border-orange-600/55 bg-orange-500/10 text-transparent dark:border-orange-400/55',
  },
  chemistry: {
    checked: 'border-sky-500 bg-sky-500 text-white shadow-[0_0_12px_rgba(14,165,233,0.45)]',
    unchecked: 'border-sky-600/55 bg-sky-500/10 text-transparent dark:border-cyan-400/55',
  },
  other: {
    checked: 'border-violet-500 bg-violet-500 text-white shadow-[0_0_12px_rgba(139,92,246,0.45)]',
    unchecked: 'border-violet-600/55 bg-violet-500/10 text-transparent dark:border-violet-400/55',
  },
};

const SESSION_DURATION_CHIPS = [30, 45, 60, 90, 120, 180, 240, 300];
const IMPORTANCE_ORDER: Record<TaskImportance, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

interface TaskComputedStats extends UnitPlanOverlayStats {
  linkedSlots: TimetableSlot[];
  nextUpcomingSlot: TimetableSlot | null;
  needsFollowUpSlot: boolean;
}

function computeTaskStats(
  task: StudyTask,
  slots: TimetableSlot[],
  dailyLogs: Record<string, DayCompletionLog>,
  dayToDateMap: Record<string, string>,
  todayISO: string,
): TaskComputedStats {
  const resolveSlotDateISO = (slot: TimetableSlot) =>
    slot.specificDateISO ?? dayToDateMap[slot.day] ?? todayISO;

  const linkedSlots = slots
    .filter((s) => s.linkedTaskId === task.id)
    .sort((a, b) => {
      const ordA = a.seriesOrder ?? a.seriesDayIndex ?? 999;
      const ordB = b.seriesOrder ?? b.seriesDayIndex ?? 999;
      if (ordA !== ordB) return ordA - ordB;
      if (Boolean(a.isUnscheduled) !== Boolean(b.isUnscheduled)) {
        return a.isUnscheduled ? 1 : -1;
      }
      const dateDiff = resolveSlotDateISO(a).localeCompare(resolveSlotDateISO(b));
      return dateDiff !== 0 ? dateDiff : a.startTime.localeCompare(b.startTime);
    });

  const slotLoggedMap: Record<string, number> = {};
  const completedSlotSet = new Set<string>();
  const incompleteSlotSet = new Set<string>();

  for (const log of Object.values(dailyLogs)) {
    for (const sid of log.completedSlotIds) {
      const slot = linkedSlots.find((s) => s.id === sid);
      if (slot && !slot.isUnscheduled) {
        completedSlotSet.add(sid);
        const dur = getEffectiveDurationMinutes(slot);
        slotLoggedMap[sid] = (slotLoggedMap[sid] ?? 0) + dur;
      }
    }
    for (const sid of log.incompleteSlotIds ?? []) {
      const slot = linkedSlots.find((s) => s.id === sid);
      if (slot && !slot.isUnscheduled && !completedSlotSet.has(sid)) {
        incompleteSlotSet.add(sid);
        const partial = log.loggedMinutesBySlot?.[sid] ?? 0;
        slotLoggedMap[sid] = Math.max(slotLoggedMap[sid] ?? 0, partial);
      }
    }
  }

  let loggedMinutes = 0;
  let scheduledMinutes = 0;
  let completedCount = 0;
  let incompleteCount = 0;
  let overdueCount = 0;
  let upcomingCount = 0;
  let queuedCount = 0;
  const upcomingSlots: TimetableSlot[] = [];
  const rawTimeline: LinkedSlotTimelineEntry[] = [];

  for (const slot of linkedSlots) {
    if (slot.isUnscheduled) {
      const dur = Math.max(
        15,
        slot.plannedDurationMins ?? getEffectiveDurationMinutes(slot),
      );
      if (slot.isCompleted) {
        completedCount += 1;
        loggedMinutes += dur;
        rawTimeline.push({
          slot,
          dateISO: '',
          durationMins: dur,
          loggedMins: dur,
          status: 'completed',
          isUpNext: false,
        });
      } else {
        queuedCount += 1;
        scheduledMinutes += dur;
        rawTimeline.push({
          slot,
          dateISO: '',
          durationMins: dur,
          loggedMins: 0,
          status: 'queued',
          isUpNext: false,
        });
      }
      continue;
    }

    const dur = getEffectiveDurationMinutes(slot);
    const dateISO = resolveSlotDateISO(slot);
    if (completedSlotSet.has(slot.id)) {
      completedCount += 1;
      const loggedHere = slotLoggedMap[slot.id] ?? dur;
      loggedMinutes += loggedHere;
      rawTimeline.push({
        slot,
        dateISO,
        durationMins: dur,
        loggedMins: loggedHere,
        status: 'completed',
        isUpNext: false,
      });
    } else if (incompleteSlotSet.has(slot.id)) {
      incompleteCount += 1;
      const loggedHere = slotLoggedMap[slot.id] ?? 0;
      loggedMinutes += loggedHere;
      rawTimeline.push({
        slot,
        dateISO,
        durationMins: dur,
        loggedMins: loggedHere,
        status: 'partial',
        isUpNext: false,
      });
    } else if (dateISO < todayISO) {
      overdueCount += 1;
      scheduledMinutes += dur;
      rawTimeline.push({
        slot,
        dateISO,
        durationMins: dur,
        loggedMins: 0,
        status: 'overdue',
        isUpNext: false,
      });
    } else {
      upcomingCount += 1;
      scheduledMinutes += dur;
      upcomingSlots.push(slot);
      rawTimeline.push({
        slot,
        dateISO,
        durationMins: dur,
        loggedMins: 0,
        status: 'upcoming',
        isUpNext: false,
      });
    }
  }

  const nextSlotId =
    upcomingSlots[0]?.id ?? rawTimeline.find((e) => e.status === 'queued')?.slot.id ?? null;
  const timeline = rawTimeline.map((entry) => ({
    ...entry,
    isUpNext: entry.slot.id === nextSlotId,
  }));

  const needsFollowUpSlot = task.status === 'active' && (upcomingCount === 0 || queuedCount > 0);

  return {
    linkedSlots,
    timeline,
    completedCount,
    incompleteCount,
    overdueCount,
    upcomingCount,
    nextUpcomingSlot: upcomingSlots[0] ?? null,
    loggedMinutes,
    scheduledMinutes,
    needsFollowUpSlot,
  };
}

export const PlannerView = memo(function PlannerView({
  tasks,
  missedItems,
  slots,
  dailyLogs,
  unitCoveredMap,
  focusRushActive = false,
  focusedTaskId,
  onClearFocusedTask,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onReorderTasks,
  onAddSlot,
  onUpdateSlot,
  onDeleteSlot,
  onUnscheduleSlot,
  onUnscheduleSlots,
  onLinkSlotToSeries,
  onApproveSuggestedSlot,
  onApproveSuggestedSlotsBatch,
  onRequestSlotPicker,
  onToggleLinkedSlotComplete,
  onMarkLinkedSlotIncomplete,
  onDeleteLinkedSlot,
  onToggleUnitCovered,
  onOpenWeeklyFocusSuggest,
  onOpenFocusRush,
  studio,
  userTemplates = [],
  onSaveUserTemplate,
  onDeleteUserTemplate,
  onPushUndo,
  onStartFocusSession,
  onCreateWrapUpRescueSeries,
  managedClasses = [],
  savedTutors = [],
  onAddManagedClass,
  onUpdateManagedClass,
  onDeleteManagedClass,
  onSyncClassFixtures,
  onPlanClassReviseLoop,
  onAddSavedTutor,
  onDeleteSavedTutor,
}: PlannerViewProps) {
  const todayISO = getTodayISO();

  const dayToDateMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const info of getWeekDaysForOffset(0, new Date())) {
      map[info.day] = info.dateISO;
    }
    return map;
  }, [todayISO]);

  const [plannerMode, setPlannerMode] = useState<PlannerMode>('queue');
  const [unitsSubject, setUnitsSubject] = useState<CoreSubjectId>('biology');

  const [filterTab, setFilterTab] = useState<TaskFilterTab>('active');
  const [subjectFilter, setSubjectFilter] = useState<'all' | SubjectId>('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [newKind, setNewKind] = useState<'task' | 'homework' | 'missed'>('task');
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState<SubjectId>('physics');
  const [newUnitId, setNewUnitId] = useState<string>('');
  const [newPlannedDays, setNewPlannedDays] = useState<number>(3);
  const newDaysTouchedRef = useRef(false);
  const [newSourceClassSlotId, setNewSourceClassSlotId] = useState<string>('');
  const [newSourceClassTitle, setNewSourceClassTitle] = useState<string>('');
  const [newImportance, setNewImportance] = useState<TaskImportance>('medium');
  const [newDeadlineISO, setNewDeadlineISO] = useState<string>('');
  const [newSessionMins, setNewSessionMins] = useState(60);
  const [newTargetHours, setNewTargetHours] = useState('');
  const [newChecklistDraft, setNewChecklistDraft] = useState('');
  const [newChecklistItems, setNewChecklistItems] = useState<StudyChecklistItem[]>([]);
  const [newNotes, setNewNotes] = useState('');
  const [newAutoBlock, setNewAutoBlock] = useState(true);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [tplVarChapter, setTplVarChapter] = useState('');
  const [tplVarUnit, setTplVarUnit] = useState('');
  const [tplVarClass, setTplVarClass] = useState('');
  const [newCoverMix, setNewCoverMix] = useState<'recordings' | 'rec-rev' | 'full-cover'>('rec-rev');
  const [newRecurrencePattern, setNewRecurrencePattern] = useState<SeriesRecurrencePattern>('none');
  const [newUseSeasons, setNewUseSeasons] = useState(false);
  const [newSeasonCount, setNewSeasonCount] = useState(2);

  const [inspectTaskId, setInspectTaskId] = useState<string | null>(null);
  const [inspectSlotId, setInspectSlotId] = useState<string | null>(null);
  const [partialSlotTarget, setPartialSlotTarget] = useState<TimetableSlot | null>(null);
  const [partialMinsDraft, setPartialMinsDraft] = useState<number>(30);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (focusedTaskId) {
      setPlannerMode('queue');
      setInspectTaskId(focusedTaskId);
      onClearFocusedTask();
    }
  }, [focusedTaskId, onClearFocusedTask]);

  const sortedTasks = useMemo(
    () =>
      [...tasks].sort((a, b) => {
        if (a.order !== b.order) return a.order - b.order;
        const impA = IMPORTANCE_ORDER[a.importance ?? 'medium'];
        const impB = IMPORTANCE_ORDER[b.importance ?? 'medium'];
        return impA - impB;
      }),
    [tasks],
  );

  const statsById = useMemo(() => {
    const map: Record<string, TaskComputedStats> = {};
    for (const t of sortedTasks) {
      map[t.id] = computeTaskStats(t, slots, dailyLogs, dayToDateMap, todayISO);
    }
    return map;
  }, [sortedTasks, slots, dailyLogs, dayToDateMap, todayISO]);

  const completedLinkedTaskIds = useMemo(() => {
    const doneSlotIds = new Set<string>();
    for (const log of Object.values(dailyLogs)) {
      for (const sid of log.completedSlotIds) doneSlotIds.add(sid);
    }
    const set = new Set<string>();
    for (const s of slots) {
      if (s.linkedTaskId && doneSlotIds.has(s.id)) set.add(s.linkedTaskId);
    }
    return set;
  }, [slots, dailyLogs]);

  // Aggregate per-unit invested minutes + active tasks/missed/regular slots count across tasks, missed & standalone slots
  const unitStatsMap = useMemo(() => {
    const map: Record<
      string,
      { investedMins: number; scheduledMins: number; activeTasks: number; activeMissed: number }
    > = {};

    const ensure = (uid: string) => {
      if (!map[uid]) {
        map[uid] = { investedMins: 0, scheduledMins: 0, activeTasks: 0, activeMissed: 0 };
      }
      return map[uid];
    };

    for (const t of sortedTasks) {
      if (!t.unitId) continue;
      const entry = ensure(t.unitId);
      const st = statsById[t.id];
      if (st) {
        entry.investedMins += st.loggedMinutes;
        entry.scheduledMins += st.scheduledMinutes;
      }
      if (t.status === 'active') entry.activeTasks += 1;
    }

    // Include standalone regular slots that select a Syllabus Unit (without double-counting series/missed slots)
    const doneSlotLogDates = new Map<string, number>();
    const partialSlotMins = new Map<string, number>();
    for (const log of Object.values(dailyLogs)) {
      for (const sid of log.completedSlotIds ?? []) {
        doneSlotLogDates.set(sid, (doneSlotLogDates.get(sid) ?? 0) + 1);
      }
      for (const sid of log.incompleteSlotIds ?? []) {
        if ((log.completedSlotIds ?? []).includes(sid)) continue;
        const m = log.loggedMinutesBySlot?.[sid] ?? 0;
        if (m > 0) partialSlotMins.set(sid, (partialSlotMins.get(sid) ?? 0) + m);
      }
    }

    for (const s of slots) {
      if (!s.unitId || s.linkedTaskId || s.linkedMissedId) continue;
      const entry = ensure(s.unitId);
      const dur = s.isUnscheduled
        ? Math.max(15, s.plannedDurationMins ?? getEffectiveDurationMinutes(s))
        : getEffectiveDurationMinutes(s);
      if (s.isUnscheduled) {
        if (s.isCompleted) {
          entry.investedMins += dur;
        } else {
          entry.scheduledMins += dur;
          entry.activeTasks += 1;
        }
        continue;
      }
      const doneCount = doneSlotLogDates.get(s.id) ?? 0;
      const partial = partialSlotMins.get(s.id) ?? 0;
      if (doneCount > 0) {
        entry.investedMins += doneCount * dur + partial;
      } else {
        if (partial > 0) entry.investedMins += partial;
        const dateISO = s.specificDateISO ?? dayToDateMap[s.day];
        if (!dateISO || dateISO >= todayISO) {
          entry.scheduledMins += dur;
        }
      }
      if (doneCount === 0) entry.activeTasks += 1;
    }

    for (const m of missedItems) {
      if (!m.unitId) continue;
      const entry = ensure(m.unitId);
      if (m.status === 'active') entry.activeMissed += 1;
    }

    return map;
  }, [sortedTasks, statsById, slots, dailyLogs, dayToDateMap, todayISO, missedItems]);

  const totalInvestedMinutesAll = useMemo(
    () => Object.values(statsById).reduce((acc, st) => acc + st.loggedMinutes, 0),
    [statsById],
  );

  const totalScheduledMinutesAll = useMemo(
    () => Object.values(statsById).reduce((acc, st) => acc + st.scheduledMinutes, 0),
    [statsById],
  );

  const activeTasksCount = sortedTasks.filter((t) => t.status === 'active').length;
  const standaloneQueuedAll = useMemo(
    () =>
      slots
        .filter((s) => s.isUnscheduled && !s.linkedTaskId)
        .sort((a, b) => {
          if (Boolean(a.isCompleted) !== Boolean(b.isCompleted)) {
            return a.isCompleted ? 1 : -1;
          }
          if (a.deadlineISO && b.deadlineISO) {
            return a.deadlineISO.localeCompare(b.deadlineISO);
          }
          if (a.deadlineISO) return -1;
          if (b.deadlineISO) return 1;
          return a.title.localeCompare(b.title);
        }),
    [slots],
  );
  const standaloneQueuedCount = standaloneQueuedAll.filter((s) => !s.isCompleted).length;
  const activeHomeworkCount = sortedTasks.filter(
    (t) => t.status === 'active' && t.kind === 'homework',
  ).length;
  const needsSlotCount = sortedTasks.filter(
    (t) => statsById[t.id]?.needsFollowUpSlot,
  ).length;
  const completedTasksCount = sortedTasks.filter((t) => t.status === 'completed').length;

  const classOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{
      id: string;
      title: string;
      subtitle: string;
      subject: SubjectId;
      day: TimetableSlot['day'];
      label: string;
    }> = [];
    for (const s of slots) {
      if (s.category !== 'class') continue;
      const key = `${s.subject}::${s.title}::${s.day}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        id: s.id,
        title: s.title,
        subtitle: s.subtitle,
        subject: s.subject,
        day: s.day,
        label: `${s.title} (${s.day})`,
      });
    }
    return list;
  }, [slots]);

  const subjectMomentum = useMemo(() => {
    const items = (['biology', 'physics', 'chemistry', 'other'] as SubjectId[]).map((subj) => {
      const subTasks = sortedTasks.filter((t) => t.subject === subj);
      const activeCount = subTasks.filter((t) => t.status === 'active').length;
      const investedMins = subTasks.reduce(
        (acc, t) => acc + (statsById[t.id]?.loggedMinutes ?? 0),
        0,
      );
      const scheduledMins = subTasks.reduce(
        (acc, t) => acc + (statsById[t.id]?.scheduledMinutes ?? 0),
        0,
      );
      const totalUnits = SYLLABUS_UNITS[subj].length;
      const coveredUnits = SYLLABUS_UNITS[subj].filter((u) => unitCoveredMap[u.id]).length;
      const completedSeries = subTasks.filter((t) => t.status === 'completed').length;
      const masteryTier = getSubjectMasteryTier(subj, completedSeries);
      return {
        subj,
        activeCount,
        investedMins,
        scheduledMins,
        coveredUnits,
        totalUnits,
        masteryTier,
        totalLoadMins: investedMins + scheduledMins,
      };
    });
    const maxLoad = Math.max(60, ...items.map((it) => it.totalLoadMins));
    return items.map((it) => ({
      ...it,
      barPct: Math.min(100, Math.round((it.totalLoadMins / maxLoad) * 100)),
    }));
  }, [sortedTasks, statsById, unitCoveredMap]);

  const visibleTasks = useMemo(() => {
    if (filterTab === 'standalone') return [];
    return sortedTasks.filter((t) => {
      if (subjectFilter !== 'all' && t.subject !== subjectFilter) return false;
      const st = statsById[t.id];
      if (filterTab === 'active') return t.status === 'active';
      if (filterTab === 'homework') return t.status === 'active' && t.kind === 'homework';
      if (filterTab === 'needs-slot') return Boolean(st?.needsFollowUpSlot);
      return t.status === 'completed';
    });
  }, [sortedTasks, statsById, filterTab, subjectFilter]);

  const visibleStandaloneSessions = useMemo(
    () =>
      standaloneQueuedAll.filter(
        (s) => subjectFilter === 'all' || s.subject === subjectFilter,
      ),
    [standaloneQueuedAll, subjectFilter],
  );

  const inspectTask = sortedTasks.find((t) => t.id === inspectTaskId) ?? null;

  const openSuggesterForTask = (
    task: StudyTask,
    customDuration?: number,
    initialMode: 'auto' | 'manual' = 'auto',
    seriesDayIndex?: number,
    batchDayIndices?: number[],
    allowSessionCount = false,
    defaultSessionCount = 1,
    targetSession?: TimetableSlot,
    overrideSessions?: TimetableSlot[],
    prefillDateISO?: string,
    ignoreSlotIds?: string[],
  ) => {
    haptics.tap();
    const linkedList =
      overrideSessions ??
      slots
        .filter((s) => s.linkedTaskId === task.id)
        .sort((a, b) => (a.seriesOrder ?? a.seriesDayIndex ?? 999) - (b.seriesOrder ?? b.seriesDayIndex ?? 999));

    const resolvedSession =
      targetSession ??
      (seriesDayIndex
        ? linkedList.find((s) => (s.seriesOrder ?? s.seriesDayIndex) === seriesDayIndex)
        : undefined);

    const sessionDurationsByDay: Record<number, number> = {};
    const sessionNamesByDay: Record<number, string> = {};
    linkedList.forEach((s, i) => {
      const ord = s.seriesOrder ?? s.seriesDayIndex ?? i + 1;
      sessionDurationsByDay[ord] = Math.max(
        15,
        s.plannedDurationMins ?? getEffectiveDurationMinutes(s),
      );
      if (s.title.trim()) sessionNamesByDay[ord] = s.title.trim();
    });

    const sessionLabel = resolvedSession?.title
      ? resolvedSession.title
      : seriesDayIndex
        ? `S${seriesDayIndex} · ${task.title}`
        : task.title;
    const defaultDur =
      customDuration ??
      (resolvedSession
        ? resolvedSession.plannedDurationMins ?? getEffectiveDurationMinutes(resolvedSession)
        : task.defaultSessionMins);

    // Compute chronological date bounds from neighboring scheduled sessions in this series
    // so S1 is always placed before S2, S2 before S3, etc.
    const getScheduledDate = (s: TimetableSlot): string | undefined => {
      if (s.isUnscheduled) return undefined;
      return s.specificDateISO ?? dayToDateMap[s.day];
    };
    const siblingDateBoundsByOrder: Record<number, { minDateISO?: string; maxDateISO?: string }> = {};
    const computeBoundsForOrder = (ord: number) => {
      let minDateISO: string | undefined;
      let minStartTimeOnMinDate: string | undefined;
      let maxDateISO: string | undefined;
      for (const s of linkedList) {
        if (resolvedSession && s.id === resolvedSession.id) continue;
        const sOrd = s.seriesOrder ?? s.seriesDayIndex ?? 0;
        if (!sOrd || sOrd === ord) continue;
        const sDate = getScheduledDate(s);
        if (!sDate) continue;
        if (sOrd < ord) {
          if (!minDateISO || sDate > minDateISO) {
            minDateISO = sDate;
            minStartTimeOnMinDate = s.endTime;
          } else if (sDate === minDateISO && (!minStartTimeOnMinDate || toMinutes(s.endTime) > toMinutes(minStartTimeOnMinDate))) {
            minStartTimeOnMinDate = s.endTime;
          }
        } else if (sOrd > ord) {
          if (!maxDateISO || sDate < maxDateISO) {
            maxDateISO = sDate;
          }
        }
      }
      return { minDateISO, minStartTimeOnMinDate, maxDateISO };
    };
    if (batchDayIndices && batchDayIndices.length > 0) {
      batchDayIndices.forEach((ord) => {
        const b = computeBoundsForOrder(ord);
        if (b.minDateISO || b.maxDateISO) {
          siblingDateBoundsByOrder[ord] = { minDateISO: b.minDateISO, maxDateISO: b.maxDateISO };
        }
      });
    }
    const singleBounds = seriesDayIndex ? computeBoundsForOrder(seriesDayIndex) : undefined;

    onRequestSlotPicker(
      {
        title: sessionLabel,
        subject: resolvedSession?.subject ?? task.subject,
        durationMins: defaultDur,
        deadlineISO: task.deadlineISO,
        importance: task.importance ?? 'medium',
        autoBlockDefault: resolvedSession?.autoBlock ?? task.autoBlockDefault,
        badgeLabel:
          task.kind === 'homework'
            ? `${SUBJECT_META[task.subject].name} · Class Homework`
            : task.kind === 'missed'
              ? `${SUBJECT_META[task.subject].name} · Missed Catch-Up`
              : `${SUBJECT_META[task.subject].name} · Study Series`,
        subtitleNote:
          task.kind === 'homework' && task.sourceClassTitle
            ? `Homework · ${task.sourceClassTitle}`
            : seriesDayIndex
              ? `Session ${seriesDayIndex} of ${Math.max(1, task.plannedDays ?? 1, linkedList.length)}`
              : undefined,
        initialMode,
        seriesDayIndex,
        targetSessionId: resolvedSession?.id,
        batchDayIndices,
        sessionDurationsByDay: Object.keys(sessionDurationsByDay).length > 0 ? sessionDurationsByDay : undefined,
        sessionNamesByDay: Object.keys(sessionNamesByDay).length > 0 ? sessionNamesByDay : undefined,
        allowSessionCount,
        defaultSessionCount,
        prefillDateISO,
        minDateISO: singleBounds?.minDateISO,
        minStartTimeOnMinDate: singleBounds?.minStartTimeOnMinDate,
        maxDateISO: singleBounds?.maxDateISO,
        siblingDateBoundsByOrder:
          Object.keys(siblingDateBoundsByOrder).length > 0 ? siblingDateBoundsByOrder : undefined,
        ignoreSlotIds,
      },
      (sug) => onApproveSuggestedSlot(task, sug),
      onApproveSuggestedSlotsBatch
        ? (sugs) => {
            const maxDayIdx = sugs.reduce(
              (acc, s, idx) => Math.max(acc, s.seriesDayIndex ?? idx + 1),
              task.plannedDays ?? 1,
            );
            if (maxDayIdx > (task.plannedDays ?? 1)) {
              onUpdateTask({ ...task, plannedDays: maxDayIdx });
            }
            onApproveSuggestedSlotsBatch(task, sugs);
          }
        : undefined,
    );
  };

  const computeDueBeforeClassISO = (classDay: TimetableSlot['day']): string => {
    for (let offset = 2; offset <= 8; offset++) {
      const classDateISO = addDaysISO(todayISO, offset);
      if (getDayOfWeek(parseISODateLocal(classDateISO)) === classDay) {
        return addDaysISO(classDateISO, -1);
      }
    }
    return addDaysISO(todayISO, 6);
  };

  const handleOpenCreate = (
    presetSubject?: SubjectId,
    presetUnitId?: string,
    presetKind: 'task' | 'homework' | 'missed' = 'task',
  ) => {
    haptics.tap();
    const subj = presetSubject ?? (subjectFilter === 'all' ? 'physics' : subjectFilter);
    const unitObj = findSyllabusUnit(presetUnitId);
    newDaysTouchedRef.current = false;
    setNewKind(presetKind);
    setNewTitle(unitObj ? `${unitObj.code}: ${unitObj.title}` : '');
    setNewSubject(subj);
    setNewUnitId(presetUnitId ?? '');
    setNewPlannedDays(presetKind === 'homework' ? 1 : 3);
    setNewSourceClassSlotId('');
    setNewSourceClassTitle('');
    setNewImportance(presetKind === 'homework' ? 'high' : 'medium');
    setNewDeadlineISO('');
    setNewSessionMins(presetKind === 'homework' ? 60 : 90);
    setNewTargetHours('');
    setNewChecklistDraft('');
    setNewChecklistItems([]);
    setNewNotes('');
    setNewAutoBlock(true);
    setSelectedTemplateId('');
    setTplVarChapter('');
    setTplVarUnit(unitObj ? `${unitObj.code}: ${unitObj.title}` : '');
    setTplVarClass('');
    setNewCoverMix('rec-rev');
    setNewRecurrencePattern('none');
    setNewUseSeasons(false);
    setNewSeasonCount(2);
    setCreateOpen(true);
  };

  const activeSeriesByUnitId = useMemo(() => {
    const map: Record<string, StudyTask> = {};
    for (const t of sortedTasks) {
      if (!t.unitId) continue;
      if (!map[t.unitId] || t.status === 'active') {
        map[t.unitId] = t;
      }
    }
    return map;
  }, [sortedTasks]);

  const activeUnitSeriesList = useMemo(
    () => sortedTasks.filter((t) => t.status === 'active' && Boolean(t.unitId)),
    [sortedTasks],
  );

  const handleAddDraftChecklist = () => {
    const clean = newChecklistDraft.trim();
    if (!clean) return;
    haptics.tick();
    setNewChecklistItems((prev) => [
      ...prev,
      { id: `chk-${Date.now()}-${prev.length}`, text: clean, done: false },
    ]);
    setNewChecklistDraft('');
  };

  const handleCreateTask = (scheduleMode: 'none' | 'auto' | 'manual') => {
    if (!newTitle.trim()) return;
    haptics.success();
    const allTemplates = [...BUILTIN_SERIES_TEMPLATES, ...userTemplates];
    const pickedTemplate = selectedTemplateId
      ? allTemplates.find((tpl) => tpl.id === selectedTemplateId) ?? null
      : null;

    const clampedDays = pickedTemplate
      ? Math.max(1, pickedTemplate.sessions.length)
      : Math.max(1, Math.round(newPlannedDays) || 1);
    const targetHoursNum = parseFloat(newTargetHours);

    const seasonsForCreate =
      newUseSeasons
        ? buildDefaultSeasons(Math.max(1, Math.round(newSeasonCount) || 1), newUnitId || undefined, Date.now())
        : undefined;

    const created: StudyTask = {
      id: `${newKind === 'homework' ? 'hw' : newKind === 'missed' ? 'missed-s' : 'series'}-${Date.now()}`,
      title: newTitle.trim(),
      subject: newSubject,
      unitId: newUnitId || undefined,
      kind: newKind,
      plannedDays: clampedDays,
      sourceClassSlotId: newKind === 'homework' && newSourceClassSlotId ? newSourceClassSlotId : undefined,
      sourceClassTitle: newKind === 'homework' && newSourceClassTitle ? newSourceClassTitle : undefined,
      defaultSessionMins: newSessionMins,
      targetMinutes:
        !isNaN(targetHoursNum) && targetHoursNum > 0
          ? Math.round(targetHoursNum * 60)
          : undefined,
      deadlineISO: newDeadlineISO || undefined,
      importance: newImportance,
      checklist:
        pickedTemplate && pickedTemplate.backlog?.length && newChecklistItems.length === 0
          ? pickedTemplate.backlog.map((txt, idx) => ({
              id: `chk-${Date.now()}-${idx}`,
              text: applyTemplateVariables(txt, {
                chapter: tplVarChapter || newTitle.trim(),
                unit: tplVarUnit || newTitle.trim(),
                className: tplVarClass || newSourceClassTitle || SUBJECT_META[newSubject].name,
              }),
              done: false,
            }))
          : newChecklistItems,
      notes: newNotes.trim(),
      status: 'active',
      order: sortedTasks.length,
      createdAtISO: todayISO,
      autoBlockDefault: newAutoBlock,
      recurrencePattern: newRecurrencePattern,
      coverMixPreset: newKind === 'missed' ? newCoverMix : undefined,
      seasons: seasonsForCreate,
    };
    onAddTask(created);

    // Build initial blank connected Sessions (respecting Template, Mixed Cover Preset, and Uncapped Duration)
    const baseTs = Date.now();
    const createdSessions: TimetableSlot[] = [];

    if (pickedTemplate) {
      const vars = {
        chapter: tplVarChapter || created.title,
        unit: tplVarUnit || created.title,
        className: tplVarClass || newSourceClassTitle || SUBJECT_META[newSubject].name,
      };
      pickedTemplate.sessions.forEach((spec, idx) => {
        const ord = idx + 1;
        const dur = Math.max(15, spec.durationMins || newSessionMins);
        const endTotal = 18 * 60 + dur;
        const kindMeta = SESSION_KIND_META[spec.sessionKind];
        const depId =
          typeof spec.dependsOnIndex === 'number' && createdSessions[spec.dependsOnIndex]
            ? [createdSessions[spec.dependsOnIndex].id]
            : undefined;
        createdSessions.push({
          id: `slot-s-${baseTs}-${ord}`,
          day: 'Mon',
          startTime: '18:00',
          endTime: minutesToHHMM(endTotal % 1440),
          category: kindMeta.category,
          sessionKind: spec.sessionKind,
          playbackSpeed: spec.sessionKind === 'recording' ? 1.25 : undefined,
          subject: created.subject,
          unitId: created.unitId,
          taskKind:
            newKind === 'homework'
              ? 'homework'
              : newKind === 'missed'
                ? 'missed'
                : created.unitId
                  ? 'unit-covering'
                  : 'general',
          title: applyTemplateVariables(spec.titleSuffix, vars) || `${created.title} · S${ord}`,
          subtitle: `Session ${ord}/${clampedDays}`,
          autoBlock: created.autoBlockDefault,
          mode: 'online',
          travelBeforeMins: 0,
          travelAfterMins: 0,
          isUnscheduled: true,
          plannedDurationMins: dur,
          checklist: spec.checklist?.length
            ? spec.checklist.map((txt, cIdx) => ({
                id: `chk-${baseTs}-${ord}-${cIdx}`,
                text: applyTemplateVariables(txt, vars),
                done: false,
              }))
            : undefined,
          linkedTaskId: created.id,
          seriesDayIndex: ord,
          seriesOrder: ord,
          dependsOn: depId,
          allowOvernight: endTotal > 1440,
        });
      });
    } else {
      for (let i = 0; i < clampedDays; i++) {
        const ord = i + 1;
        let sessionKind: SessionKind = 'study';
        if (newKind === 'missed') {
          if (newCoverMix === 'recordings') sessionKind = 'recording';
          else if (newCoverMix === 'rec-rev') {
            sessionKind = i % 2 === 0 ? 'recording' : 'revision';
          } else {
            const cycle: SessionKind[] = ['recording', 'revision', 'questions'];
            sessionKind = cycle[i % 3];
          }
        }
        const kindMeta = SESSION_KIND_META[sessionKind];
        const dur =
          sessionKind === 'revision' && newKind === 'missed' && newCoverMix !== 'recordings'
            ? Math.min(newSessionMins, 45)
            : newSessionMins;
        const endTotal = 18 * 60 + dur;
        createdSessions.push({
          id: `slot-s-${baseTs}-${ord}`,
          day: 'Mon',
          startTime: '18:00',
          endTime: minutesToHHMM(endTotal % 1440),
          category: kindMeta.category,
          sessionKind,
          playbackSpeed: sessionKind === 'recording' ? 1.25 : undefined,
          subject: created.subject,
          unitId: created.unitId,
          taskKind:
            newKind === 'homework'
              ? 'homework'
              : newKind === 'missed'
                ? 'missed'
                : created.unitId
                  ? 'unit-covering'
                  : 'general',
          title:
            clampedDays === 1
              ? created.title
              : newKind === 'missed' && newCoverMix !== 'recordings'
                ? `${created.title} · ${kindMeta.short}`
                : `${created.title} · S${ord}`,
          subtitle: `Session ${ord}/${clampedDays}`,
          autoBlock: created.autoBlockDefault,
          mode: 'online',
          travelBeforeMins: 0,
          travelAfterMins: 0,
          isUnscheduled: true,
          plannedDurationMins: dur,
          checklist: i === 0 && newChecklistItems.length > 0 ? newChecklistItems : undefined,
          linkedTaskId: created.id,
          seriesDayIndex: ord,
          seriesOrder: ord,
          dependsOn: i > 0 ? [`slot-s-${baseTs}-${ord - 1}`] : undefined,
          allowOvernight: endTotal > 1440,
        });
      }
    }

    if (seasonsForCreate && seasonsForCreate.length > 0 && createdSessions.length > 0) {
      const k = seasonsForCreate.length;
      const total = createdSessions.length;
      const basePerSeason = Math.floor(total / k);
      const remainder = total % k;
      let cursor = 0;
      seasonsForCreate.forEach((sn, sIdx) => {
        const size = basePerSeason + (sIdx < remainder ? 1 : 0);
        for (let localIdx = 0; localIdx < size && cursor < total; localIdx++) {
          const sess = createdSessions[cursor];
          createdSessions[cursor] = {
            ...sess,
            seasonId: sn.id,
            subtitle: `${sn.title} · Session ${localIdx + 1}`,
          };
          cursor += 1;
        }
      });
    }

    if (onAddSlot) {
      createdSessions.forEach((sess) => onAddSlot(sess));
    }

    setCreateOpen(false);
    setPlannerMode('queue');
    setFilterTab(newKind === 'homework' ? 'homework' : 'active');
    if (scheduleMode === 'manual') {
      setInspectTaskId(created.id);
      openSuggesterForTask(
        created,
        created.defaultSessionMins,
        'manual',
        1,
        undefined,
        false,
        1,
        createdSessions[0],
        createdSessions,
      );
    } else if (scheduleMode === 'auto') {
      const dayIndices = Array.from({ length: clampedDays }, (_, i) => i + 1);
      openSuggesterForTask(
        created,
        created.defaultSessionMins,
        'auto',
        undefined,
        dayIndices,
        true,
        clampedDays,
        undefined,
        createdSessions,
      );
    }
  };

  const moveTaskPriority = (taskId: string, delta: -1 | 1) => {
    const idx = visibleTasks.findIndex((t) => t.id === taskId);
    const swapIdx = idx + delta;
    if (idx < 0 || swapIdx < 0 || swapIdx >= visibleTasks.length) return;
    haptics.tick();
    const fullIds = sortedTasks.map((t) => t.id);
    const aGlobal = fullIds.indexOf(visibleTasks[idx].id);
    const bGlobal = fullIds.indexOf(visibleTasks[swapIdx].id);
    const copy = [...fullIds];
    [copy[aGlobal], copy[bGlobal]] = [copy[bGlobal], copy[aGlobal]];
    onReorderTasks(copy);
  };

  const handleDragPointerMove = (clientY: number) => {
    if (!draggingId) return;
    const currentIdx = visibleTasks.findIndex((t) => t.id === draggingId);
    if (currentIdx < 0) return;

    for (let i = 0; i < visibleTasks.length; i++) {
      if (i === currentIdx) continue;
      const candidate = visibleTasks[i];
      const el = cardRefs.current[candidate.id];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if ((i < currentIdx && clientY < midY) || (i > currentIdx && clientY > midY)) {
        haptics.tick();
        const fullIds = sortedTasks.map((t) => t.id);
        const aGlobal = fullIds.indexOf(draggingId);
        const bGlobal = fullIds.indexOf(candidate.id);
        const copy = [...fullIds];
        copy.splice(aGlobal, 1);
        copy.splice(bGlobal, 0, draggingId);
        onReorderTasks(copy);
        break;
      }
    }
  };

  const activeUnitsList = SYLLABUS_UNITS[unitsSubject];
  const coveredUnitsCount = activeUnitsList.filter((u) => unitCoveredMap[u.id]).length;
  const unitsPct =
    activeUnitsList.length > 0
      ? Math.round((coveredUnitsCount / activeUnitsList.length) * 100)
      : 0;

  return (
    <div
      className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-6 lg:pt-6"
      onPointerMove={(e) => {
        if (draggingId) handleDragPointerMove(e.clientY);
      }}
      onPointerUp={() => {
        if (draggingId) setDraggingId(null);
      }}
      onPointerCancel={() => {
        if (draggingId) setDraggingId(null);
      }}
    >
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h1 className="heading-balance text-2xl font-semibold tracking-tight text-[#07142B] dark:text-white">
              Series &amp; Sessions
            </h1>
            <p className="mt-0.5 truncate text-xs text-[#0B234A]/70 dark:text-sky-200/75">
              {plannerMode === 'queue'
                ? 'Connected multi-session series, homework & standalone queue'
                : 'Turn any of the 35 A/L units into a connected session series'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleOpenCreate(undefined, undefined, 'task')}
            className="tactile-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-blue-600 px-4 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 dark:bg-blue-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Series</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <LiquidSegmentedControl
            options={[
              { id: 'queue', label: 'Series' },
              { id: 'units', label: 'Units (35)' },
            ]}
            value={plannerMode}
            onChange={(val) => setPlannerMode(val)}
            size="sm"
            className="min-w-[180px]"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onOpenWeeklyFocusSuggest();
              }}
              title="Find the subject needing more self-study focus this week"
              className="ios-glass-control tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-blue-700 dark:text-cyan-300 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Suggest Focus</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenCreate(undefined, undefined, 'homework')}
              className="ios-glass-control tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-amber-500/45 px-3 text-xs font-semibold text-amber-800 dark:border-amber-400/40 dark:text-amber-200 whitespace-nowrap shrink-0"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>+ Homework</span>
            </button>
          </div>
        </div>
      </div>

      {/* Executive Subject Momentum Bento Deck */}
      <section className="mt-4 grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        <div className="atelier-stage flex flex-col justify-between rounded-[38px] p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="atelier-eyebrow text-sky-700 dark:text-cyan-300">
                Cumulative Effort
              </p>
              <p className="tabular-nums mt-1.5 text-3xl font-extrabold tracking-tight text-[#07142B] dark:text-white">
                {formatDuration(totalInvestedMinutesAll)}
              </p>
              <p className="mt-0.5 text-xs text-[#0B234A]/70 dark:text-sky-100/72">
                Logged across active &amp; archived study tasks
              </p>
            </div>
            <div className="text-right tabular-nums">
              <p className="atelier-eyebrow text-[#0B234A]/55 dark:text-sky-200/60">
                Upcoming
              </p>
              <p className="mt-1 text-lg font-extrabold text-sky-700 dark:text-cyan-300">
                {formatDuration(totalScheduledMinutesAll)}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 divide-x divide-[#0B234A]/10 border-t border-[#0B234A]/10 pt-4 text-center dark:divide-white/12 dark:border-white/12">
            <div>
              <p className="tabular-nums text-xl font-extrabold text-[#07142B] dark:text-white">
                {activeTasksCount}
              </p>
              <p className="text-[11px] text-[#0B234A]/68 dark:text-sky-100/68">Active Queue</p>
            </div>
            <div>
              <p className="tabular-nums text-xl font-extrabold text-amber-600 dark:text-amber-300">
                {needsSlotCount}
              </p>
              <p className="text-[11px] text-[#0B234A]/68 dark:text-sky-100/68">Unscheduled</p>
            </div>
            <div>
              <p className="tabular-nums text-xl font-extrabold text-emerald-600 dark:text-emerald-300">
                {completedTasksCount}
              </p>
              <p className="text-[11px] text-[#0B234A]/68 dark:text-sky-100/68">Completed</p>
            </div>
          </div>
        </div>

        {/* Right: 4 Interactive Subject Momentum Bento Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
          {subjectMomentum.map((item) => {
            const meta = SUBJECT_META[item.subj];
            const isSelected =
              plannerMode === 'units'
                ? unitsSubject === item.subj
                : subjectFilter === item.subj;
            return (
              <button
                key={item.subj}
                type="button"
                onClick={() => {
                  haptics.tick();
                  if (plannerMode === 'units') {
                    if (item.subj === 'other') {
                      setPlannerMode('queue');
                      setSubjectFilter('other');
                    } else {
                      setUnitsSubject(item.subj);
                    }
                  } else {
                    setSubjectFilter(isSelected ? 'all' : item.subj);
                  }
                }}
                className={`flex flex-col justify-between rounded-[28px] border p-4 text-left transition-opacity duration-150 active:scale-[0.98] ${
                  SUBJECT_GLASS_CARD[item.subj]
                } ${
                  isSelected
                    ? SUBJECT_ACTIVE_RING[item.subj]
                    : plannerMode === 'queue' && subjectFilter !== 'all'
                      ? 'opacity-60 hover:opacity-90'
                      : ''
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className={`truncate text-xs font-bold ${meta.text}`}>{meta.short}</span>
                  <span className="tabular-nums shrink-0 text-[10.5px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                    {item.totalUnits > 0 ? `${item.coveredUnits}/${item.totalUnits} u` : `${item.activeCount} active`}
                  </span>
                </div>

                <div className="mt-3">
                  <p className="tabular-nums text-xl font-bold text-[#07142B] dark:text-white">
                    {formatDuration(item.investedMins)}
                  </p>
                  <p className="tabular-nums text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                    {item.scheduledMins > 0
                      ? `+${formatDuration(item.scheduledMins)} booked`
                      : `${item.activeCount} active tasks`}
                  </p>
                  {item.masteryTier.tier > 0 && (
                    <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] font-bold text-amber-600 dark:text-amber-300">
                      <CrystalMedalIcon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.masteryTier.title}</span>
                    </p>
                  )}
                </div>

                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/40 dark:bg-sky-300/15">
                  <div
                    className={`liquid-bar h-full rounded-full ${meta.bar}`}
                    style={{ width: `${Math.max(8, item.barPct)}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div key={plannerMode} className="animate-panel-in">
      {plannerMode === 'units' ? (
        /* SYLLABUS UNITS AS NATIVE UNIT SERIES */
        <section className="mt-4 space-y-3.5">
          {activeUnitSeriesList.length > 0 && (
            <div className="ios-glass-strong rounded-[28px] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-700 dark:text-cyan-300">
                    Continue Active Unit Series
                  </p>
                  <p className="text-xs text-[#0B234A]/70 dark:text-sky-200/75">
                    Pick up where you left off across your active syllabus series
                  </p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {activeUnitSeriesList.slice(0, 4).map((seriesTask) => {
                  const sMeta = SUBJECT_META[seriesTask.subject];
                  const st = statsById[seriesTask.id];
                  const planned = Math.max(1, seriesTask.plannedDays ?? 1, st?.timeline.length ?? 0);
                  const doneCount = st?.completedCount ?? 0;
                  return (
                    <button
                      key={`active-u-${seriesTask.id}`}
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        setInspectTaskId(seriesTask.id);
                      }}
                      className={`perf-card flex items-center justify-between gap-3 rounded-[22px] border p-3.5 text-left transition-transform active:scale-[0.99] ${SUBJECT_GLASS_CARD[seriesTask.subject]}`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                          <span className={sMeta.text}>{sMeta.name}</span>
                          <span className="opacity-40">·</span>
                          <span className="tabular-nums text-[#0B234A]/75 dark:text-sky-200/80">
                            {doneCount}/{planned} Days
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs font-bold text-[#07142B] dark:text-white">
                          {seriesTask.title}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-bold text-blue-700 dark:text-cyan-300">
                        Open &rarr;
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="ios-glass flex flex-wrap items-center justify-between gap-3 rounded-[28px] p-4 sm:px-5">
            <div className="flex items-center gap-2">
              {(['biology', 'physics', 'chemistry'] as CoreSubjectId[]).map((sub) => {
                const active = unitsSubject === sub;
                const count = SYLLABUS_UNITS[sub].length;
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setUnitsSubject(sub);
                    }}
                    className={`min-h-[36px] rounded-full px-3.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                        : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100'
                    }`}
                  >
                    {SUBJECT_META[sub].name} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <div className="h-2 w-28 overflow-hidden rounded-full bg-blue-500/15 dark:bg-sky-300/15">
                <div
                  className={`liquid-bar liquid-fill-wave h-full rounded-full ${SUBJECT_META[unitsSubject].bar}`}
                  style={{ width: `${Math.max(4, unitsPct)}%` }}
                />
              </div>
              <span className="tabular-nums text-xs font-bold text-[#07142B] dark:text-white">
                {coveredUnitsCount}/{activeUnitsList.length} covered ({unitsPct}%)
              </span>
            </div>
          </div>

          <div key={unitsSubject} className="space-y-2.5">
            {activeUnitsList.map((unit, uIdx) => {
              const subj = SUBJECT_META[unit.subject];
              const isCovered = Boolean(unitCoveredMap[unit.id]);
              const linkedSeries = activeSeriesByUnitId[unit.id];
              const linkedStats = linkedSeries ? statsById[linkedSeries.id] : undefined;
              const plannedDaysCount = linkedSeries
                ? Math.max(1, linkedSeries.plannedDays ?? 1, linkedStats?.timeline.length ?? 0)
                : 0;
              const ust = unitStatsMap[unit.id] ?? {
                investedMins: 0,
                scheduledMins: 0,
                activeTasks: 0,
                activeMissed: 0,
              };

              return (
                <div
                  key={unit.id}
                  className={`animate-card-cascade perf-card flex flex-col gap-3 rounded-[26px] border p-4 sm:flex-row sm:items-center sm:justify-between ${
                    SUBJECT_GLASS_CARD[unit.subject]
                  } ${isCovered ? 'opacity-80' : 'opacity-100'}`}
                  style={{ '--stagger-i': uIdx } as CSSProperties}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        haptics.success();
                        onToggleUnitCovered(unit.id);
                      }}
                      aria-label={`Mark ${unit.code} covered`}
                      className={`tactile-press relative mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors before:absolute before:-inset-1.5 before:content-[''] ${
                        isCovered
                          ? 'border-emerald-500 bg-emerald-500 text-white'
                          : 'border-blue-500/45 bg-blue-500/10 text-transparent dark:border-sky-300/45'
                      }`}
                    >
                      <Check className={`${isCovered ? 'animate-check-pop' : ''} h-4 w-4 stroke-[2.5]`} />
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs">
                        <span className={`font-bold ${subj.text}`}>{unit.code}</span>
                        <span className="opacity-40">·</span>
                        <span className="tabular-nums text-[#0B234A]/75 dark:text-sky-200/80">
                          {formatDuration(ust.investedMins)} studied
                        </span>
                        {linkedSeries && linkedSeries.status === 'active' && (
                          <>
                            <span className="opacity-40">·</span>
                            <span className="tabular-nums font-semibold text-blue-700 dark:text-cyan-300">
                              Series Day {Math.min(plannedDaysCount, (linkedStats?.completedCount ?? 0) + 1)}/{plannedDaysCount}
                            </span>
                          </>
                        )}
                        {ust.scheduledMins > 0 && (
                          <>
                            <span className="opacity-40">·</span>
                            <span className="tabular-nums text-blue-700 dark:text-cyan-300">
                              +{formatDuration(ust.scheduledMins)} booked
                            </span>
                          </>
                        )}
                        {ust.activeMissed > 0 && (
                          <>
                            <span className="opacity-40">·</span>
                            <span className="text-orange-600 dark:text-orange-300">
                              {ust.activeMissed} missed item
                            </span>
                          </>
                        )}
                      </div>
                      <p
                        className={`mt-0.5 text-sm font-bold text-[#07142B] dark:text-white sm:text-base ${
                          isCovered ? 'line-through opacity-75' : ''
                        }`}
                      >
                        {unit.title}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                    {linkedSeries ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            haptics.tap();
                            setInspectTaskId(linkedSeries.id);
                          }}
                          className="tactile-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-blue-600 px-3.5 text-xs font-semibold text-white shadow-sm dark:bg-blue-500 whitespace-nowrap"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>Open Series</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenCreate(unit.subject, unit.id, 'task')}
                        className="tactile-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-blue-600 px-3.5 text-xs font-semibold text-white shadow-sm dark:bg-blue-500 whitespace-nowrap"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>Start Series</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <>
          {/* Filter Controls — Single-Row Liquid Glass Scroll Capsules */}
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="ios-glass no-scrollbar relative flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-full p-1">
              {(
                [
                  { id: 'active', label: `Active (${activeTasksCount})` },
                  { id: 'classes', label: `Classes (${managedClasses.length})` },
                  { id: 'standalone', label: `Standalone (${standaloneQueuedCount})` },
                  { id: 'homework', label: `Homework (${activeHomeworkCount})` },
                  { id: 'needs-slot', label: `Unscheduled (${needsSlotCount})` },
                  { id: 'completed', label: `Done (${completedTasksCount})` },
                ] as { id: TaskFilterTab; label: string }[]
              ).map((tab) => {
                const active = filterTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setFilterTab(tab.id);
                    }}
                    className={`tactile-press relative min-h-[34px] shrink-0 overflow-hidden rounded-full px-3.5 text-xs font-semibold transition-all duration-200 whitespace-nowrap ${
                      active
                        ? tab.id === 'homework'
                          ? 'bg-gradient-to-b from-amber-400 to-amber-600 text-white shadow-[0_6px_16px_rgba(245,158,11,0.34),inset_0_1.5px_0_rgba(255,255,255,0.65)]'
                          : tab.id === 'standalone' || tab.id === 'classes'
                            ? 'bg-gradient-to-b from-cyan-500 to-sky-600 text-white shadow-[0_6px_16px_rgba(6,182,212,0.34),inset_0_1.5px_0_rgba(255,255,255,0.65)] dark:from-cyan-400 dark:to-sky-500 dark:text-[#04143B]'
                            : 'bg-gradient-to-b from-blue-500 to-blue-700 text-white shadow-[0_6px_16px_rgba(37,99,235,0.34),inset_0_1.5px_0_rgba(255,255,255,0.65)] dark:from-blue-400 dark:to-blue-600'
                        : 'text-[#0B234A]/78 hover:bg-white/35 dark:text-sky-200/80 dark:hover:bg-white/10'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-1.5 top-0.5 h-[42%] rounded-full bg-gradient-to-b from-white/45 to-transparent"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="ios-glass no-scrollbar relative flex max-w-full flex-nowrap items-center gap-1 self-start overflow-x-auto rounded-full p-1 sm:self-auto">
              {(['all', 'biology', 'physics', 'chemistry', 'other'] as const).map((sub) => {
                const active = subjectFilter === sub;
                const label = sub === 'all' ? 'All' : SUBJECT_META[sub].short;
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setSubjectFilter(sub);
                    }}
                    className={`tactile-press relative min-h-[32px] shrink-0 overflow-hidden rounded-full px-3 text-[11px] font-semibold transition-all duration-200 whitespace-nowrap ${
                      active
                        ? 'bg-gradient-to-b from-blue-500 to-blue-700 text-white shadow-[0_6px_16px_rgba(37,99,235,0.32),inset_0_1.5px_0_rgba(255,255,255,0.62)] dark:from-blue-400 dark:to-blue-600'
                        : 'text-[#0B234A]/78 hover:bg-white/35 dark:text-sky-200/80 dark:hover:bg-white/10'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-1 top-0.5 h-[42%] rounded-full bg-gradient-to-b from-white/42 to-transparent"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Classes Tab */}
          {filterTab === 'classes' ? (
            <ClassesSectionPanel
              managedClasses={managedClasses}
              savedTutors={savedTutors}
              slots={slots}
              tasks={tasks}
              dailyLogs={dailyLogs}
              subjectFilter={subjectFilter}
              onAddManagedClass={(entry, sync, openRev) =>
                onAddManagedClass?.(entry, sync, openRev)
              }
              onUpdateManagedClass={(entry, sync, openRev) =>
                onUpdateManagedClass?.(entry, sync, openRev)
              }
              onDeleteManagedClass={(id, rem) => onDeleteManagedClass?.(id, rem)}
              onSyncClassFixtures={(entry) => onSyncClassFixtures?.(entry)}
              onPlanClassReviseLoop={(entry, fixId) => onPlanClassReviseLoop?.(entry, fixId)}
              onToggleReviseSlotComplete={onToggleLinkedSlotComplete}
              onOpenReviseSeriesTask={(taskId) => setInspectTaskId(taskId)}
              onAddSavedTutor={(name) => onAddSavedTutor?.(name)}
              onDeleteSavedTutor={(name) => onDeleteSavedTutor?.(name)}
            />
          ) : /* Standalone Queued Sessions Tab */
          filterTab === 'standalone' ? (
            visibleStandaloneSessions.length === 0 ? (
              <section className="ios-glass mt-4 flex flex-col items-center justify-center rounded-[34px] px-6 py-12 text-center">
                <Inbox className="empty-float-breathe h-8 w-8 text-cyan-600 dark:text-cyan-300" />
                <div className="mt-3 flex items-center justify-center gap-1.5">
                  <p className="text-sm font-semibold text-[#07142B] dark:text-white">
                    No standalone queued sessions
                  </p>
                  <InfoTip
                    title="Standalone Queue"
                    text="Queue a standalone session from Home Quick Add or unschedule any Timetable block to keep it here until you assign a day and time."
                  />
                </div>
              </section>
            ) : (
              <section key={filterTab} className="mt-4 space-y-2.5">
                {visibleStandaloneSessions.map((session, sIdx) => {
                  const meta = getSlotVisualMeta(session);
                  const kindLabel = formatSessionKindLabel(session);
                  const dur = Math.max(
                    15,
                    session.plannedDurationMins ?? getEffectiveDurationMinutes(session),
                  );
                  const unit = findSyllabusUnit(session.unitId);
                  const { total: totalChecks, done: doneChecks } = countChecklistProgress(session.checklist);
                  const isDone = Boolean(session.isCompleted);
                  return (
                    <div
                      key={`standalone-q-${session.id}`}
                      className={`animate-card-cascade perf-card rounded-[28px] border p-4 transition-opacity ${
                        getSlotGlassClass(session)
                      } ${isDone ? 'opacity-65' : 'opacity-100'}`}
                      style={{ '--stagger-i': sIdx } as CSSProperties}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isDone) haptics.success();
                            else haptics.tick();
                            onToggleLinkedSlotComplete(session);
                          }}
                          aria-label={isDone ? `Unmark ${session.title}` : `Complete ${session.title}`}
                          className={`tactile-press relative mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors before:absolute before:-inset-2 before:content-[''] ${
                            isDone
                              ? SUBJECT_COMPLETE_RING[session.subject].checked
                              : SUBJECT_COMPLETE_RING[session.subject].unchecked
                          }`}
                        >
                          {isDone && <Check className="animate-check-pop h-3.5 w-3.5 stroke-[3]" />}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            haptics.tap();
                            setInspectSlotId(session.id);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className={`font-bold ${meta.text}`}>{meta.name}</span>
                            <span className="opacity-40">·</span>
                            <span className="font-semibold text-cyan-700 dark:text-cyan-300">
                              {kindLabel}
                            </span>
                            {unit && (
                              <>
                                <span className="opacity-40">·</span>
                                <span className="font-semibold text-[#0B234A]/80 dark:text-sky-100/85">
                                  {unit.code}
                                </span>
                              </>
                            )}
                            <span className="opacity-40">·</span>
                            <span className="tabular-nums font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                              {formatDuration(dur)}
                            </span>
                            {session.deadlineISO && (
                              <>
                                <span className="opacity-40">·</span>
                                <span className="tabular-nums font-semibold text-orange-600 dark:text-orange-300">
                                  {formatDeadlineRelative(session.deadlineISO, todayISO)}
                                </span>
                              </>
                            )}
                          </div>

                          <p
                            className={`mt-1 text-base font-bold tracking-tight text-[#07142B] dark:text-white ${
                              isDone ? 'line-through opacity-75' : ''
                            }`}
                          >
                            {session.title}
                          </p>

                          {totalChecks > 0 && (
                            <p className="tabular-nums mt-1 text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                              {doneChecks}/{totalChecks} checkboxes done
                            </p>
                          )}
                        </button>

                        <div className="flex shrink-0 items-center gap-1.5">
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
                                  initialMode: 'manual',
                                  targetSessionId: session.id,
                                },
                                (sug) => {
                                  if (!onUpdateSlot) return;
                                  const targetDate = sug.dateISO ?? dayToDateMap[sug.day] ?? todayISO;
                                  onUpdateSlot({
                                    ...session,
                                    isUnscheduled: false,
                                    day: sug.day,
                                    specificDateISO: targetDate,
                                    startTime: sug.startTime,
                                    endTime: sug.endTime,
                                    autoBlock: sug.autoBlock,
                                    plannedDurationMins: getDurationMinutes(sug.startTime, sug.endTime),
                                  });
                                },
                              );
                            }}
                            className="ios-glass-control inline-flex min-h-[38px] items-center gap-1 rounded-full px-3 text-xs font-semibold text-[#07142B] dark:text-sky-100 whitespace-nowrap"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            <span>Manual</span>
                          </button>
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
                                (sug) => {
                                  if (!onUpdateSlot) return;
                                  const targetDate = sug.dateISO ?? dayToDateMap[sug.day] ?? todayISO;
                                  onUpdateSlot({
                                    ...session,
                                    isUnscheduled: false,
                                    day: sug.day,
                                    specificDateISO: targetDate,
                                    startTime: sug.startTime,
                                    endTime: sug.endTime,
                                    autoBlock: sug.autoBlock,
                                    plannedDurationMins: getDurationMinutes(sug.startTime, sug.endTime),
                                  });
                                },
                              );
                            }}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-blue-600 px-3.5 text-xs font-semibold text-white shadow-sm dark:bg-blue-500 whitespace-nowrap"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            <span>Auto</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </section>
            )
          ) : /* Series Queue List */
          visibleTasks.length === 0 ? (
            <section className="ios-glass mt-4 flex flex-col items-center justify-center rounded-[34px] px-6 py-12 text-center">
              {filterTab === 'homework' ? (
                <ClipboardList className="h-8 w-8 text-amber-500 dark:text-amber-300" />
              ) : (
                <Layers className="h-8 w-8 text-blue-600 dark:text-sky-300" />
              )}
              <p className="mt-3 text-sm font-semibold text-[#07142B] dark:text-white">
                {filterTab === 'completed'
                  ? 'No completed series yet'
                  : filterTab === 'homework'
                    ? 'No class homework saved yet'
                    : filterTab === 'needs-slot'
                      ? 'All active series sessions already have scheduled windows'
                      : 'Your Series queue is clear'}
              </p>
              <p className="mt-1 max-w-sm text-xs text-[#0B234A]/70 dark:text-sky-200/75">
                {filterTab === 'homework'
                  ? 'Log homework from any class, save it as a Series, and drop its sessions into open Timetable gaps.'
                  : 'Create a Series or open Units (35) to connect Sessions cleanly—mix Live Classes, Recordings, Discussions, Study, and Questions.'}
              </p>
              {filterTab !== 'completed' && (
                <div className="mt-4 flex items-center gap-2">
                  {filterTab === 'homework' ? (
                    <button
                      type="button"
                      onClick={() => handleOpenCreate(undefined, undefined, 'homework')}
                      className="tactile-press min-h-[44px] rounded-full bg-amber-500 px-5 text-xs font-semibold text-white shadow-md shadow-amber-500/25"
                    >
                      Log Class Homework
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenCreate()}
                        className="tactile-press min-h-[44px] rounded-full bg-blue-600 px-5 text-xs font-semibold text-white shadow-md shadow-blue-600/25 dark:bg-blue-500"
                      >
                        Create First Series
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setPlannerMode('units');
                        }}
                        className="ios-glass-control tactile-press min-h-[44px] rounded-full px-5 text-xs font-semibold"
                      >
                        Browse 35 Units
                      </button>
                    </>
                  )}
                </div>
              )}
            </section>
          ) : (
            <section key={filterTab} className="mt-4 space-y-3">
              {visibleTasks.map((task, idx) => {
                const subj = SUBJECT_META[task.subject];
                const unit = findSyllabusUnit(task.unitId);
                const imp = IMPORTANCE_META[task.importance ?? 'medium'];
                const deadlineLabel = formatDeadlineRelative(task.deadlineISO, todayISO);
                const st = statsById[task.id] ?? {
                  linkedSlots: [],
                  timeline: [],
                  completedCount: 0,
                  incompleteCount: 0,
                  overdueCount: 0,
                  upcomingCount: 0,
                  nextUpcomingSlot: null,
                  loggedMinutes: 0,
                  scheduledMinutes: 0,
                  needsFollowUpSlot: false,
                };
                const totalPlanSessions = st.timeline.length;
                const { done: doneSub, total: totalSub } = countChecklistProgress(task.checklist);
                const nextSubItem = (() => {
                  for (const c of task.checklist) {
                    const subs = c.subtasks ?? [];
                    if (subs.length > 0) {
                      const openSub = subs.find((s) => !s.done);
                      if (openSub) return `${c.text} · ${openSub.text}`;
                    } else if (!c.done) {
                      return c.text;
                    }
                  }
                  return null;
                })();
                const targetPct =
                  task.targetMinutes && task.targetMinutes > 0
                    ? Math.min(100, Math.round((st.loggedMinutes / task.targetMinutes) * 100))
                    : null;
                const isDragging = draggingId === task.id;
                const rankNum = String(idx + 1).padStart(2, '0');
                const taskCashUsd = completedLinkedTaskIds.has(task.id)
                  ? 3_000
                  : Math.max(2_500, computeSelfStudyEarningsForSession(0, Math.max(30, task.defaultSessionMins)));
                const momentum = evaluateSeriesMomentum({
                  task,
                  sessions: st.linkedSlots,
                  dailyLogs,
                  todayISO,
                });

                const customColor = task.colorTheme || null;
                const customAlpha = (hex: string, a: number) => {
                  const clean = hex.replace('#', '');
                  if (clean.length !== 6) return `rgba(14,165,233,${a})`;
                  return `rgba(${parseInt(clean.slice(0, 2), 16)}, ${parseInt(clean.slice(2, 4), 16)}, ${parseInt(clean.slice(4, 6), 16)}, ${a})`;
                };

                return (
                  <div
                    key={task.id}
                    ref={(el) => {
                      cardRefs.current[task.id] = el;
                    }}
                    className={`animate-card-cascade perf-card relative overflow-hidden rounded-[34px] border p-4 transition-transform duration-150 sm:p-5 ${
                      SUBJECT_GLASS_CARD[task.subject]
                    } ${isDragging ? 'z-20 scale-[1.02] ring-2 ring-cyan-400/75' : ''}`}
                    style={
                      {
                        '--stagger-i': idx,
                        ...(customColor
                          ? {
                              borderColor: customAlpha(customColor, 0.5),
                              boxShadow: `0 12px 30px -16px ${customAlpha(customColor, 0.45)}, inset 0 1px 0 rgba(255,255,255,0.52)`,
                              backgroundImage: `radial-gradient(circle at 6% 12%, ${customAlpha(customColor, 0.22)} 0%, transparent 58%)`,
                            }
                          : {}),
                      } as CSSProperties
                    }
                  >
                    {customColor && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-5 left-0 top-5 w-1.5 rounded-r-full"
                        style={{
                          backgroundColor: customColor,
                          boxShadow: `0 0 12px ${customAlpha(customColor, 0.55)}`,
                        }}
                      />
                    )}
                    <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-3.5">
                      <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
                      <div className="flex shrink-0 flex-col items-center gap-1 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (task.status === 'active') haptics.success();
                            else haptics.tick();
                            onUpdateTask({
                              ...task,
                              status: task.status === 'active' ? 'completed' : 'active',
                            });
                          }}
                          aria-label={
                            task.status === 'completed'
                              ? `Reopen ${task.title}`
                              : `Mark ${task.title} done`
                          }
                          title={
                            task.status === 'completed'
                              ? 'Reopen task'
                              : `Finish task (${formatUsdCompact(taskCashUsd, true)})`
                          }
                          className={`tactile-press relative flex h-6 w-6 items-center justify-center rounded-full border transition-colors before:absolute before:-inset-2 before:content-[''] ${
                            task.status === 'completed'
                              ? SUBJECT_COMPLETE_RING[task.subject].checked
                              : SUBJECT_COMPLETE_RING[task.subject].unchecked
                          }`}
                        >
                          {task.status === 'completed' && <Check className="animate-check-pop h-3.5 w-3.5 stroke-[3]" />}
                        </button>
                        <div
                          onPointerDown={() => {
                            haptics.tap();
                            setDraggingId(task.id);
                          }}
                          title="Drag to reorder priority"
                          className="flex min-h-[32px] w-7 cursor-grab touch-none items-center justify-center rounded-full text-[#0B234A]/50 transition-colors hover:bg-white/30 active:cursor-grabbing dark:text-sky-200/55 dark:hover:bg-sky-300/10"
                        >
                          <GripVertical className="h-4 w-4" />
                        </div>
                        <span className="tabular-nums text-[10.5px] font-bold text-[#0B234A]/45 dark:text-sky-200/45">
                          {rankNum}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          setInspectTaskId(task.id);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-start gap-2.5">
                          {(task.ringStyle ?? studio?.defaultRingStyle ?? 'donut') !== 'bar' && (
                            <SeriesRing
                              size={42}
                              mini
                              ringStyle={task.ringStyle ?? studio?.defaultRingStyle ?? 'donut'}
                              sessionPct={momentum.sessionPct}
                              checklistPct={momentum.checklistPct}
                              completedSessions={momentum.completedSessions}
                              totalSessions={momentum.totalSessions}
                              accentHex={task.colorTheme || subj.accentHex}
                            />
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className={`font-bold ${subj.text}`}>{subj.name}</span>
                              <span className={`rounded-full border px-2 py-0.5 text-[9.5px] font-bold leading-none ${momentum.rarityColorClass}`}>
                                {momentum.rarity}
                              </span>
                              {momentum.tMinusLabel && (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold leading-none ${
                                    momentum.tMinusTone === 'red'
                                      ? 'bg-rose-500/18 text-rose-700 dark:text-rose-200'
                                      : momentum.tMinusTone === 'amber'
                                        ? 'bg-amber-500/18 text-amber-700 dark:text-amber-200'
                                        : 'bg-sky-500/15 text-sky-800 dark:text-cyan-200'
                                  }`}
                                >
                                  {momentum.tMinusLabel}
                                </span>
                              )}
                              {momentum.streakCount > 1 && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                                  <CrystalFlameIcon className="h-3 w-3 shrink-0" />
                                  <span>{momentum.streakCount}×</span>
                                </span>
                              )}
                              <span className={`text-[10.5px] font-bold ${imp.text}`}>{imp.short}</span>
                            </div>

                            <p className="mt-1 flex items-center gap-1.5 text-[16px] font-bold tracking-tight text-[#07142B] dark:text-white sm:text-lg">
                              {task.iconEmoji && (
                                <CustomGlyphIcon
                                  glyph={task.iconEmoji}
                                  fallbackKind="study"
                                  className="h-4.5 w-4.5 shrink-0"
                                />
                              )}
                              <span className="truncate">{task.title}</span>
                            </p>

                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#0B234A]/72 dark:text-sky-200/75">
                              <span
                                className={`tabular-nums font-bold whitespace-nowrap ${customColor ? '' : 'text-blue-700 dark:text-cyan-300'}`}
                                style={customColor ? { color: customColor } : undefined}
                              >
                                S{Math.min(momentum.totalSessions, st.completedCount + (st.completedCount < momentum.totalSessions ? 1 : 0))}/{momentum.totalSessions}
                              </span>
                              {task.seasons && task.seasons.length > 0 && (
                                <>
                                  <span className="opacity-35">·</span>
                                  <span className="font-semibold whitespace-nowrap text-violet-700 dark:text-violet-300">
                                    {task.seasons.length} Season{task.seasons.length === 1 ? '' : 's'}
                                  </span>
                                </>
                              )}
                              <span className="opacity-35">·</span>
                              <span className="whitespace-nowrap">{momentum.paceLabel}</span>
                              {task.kind === 'revision-loop' && (task.cycleWeekISO || task.deadlineISO) && (
                                <span className="tabular-nums font-semibold text-cyan-700 whitespace-nowrap dark:text-cyan-300">
                                  ·{' '}
                                  {task.cycleWeekISO
                                    ? `${formatShortDateISO(task.cycleWeekISO)}–${formatShortDateISO(task.deadlineISO ?? addDaysISO(task.cycleWeekISO, 6))}`
                                    : `Ends ${formatShortDateISO(task.deadlineISO!)}`}
                                </span>
                              )}
                              {unit && (
                                <span className="whitespace-nowrap">· {unit.code}</span>
                              )}
                              {deadlineLabel && (
                                <span className="tabular-nums font-medium text-orange-600 whitespace-nowrap dark:text-orange-300">
                                  · {deadlineLabel}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Connected Sessions Progress Bar + Clean Session Strip */}
                        {(() => {
                          const plannedDaysCount = Math.max(
                            1,
                            task.plannedDays ?? 1,
                            totalPlanSessions,
                          );
                          if (plannedDaysCount <= 1 && totalPlanSessions === 0) return null;
                          const dayItems = Array.from({ length: plannedDaysCount }, (_, i) => {
                            const dayNum = i + 1;
                            const matchedSlot =
                              st.timeline.find(
                                (e) => (e.slot.seriesOrder ?? e.slot.seriesDayIndex) === dayNum,
                              ) ?? st.timeline[i];
                            return { dayNum, entry: matchedSlot };
                          });
                          return (
                            <div className="mt-2.5 space-y-1.5">
                              <div
                                className="grid gap-1"
                                style={{
                                  gridTemplateColumns: `repeat(${Math.min(10, plannedDaysCount)}, minmax(0, 1fr))`,
                                }}
                              >
                                {dayItems.map(({ dayNum, entry }) => {
                                  const useCustomSeg =
                                    customColor &&
                                    entry?.status !== 'completed' &&
                                    entry?.status !== 'partial' &&
                                    entry?.status !== 'overdue';
                                  return (
                                    <div
                                      key={`seg-${task.id}-${dayNum}`}
                                      className={`h-1.5 rounded-full ${
                                        entry?.status === 'completed'
                                          ? 'bg-emerald-500'
                                          : entry?.status === 'partial'
                                            ? 'bg-amber-400'
                                            : entry?.status === 'overdue'
                                              ? 'bg-orange-500/85'
                                              : useCustomSeg
                                                ? ''
                                                : entry?.isUpNext
                                                  ? 'bg-cyan-400'
                                                  : entry?.status === 'queued'
                                                    ? 'bg-blue-500/25 dark:bg-sky-300/25'
                                                    : entry
                                                      ? 'bg-blue-500/55 dark:bg-sky-300/45'
                                                      : 'bg-blue-500/15 dark:bg-sky-300/15'
                                      }`}
                                      style={
                                        useCustomSeg && customColor
                                          ? {
                                              backgroundColor: entry?.isUpNext
                                                ? customColor
                                                : entry?.status === 'queued'
                                                  ? customAlpha(customColor, 0.28)
                                                  : entry
                                                    ? customAlpha(customColor, 0.62)
                                                    : customAlpha(customColor, 0.16),
                                            }
                                          : undefined
                                      }
                                    />
                                  );
                                })}
                              </div>
                              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[10.5px]">
                                {dayItems.slice(0, 8).map(({ dayNum, entry }) => (
                                  <span
                                    key={`lbl-${task.id}-${dayNum}`}
                                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 tabular-nums font-semibold whitespace-nowrap ${
                                      entry?.status === 'completed'
                                        ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                        : entry?.status === 'overdue'
                                          ? 'border-orange-500/35 bg-orange-500/12 text-orange-700 dark:text-orange-300'
                                          : entry?.isUpNext
                                            ? 'border-blue-500/35 bg-blue-500/12 text-blue-700 dark:border-cyan-400/35 dark:text-cyan-300'
                                            : entry?.status === 'queued'
                                              ? 'border-slate-400/25 bg-white/30 text-[#0B234A]/65 dark:border-sky-300/15 dark:bg-sky-950/30 dark:text-sky-200/65'
                                              : entry
                                                ? 'border-blue-500/20 bg-white/40 text-[#0B234A]/80 dark:border-sky-300/20 dark:bg-sky-950/35 dark:text-sky-100/85'
                                                : 'border-slate-400/20 bg-transparent text-[#0B234A]/50 dark:text-sky-200/55'
                                    }`}
                                  >
                                    {entry?.status === 'completed' && (
                                      <Check className="h-2.5 w-2.5 shrink-0 stroke-[2.75]" />
                                    )}
                                    <span>S{dayNum}</span>
                                    {entry?.status === 'queued' ? (
                                      <span className="opacity-70">Queued</span>
                                    ) : entry?.dateISO ? (
                                      <span className="opacity-80">{formatShortDateISO(entry.dateISO)}</span>
                                    ) : null}
                                  </span>
                                ))}
                                {dayItems.length > 8 && (
                                  <span className="shrink-0 tabular-nums px-1 text-[#0B234A]/60 dark:text-sky-200/65">
                                    +{dayItems.length - 8}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {totalSub > 0 && (
                          <div className="mt-2.5">
                            <div className="flex items-center gap-2.5">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-blue-500/15 dark:bg-sky-300/15">
                                <div
                                  className={`h-full rounded-full transition-[width] duration-300 ${customColor ? '' : subj.bar}`}
                                  style={{
                                    width: `${Math.round((doneSub / totalSub) * 100)}%`,
                                    ...(customColor ? { backgroundColor: customColor } : {}),
                                  }}
                                />
                              </div>
                              <span className="tabular-nums text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                                {doneSub}/{totalSub}
                              </span>
                            </div>
                            {nextSubItem && (
                              <p className="mt-1 truncate text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                                Next item: {nextSubItem}
                              </p>
                            )}
                          </div>
                        )}

                        {totalSub === 0 && targetPct !== null && task.targetMinutes && (
                          <div className="mt-2.5 flex items-center gap-2.5">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-blue-500/15 dark:bg-sky-300/15">
                              <div
                                className={`h-full rounded-full transition-[width] duration-300 ${customColor ? '' : subj.bar}`}
                                style={{
                                  width: `${targetPct}%`,
                                  ...(customColor ? { backgroundColor: customColor } : {}),
                                }}
                              />
                            </div>
                            <span className="tabular-nums text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                              {targetPct}% of {formatDuration(task.targetMinutes)}
                            </span>
                          </div>
                        )}

                        {task.notes && totalSub === 0 && (
                          <p className="mt-1.5 flex items-center gap-1.5 truncate text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                            <FileText className="h-3 w-3 shrink-0 opacity-75" />
                            <span className="truncate">{task.notes}</span>
                          </p>
                        )}
                      </button>
                      </div>

                      <div className="flex shrink-0 flex-row-reverse items-center justify-between gap-2 border-t border-white/30 pt-2.5 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0 dark:border-sky-300/12">
                        <div className="flex items-center gap-1.5">
                          {visibleTasks.length > 1 && (
                            <div className="hidden items-center gap-0.5 sm:flex">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveTaskPriority(task.id, -1)}
                                aria-label="Move priority up"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#0B234A]/65 transition-transform duration-100 hover:bg-blue-500/15 active:scale-90 disabled:opacity-25 dark:text-sky-200"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === visibleTasks.length - 1}
                                onClick={() => moveTaskPriority(task.id, 1)}
                                aria-label="Move priority down"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#0B234A]/65 transition-transform duration-100 hover:bg-blue-500/15 active:scale-90 disabled:opacity-25 dark:text-sky-200"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              haptics.tap();
                              setInspectTaskId(task.id);
                            }}
                            className="ios-glass-control tactile-press hidden min-h-[38px] items-center rounded-full px-3 text-xs font-semibold text-[#07142B] sm:inline-flex dark:text-sky-100"
                          >
                            Details
                          </button>

                          {task.status === 'active' && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const firstQueued = st.timeline.find((e) => e.status === 'queued')?.slot;
                                  const targetOrder =
                                    firstQueued?.seriesOrder ??
                                    firstQueued?.seriesDayIndex ??
                                    st.timeline.length + 1;
                                  openSuggesterForTask(
                                    task,
                                    firstQueued?.plannedDurationMins,
                                    'manual',
                                    targetOrder,
                                    undefined,
                                    false,
                                    1,
                                    firstQueued,
                                  );
                                }}
                                title="Pick exact date & time manually"
                                className="ios-glass-control tactile-press inline-flex min-h-[38px] items-center gap-1 rounded-full px-3 text-xs font-semibold text-[#07142B] dark:text-sky-100 whitespace-nowrap"
                              >
                                <Clock className="h-3.5 w-3.5" />
                                <span>Manual</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const queuedOrders = st.timeline
                                    .filter((e) => e.status === 'queued')
                                    .map((e, i) => e.slot.seriesOrder ?? e.slot.seriesDayIndex ?? i + 1);
                                  const planned = Math.max(1, task.plannedDays ?? 1);
                                  const scheduledSet = new Set(
                                    st.timeline
                                      .filter((e) => e.status !== 'queued')
                                      .map((e, i) => e.slot.seriesOrder ?? e.slot.seriesDayIndex ?? i + 1),
                                  );
                                  const openIndices =
                                    queuedOrders.length > 0
                                      ? queuedOrders
                                      : Array.from({ length: planned }, (_, i) => i + 1).filter(
                                          (d) => !scheduledSet.has(d),
                                        );
                                  const defaultIndices =
                                    openIndices.length > 0
                                      ? openIndices
                                      : [st.timeline.length + 1];
                                  openSuggesterForTask(
                                    task,
                                    undefined,
                                    'auto',
                                    defaultIndices.length === 1 ? defaultIndices[0] : undefined,
                                    defaultIndices,
                                    true,
                                    defaultIndices.length,
                                  );
                                }}
                                title="Auto-suggest best free gaps"
                                className={`tactile-press relative inline-flex min-h-[38px] items-center gap-1.5 overflow-hidden rounded-full px-3.5 text-xs font-semibold text-white whitespace-nowrap ${
                                  customColor
                                    ? ''
                                    : 'bg-gradient-to-b from-blue-500 to-blue-700 shadow-[0_6px_16px_rgba(37,99,235,0.34),inset_0_1.5px_0_rgba(255,255,255,0.62)] dark:from-blue-400 dark:to-blue-600'
                                }`}
                                style={
                                  customColor
                                    ? {
                                        backgroundImage: `linear-gradient(180deg, ${customColor}, ${customAlpha(customColor, 0.85)})`,
                                        boxShadow: `0 6px 16px ${customAlpha(customColor, 0.36)}, inset 0 1.5px 0 rgba(255,255,255,0.55)`,
                                      }
                                    : undefined
                                }
                              >
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-x-1.5 top-0.5 h-[42%] rounded-full bg-gradient-to-b from-white/40 to-transparent"
                                />
                                <CalendarPlus className="relative z-10 h-3.5 w-3.5" />
                                <span className="relative z-10">Auto</span>
                              </button>
                            </div>
                          )}
                        </div>

                        <p className="tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-medium text-[#0B234A]/68 dark:text-sky-200/72">
                          <span className="whitespace-nowrap">{st.completedCount + st.incompleteCount} logged</span>
                          <span className="opacity-40">·</span>
                          <span className="whitespace-nowrap">{st.upcomingCount} booked</span>
                          <span className="opacity-40">·</span>
                          <span className="font-semibold text-emerald-700 whitespace-nowrap dark:text-emerald-300">
                            {formatUsdCompact(taskCashUsd, true)}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </>
      )}
      </div>

      {/* Create Series Modal (Name, Subject, Task Type, Planned Days, Optional Deadline, Manual/Auto) */}
      <CrystalSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        maxWidthClass="max-w-lg"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Create Study Series</h2>
            <p className="text-[11px] text-[#0B234A]/65 dark:text-sky-200/70">
              Plan multi-day work and add day-specific tasks inside once created
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(false)}
            aria-label="Close create series modal"
            className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full transition-transform duration-100 active:scale-90"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3.5 space-y-3.5">
          {/* Templates & Cadence Library (#3) */}
          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Start From Template
              </label>
              {selectedTemplateId && (
                <button
                  type="button"
                  onClick={() => setSelectedTemplateId('')}
                  className="text-[11px] font-semibold text-blue-700 dark:text-cyan-300"
                >
                  Clear Template
                </button>
              )}
            </div>
            <div className="mt-1.5 flex snap-x gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {[...BUILTIN_SERIES_TEMPLATES, ...userTemplates].map((tpl) => {
                const active = selectedTemplateId === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    className={`flex shrink-0 snap-start items-center gap-1 rounded-2xl border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-blue-500 bg-blue-600 text-white'
                        : 'ios-glass-control text-[#07142B] dark:text-sky-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        setSelectedTemplateId(active ? '' : tpl.id);
                        if (!active) {
                          setNewPlannedDays(tpl.sessions.length);
                          setNewSessionMins(tpl.defaultSessionMins);
                          if (!newTitle.trim()) setNewTitle(tpl.name);
                        }
                      }}
                      className="inline-flex items-center gap-1 whitespace-nowrap text-left"
                    >
                      {tpl.isBuiltIn ? (
                        <CrystalBoltIcon className="h-3 w-3 shrink-0" />
                      ) : (
                        <CrystalStarIcon className="h-3 w-3 shrink-0" />
                      )}
                      <span>
                        {tpl.name} ({tpl.sessions.length})
                      </span>
                    </button>
                    {!tpl.isBuiltIn && onDeleteUserTemplate && (
                      <button
                        type="button"
                        onClick={() => onDeleteUserTemplate(tpl.id)}
                        aria-label={`Delete ${tpl.name}`}
                        className="ml-1 opacity-75 hover:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {selectedTemplateId && (
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                <input
                  type="text"
                  value={tplVarChapter}
                  onChange={(e) => setTplVarChapter(e.target.value)}
                  placeholder="{chapter}"
                  className="ios-glass-control min-h-[34px] rounded-full px-3 text-[11px] focus:outline-none"
                />
                <input
                  type="text"
                  value={tplVarUnit}
                  onChange={(e) => setTplVarUnit(e.target.value)}
                  placeholder="{unit}"
                  className="ios-glass-control min-h-[34px] rounded-full px-3 text-[11px] focus:outline-none"
                />
                <input
                  type="text"
                  value={tplVarClass}
                  onChange={(e) => setTplVarClass(e.target.value)}
                  placeholder="{class}"
                  className="ios-glass-control min-h-[34px] rounded-full px-3 text-[11px] focus:outline-none"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
              Series Name
            </label>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Chem Organic Cover, Unit 4 Genetics..."
              className="ios-glass-control mt-1 min-h-[44px] w-full rounded-full px-4 text-sm font-medium placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
              Subject / Category
            </label>
            <div className="ios-glass-control relative mt-1 grid grid-cols-4 gap-1 rounded-full p-1">
              {(['biology', 'physics', 'chemistry', 'other'] as SubjectId[]).map((subj) => {
                const meta = SUBJECT_META[subj];
                const active = newSubject === subj;
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setNewSubject(subj);
                      setNewUnitId('');
                    }}
                    className={`min-h-[36px] rounded-full text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                        : meta.text
                    }`}
                  >
                    {meta.short}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
              Task Type
            </label>
            <div className="ios-glass-control mt-1 grid grid-cols-3 gap-1 rounded-full p-1">
              {(
                [
                  { id: 'task', label: 'Unit Covering' },
                  { id: 'homework', label: 'Homework' },
                  { id: 'missed', label: 'Missed Cover' },
                ] as const
              ).map((opt) => {
                const active = newKind === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setNewKind(opt.id);
                      if (!newDaysTouchedRef.current) {
                        setNewPlannedDays(opt.id === 'homework' ? 1 : 3);
                      }
                      if (opt.id === 'homework') setNewSessionMins(60);
                    }}
                    className={`min-h-[36px] rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? opt.id === 'homework'
                          ? 'bg-amber-500 text-white shadow-sm'
                          : opt.id === 'missed'
                            ? 'bg-orange-500 text-white shadow-sm'
                            : 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                        : 'text-[#0B234A]/75 dark:text-sky-200/80'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chemistry Mixed-Mode Cover Series Preset */}
          {newKind === 'missed' && !selectedTemplateId && (
            <div>
              <label className="block text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Missed Cover Session Mix
              </label>
              <div className="ios-glass-control mt-1 grid grid-cols-3 gap-1 rounded-full p-1">
                {(
                  [
                    { id: 'recordings', label: 'Recordings Only' },
                    { id: 'rec-rev', label: 'Rec + Revision' },
                    { id: 'full-cover', label: 'Rec → Rev → Qs' },
                  ] as const
                ).map((mix) => (
                  <button
                    key={mix.id}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setNewCoverMix(mix.id);
                    }}
                    className={`min-h-[34px] rounded-full text-[11px] font-semibold transition-colors ${
                      newCoverMix === mix.id
                        ? 'bg-orange-500 text-white shadow-sm'
                        : 'text-[#0B234A]/75 dark:text-sky-200/80'
                    }`}
                  >
                    {mix.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {newKind === 'homework' && classOptions.length > 0 ? (
            <div>
              <label className="block text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                From Class
              </label>
              <select
                value={newSourceClassSlotId}
                onChange={(e) => {
                  const slotId = e.target.value;
                  setNewSourceClassSlotId(slotId);
                  const picked = classOptions.find((c) => c.id === slotId);
                  if (picked) {
                    haptics.tick();
                    setNewSourceClassTitle(picked.label);
                    setNewSubject(picked.subject);
                    setNewUnitId('');
                    setNewDeadlineISO(computeDueBeforeClassISO(picked.day));
                  } else {
                    setNewSourceClassTitle('');
                  }
                }}
                className="ios-glass-control mt-1 min-h-[44px] w-full rounded-full px-4 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
              >
                <option value="" className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white">
                  Any / General Class Homework
                </option>
                {classOptions.map((c) => (
                  <option
                    key={c.id}
                    value={c.id}
                    className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                  >
                    {SUBJECT_META[c.subject].short} · {c.label}
                  </option>
                ))}
              </select>
            </div>
          ) : SYLLABUS_UNITS[newSubject].length > 0 ? (
            <div>
              <label className="block text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Syllabus Unit
              </label>
              <select
                value={newUnitId}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewUnitId(val);
                  if (val && !newTitle.trim()) {
                    const u = findSyllabusUnit(val);
                    if (u) setNewTitle(`${u.code}: ${u.title}`);
                  }
                }}
                className="ios-glass-control mt-1 min-h-[44px] w-full rounded-full px-4 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
              >
                <option value="" className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white">
                  General / Custom Topic
                </option>
                {SYLLABUS_UNITS[newSubject].map((u) => (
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
          ) : null}

          {/* Planned Days / Sessions */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                {newKind === 'homework' ? 'Sessions / Days' : 'Planned Days'}
              </label>
              <span className="tabular-nums text-xs font-bold text-blue-700 dark:text-cyan-300">
                {newPlannedDays}{' '}
                {newPlannedDays === 1
                  ? newKind === 'homework'
                    ? 'session (1 slot)'
                    : 'Day'
                  : newKind === 'homework'
                    ? `sessions · ${newPlannedDays} slots`
                    : `Days (Day 1–Day ${newPlannedDays})`}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              <div className="ios-glass-control grid flex-1 grid-cols-5 gap-1 rounded-full p-1">
                {[1, 2, 3, 4, 5].map((dCount) => (
                  <button
                    key={dCount}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      newDaysTouchedRef.current = true;
                      setNewPlannedDays(dCount);
                    }}
                    className={`tabular-nums min-h-[34px] rounded-full text-xs font-semibold transition-colors ${
                      newPlannedDays === dCount
                        ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                        : 'text-[#0B234A]/75 dark:text-sky-200/80'
                    }`}
                  >
                    {dCount}{newKind === 'homework' ? '' : 'd'}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={1}
                value={newPlannedDays}
                onChange={(e) => {
                  newDaysTouchedRef.current = true;
                  setNewPlannedDays(Math.max(1, Math.round(Number(e.target.value) || 1)));
                }}
                aria-label="Custom planned days or sessions"
                className="ios-glass-control tabular-nums min-h-[42px] w-16 rounded-full px-2 text-center text-xs font-bold focus:outline-none"
              />
            </div>
          </div>

          {/* Seasons Split (v8.1.1 — uncapped) */}
          <div className="ios-glass-control rounded-[22px] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <p className="text-xs font-bold text-[#07142B] dark:text-white">
                  Split into Seasons
                </p>
                <InfoTip
                  title="Seasons"
                  text="Groups sessions under Series > Seasons > Sessions. Session numbers reset inside each season (Session 1, Session 2…). You can create any number of seasons and add sessions later."
                />
              </div>
              <LiquidSwitch
                checked={newUseSeasons}
                onToggle={() => setNewUseSeasons((v) => !v)}
                ariaLabel="Toggle split into seasons"
              />
            </div>

            {newUseSeasons && (
              <div className="space-y-1.5 pt-0.5">
                <div className="flex items-center gap-1.5">
                  <div className="grid flex-1 grid-cols-3 gap-1 rounded-full bg-white/40 p-1 dark:bg-white/[0.06]">
                    {[2, 3, 4].map((cnt) => (
                      <button
                        key={`sc-${cnt}`}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setNewSeasonCount(cnt);
                        }}
                        className={`tabular-nums min-h-[30px] rounded-full text-xs font-semibold transition-colors ${
                          newSeasonCount === cnt
                            ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                            : 'text-[#0B234A]/75 dark:text-sky-200/80'
                        }`}
                      >
                        {cnt} Seasons
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={1}
                    value={newSeasonCount}
                    onChange={(e) =>
                      setNewSeasonCount(Math.max(1, Math.round(Number(e.target.value) || 1)))
                    }
                    aria-label="Number of seasons"
                    className="ios-glass-control tabular-nums min-h-[38px] w-16 rounded-full px-2 text-center text-xs font-bold focus:outline-none"
                  />
                </div>
                <p className="text-[10.5px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                  {(() => {
                    const k = Math.max(1, Math.round(newSeasonCount) || 1);
                    if (newPlannedDays < k) {
                      return `${newPlannedDays} session${newPlannedDays === 1 ? '' : 's'} across ${k} seasons`;
                    }
                    const base = Math.floor(newPlannedDays / k);
                    const rem = newPlannedDays % k;
                    return `${newPlannedDays} sessions → ${k} season${k === 1 ? '' : 's'} (${rem > 0 ? `${base}–${base + 1}` : base} each)`;
                  })()}
                </p>
              </div>
            )}
          </div>

          {/* Deadline */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Deadline
              </label>
              {newDeadlineISO && (
                <button
                  type="button"
                  onClick={() => setNewDeadlineISO('')}
                  className="text-[11px] font-semibold text-orange-600 dark:text-orange-300"
                >
                  Clear deadline
                </button>
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  setNewDeadlineISO('');
                }}
                className={`min-h-[34px] rounded-full px-3 text-[11px] font-semibold transition-colors ${
                  !newDeadlineISO
                    ? 'bg-blue-600 text-white dark:bg-blue-500'
                    : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100'
                }`}
              >
                No Deadline
              </button>
              {[
                { label: 'Today', days: 0 },
                { label: 'Tomorrow', days: 1 },
                { label: '3 Days', days: 3 },
                { label: 'This Week', days: 6 },
              ].map((preset) => {
                const iso = addDaysISO(todayISO, preset.days);
                const active = newDeadlineISO === iso;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setNewDeadlineISO(iso);
                    }}
                    className={`min-h-[34px] rounded-full px-3 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-blue-600 text-white dark:bg-blue-500'
                        : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
              <input
                type="date"
                value={newDeadlineISO}
                min={todayISO}
                onChange={(e) => setNewDeadlineISO(e.target.value)}
                className="ios-glass-control tabular-nums min-h-[34px] flex-1 rounded-full px-3 text-xs font-semibold focus:outline-none"
              />
            </div>
          </div>

          {/* Session Length (Uncapped) & Priority */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Time per Session (No Cap)
              </label>
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <input
                  type="number"
                  min={0}
                  value={Math.floor(newSessionMins / 60)}
                  onChange={(e) => {
                    const h = Math.max(0, Math.round(Number(e.target.value) || 0));
                    setNewSessionMins(Math.max(15, h * 60 + (newSessionMins % 60)));
                  }}
                  aria-label="Hours per session"
                  className="ios-glass-control tabular-nums min-h-[32px] w-14 rounded-full px-2 text-center text-xs focus:outline-none"
                />
                <span>h</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  step={15}
                  value={newSessionMins % 60}
                  onChange={(e) => {
                    const m = Math.max(0, Math.min(59, Math.round(Number(e.target.value) || 0)));
                    setNewSessionMins(Math.max(15, Math.floor(newSessionMins / 60) * 60 + m));
                  }}
                  aria-label="Minutes per session"
                  className="ios-glass-control tabular-nums min-h-[32px] w-14 rounded-full px-2 text-center text-xs focus:outline-none"
                />
                <span>m</span>
              </div>
            </div>
            <div className="ios-glass-control relative mt-1.5 grid grid-cols-4 gap-1 rounded-2xl p-1 sm:grid-cols-8">
              {SESSION_DURATION_CHIPS.map((m) => {
                const active = newSessionMins === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setNewSessionMins(m);
                    }}
                    className={`tabular-nums min-h-[32px] rounded-full text-[11px] font-semibold transition-colors duration-150 ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                        : 'text-[#0B234A]/75 dark:text-sky-200/80'
                    }`}
                  >
                    {formatDuration(m)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recurring Series Cadence (#4) */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Recurring Cadence
              </label>
              <select
                value={newRecurrencePattern}
                onChange={(e) =>
                  setNewRecurrencePattern(e.target.value as SeriesRecurrencePattern)
                }
                className="ios-glass-control mt-1 min-h-[38px] w-full rounded-full px-3 text-xs font-semibold"
              >
                <option value="none">One-off</option>
                <option value="weekly">Repeat Weekly</option>
                <option value="biweekly">Repeat Biweekly</option>
                <option value="week-a">Week A (Bio+Chem)</option>
                <option value="week-b">Week B (Chem-Only)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Target Hours
              </label>
              <input
                type="number"
                min={0}
                step={0.5}
                value={newTargetHours}
                onChange={(e) => setNewTargetHours(e.target.value)}
                placeholder="e.g., 6"
                className="ios-glass-control tabular-nums mt-1 min-h-[38px] w-full rounded-full px-3 text-xs font-semibold focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Priority
              </label>
              <div className="ios-glass-control mt-1 grid grid-cols-4 gap-1 rounded-full p-1">
                {(['low', 'medium', 'high', 'urgent'] as TaskImportance[]).map((imp) => (
                  <button
                    key={imp}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setNewImportance(imp);
                    }}
                    className={`min-h-[32px] rounded-full text-[10.5px] font-semibold transition-colors duration-150 ${
                      newImportance === imp
                        ? IMPORTANCE_META[imp].activeClass
                        : IMPORTANCE_META[imp].text
                    }`}
                  >
                    {IMPORTANCE_META[imp].short}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-end">
              <div className="ios-glass-control flex min-h-[42px] w-full items-center justify-between rounded-full px-3.5 text-xs font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Lock Phone</span>
                </span>
                <LiquidSwitch
                  checked={newAutoBlock}
                  onToggle={() => setNewAutoBlock((v) => !v)}
                  ariaLabel="Toggle Lock Phone default"
                  activeColorClass="bg-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.45)]"
                />
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5">
              <label className="block text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Quick Backlog Items
              </label>
              <InfoTip
                title="Backlog Items"
                text="Shared checklist items for this series. You can also add specific tasks inside each session later."
              />
            </div>
            <div className="mt-1 flex gap-2">
              <input
                type="text"
                value={newChecklistDraft}
                onChange={(e) => setNewChecklistDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddDraftChecklist();
                  }
                }}
                placeholder="e.g., question 10, essay paper, revise"
                className="ios-glass-control min-h-[42px] flex-1 rounded-full px-4 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
              />
              <button
                type="button"
                onClick={handleAddDraftChecklist}
                className="ios-glass-control tactile-press min-h-[42px] rounded-full px-4 text-xs font-semibold"
              >
                Add
              </button>
            </div>
            {newChecklistItems.length > 0 && (
              <div className="mt-2 space-y-1.5">
                {newChecklistItems.map((item) => (
                  <div
                    key={item.id}
                    className="ios-glass-control flex items-center justify-between rounded-full px-3.5 py-2 text-xs"
                  >
                    <span className="truncate">{item.text}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewChecklistItems((prev) => prev.filter((c) => c.id !== item.id))
                      }
                      aria-label="Remove sub-item"
                      className="ml-2 text-orange-600 dark:text-orange-300"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!newTitle.trim()}
            onClick={() => handleCreateTask('none')}
            className="ios-glass-control tactile-press min-h-[48px] rounded-full px-3 text-xs font-semibold disabled:opacity-45 whitespace-nowrap"
          >
            Save Only
          </button>
          <button
            type="button"
            disabled={!newTitle.trim()}
            onClick={() => handleCreateTask('manual')}
            className="ios-glass-control tactile-press min-h-[48px] rounded-full px-3 text-xs font-semibold text-[#07142B] disabled:opacity-45 dark:text-sky-100 whitespace-nowrap"
          >
            Manual Slot
          </button>
          <button
            type="button"
            disabled={!newTitle.trim()}
            onClick={() => handleCreateTask('auto')}
            className={`min-h-[48px] rounded-full px-3 text-xs font-semibold text-white shadow-lg transition-transform duration-100 active:scale-[0.98] disabled:opacity-45 whitespace-nowrap ${
              newKind === 'homework'
                ? 'bg-amber-500 shadow-amber-500/25'
                : newKind === 'missed'
                  ? 'bg-orange-500 shadow-orange-500/25'
                  : 'bg-blue-600 shadow-blue-600/25 dark:bg-blue-500'
            }`}
          >
            {newPlannedDays === 1
              ? 'Auto 1 Slot'
              : newKind === 'homework'
                ? `Auto ${newPlannedDays} Slots`
                : `Auto ${newPlannedDays}d`}
          </button>
        </div>
      </CrystalSheet>

      {/* Slick Full-Screen Series Studio Overlay */}
      <UnitPlanOverlay
        task={inspectTask}
        stats={inspectTask ? statsById[inspectTask.id] ?? null : null}
        allSlots={slots}
        missedItems={missedItems}
        todayISO={todayISO}
        unitCoveredMap={unitCoveredMap}
        alreadySlotRewarded={
          inspectTask ? completedLinkedTaskIds.has(inspectTask.id) : false
        }
        rushActive={focusRushActive}
        onClose={() => setInspectTaskId(null)}
        onUpdateTask={onUpdateTask}
        onDeleteTask={onDeleteTask}
        onAddSlot={onAddSlot}
        onUpdateSlot={onUpdateSlot}
        onUnscheduleSlot={onUnscheduleSlot}
        onUnscheduleSlots={onUnscheduleSlots}
        onLinkSlotToSeries={onLinkSlotToSeries}
        onSuggestSlot={(targetTask, order, targetSession) =>
          openSuggesterForTask(
            targetTask,
            targetSession?.plannedDurationMins,
            'auto',
            order,
            undefined,
            false,
            1,
            targetSession,
          )
        }
        onManualSlot={(targetTask, order, targetSession, prefillDateISO) =>
          openSuggesterForTask(
            targetTask,
            targetSession?.plannedDurationMins,
            'manual',
            order,
            undefined,
            false,
            1,
            targetSession,
            undefined,
            prefillDateISO,
          )
        }
        onSuggestAllOpenDays={(targetTask, openIndices) =>
          openSuggesterForTask(
            targetTask,
            undefined,
            'auto',
            openIndices.length === 1 ? openIndices[0] : undefined,
            openIndices,
            true,
            openIndices.length,
          )
        }
        onRescheduleAllSessions={(targetTask, sessionOrders, ignoreIds) =>
          openSuggesterForTask(
            targetTask,
            undefined,
            'auto',
            sessionOrders.length === 1 ? sessionOrders[0] : undefined,
            sessionOrders,
            true,
            sessionOrders.length,
            undefined,
            undefined,
            undefined,
            ignoreIds,
          )
        }
        onToggleLinkedSlotComplete={onToggleLinkedSlotComplete}
        onOpenPartialModal={(slot, currentLoggedMins) => {
          setPartialMinsDraft(currentLoggedMins);
          setPartialSlotTarget(slot);
        }}
        onDeleteLinkedSlot={onDeleteLinkedSlot}
        onToggleUnitCovered={onToggleUnitCovered}
        onOpenFocusRush={onOpenFocusRush}
        studio={studio}
        dailyLogs={dailyLogs}
        onPushUndo={onPushUndo}
        onStartFocusSession={onStartFocusSession}
        onSaveAsTemplate={
          onSaveUserTemplate
            ? (targetTask, targetSessions) => {
                onSaveUserTemplate(buildTemplateFromSeries(targetTask, targetSessions));
              }
            : undefined
        }
        onCreateWrapUpRescueSeries={onCreateWrapUpRescueSeries}
      />

      {/* Standalone Queued Session Detail Sheet */}
      {(() => {
        const inspectSession = inspectSlotId
          ? slots.find((s) => s.id === inspectSlotId) ?? null
          : null;
        if (!inspectSession || !onUpdateSlot) return null;
        const targetDate = inspectSession.specificDateISO ?? todayISO;
        const isDone = inspectSession.isUnscheduled
          ? Boolean(inspectSession.isCompleted)
          : (dailyLogs[targetDate]?.completedSlotIds ?? []).includes(inspectSession.id);
        const cashRewardUsd = computeSlotCashPreview(inspectSession, missedItems);
        const dur = Math.max(
          15,
          inspectSession.plannedDurationMins ??
            getEffectiveDurationMinutes(inspectSession),
        );
        return (
          <RegularSlotDetailSheet
            slot={inspectSession}
            allSlots={slots}
            tasks={tasks}
            dateISO={targetDate}
            isCompleted={isDone}
            cashRewardUsd={cashRewardUsd}
            onClose={() => setInspectSlotId(null)}
            onToggleComplete={() => onToggleLinkedSlotComplete(inspectSession)}
            onUpdateSlot={onUpdateSlot}
            onDeleteSlot={onDeleteSlot}
            onUnscheduleSlot={onUnscheduleSlot}
            onLinkSlotToSeries={onLinkSlotToSeries}
            onScheduleSlot={(sess) => {
              setInspectSlotId(null);
              onRequestSlotPicker(
                {
                  title: sess.title,
                  subject: sess.subject,
                  durationMins: dur,
                  deadlineISO: sess.deadlineISO,
                  importance: sess.importance,
                  autoBlockDefault: sess.autoBlock,
                  badgeLabel: `${SUBJECT_META[sess.subject].name} · ${formatSessionKindLabel(sess)}`,
                  initialMode: 'auto',
                  targetSessionId: sess.id,
                },
                (sug) => {
                  const dt = sug.dateISO ?? dayToDateMap[sug.day] ?? todayISO;
                  onUpdateSlot({
                    ...sess,
                    isUnscheduled: false,
                    day: sug.day,
                    specificDateISO: dt,
                    startTime: sug.startTime,
                    endTime: sug.endTime,
                    autoBlock: sug.autoBlock,
                    plannedDurationMins: getDurationMinutes(sug.startTime, sug.endTime),
                  });
                },
              );
            }}
          />
        );
      })()}

      {/* Log Partial / Incomplete Mins Modal */}
      <CrystalSheet
        open={partialSlotTarget !== null}
        onClose={() => setPartialSlotTarget(null)}
        zIndexClass="z-[65]"
        maxWidthClass="max-w-sm"
      >
        {partialSlotTarget && (
          <>
            <h3 className="text-base font-semibold">Log Partial Progress</h3>
            <p className="mt-0.5 text-xs text-[#0B234A]/70 dark:text-sky-200/75">
              Log how much you studied in this session—your series stays open to reschedule.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={getEffectiveDurationMinutes(partialSlotTarget)}
                step={5}
                value={partialMinsDraft}
                onChange={(e) => setPartialMinsDraft(Number(e.target.value))}
                className="w-full accent-orange-500"
              />
              <span className="tabular-nums min-w-[52px] text-right text-sm font-bold">
                {formatDuration(partialMinsDraft)}
              </span>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setPartialSlotTarget(null)}
                className="ios-glass-control tactile-press min-h-[44px] flex-1 rounded-full text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onMarkLinkedSlotIncomplete(partialSlotTarget, partialMinsDraft);
                  setPartialSlotTarget(null);
                }}
                className="tactile-press min-h-[44px] flex-1 rounded-full bg-orange-500 text-xs font-semibold text-white"
              >
                Save Progress
              </button>
            </div>
          </>
        )}
      </CrystalSheet>
    </div>
  );
});
