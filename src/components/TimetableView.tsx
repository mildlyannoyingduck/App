import {
  Bell,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  GripVertical,
  Inbox,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  MoonStar,
  Navigation,
  PencilLine,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  CSSProperties,
  memo,
  PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { emitWaterSplashAtElement } from '../utils/liquidMotion';
import {
  CLASS_PRESETS,
  CLASS_SESSION_KINDS,
  DAYS_ORDER,
  findSyllabusUnit,
  formatSessionKindLabel,
  getSlotGlassClass,
  getSlotVisualMeta,
  IMPORTANCE_META,
  isSchoolSlot,
  LEGACY_PRESET_MAP,
  resolveSlotSessionKind,
  SCHOOL_VISUAL_META,
  SELF_STUDY_SESSION_KINDS,
  SESSION_KIND_META,
  SUBJECT_META,
  SYLLABUS_UNITS,
} from '../data/previewData';
import {
  AppearanceStudioConfig,
  ClassMode,
  DayCompletionLog,
  DayOfWeek,
  FridayAnchor,
  FridayWeekMode,
  FridayWeekOverrides,
  MissedLessonItem,
  RegularSlotKind,
  SessionKind,
  SlotCategory,
  StudyChecklistItem,
  StudyTask,
  SubjectId,
  TaskImportance,
  TimetableSlot,
  WeekPattern,
} from '../types';
import {
  addDaysISO,
  diffDaysISO,
  formatShortDateISO,
  formatWeekOffsetLabel,
  formatWeekRange,
  getDayOfWeek,
  getMondayISOForDate,
  getTodayISO,
  getWeekDaysForOffset,
  parseISODateLocal,
} from '../utils/dateUtils';
import { formatUsdCompact, formatUsdFull, useCurrencySync } from '../utils/exchangeRate';
import { haptics } from '../utils/haptics';
import { ACADEMIC_PAYOUTS_USD, computeSlotCashPreview } from '../utils/wealthEngine';
import {
  addSubtasksToParent,
  countChecklistProgress,
  removeSubtaskFromParent,
  resetAllChecklistItems,
  toggleParentChecklistItem,
  toggleSubtaskItem,
} from '../utils/checklistUtils';
import { buildSeasonSlotLabelMap, formatSeasonSessionShort } from '../utils/seasonUtils';
import {
  computePhysicalTravelVisuals,
  getNextDayOfWeek,
  minutesToHHMM,
  projectWeekOvernightSlices,
  resolveFridayModeForWeek,
  TimetableDaySlice,
} from '../utils/schedulerEngine';
import {
  computeDefaultIntervalWindow,
  formatDuration,
  formatTime12h,
  getDurationMinutes,
  getEffectiveDurationMinutes,
  getSessionIntervalWindow,
  toExtendedEndMinutes,
  toMinutes,
} from '../utils/timeUtils';
import {
  CrystalCommuteIcon,
  CrystalGhostIcon,
  CrystalLockIcon,
  CrystalSwordIcon,
  CrystalWandIcon,
  CustomGlyphIcon,
} from './CrystalIcons';
import { CrystalSheet, InfoTip, LiquidSegmentedControl, LiquidSwitch } from './FluidControls';
import { GlassTimePicker } from './GlassTimePicker';

import { getSessionIconGlyph, StatusPill } from './SeriesSessionPrimitives';

interface TimetableViewProps {
  slots: TimetableSlot[];
  tasks?: StudyTask[];
  missedItems?: MissedLessonItem[];
  studio?: AppearanceStudioConfig;
  weekOffset?: number;
  onChangeWeekOffset?: (offset: number) => void;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  onChangeFridayModeForWeek?: (weekMondayISO: string, mode: FridayWeekMode) => void;
  onResetFridayOverrideForWeek?: (weekMondayISO: string) => void;
  dailyLogs?: Record<string, DayCompletionLog>;
  onResetCleanSchedule?: () => void;
  isActive?: boolean;
  onDragActiveChange?: (dragging: boolean) => void;
  onAddSlot: (slot: TimetableSlot, triggerReviseLoop?: boolean) => void;
  onUpdateSlot: (slot: TimetableSlot) => void;
  onDeleteSlot: (slotId: string) => void;
  onUnscheduleSlot?: (slotId: string) => void;
  onLinkSlotToSeries?: (slotId: string, seriesId: string | null) => void;
  onSkipSlotForDate?: (slotId: string, dateISO: string) => void;
  onRestoreSkippedSlotForDate?: (slotId: string, dateISO: string) => void;
  onMoveRecurringSlotOneWeekOnly?: (
    sourceSlot: TimetableSlot,
    fromDateISO: string,
    newDay: DayOfWeek,
    newDateISO: string,
    newStartTime: string,
    newEndTime: string,
  ) => void;
  onOpenReviseLoop: (classSlot: TimetableSlot) => void;
  onToggleSlotComplete?: (dateISO: string, slotId: string) => void;
  onOpenPlannerForTask?: (taskId: string) => void;
  onConvertSlotToSeries?: (slot: TimetableSlot) => void;
  onOpenMissedPage?: () => void;
  onOpenAutoPlanDay?: () => void;
  onStartFocusSession?: (slot: TimetableSlot) => void;
  onRequestCutSlot?: (slot: TimetableSlot, originDateISO: string) => void;
}

const GRID_START_HOUR = 0;
const GRID_END_HOUR = 24;
const HOUR_HEIGHT = 60; // Exact 1px per minute for zero sub-pixel drift

function formatGridHourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12 AM';
  if (h < 12) return `${h} AM`;
  if (h === 12) return '12 PM';
  return `${h - 12} PM`;
}

interface PositionedSlice {
  slice: TimetableDaySlice;
  lane: number;
  laneCount: number;
}

/**
 * Computes side-by-side column lanes using strict half-open interval overlap:
 * [start, end) so a slot ending at 1:00 AM (60) and another starting at 1:00 AM (60)
 * NEVER collide or shift.
 */
function layoutDaySlices(slices: TimetableDaySlice[]): PositionedSlice[] {
  if (slices.length === 0) return [];
  const sorted = [...slices].sort((a, b) => {
    if (a.renderStartMin !== b.renderStartMin) return a.renderStartMin - b.renderStartMin;
    return (b.renderEndMin - b.renderStartMin) - (a.renderEndMin - a.renderStartMin);
  });

  const results: PositionedSlice[] = [];
  let cluster: TimetableDaySlice[] = [];
  let clusterMaxEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const laneEndMins: number[] = [];
    const assigned: { slice: TimetableDaySlice; lane: number }[] = [];
    for (const s of cluster) {
      let lane = laneEndMins.findIndex((endMin) => endMin <= s.renderStartMin);
      if (lane === -1) {
        lane = laneEndMins.length;
        laneEndMins.push(s.renderEndMin);
      } else {
        laneEndMins[lane] = s.renderEndMin;
      }
      assigned.push({ slice: s, lane });
    }
    const laneCount = Math.max(1, laneEndMins.length);
    for (const item of assigned) {
      results.push({ slice: item.slice, lane: item.lane, laneCount });
    }
    cluster = [];
    clusterMaxEnd = -1;
  };

  for (const s of sorted) {
    if (cluster.length === 0) {
      cluster.push(s);
      clusterMaxEnd = s.renderEndMin;
    } else if (s.renderStartMin < clusterMaxEnd) {
      cluster.push(s);
      if (s.renderEndMin > clusterMaxEnd) clusterMaxEnd = s.renderEndMin;
    } else {
      flushCluster();
      cluster.push(s);
      clusterMaxEnd = s.renderEndMin;
    }
  }
  flushCluster();
  return results;
}

function getSliceNetMinutes(slice: TimetableDaySlice): number {
  const span = Math.max(0, slice.renderEndMin - slice.renderStartMin);
  const iv = getSessionIntervalWindow(slice.slot);
  if (!iv) return span;
  const ivStart = slice.isOvernightTail ? iv.startMin - 1440 : iv.startMin;
  const ivEnd = slice.isOvernightTail ? iv.endMin - 1440 : iv.endMin;
  const overlapStart = Math.max(slice.renderStartMin, ivStart);
  const overlapEnd = Math.min(slice.renderEndMin, ivEnd);
  return Math.max(0, span - Math.max(0, overlapEnd - overlapStart));
}

const SPOTLIGHT_ACTIVE_STYLE: Record<'all' | SubjectId, string> = {
  all: 'bg-blue-600 text-white shadow-sm dark:bg-blue-500',
  biology: 'bg-emerald-600 text-white shadow-sm dark:bg-emerald-500',
  physics: 'bg-amber-500 text-white shadow-sm dark:bg-amber-500',
  chemistry: 'bg-sky-600 text-white shadow-sm dark:bg-cyan-500',
  other: 'bg-violet-600 text-white shadow-sm dark:bg-violet-500',
};

const COMMUTE_OPTIONS = [0, 30, 60, 90, 120, 150, 180, 210];
const TIME_SPAN_PRESETS = [15, 30, 45, 60, 90, 120, 150, 180, 240];

function formatMinutesCompact(minutes: number): string {
  if (minutes <= 0) return 'Free';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

interface ActiveDragState {
  slot: TimetableSlot;
  originDateISO: string;
  durMin: number;
  grabOffsetMins: number;
  targetColIdx: number;
  targetStartMin: number;
  hoverArrow: 'prev' | 'next' | null;
}

interface PendingRecurringDrop {
  slot: TimetableSlot;
  originDateISO: string;
  targetDay: DayOfWeek;
  targetDateISO: string;
  newStartTime: string;
  newEndTime: string;
}

interface PendingConflictDrop {
  slot: TimetableSlot;
  originDateISO: string;
  targetDay: DayOfWeek;
  targetDateISO: string;
  newStartTime: string;
  newEndTime: string;
  conflictTitles: string[];
}

export const TimetableView = memo(function TimetableView({
  slots,
  tasks = [],
  missedItems,
  studio,
  weekOffset,
  onChangeWeekOffset,
  fridayAnchor,
  fridayOverrides,
  onChangeFridayModeForWeek,
  onResetFridayOverrideForWeek,
  dailyLogs = {},
  onResetCleanSchedule,
  isActive = true,
  onDragActiveChange,
  onAddSlot,
  onUpdateSlot,
  onDeleteSlot,
  onUnscheduleSlot,
  onLinkSlotToSeries,
  onSkipSlotForDate,
  onRestoreSkippedSlotForDate,
  onMoveRecurringSlotOneWeekOnly,
  onOpenReviseLoop,
  onToggleSlotComplete,
  onOpenPlannerForTask,
  onConvertSlotToSeries,
  onOpenMissedPage,
  onOpenAutoPlanDay,
  onStartFocusSession,
  onRequestCutSlot,
}: TimetableViewProps) {
  useCurrencySync();
  const todayDow = getDayOfWeek();
  const [viewMode, setViewMode] = useState<'grid' | 'day'>('grid');
  const [horizontalOpen, setHorizontalOpen] = useState(false);
  const [isPortraitViewport, setIsPortraitViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false,
  );
  const [internalWeekOffset, setInternalWeekOffset] = useState<number>(0);
  const activeWeekOffset = weekOffset ?? internalWeekOffset;
  const setWeekOffset = useCallback(
    (next: number) => {
      if (onChangeWeekOffset) onChangeWeekOffset(next);
      else setInternalWeekOffset(next);
    },
    [onChangeWeekOffset],
  );

  const [activeDay, setActiveDay] = useState<DayOfWeek>(todayDow);
  const [hoveredOvernightSlotId, setHoveredOvernightSlotId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | SlotCategory>('all');
  const [subjectFilter, setSubjectFilter] = useState<'all' | SubjectId>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const isFilterActive = categoryFilter !== 'all' || subjectFilter !== 'all';

  const taskById = useMemo(() => {
    const map = new Map<string, StudyTask>();
    tasks.forEach((t) => map.set(t.id, t));
    return map;
  }, [tasks]);

  const seasonLabelBySlotId = useMemo(() => {
    const merged = new Map<string, ReturnType<typeof formatSeasonSessionShort>>();
    const grouped = new Map<string, TimetableSlot[]>();
    for (const s of slots) {
      if (!s.linkedTaskId || !s.seasonId) continue;
      const list = grouped.get(s.linkedTaskId) ?? [];
      list.push(s);
      grouped.set(s.linkedTaskId, list);
    }
    grouped.forEach((taskSlots, taskId) => {
      const t = taskById.get(taskId);
      if (!t?.seasons?.length) return;
      const labelMap = buildSeasonSlotLabelMap(t, taskSlots);
      labelMap.forEach((info, slotId) => {
        merged.set(slotId, formatSeasonSessionShort(info));
      });
    });
    return merged;
  }, [slots, taskById]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = slots.filter((slot) => {
      if (!q) return true;
      const linkedTitle = slot.linkedTaskId ? (taskById.get(slot.linkedTaskId)?.title ?? '') : '';
      const subjName = SUBJECT_META[slot.subject]?.name ?? slot.subject;
      const haystack = `${slot.title} ${slot.subtitle ?? ''} ${subjName} ${slot.day} ${slot.notes ?? ''} ${linkedTitle}`.toLowerCase();
      return haystack.includes(q);
    });
    return [...list].sort((a, b) => {
      if (Boolean(a.isUnscheduled) !== Boolean(b.isUnscheduled)) {
        return a.isUnscheduled ? 1 : -1;
      }
      const dateCmp = (a.specificDateISO ?? '').localeCompare(b.specificDateISO ?? '');
      if (a.specificDateISO && b.specificDateISO && dateCmp !== 0) return dateCmp;
      const dayCmp = DAYS_ORDER.indexOf(a.day) - DAYS_ORDER.indexOf(b.day);
      if (dayCmp !== 0) return dayCmp;
      return toMinutes(a.startTime) - toMinutes(b.startTime);
    });
  }, [slots, searchQuery, taskById]);

  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    const handleResize = () => {
      setIsPortraitViewport(window.innerHeight > window.innerWidth);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!horizontalOpen) return;
    try {
      const orientation = (window.screen as unknown as {
        orientation?: { lock?: (o: string) => Promise<void>; unlock?: () => void };
      }).orientation;
      void orientation?.lock?.('landscape').catch(() => {});
    } catch {
      // Orientation lock optional; CSS 90deg rotation handles portrait phones seamlessly
    }
    return () => {
      try {
        const orientation = (window.screen as unknown as {
          orientation?: { unlock?: () => void };
        }).orientation;
        orientation?.unlock?.();
      } catch {
        // Ignore
      }
    };
  }, [horizontalOpen]);

  useEffect(() => {
    if (!isActive) return;
    const update = () => {
      if (!document.hidden) {
        const d = new Date();
        setNowMinutes(d.getHours() * 60 + d.getMinutes());
      }
    };
    update();
    const t = window.setInterval(update, 30000);
    return () => window.clearInterval(t);
  }, [isActive]);

  const weekDays = useMemo(
    () => getWeekDaysForOffset(activeWeekOffset, new Date()),
    [activeWeekOffset],
  );
  const weekMondayISO = weekDays[0].dateISO;
  const weekRangeLabel = formatWeekRange(weekMondayISO);
  const weekOffsetLabel = formatWeekOffsetLabel(activeWeekOffset);

  const effectiveFridayMode: FridayWeekMode = useMemo(() => {
    if (!fridayAnchor) return 'bio-week';
    return resolveFridayModeForWeek(weekMondayISO, fridayAnchor, fridayOverrides);
  }, [weekMondayISO, fridayAnchor, fridayOverrides]);

  const isFridayOverridden = Boolean(fridayOverrides?.[weekMondayISO]);

  const { slicesByDay, allWeekSlots } = useMemo(
    () =>
      projectWeekOvernightSlices(
        slots,
        weekDays,
        fridayAnchor
          ? { anchor: fridayAnchor, overrides: fridayOverrides }
          : effectiveFridayMode,
      ),
    [slots, weekDays, fridayAnchor, fridayOverrides, effectiveFridayMode],
  );

  const filteredSlicesByDay = useMemo(() => {
    const matches = (slot: TimetableSlot) =>
      (categoryFilter === 'all' || slot.category === categoryFilter) &&
      (subjectFilter === 'all' || (!isSchoolSlot(slot) && slot.subject === subjectFilter));

    const out = {} as Record<DayOfWeek, TimetableDaySlice[]>;
    for (const day of DAYS_ORDER) {
      out[day] = (slicesByDay[day] ?? []).filter((sl) => matches(sl.slot));
    }
    return out;
  }, [slicesByDay, categoryFilter, subjectFilter]);

  const filteredSlotsByDay = useMemo(() => {
    const out = {} as Record<DayOfWeek, TimetableSlot[]>;
    for (const day of DAYS_ORDER) {
      out[day] = (filteredSlicesByDay[day] ?? [])
        .filter((sl) => !sl.isOvernightTail)
        .map((sl) => sl.slot);
    }
    return out;
  }, [filteredSlicesByDay]);

  const filteredWeekSlots = useMemo(
    () => DAYS_ORDER.flatMap((d) => filteredSlotsByDay[d] ?? []),
    [filteredSlotsByDay],
  );

  const [sheetOpen, setSheetOpen] = useState(false);
  const [peekTarget, setPeekTarget] = useState<{ slotId: string; dateISO: string } | null>(null);
  const [peekClosing, setPeekClosing] = useState(false);
  const peekCloseTimerRef = useRef<number | null>(null);
  const lastSlotTapRef = useRef<{ slotId: string; time: number } | null>(null);
  const peekOpenedAtRef = useRef<number>(0);

  const closePeekImmediate = useCallback(() => {
    if (peekCloseTimerRef.current) {
      window.clearTimeout(peekCloseTimerRef.current);
      peekCloseTimerRef.current = null;
    }
    setPeekClosing(false);
    setPeekTarget(null);
  }, []);

  const closePeekSmooth = useCallback(() => {
    if (peekClosing) return;
    if (peekCloseTimerRef.current) {
      window.clearTimeout(peekCloseTimerRef.current);
    }
    setPeekClosing(true);
    peekCloseTimerRef.current = window.setTimeout(() => {
      peekCloseTimerRef.current = null;
      setPeekClosing(false);
      setPeekTarget(null);
    }, 185);
  }, [peekClosing]);

  useEffect(() => {
    return () => {
      if (peekCloseTimerRef.current) {
        window.clearTimeout(peekCloseTimerRef.current);
      }
    };
  }, []);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [editingSlotSpecificDate, setEditingSlotSpecificDate] = useState<string | undefined>(
    undefined,
  );
  const [editingLinkedTaskId, setEditingLinkedTaskId] = useState<string | undefined>(undefined);
  const [editingLinkedMissedId, setEditingLinkedMissedId] = useState<string | undefined>(undefined);
  const [editingIsCatchUp, setEditingIsCatchUp] = useState<boolean>(false);
  const [formDay, setFormDay] = useState<DayOfWeek>(todayDow);
  const [repeatScope, setRepeatScope] = useState<'recurring' | 'one-off'>('recurring');
  const [repeatWeekPattern, setRepeatWeekPattern] = useState<WeekPattern>('every');
  const [biweeklyParity, setBiweeklyParity] = useState<'this-week' | 'next-week'>('this-week');
  const [specificDateInput, setSpecificDateInput] = useState<string>(getTodayISO());
  const [category, setCategory] = useState<SlotCategory>('class');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(CLASS_PRESETS[0].id);
  const [classDropdownOpen, setClassDropdownOpen] = useState<boolean>(false);
  const [classMode, setClassMode] = useState<ClassMode>('online');
  const [classTitle, setClassTitle] = useState<string>(CLASS_PRESETS[0].title);
  const [classSessionKind, setClassSessionKind] = useState<SessionKind>('live');
  const [selfSessionKind, setSelfSessionKind] = useState<SessionKind>('study');
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.25 | 1.5 | 2>(1.5);
  const [seriesLinkId, setSeriesLinkId] = useState<string>('');
  const [travelBeforeMins, setTravelBeforeMins] = useState<number>(0);
  const [travelAfterMins, setTravelAfterMins] = useState<number>(0);
  const [planReviseLoop, setPlanReviseLoop] = useState<boolean>(true);

  const [selfSubject, setSelfSubject] = useState<SubjectId>('biology');
  const [selfTitle, setSelfTitle] = useState('');
  const [selfTaskKind, setSelfTaskKind] = useState<RegularSlotKind>('general');
  const [selfUnitId, setSelfUnitId] = useState('');
  const [selfSourceClassSlotId, setSelfSourceClassSlotId] = useState('');
  const [selfImportance, setSelfImportance] = useState<TaskImportance>('medium');
  const [selfDeadlineISO, setSelfDeadlineISO] = useState('');
  const [selfNote, setSelfNote] = useState('');
  const [slotChecklist, setSlotChecklist] = useState<StudyChecklistItem[]>([]);
  const [slotChecklistDraft, setSlotChecklistDraft] = useState('');
  const [classChecklistOpen, setClassChecklistOpen] = useState(false);
  const [showSlotMetaExtras, setShowSlotMetaExtras] = useState(false);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('11:00');
  const [hasInterval, setHasInterval] = useState(false);
  const [intervalStartTime, setIntervalStartTime] = useState('09:30');
  const [intervalEndTime, setIntervalEndTime] = useState('10:00');
  const [autoBlock, setAutoBlock] = useState(true);

  const [clockTarget, setClockTarget] = useState<
    'start' | 'end' | 'intervalStart' | 'intervalEnd' | null
  >(null);

  // Physical Drag-and-Drop refs & state (supports normal + 90deg rotated landscape)
  const gridBodyRef = useRef<HTMLDivElement | null>(null);
  const gridScrollRef = useRef<HTMLDivElement | null>(null);
  const prevWeekBtnRef = useRef<HTMLButtonElement | null>(null);
  const nextWeekBtnRef = useRef<HTMLButtonElement | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);
  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
  const activeDragRef = useRef<ActiveDragState | null>(null);
  const [pendingRecurringDrop, setPendingRecurringDrop] = useState<PendingRecurringDrop | null>(
    null,
  );
  const [pendingConflictDrop, setPendingConflictDrop] = useState<PendingConflictDrop | null>(
    null,
  );

  const [openEditorSubTaskId, setOpenEditorSubTaskId] = useState<string | null>(null);
  const [editorSubDraft, setEditorSubDraft] = useState('');

  const filteredSlicesByDayRef = useRef(filteredSlicesByDay);
  filteredSlicesByDayRef.current = filteredSlicesByDay;
  const weekDaysRef = useRef(weekDays);
  weekDaysRef.current = weekDays;
  const activeWeekOffsetRef = useRef(activeWeekOffset);
  activeWeekOffsetRef.current = activeWeekOffset;
  const setWeekOffsetRef = useRef(setWeekOffset);
  setWeekOffsetRef.current = setWeekOffset;
  const isRotatedLandscapeRef = useRef(false);
  isRotatedLandscapeRef.current = horizontalOpen && isPortraitViewport;

  const findConflictsForTarget = useCallback(
    (day: DayOfWeek, startMin: number, durMin: number, excludeSlotId: string): string[] => {
      const extEndMin = startMin + durMin;
      const dayEndClamped = Math.min(1440, extEndMin);
      const daySlices = filteredSlicesByDayRef.current[day] ?? [];
      const hits: string[] = [];
      const seen = new Set<string>();
      for (const sl of daySlices) {
        if (sl.slot.id === excludeSlotId) continue;
        if (startMin < sl.renderEndMin && dayEndClamped > sl.renderStartMin && !seen.has(sl.slot.id)) {
          seen.add(sl.slot.id);
          hits.push(sl.slot.title);
        }
      }
      if (extEndMin > 1440) {
        const nextDay = getNextDayOfWeek(day);
        const spillEnd = extEndMin - 1440;
        const nextSlices = filteredSlicesByDayRef.current[nextDay] ?? [];
        for (const sl of nextSlices) {
          if (sl.slot.id === excludeSlotId) continue;
          if (0 < sl.renderEndMin && spillEnd > sl.renderStartMin && !seen.has(sl.slot.id)) {
            seen.add(sl.slot.id);
            hits.push(`${sl.slot.title} (${nextDay})`);
          }
        }
      }
      return hits;
    },
    [],
  );

  // Ghost suggestions on Timetable showing where unbooked queued series sessions must land before deadline (#2)
  const ghostSlotsByDay = useMemo(() => {
    const map: Record<DayOfWeek, Array<{ task: StudyTask; session: TimetableSlot; startMin: number; durMin: number }>> = {
      Mon: [], Tue: [], Wed: [], Thu: [], Fri: [], Sat: [], Sun: [],
    };
    if (studio && studio.showGhostDeadlineSlots === false) return map;
    const queuedByTask = new Map<string, TimetableSlot[]>();
    for (const s of slots) {
      if (s.isUnscheduled && !s.isCompleted && s.linkedTaskId) {
        const arr = queuedByTask.get(s.linkedTaskId) ?? [];
        arr.push(s);
        queuedByTask.set(s.linkedTaskId, arr);
      }
    }
    for (const task of tasks) {
      if (task.status !== 'active' || !task.deadlineISO) continue;
      const queued = queuedByTask.get(task.id) ?? [];
      if (queued.length === 0) continue;
      const eligibleDays = weekDays.filter((wd) => wd.dateISO <= task.deadlineISO! && wd.dateISO >= getTodayISO());
      let qIdx = 0;
      for (const wd of eligibleDays) {
        if (qIdx >= queued.length) break;
        const qSlot = queued[qIdx];
        const durMin = Math.max(30, qSlot.plannedDurationMins || task.defaultSessionMins || 60);
        const dayBusy = (filteredSlotsByDay[wd.day] ?? [])
          .map((s) => ({
            s: toMinutes(s.startTime),
            e: toMinutes(s.startTime) + Math.max(15, getDurationMinutes(s.startTime, s.endTime)),
          }))
          .sort((a, b) => a.s - b.s);
        let cursor = 17 * 60;
        for (const b of dayBusy) {
          if (b.e <= cursor) continue;
          if (b.s - cursor >= durMin) break;
          cursor = Math.max(cursor, b.e + 15);
        }
        if (cursor + durMin <= 23 * 60 + 30) {
          map[wd.day].push({ task, session: qSlot, startMin: cursor, durMin });
          qIdx += 1;
        }
      }
    }
    return map;
  }, [slots, tasks, weekDays, filteredSlotsByDay, studio]);

  const hours = Array.from(
    { length: GRID_END_HOUR - GRID_START_HOUR + 1 },
    (_, i) => GRID_START_HOUR + i,
  );

  // Weekly Telemetry & Per-Day Totals (scoped strictly to active week + active filters)
  const weeklyTelemetry = useMemo(() => {
    let totalMins = 0;
    let classMins = 0;
    let studyMins = 0;
    let schoolMins = 0;
    let transitMins = 0;
    let transitTrips = 0;
    const perDayMins: Record<DayOfWeek, number> = {
      Mon: 0,
      Tue: 0,
      Wed: 0,
      Thu: 0,
      Fri: 0,
      Sat: 0,
      Sun: 0,
    };

    for (const s of filteredWeekSlots) {
      const dur = getEffectiveDurationMinutes(s);
      totalMins += dur;
      if (isSchoolSlot(s)) schoolMins += dur;
      else if (s.category === 'class') classMins += dur;
      else studyMins += dur;
    }

    for (const day of DAYS_ORDER) {
      for (const sl of filteredSlicesByDay[day] ?? []) {
        perDayMins[day] += getSliceNetMinutes(sl);
      }
      const tvMap = computePhysicalTravelVisuals(filteredSlotsByDay[day], day);
      for (const tv of Object.values(tvMap)) {
        if (tv.beforeMins > 0) {
          transitMins += tv.beforeMins;
          transitTrips += 1;
        }
        if (tv.afterMins > 0) {
          transitMins += tv.afterMins;
          transitTrips += 1;
        }
      }
    }

    const classPct = totalMins > 0 ? Math.round((classMins / totalMins) * 100) : 50;
    const studyPct = totalMins > 0 ? Math.round((studyMins / totalMins) * 100) : 50;
    const schoolPct = totalMins > 0 ? Math.max(0, 100 - classPct - studyPct) : 0;

    return {
      totalMins,
      classMins,
      studyMins,
      schoolMins,
      classPct,
      studyPct,
      schoolPct,
      transitMins,
      transitTrips,
      perDayMins,
      visibleCount: filteredWeekSlots.length,
    };
  }, [filteredWeekSlots, filteredSlotsByDay]);

  const daySlices = filteredSlicesByDay[activeDay] ?? [];
  const daySlots = filteredSlotsByDay[activeDay] ?? [];

  const dayTravelVisuals = useMemo(
    () => computePhysicalTravelVisuals(daySlots, activeDay),
    [daySlots, activeDay],
  );

  const activeDayTransitMins = useMemo(
    () =>
      Object.values(dayTravelVisuals).reduce(
        (acc, tv) => acc + tv.beforeMins + tv.afterMins,
        0,
      ),
    [dayTravelVisuals],
  );

  const resolvedPresetId = LEGACY_PRESET_MAP[selectedPresetId] ?? selectedPresetId;
  const selectedPreset =
    CLASS_PRESETS.find((c) => c.id === resolvedPresetId) ?? CLASS_PRESETS[0];

  const previewDuration = getDurationMinutes(startTime, endTime);
  const invalidTimeRange = previewDuration <= 0;
  const activeIntervalWindow = useMemo(
    () =>
      !invalidTimeRange && hasInterval
        ? getSessionIntervalWindow({
            startTime,
            endTime,
            intervalStartTime,
            intervalEndTime,
          })
        : null,
    [invalidTimeRange, hasInterval, startTime, endTime, intervalStartTime, intervalEndTime],
  );
  const invalidIntervalRange = !invalidTimeRange && hasInterval && activeIntervalWindow === null;
  const previewNetDuration = Math.max(
    0,
    previewDuration - (activeIntervalWindow?.durationMins ?? 0),
  );

  const previewSlotObj: TimetableSlot = {
    id: editingSlotId ?? 'preview',
    day: formDay,
    startTime,
    endTime: invalidTimeRange ? startTime : endTime,
    intervalStartTime: activeIntervalWindow?.startTime,
    intervalEndTime: activeIntervalWindow?.endTime,
    category,
    subject: category === 'class' ? selectedPreset.subject : selfSubject,
    classPresetId: category === 'class' ? selectedPreset.id : undefined,
    isSchool: category === 'class' && selectedPreset.isSchool ? true : undefined,
    title:
      category === 'class'
        ? selectedPreset.title
        : editingLinkedMissedId
          ? 'Missed Rec · Preview'
          : `Self-Study · ${SUBJECT_META[selfSubject].short}`,
    subtitle: '',
    autoBlock: category === 'class' && selectedPreset.isSchool ? false : autoBlock,
    mode: category === 'class' ? classMode : 'online',
    linkedMissedId: editingLinkedMissedId,
  };
  const previewCashUsd = computeSlotCashPreview(previewSlotObj, missedItems);
  const previewActivityKind: 'school' | 'class' | 'recording' | 'study' =
    category === 'class' && selectedPreset.isSchool
      ? 'school'
      : editingLinkedMissedId
        ? 'recording'
        : category === 'class'
          ? 'class'
          : 'study';

  const applyPresetDefaults = (presetId: string) => {
    const preset = CLASS_PRESETS.find((c) => c.id === presetId) ?? CLASS_PRESETS[0];
    setSelectedPresetId(preset.id);
    setClassTitle(preset.title);
    setClassSessionKind(preset.title.toLowerCase().includes('disc') ? 'discussion' : 'live');
    setClassMode(preset.defaultMode);
    setTravelBeforeMins(preset.defaultTravelBeforeMins);
    setTravelAfterMins(preset.defaultTravelAfterMins);
    setPlanReviseLoop(preset.supportsReviseLoop);
    if (preset.isSchool) {
      setRepeatScope('one-off');
      setAutoBlock(false);
      setSeriesLinkId('');
    } else if (preset.defaultAutoBlock !== undefined) {
      setAutoBlock(preset.defaultAutoBlock);
    }
  };

  const classOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{
      id: string;
      title: string;
      subject: SubjectId;
      day: DayOfWeek;
      label: string;
    }> = [];
    for (const s of slots) {
      if (s.category !== 'class' || isSchoolSlot(s)) continue;
      const key = `${s.subject}::${s.title}::${s.day}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        id: s.id,
        title: s.title,
        subject: s.subject,
        day: s.day,
        label: `${s.title} (${s.day})`,
      });
    }
    return list;
  }, [slots]);

  const openCreatorForDay = (day: DayOfWeek) => {
    haptics.tap();
    const targetDayDate = weekDays.find((d) => d.day === day)?.dateISO ?? getTodayISO();
    setEditingSlotId(null);
    setEditingSlotSpecificDate(undefined);
    setEditingLinkedTaskId(undefined);
    setEditingLinkedMissedId(undefined);
    setEditingIsCatchUp(false);
    setFormDay(day);
    setSpecificDateInput(targetDayDate);
    setRepeatScope(activeWeekOffset === 0 ? 'recurring' : 'one-off');
    setRepeatWeekPattern('every');
    setBiweeklyParity('this-week');
    setCategory('class');
    applyPresetDefaults(CLASS_PRESETS[0].id);
    setSelfSubject('biology');
    setSelfTitle('');
    setSelfSessionKind('study');
    setPlaybackSpeed(1.5);
    setSeriesLinkId('');
    setSelfTaskKind('general');
    setSelfUnitId('');
    setSelfSourceClassSlotId('');
    setSelfImportance('medium');
    setSelfDeadlineISO('');
    setSelfNote('');
    setSlotChecklist([]);
    setSlotChecklistDraft('');
    setOpenEditorSubTaskId(null);
    setEditorSubDraft('');
    setClassChecklistOpen(false);
    setShowSlotMetaExtras(false);
    const defIv = computeDefaultIntervalWindow('08:00', '11:00');
    setStartTime('08:00');
    setEndTime('11:00');
    setHasInterval(false);
    setIntervalStartTime(defIv.intervalStartTime);
    setIntervalEndTime(defIv.intervalEndTime);
    setAutoBlock(true);
    setClassDropdownOpen(false);
    setSheetOpen(true);
  };

  const openExistingSlot = useCallback((slot: TimetableSlot) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    haptics.tap();
    const fallbackWeekDate =
      weekDaysRef.current.find((d) => d.day === slot.day)?.dateISO ?? getTodayISO();
    const resolvedKind = resolveSlotSessionKind(slot);
    setEditingSlotId(slot.id);
    setEditingSlotSpecificDate(slot.specificDateISO);
    setEditingLinkedTaskId(slot.linkedTaskId);
    setEditingLinkedMissedId(slot.linkedMissedId);
    setEditingIsCatchUp(Boolean(slot.isCatchUpClass));
    setFormDay(slot.day);
    setRepeatScope(slot.specificDateISO ? 'one-off' : 'recurring');
    setRepeatWeekPattern(slot.weekPattern ?? 'every');
    if (slot.weekPattern === 'biweekly') {
      const curMon = getMondayISOForDate(getTodayISO());
      const ancMon = getMondayISOForDate(slot.biweeklyAnchorISO ?? getTodayISO());
      const weeksDiff = Math.round(diffDaysISO(curMon, ancMon) / 7);
      setBiweeklyParity(((weeksDiff % 2) + 2) % 2 === 0 ? 'this-week' : 'next-week');
    } else {
      setBiweeklyParity('this-week');
    }
    setSpecificDateInput(slot.specificDateISO ?? fallbackWeekDate);
    setCategory(slot.category);
    setSeriesLinkId(slot.linkedTaskId ?? '');
    setPlaybackSpeed(slot.playbackSpeed ?? 1.5);
    setSlotChecklist(
      slot.checklist
        ? slot.checklist.map((c) => ({
            ...c,
            subtasks: c.subtasks?.map((st) => ({ ...st })),
          }))
        : [],
    );
    setSlotChecklistDraft('');
    setOpenEditorSubTaskId(null);
    setEditorSubDraft('');
    if (slot.category === 'class') {
      const mapped = LEGACY_PRESET_MAP[slot.classPresetId ?? ''] ?? slot.classPresetId ?? CLASS_PRESETS[0].id;
      const preset = CLASS_PRESETS.find((c) => c.id === mapped) ?? CLASS_PRESETS[0];
      setSelectedPresetId(preset.id);
      setClassTitle(slot.title || preset.title);
      setClassSessionKind(
        SESSION_KIND_META[resolvedKind].category === 'class' ? resolvedKind : 'live',
      );
      setClassMode(slot.mode ?? preset.defaultMode);
      setTravelBeforeMins(slot.travelBeforeMins ?? preset.defaultTravelBeforeMins);
      setTravelAfterMins(slot.travelAfterMins ?? preset.defaultTravelAfterMins);
      setPlanReviseLoop(false);
      setSelfUnitId(slot.unitId ?? '');
      setSelfNote(slot.notes ?? '');
      setSelfTitle('');
      setSelfSessionKind('study');
      setSelfTaskKind('general');
      setSelfSourceClassSlotId('');
      setSelfImportance('medium');
      setSelfDeadlineISO('');
      setClassChecklistOpen(
        Boolean((slot.checklist?.length ?? 0) > 0 || slot.unitId || slot.notes),
      );
      setShowSlotMetaExtras(false);
    } else {
      setSelfSubject(slot.subject);
      setSelfTitle(slot.title);
      setSelfSessionKind(
        SESSION_KIND_META[resolvedKind].category === 'self-study' ? resolvedKind : 'study',
      );
      setSelfTaskKind(slot.taskKind ?? 'general');
      setSelfUnitId(slot.unitId ?? '');
      setSelfSourceClassSlotId(slot.sourceClassSlotId ?? '');
      setSelfImportance(slot.importance ?? 'medium');
      setSelfDeadlineISO(slot.deadlineISO ?? '');
      setSelfNote(
        slot.notes ??
          (slot.subtitle && slot.subtitle !== 'Focused revision block' ? slot.subtitle : ''),
      );
      setClassMode('online');
      setTravelBeforeMins(0);
      setTravelAfterMins(0);
      setPlanReviseLoop(false);
      setClassChecklistOpen(false);
      setShowSlotMetaExtras(
        Boolean(slot.deadlineISO || (slot.importance && slot.importance !== 'medium')),
      );
    }
    const existingIv = getSessionIntervalWindow(slot);
    const fallbackIv = computeDefaultIntervalWindow(slot.startTime, slot.endTime);
    setStartTime(slot.startTime);
    setEndTime(slot.endTime);
    setHasInterval(Boolean(existingIv));
    setIntervalStartTime(existingIv?.startTime ?? fallbackIv.intervalStartTime);
    setIntervalEndTime(existingIv?.endTime ?? fallbackIv.intervalEndTime);
    setAutoBlock(slot.autoBlock);
    setClassDropdownOpen(false);
    setSheetOpen(true);
  }, []);

  const handleJumpToSearchResult = useCallback(
    (slot: TimetableSlot) => {
      haptics.tap();
      setSearchOpen(false);
      if (!slot.isUnscheduled) {
        if (slot.specificDateISO) {
          const curMonISO = getMondayISOForDate(getTodayISO());
          const targetMonISO = getMondayISOForDate(slot.specificDateISO);
          const diffWeeks = Math.round(diffDaysISO(curMonISO, targetMonISO) / 7);
          setWeekOffset(diffWeeks);
          setActiveDay(getDayOfWeek(parseISODateLocal(slot.specificDateISO)));
        } else {
          setActiveDay(slot.day);
        }
      }
      openExistingSlot(slot);
    },
    [openExistingSlot, setWeekOffset],
  );

  const handleGridSlotTap = (slot: TimetableSlot, dateISO: string) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    const now = performance.now();
    if (
      lastSlotTapRef.current?.slotId === slot.id &&
      now - lastSlotTapRef.current.time < 340
    ) {
      lastSlotTapRef.current = null;
      closePeekImmediate();
      openExistingSlot(slot);
      return;
    }
    haptics.tick();
    lastSlotTapRef.current = { slotId: slot.id, time: now };
    peekOpenedAtRef.current = now;
    if (peekCloseTimerRef.current) {
      window.clearTimeout(peekCloseTimerRef.current);
      peekCloseTimerRef.current = null;
    }
    setPeekClosing(false);
    setPeekTarget({ slotId: slot.id, dateISO });
  };

  const peekSlot = useMemo(
    () => (peekTarget ? slots.find((s) => s.id === peekTarget.slotId) ?? null : null),
    [peekTarget, slots],
  );

  useEffect(() => {
    if (peekTarget && !peekSlot) {
      setPeekTarget(null);
    }
  }, [peekTarget, peekSlot]);

  useEffect(() => {
    if (!peekTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPeekTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [peekTarget]);

  const handleAddChecklistItem = () => {
    const clean = slotChecklistDraft.trim();
    if (!clean) return;
    haptics.tick();
    setSlotChecklist((prev) => [
      ...prev,
      { id: `chk-${Date.now()}-${prev.length}`, text: clean, done: false },
    ]);
    setSlotChecklistDraft('');
  };

  const handleResetSlotChecks = () => {
    if (slotChecklist.length === 0) return;
    haptics.tap();
    setSlotChecklist((prev) => resetAllChecklistItems(prev));
  };

  const renderEditorChecklistItems = () => {
    if (slotChecklist.length === 0) return null;
    return (
      <div className="mt-2 space-y-2">
        {slotChecklist.map((item) => {
          const subs = item.subtasks ?? [];
          const subDoneCount = subs.filter((s) => s.done).length;
          const isAddingSub = openEditorSubTaskId === item.id;

          return (
            <div
              key={item.id}
              className="ios-glass-control rounded-[18px] px-3 py-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setSlotChecklist((prev) => toggleParentChecklistItem(prev, item.id));
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      item.done
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-blue-500/45 dark:border-cyan-300/45'
                    }`}
                  >
                    {item.done && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                  <span
                    className={`truncate font-semibold ${
                      item.done ? 'line-through opacity-60' : ''
                    }`}
                  >
                    {item.text}
                  </span>
                  {subs.length > 0 && (
                    <span className="tabular-nums shrink-0 rounded-full bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-cyan-400/15 dark:text-cyan-200">
                      {subDoneCount}/{subs.length}
                    </span>
                  )}
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setOpenEditorSubTaskId(isAddingSub ? null : item.id);
                      setEditorSubDraft('');
                    }}
                    className="ios-glass-tile rounded-full px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-cyan-300"
                  >
                    + Sub
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSlotChecklist((prev) => prev.filter((c) => c.id !== item.id))
                    }
                    aria-label="Remove checkbox item"
                    className="text-orange-600 dark:text-orange-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {subs.length > 0 && (
                <div className="mt-1.5 space-y-1 border-l-2 border-blue-400/35 pl-2.5 dark:border-cyan-300/30">
                  {subs.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-2 py-0.5 text-[11px]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setSlotChecklist((prev) =>
                            toggleSubtaskItem(prev, item.id, sub.id),
                          );
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span
                          className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                            sub.done
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : 'border-blue-500/45 dark:border-cyan-300/45'
                          }`}
                        >
                          {sub.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                        </span>
                        <span
                          className={`truncate ${
                            sub.done ? 'line-through opacity-60' : ''
                          }`}
                        >
                          {sub.text}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSlotChecklist((prev) =>
                            removeSubtaskFromParent(prev, item.id, sub.id),
                          )
                        }
                        aria-label={`Remove subtask ${sub.text}`}
                        className="text-orange-600/80 hover:text-orange-600 dark:text-orange-300/80"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {isAddingSub && (
                <div className="mt-2 flex gap-1.5">
                  <input
                    type="text"
                    value={editorSubDraft}
                    onChange={(e) => setEditorSubDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const clean = editorSubDraft.trim();
                        if (!clean) return;
                        haptics.tick();
                        setSlotChecklist((prev) =>
                          addSubtasksToParent(prev, item.id, clean),
                        );
                        setEditorSubDraft('');
                      }
                    }}
                    placeholder="e.g., Q1-Q9 or Part A, Part B..."
                    className="ios-glass-tile min-h-[32px] flex-1 rounded-full px-3 text-[11px] placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                  />
                  <button
                    type="button"
                    disabled={!editorSubDraft.trim()}
                    onClick={() => {
                      const clean = editorSubDraft.trim();
                      if (!clean) return;
                      haptics.tick();
                      setSlotChecklist((prev) =>
                        addSubtasksToParent(prev, item.id, clean),
                      );
                      setEditorSubDraft('');
                    }}
                    className="rounded-full bg-blue-600 px-3 text-[11px] font-semibold text-white disabled:opacity-40 dark:bg-blue-500"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const handleSaveSlot = () => {
    if (invalidTimeRange || invalidIntervalRange) return;
    haptics.success();

    const existingSlot = editingSlotId ? slots.find((s) => s.id === editingSlotId) : undefined;
    const isOneOff = repeatScope === 'one-off';
    const effectiveDay = isOneOff
      ? getDayOfWeek(parseISODateLocal(specificDateInput))
      : formDay;
    const currentMonISO = getMondayISOForDate(getTodayISO());
    const resolvedBiweeklyAnchor =
      !isOneOff && repeatWeekPattern === 'biweekly'
        ? biweeklyParity === 'next-week'
          ? addDaysISO(currentMonISO, 7)
          : currentMonISO
        : undefined;

    const isSchoolChoice = category === 'class' && Boolean(selectedPreset.isSchool);
    const effectiveAutoBlock = isSchoolChoice ? false : autoBlock;
    const unitObj = !isSchoolChoice ? findSyllabusUnit(selfUnitId) : undefined;
    const cleanNotes = selfNote.trim();
    const cleanChecklist = !isSchoolChoice && slotChecklist.length > 0 ? slotChecklist : undefined;
    const activeDurMins = Math.max(
      15,
      getEffectiveDurationMinutes({
        startTime,
        endTime,
        intervalStartTime: activeIntervalWindow?.startTime,
        intervalEndTime: activeIntervalWindow?.endTime,
      }),
    );

    const newSeriesId = !isSchoolChoice && seriesLinkId ? seriesLinkId : undefined;
    const newSeriesNextOrd =
      !editingSlotId && newSeriesId
        ? slots.filter((s) => s.linkedTaskId === newSeriesId).length + 1
        : undefined;

    const resolvedClassTitle = isSchoolChoice
      ? selectedPreset.title
      : classTitle.trim() || selectedPreset.title;
    const resolvedClassSub = isSchoolChoice
      ? `School · Unlocked (${formatUsdCompact(ACADEMIC_PAYOUTS_USD.schoolFlat, true)})`
      : cleanNotes ||
        `${selectedPreset.teacher.replace(/\s·\s(Online|Physical)$/, '')} · ${
          SESSION_KIND_META[classSessionKind].label
        }${classSessionKind === 'recording' && playbackSpeed !== 1 ? ` ${playbackSpeed}×` : ''}`;

    const kindLabel =
      selfTaskKind === 'homework'
        ? 'Homework'
        : selfTaskKind === 'unit-covering'
          ? unitObj
            ? `${unitObj.code} · ${unitObj.title}`
            : 'Unit Covering'
          : selfTaskKind === 'missed'
            ? 'Missed Catch-Up'
            : unitObj
              ? `${unitObj.code} · ${unitObj.title}`
              : SESSION_KIND_META[selfSessionKind].label;

    const resolvedSelfTitle =
      selfTitle.trim() ||
      (unitObj
        ? `${unitObj.code}: ${unitObj.title}`
        : `${SESSION_KIND_META[selfSessionKind].label} · ${SUBJECT_META[selfSubject].short}`);

    const isOvernightSlot = toExtendedEndMinutes(startTime, endTime) > 1440;

    const slotPayload: TimetableSlot =
      category === 'class'
        ? {
            id: editingSlotId ?? `slot-${Date.now()}`,
            day: effectiveDay,
            startTime,
            endTime,
            allowOvernight: isOvernightSlot ? true : existingSlot?.allowOvernight,
            intervalStartTime: activeIntervalWindow?.startTime,
            intervalEndTime: activeIntervalWindow?.endTime,
            plannedDurationMins: activeDurMins,
            category: 'class',
            sessionKind: isSchoolChoice ? 'live' : classSessionKind,
            playbackSpeed:
              !isSchoolChoice && classSessionKind === 'recording' ? playbackSpeed : undefined,
            subject: selectedPreset.subject,
            classPresetId: selectedPreset.id,
            isSchool: isSchoolChoice ? true : undefined,
            title: resolvedClassTitle,
            subtitle: resolvedClassSub,
            autoBlock: effectiveAutoBlock,
            mode: classMode,
            travelBeforeMins: !isSchoolChoice && classMode === 'physical' ? travelBeforeMins : 0,
            travelAfterMins: !isSchoolChoice && classMode === 'physical' ? travelAfterMins : 0,
            linkedTaskId: editingSlotId ? existingSlot?.linkedTaskId : newSeriesId,
            seriesOrder: editingSlotId ? existingSlot?.seriesOrder : newSeriesNextOrd,
            seriesDayIndex: editingSlotId ? existingSlot?.seriesDayIndex : newSeriesNextOrd,
            unitId: !isSchoolChoice && selfUnitId ? selfUnitId : undefined,
            checklist: cleanChecklist,
            notes: !isSchoolChoice && cleanNotes ? cleanNotes : undefined,
            specificDateISO: isOneOff ? specificDateInput : undefined,
            skippedDates: isOneOff ? undefined : existingSlot?.skippedDates,
            weekPattern: isOneOff ? undefined : repeatWeekPattern,
            biweeklyAnchorISO: resolvedBiweeklyAnchor,
            expiresAtISO: isOneOff ? undefined : existingSlot?.expiresAtISO,
            isCatchUpClass: existingSlot?.isCatchUpClass,
            isUnscheduled: false,
          }
        : {
            id: editingSlotId ?? `slot-${Date.now()}`,
            day: effectiveDay,
            startTime,
            endTime,
            allowOvernight: isOvernightSlot ? true : existingSlot?.allowOvernight,
            intervalStartTime: activeIntervalWindow?.startTime,
            intervalEndTime: activeIntervalWindow?.endTime,
            plannedDurationMins: activeDurMins,
            category: 'self-study',
            sessionKind: selfSessionKind,
            subject: selfSubject,
            title: resolvedSelfTitle,
            subtitle: cleanNotes || kindLabel,
            notes: cleanNotes || undefined,
            unitId: selfUnitId || undefined,
            taskKind: selfTaskKind,
            sourceClassSlotId:
              existingSlot?.sourceClassSlotId ??
              (selfTaskKind === 'homework' && selfSourceClassSlotId
                ? selfSourceClassSlotId
                : undefined),
            importance: selfImportance,
            deadlineISO: selfDeadlineISO || undefined,
            checklist: cleanChecklist,
            autoBlock: effectiveAutoBlock,
            mode: 'online',
            travelBeforeMins: 0,
            travelAfterMins: 0,
            linkedTaskId: editingSlotId ? existingSlot?.linkedTaskId : newSeriesId,
            seriesOrder: editingSlotId ? existingSlot?.seriesOrder : newSeriesNextOrd,
            seriesDayIndex: editingSlotId ? existingSlot?.seriesDayIndex : newSeriesNextOrd,
            linkedMissedId: existingSlot?.linkedMissedId,
            revisionStage: existingSlot?.revisionStage,
            specificDateISO: isOneOff ? specificDateInput : undefined,
            skippedDates: isOneOff ? undefined : existingSlot?.skippedDates,
            weekPattern: isOneOff ? undefined : repeatWeekPattern,
            biweeklyAnchorISO: resolvedBiweeklyAnchor,
            isUnscheduled: false,
          };

    if (editingSlotId) {
      onUpdateSlot(slotPayload);
      if (!isSchoolChoice && onLinkSlotToSeries && (newSeriesId ?? '') !== (existingSlot?.linkedTaskId ?? '')) {
        onLinkSlotToSeries(editingSlotId, newSeriesId ?? null);
      }
    } else {
      onAddSlot(slotPayload, category === 'class' && !isSchoolChoice && planReviseLoop);
    }

    setActiveDay(effectiveDay);
    setSheetOpen(false);
  };

  const handleDeleteCurrentSlot = () => {
    if (!editingSlotId) return;
    haptics.tap();
    onDeleteSlot(editingSlotId);
    setSheetOpen(false);
  };

  // Touch-safe Physical Drag-and-Drop Controller (260ms long-press on touch, 6px drag on mouse)
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
    };
  }, []);

  const handleSlotPointerDown = (
    e: ReactPointerEvent<HTMLElement>,
    slot: TimetableSlot,
    originDateISO: string,
    slotIndexCol: number,
    immediate = false,
  ) => {
    if (slot.rescheduleLocked) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragCleanupRef.current?.();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const isTouch = e.pointerType === 'touch';
    const startMin = toMinutes(slot.startTime);
    const durMin = Math.max(30, getDurationMinutes(slot.startTime, slot.endTime));

    const computeRelCoords = (cx: number, cy: number, gRect: DOMRect) => {
      if (isRotatedLandscapeRef.current) {
        return {
          relX: cy - gRect.top,
          relY: gRect.right - cx,
          logicalWidth: gRect.height,
        };
      }
      return {
        relX: cx - gRect.left,
        relY: cy - gRect.top,
        logicalWidth: gRect.width,
      };
    };

    let grabOffsetMins = Math.min(durMin / 2, 30);
    const gridRect = gridBodyRef.current?.getBoundingClientRect();
    if (gridRect) {
      const { relY } = computeRelCoords(startClientX, startClientY, gridRect);
      const pointerMin = (relY / (24 * HOUR_HEIGHT)) * 1440;
      grabOffsetMins = Math.max(0, Math.min(durMin - 15, pointerMin - startMin));
    }

    let activated = false;
    let arrowTimer: number | null = null;
    let currentHoveredArrow: 'prev' | 'next' | null = null;

    const activateDrag = () => {
      if (activated) return;
      activated = true;
      suppressNextClickRef.current = true;
      onDragActiveChange?.(true);
      haptics.tap();
      const snappedStart = Math.max(0, Math.min(1425, Math.round(startMin / 15) * 15));
      const initial: ActiveDragState = {
        slot,
        originDateISO,
        durMin,
        grabOffsetMins,
        targetColIdx: slotIndexCol,
        targetStartMin: snappedStart,
        hoverArrow: null,
      };
      activeDragRef.current = initial;
      setActiveDrag(initial);
    };

    if (immediate) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
      activateDrag();
    }

    const longPressTimer =
      isTouch && !immediate
        ? window.setTimeout(() => {
            activateDrag();
          }, 260)
        : null;

    const clearArrowTimer = () => {
      if (arrowTimer !== null) {
        window.clearInterval(arrowTimer);
        arrowTimer = null;
      }
      currentHoveredArrow = null;
    };

    const hitTestArrow = (x: number, y: number): 'prev' | 'next' | null => {
      const prevRect = prevWeekBtnRef.current?.getBoundingClientRect();
      if (
        prevRect &&
        x >= prevRect.left - 12 &&
        x <= prevRect.right + 12 &&
        y >= prevRect.top - 12 &&
        y <= prevRect.bottom + 12
      ) {
        return 'prev';
      }
      const nextRect = nextWeekBtnRef.current?.getBoundingClientRect();
      if (
        nextRect &&
        x >= nextRect.left - 12 &&
        x <= nextRect.right + 12 &&
        y >= nextRect.top - 12 &&
        y <= nextRect.bottom + 12
      ) {
        return 'next';
      }
      return null;
    };

    const onWindowMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startClientX;
      const dy = ev.clientY - startClientY;
      const dist = Math.hypot(dx, dy);

      if (!activated) {
        if (isTouch) {
          if (dist > 10 && longPressTimer !== null) {
            window.clearTimeout(longPressTimer);
            cleanup();
          }
          return;
        } else {
          if (dist < 6) return;
          activateDrag();
        }
      }

      if (ev.cancelable) ev.preventDefault();

      // Auto-scroll container when dragging near vertical edge on mobile
      const scroller = gridScrollRef.current;
      if (scroller) {
        const sRect = scroller.getBoundingClientRect();
        if (isRotatedLandscapeRef.current) {
          if (ev.clientX > sRect.right - 44) scroller.scrollTop -= 12;
          else if (ev.clientX < sRect.left + 44) scroller.scrollTop += 12;
        } else {
          if (ev.clientY < sRect.top + 48) scroller.scrollTop -= 12;
          else if (ev.clientY > sRect.bottom - 48) scroller.scrollTop += 12;
        }
      }

      const cur = activeDragRef.current;
      const gRect = gridBodyRef.current?.getBoundingClientRect();
      if (!cur || !gRect) return;

      const { relX, relY, logicalWidth } = computeRelCoords(ev.clientX, ev.clientY, gRect);
      const colAreaWidth = Math.max(1, logicalWidth - 64);
      const rawCol = Math.floor(((relX - 64) / colAreaWidth) * 7);
      const targetColIdx = Math.max(0, Math.min(6, rawCol));

      const rawMin = (relY / (24 * HOUR_HEIGHT)) * 1440 - cur.grabOffsetMins;
      const snappedStart = Math.round(rawMin / 15) * 15;
      const targetStartMin = Math.max(0, Math.min(1425, snappedStart));

      const hoveredArrow = hitTestArrow(ev.clientX, ev.clientY);
      if (hoveredArrow !== currentHoveredArrow) {
        clearArrowTimer();
        currentHoveredArrow = hoveredArrow;
        if (hoveredArrow) {
          const step = hoveredArrow === 'prev' ? -1 : 1;
          arrowTimer = window.setInterval(() => {
            haptics.tick();
            setWeekOffsetRef.current(activeWeekOffsetRef.current + step);
          }, 560);
        }
      }

      if (targetColIdx !== cur.targetColIdx || targetStartMin !== cur.targetStartMin) {
        haptics.tick();
      }

      const nextDrag: ActiveDragState = {
        ...cur,
        targetColIdx,
        targetStartMin,
        hoverArrow: hoveredArrow,
      };
      activeDragRef.current = nextDrag;
      setActiveDrag(nextDrag);
    };

    const cleanup = () => {
      if (longPressTimer !== null) window.clearTimeout(longPressTimer);
      clearArrowTimer();
      onDragActiveChange?.(false);
      window.removeEventListener('pointermove', onWindowMove);
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowCancel);
      dragCleanupRef.current = null;
    };

    const finishDrop = (cancelled: boolean) => {
      const finalDrag = activeDragRef.current;
      activeDragRef.current = null;
      setActiveDrag(null);
      cleanup();

      if (cancelled || !activated || !finalDrag) {
        return;
      }

      const targetDayInfo = weekDaysRef.current[finalDrag.targetColIdx];
      if (!targetDayInfo) return;

      const newStartTime = minutesToHHMM(finalDrag.targetStartMin);
      const newEndTime = minutesToHHMM(finalDrag.targetStartMin + finalDrag.durMin);

      if (
        targetDayInfo.dateISO === finalDrag.originDateISO &&
        newStartTime === finalDrag.slot.startTime
      ) {
        return;
      }

      const conflictTitles = findConflictsForTarget(
        targetDayInfo.day,
        finalDrag.targetStartMin,
        finalDrag.durMin,
        finalDrag.slot.id,
      );

      if (conflictTitles.length > 0 && finalDrag.slot.specificDateISO) {
        haptics.tap();
        setPendingConflictDrop({
          slot: finalDrag.slot,
          originDateISO: finalDrag.originDateISO,
          targetDay: targetDayInfo.day,
          targetDateISO: targetDayInfo.dateISO,
          newStartTime,
          newEndTime,
          conflictTitles,
        });
        return;
      }

      const isOvernightDrop = finalDrag.targetStartMin + finalDrag.durMin > 1440;

      if (finalDrag.slot.specificDateISO) {
        haptics.success();
        onUpdateSlot({
          ...finalDrag.slot,
          day: targetDayInfo.day,
          specificDateISO: targetDayInfo.dateISO,
          startTime: newStartTime,
          endTime: newEndTime,
          allowOvernight: isOvernightDrop ? true : finalDrag.slot.allowOvernight,
        });
      } else {
        haptics.tap();
        setPendingRecurringDrop({
          slot: finalDrag.slot,
          originDateISO: finalDrag.originDateISO,
          targetDay: targetDayInfo.day,
          targetDateISO: targetDayInfo.dateISO,
          newStartTime,
          newEndTime,
        });
      }
    };

    const onWindowUp = () => finishDrop(false);
    const onWindowCancel = () => finishDrop(true);

    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onWindowMove, { passive: false });
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowCancel);
  };

  const nowLineTopPx = (nowMinutes / 60) * HOUR_HEIGHT;
  const nowTimeHHMM = `${String(Math.floor(nowMinutes / 60)).padStart(2, '0')}:${String(
    nowMinutes % 60,
  ).padStart(2, '0')}`;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-6 lg:pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#07142B] dark:text-white">
            Timetable
          </h1>
          <p className="mt-0.5 text-xs text-[#0B234A]/70 dark:text-sky-200/75">
            {slots.length === 0
              ? '24h schedule · online & 2h physical transit aware'
              : 'Hold & drag any slot to reschedule · tap to edit or set Recall Cadence'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <LiquidSegmentedControl
            options={[
              { id: 'grid', label: 'Grid' },
              { id: 'day', label: 'Day' },
            ]}
            value={viewMode}
            onChange={(val) => setViewMode(val)}
            size="md"
            className="min-w-[144px]"
          />

          {onOpenAutoPlanDay && (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onOpenAutoPlanDay();
              }}
              className="ios-glass-control ios-glass-prism-rim tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-sky-700 whitespace-nowrap shrink-0 dark:text-cyan-200"
            >
              <CrystalWandIcon className="h-4 w-4" />
              <span>Day Builder</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setSearchOpen(true);
            }}
            aria-label="Search sessions in timetable"
            title="Search Sessions"
            className="ios-glass inline-flex h-[40px] w-[40px] items-center justify-center rounded-full text-blue-700 transition-transform duration-100 active:scale-90 dark:text-cyan-200 shrink-0"
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setHorizontalOpen(true);
            }}
            aria-label="Open horizontal full-screen timetable"
            title="Horizontal Full-Screen Timetable"
            className="ios-glass inline-flex h-[40px] w-[40px] items-center justify-center rounded-full text-blue-700 transition-transform duration-100 active:scale-90 dark:text-cyan-200 shrink-0"
          >
            <Maximize2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => openCreatorForDay(activeDay)}
            className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 px-4 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Slot</span>
          </button>
        </div>
      </div>

      {/* Unlimited Multi-Week Calendar Navigator Bar — Liquid Crystal Command Strip */}
      <div className="atelier-stage mt-4 flex items-center justify-between gap-2 rounded-full px-2.5 py-2">
        <button
          ref={prevWeekBtnRef}
          type="button"
          onClick={() => {
            haptics.tick();
            setWeekOffset(activeWeekOffset - 1);
          }}
          aria-label="Previous week"
          className={`atelier-stage-subtle tactile-press inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-semibold text-[#07142B] dark:text-white ${
            activeDrag?.hoverArrow === 'prev' ? 'scale-105 ring-2 ring-sky-400 dark:ring-cyan-400' : ''
          }`}
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Prev</span>
        </button>

        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-2 text-center">
          <span className="truncate text-xs font-bold text-[#07142B] dark:text-white sm:text-sm">
            {weekRangeLabel}
          </span>
          <span className="rounded-full bg-sky-500/14 px-2.5 py-0.5 text-[10.5px] font-semibold text-sky-800 ring-1 ring-sky-500/25 dark:bg-cyan-400/20 dark:text-cyan-200 dark:ring-cyan-300/30">
            {weekOffsetLabel}
          </span>
          {activeWeekOffset !== 0 && (
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                setWeekOffset(0);
              }}
              className="tactile-press rounded-full bg-blue-600 px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm dark:bg-blue-500"
            >
              This Week
            </button>
          )}
        </div>

        <button
          ref={nextWeekBtnRef}
          type="button"
          onClick={() => {
            haptics.tick();
            setWeekOffset(activeWeekOffset + 1);
          }}
          aria-label="Next week"
          className={`ios-glass-control tactile-press inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-semibold text-[#07142B] dark:text-white ${
            activeDrag?.hoverArrow === 'next' ? 'scale-105 ring-2 ring-cyan-400' : ''
          }`}
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Live Physical Drag-and-Drop HUD */}
      {activeDrag && (
        <div className="ios-glass-strong mt-2.5 flex items-center justify-between gap-3 rounded-full border border-cyan-400/50 px-4 py-2 text-xs shadow-lg">
          <div className="flex min-w-0 items-center gap-2">
            <span className={`h-2 w-2 shrink-0 rounded-full ${SUBJECT_META[activeDrag.slot.subject].bar}`} />
            <p className="truncate font-semibold text-[#07142B] dark:text-white">
              Moving {activeDrag.slot.title} → {weekDays[activeDrag.targetColIdx]?.day}{' '}
              {weekDays[activeDrag.targetColIdx]?.shortDate} ·{' '}
              {formatTime12h(minutesToHHMM(activeDrag.targetStartMin))}
            </p>
          </div>
          <span className="hidden shrink-0 text-[10.5px] font-medium text-blue-700 dark:text-cyan-300 sm:inline">
            Drag onto Prev/Next to switch weeks
          </span>
        </div>
      )}

      {/* Weekly Load Telemetry & Strict Dual Filter Row */}
      <section className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="grid grid-cols-3 gap-2.5 lg:col-span-7">
          {/* Card 1: Total Weekly Load */}
          <div className="ios-glass-tile flex flex-col justify-between rounded-[26px] p-3.5 sm:p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-blue-700/80 dark:text-cyan-300/85">
              {isFilterActive ? 'Filtered Load' : 'Weekly Load'}
            </p>
            <div className="mt-2">
              <p className="tabular-nums text-lg font-bold text-[#07142B] dark:text-white sm:text-xl">
                {formatDuration(weeklyTelemetry.totalMins)}
              </p>
              <p className="tabular-nums text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                {weeklyTelemetry.visibleCount}
                {isFilterActive ? ` of ${allWeekSlots.length}` : ''} slots
              </p>
            </div>
          </div>

          {/* Card 2: Class vs Self-Study (+ Separate School Hours) */}
          <div className="ios-glass-tile flex flex-col justify-between rounded-[26px] p-3.5 sm:p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-blue-700/80 dark:text-cyan-300/85">
              Class / Study
            </p>
            <div className="mt-2">
              <p className="tabular-nums text-sm font-bold text-[#07142B] dark:text-white sm:text-base">
                {formatDuration(weeklyTelemetry.classMins)} · {formatDuration(weeklyTelemetry.studyMins)}
              </p>
              {weeklyTelemetry.schoolMins > 0 && (
                <p className="tabular-nums mt-0.5 text-[10.5px] font-bold text-blue-800 dark:text-amber-300">
                  School: {formatDuration(weeklyTelemetry.schoolMins)}
                </p>
              )}
              <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-cyan-400/25">
                <div
                  className="h-full bg-blue-600 transition-[width] duration-300 dark:bg-blue-400"
                  style={{ width: `${weeklyTelemetry.classPct}%` }}
                />
                <div
                  className="h-full bg-cyan-500 transition-[width] duration-300 dark:bg-cyan-300"
                  style={{ width: `${weeklyTelemetry.studyPct}%` }}
                />
                {weeklyTelemetry.schoolMins > 0 && (
                  <div
                    className="school-bar-gradient h-full transition-[width] duration-300"
                    style={{ width: `${Math.max(4, weeklyTelemetry.schoolPct)}%` }}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Card 3: Unlocked Physical Transit */}
          <div className="ios-glass-tile flex flex-col justify-between rounded-[26px] p-3.5 sm:p-4">
            <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-cyan-700 dark:text-cyan-300">
              <Navigation className="h-2.5 w-2.5" />
              <span>Transit</span>
            </p>
            <div className="mt-2">
              <p className="tabular-nums text-lg font-bold text-[#07142B] dark:text-white sm:text-xl">
                {formatDuration(weeklyTelemetry.transitMins)}
              </p>
              <p className="text-[11px] text-cyan-700 dark:text-cyan-300/85">
                {weeklyTelemetry.transitTrips} trips · unlocked
              </p>
            </div>
          </div>
        </div>

        {/* Right: Strict Dual Timetable Filter (Subjects × Classes/Self-Study) + Friday Cycle */}
        <div className="ios-glass-tile flex flex-col justify-between gap-2.5 rounded-[26px] p-3.5 sm:p-4 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-blue-700/80 dark:text-cyan-300/85">
              Filter Timetable
            </p>
            <div className="flex items-center gap-2">
              {isFilterActive && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setCategoryFilter('all');
                    setSubjectFilter('all');
                  }}
                  className="rounded-full bg-blue-600/15 px-2.5 py-0.5 text-[10.5px] font-bold text-blue-700 hover:bg-blue-600/25 dark:bg-cyan-400/18 dark:text-cyan-200"
                >
                  {weeklyTelemetry.visibleCount}/{allWeekSlots.length} · Reset
                </button>
              )}
              {onResetCleanSchedule && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onResetCleanSchedule();
                  }}
                  title="Restore default class timetable"
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-700 hover:underline dark:text-cyan-300"
                >
                  <RefreshCw className="h-2.5 w-2.5" />
                  <span>Reset Slots</span>
                </button>
              )}
            </div>
          </div>

          {/* Row A: Category Filter (All | Classes | Self-Study) */}
          <div className="ios-glass-control relative grid grid-cols-3 gap-1 rounded-full p-1">
            {(
              [
                { id: 'all', label: 'All Types' },
                { id: 'class', label: 'Classes' },
                { id: 'self-study', label: 'Self-Study' },
              ] as const
            ).map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setCategoryFilter(cat.id);
                  }}
                  className={`min-h-[28px] rounded-full text-[11px] font-semibold transition-colors duration-150 ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                      : 'text-[#0B234A]/75 dark:text-sky-200/80'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Row B: Subject Filter (All | Bio | Phy | Chem | Other) */}
          <div className="ios-glass-control relative grid grid-cols-5 gap-1 rounded-full p-1">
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
                  className={`inline-flex min-h-[28px] items-center justify-center gap-1.5 rounded-full text-[11px] font-semibold transition-colors duration-150 ${
                    active
                      ? sub === 'all'
                        ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                        : SPOTLIGHT_ACTIVE_STYLE[sub]
                      : sub === 'all'
                        ? 'text-[#0B234A]/75 dark:text-sky-200/80'
                        : SUBJECT_META[sub].text
                  }`}
                >
                  {sub !== 'all' && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        active ? 'bg-white' : SUBJECT_META[sub].bar
                      }`}
                    />
                  )}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {onChangeFridayModeForWeek && (
            <div className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3.5 py-1.5 text-[11px]">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    effectiveFridayMode === 'bio-week'
                      ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                      : 'bg-sky-500 shadow-[0_0_8px_rgba(14,165,233,0.55)]'
                  }`}
                />
                <span className="truncate font-semibold text-[#07142B] dark:text-white">
                  Fri {weekDays[4]?.shortDate}:{' '}
                  {effectiveFridayMode === 'bio-week'
                    ? 'Bio 8–12 + Chem 12–3'
                    : 'Chem Only 8–12'}
                </span>
                <span className="hidden shrink-0 rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-sky-400/15 dark:text-cyan-200 sm:inline">
                  {isFridayOverridden ? 'Swapped' : 'Bi-weekly'}
                </span>
              </div>
              {isFridayOverridden && onResetFridayOverrideForWeek ? (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    onResetFridayOverrideForWeek(weekMondayISO);
                  }}
                  className="shrink-0 font-semibold text-blue-700 hover:underline dark:text-cyan-300"
                >
                  Use Auto
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    onChangeFridayModeForWeek(
                      weekMondayISO,
                      effectiveFridayMode === 'bio-week' ? 'chem-only-week' : 'bio-week',
                    );
                  }}
                  className="shrink-0 font-semibold text-[#0B234A]/65 transition-colors hover:text-blue-700 dark:text-sky-200/70 dark:hover:text-cyan-300"
                >
                  Swap Fri
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {horizontalOpen && typeof document !== 'undefined' && createPortal(
        <div
          data-horizontal-timetable="true"
          data-no-tab-swipe="true"
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          onTouchCancel={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[80] overflow-hidden overscroll-contain bg-[#DCE8F8] dark:bg-[#020718]"
        >
          <div
            style={
              isPortraitViewport
                ? {
                    position: 'fixed',
                    top: 0,
                    left: '100vw',
                    width: '100dvh',
                    height: '100dvw',
                    transform: 'rotate(90deg)',
                    transformOrigin: 'top left',
                  }
                : undefined
            }
            className={`flex flex-col ${
              isPortraitViewport ? '' : 'h-full w-full'
            } p-2.5 sm:p-3`}
          >
            {/* Compact Landscape Liquid Crystal Command Bar */}
            <div className="atelier-stage mb-2 flex flex-wrap items-center justify-between gap-2 rounded-full px-3 py-1.5 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setHorizontalOpen(false);
                  }}
                  className="tactile-press inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 px-3 text-xs font-bold text-white shadow-sm dark:from-cyan-400 dark:to-sky-400 dark:text-[#04143B]"
                >
                  <Minimize2 className="h-3.5 w-3.5" />
                  <span>Exit</span>
                </button>
                <span className="truncate text-xs font-bold text-[#07142B] dark:text-white">
                  {weekRangeLabel} <span className="text-sky-700 dark:text-cyan-300/85">· {weekOffsetLabel}</span>
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setWeekOffset(activeWeekOffset - 1);
                  }}
                  aria-label="Previous week"
                  className="atelier-stage-subtle tactile-press inline-flex h-8 w-8 items-center justify-center rounded-full text-[#07142B] dark:text-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setWeekOffset(activeWeekOffset + 1);
                  }}
                  aria-label="Next week"
                  className="atelier-stage-subtle tactile-press inline-flex h-8 w-8 items-center justify-center rounded-full text-[#07142B] dark:text-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>

                {(['all', 'biology', 'physics', 'chemistry', 'other'] as const).map((sub) => (
                  <button
                    key={`h-${sub}`}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setSubjectFilter(sub);
                    }}
                    className={`tactile-press min-h-[30px] rounded-full px-2.5 text-[10.5px] font-semibold ${
                      subjectFilter === sub
                        ? 'bg-[#07142B] text-white shadow-sm dark:bg-white dark:text-[#06132E]'
                        : 'atelier-stage-subtle text-[#0B234A] dark:text-sky-100'
                    }`}
                  >
                    {sub === 'all' ? 'All' : SUBJECT_META[sub].short}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => openCreatorForDay(activeDay)}
                  className="tactile-press inline-flex min-h-[32px] items-center gap-1 rounded-full bg-gradient-to-r from-emerald-500 to-cyan-500 px-3 text-[11px] font-bold text-white shadow-sm dark:from-cyan-400 dark:to-emerald-400 dark:text-[#04143B]"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add</span>
                </button>
              </div>
            </div>

            {/* Horizontal 7-Column Grid Container */}
            <div className="atelier-panel flex-1 overflow-hidden rounded-[30px]">
              <div
                ref={horizontalOpen ? gridScrollRef : undefined}
                data-grid-swipe-area="true"
                data-no-tab-swipe="true"
                style={{ touchAction: activeDrag ? 'none' : 'pan-x pan-y' }}
                className={`h-full overscroll-contain no-scrollbar ${
                  activeDrag ? 'overflow-hidden touch-none' : 'overflow-auto'
                }`}
              >
                <div className="min-w-[700px]">
                  <div className="sticky top-0 z-20 grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-white/40 bg-[#E0EDFF]/95 dark:border-sky-300/15 dark:bg-[#061A4A]/95">
                    <div className="flex flex-col items-center justify-center py-2 text-[10px] font-medium text-[#0B234A]/60 dark:text-sky-200/60">
                      <span>24h</span>
                    </div>
                    {weekDays.map((wd) => (
                      <button
                        key={`hz-hdr-${wd.dateISO}`}
                        type="button"
                        onClick={() => openCreatorForDay(wd.day)}
                        className={`mx-1 my-1 flex flex-col items-center justify-center rounded-[14px] py-1 text-center ${
                          wd.isToday
                            ? 'bg-blue-500/20 text-blue-700 dark:bg-cyan-400/20 dark:text-cyan-200'
                            : 'text-[#07142B] dark:text-sky-50'
                        }`}
                      >
                        <span className="text-[11px] font-bold">
                          {wd.day} {wd.dateNum}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div
                    ref={horizontalOpen ? gridBodyRef : undefined}
                    className="relative grid grid-cols-[64px_repeat(7,minmax(0,1fr))]"
                    style={{ height: `${(GRID_END_HOUR - GRID_START_HOUR) * HOUR_HEIGHT}px` }}
                  >
                    <div className="relative border-r border-white/30 dark:border-sky-300/10">
                      {hours.slice(0, -1).map((hour, i) => (
                        <div
                          key={`hz-hr-${hour}`}
                          style={{ top: `${i * HOUR_HEIGHT}px` }}
                          className={`tabular-nums absolute left-0 right-0 flex items-center justify-end gap-1 text-[10px] font-medium text-[#0B234A]/65 dark:text-sky-200/65 ${
                            i === 0 ? 'translate-y-0 pt-0.5' : '-translate-y-1/2'
                          }`}
                        >
                          <span>{formatGridHourLabel(hour)}</span>
                          <span aria-hidden="true" className="h-[1px] w-1.5 bg-[#0B234A]/20 dark:bg-sky-200/20" />
                        </div>
                      ))}
                      <div className="tabular-nums absolute bottom-0 left-0 right-0 flex items-center justify-end gap-1 text-[10px] font-medium text-[#0B234A]/50 dark:text-sky-200/50">
                        <span>12 AM</span>
                        <span aria-hidden="true" className="h-[1px] w-1.5 bg-[#0B234A]/20 dark:bg-sky-200/20" />
                      </div>
                    </div>

                    {weekDays.map((wd, colIdx) => {
                      const colSlices = filteredSlicesByDay[wd.day] ?? [];
                      const positionedSlices = layoutDaySlices(colSlices);
                      const isGhostInThisCol = activeDrag && activeDrag.targetColIdx === colIdx;
                      const ghostSpillMins =
                        activeDrag &&
                        activeDrag.targetColIdx === colIdx - 1 &&
                        activeDrag.targetStartMin + activeDrag.durMin > 1440
                          ? activeDrag.targetStartMin + activeDrag.durMin - 1440
                          : 0;

                      return (
                        <div
                          key={`hz-col-${wd.dateISO}`}
                          className={`timetable-grid-lines relative border-r border-white/25 last:border-r-0 dark:border-sky-300/[0.07] ${
                            wd.isToday ? 'bg-blue-400/[0.06] dark:bg-cyan-400/[0.04]' : ''
                          } ${isGhostInThisCol || ghostSpillMins > 0 ? 'bg-cyan-400/[0.06]' : ''}`}
                        >
                          {isGhostInThisCol && activeDrag && (
                            <div
                              aria-hidden="true"
                              style={{
                                top: `${(activeDrag.targetStartMin / 60) * HOUR_HEIGHT}px`,
                                height: `${Math.max(
                                  12,
                                  ((Math.min(1440, activeDrag.targetStartMin + activeDrag.durMin) -
                                    activeDrag.targetStartMin) /
                                    60) *
                                    HOUR_HEIGHT -
                                    1,
                                )}px`,
                              }}
                              className={`pointer-events-none absolute left-1 right-1 z-30 scale-[1.02] overflow-hidden rounded-[14px] border-2 border-dashed border-cyan-400 py-0.5 px-2 shadow-2xl ${
                                getSlotGlassClass(activeDrag.slot)
                              }`}
                            >
                              <p className="truncate text-[10.5px] font-bold">{activeDrag.slot.title}</p>
                            </div>
                          )}

                          {ghostSpillMins > 0 && activeDrag && (
                            <div
                              aria-hidden="true"
                              style={{
                                top: '0px',
                                height: `${Math.max(12, (ghostSpillMins / 60) * HOUR_HEIGHT - 1)}px`,
                              }}
                              className={`pointer-events-none absolute left-1 right-1 z-30 overflow-hidden rounded-t-[6px] rounded-b-[14px] border-2 border-dashed border-cyan-400 py-0.5 px-2 opacity-90 shadow-xl ${
                                getSlotGlassClass(activeDrag.slot)
                              }`}
                            >
                              <p className="truncate text-[10px] font-bold">
                                Cont. {activeDrag.slot.title}
                              </p>
                            </div>
                          )}

                          {positionedSlices.map(({ slice, lane, laneCount }) => {
                            const slot = slice.slot;
                            const startMin = slice.renderStartMin;
                            const endMin = slice.renderEndMin;
                            const rawDurMin = Math.max(1, endMin - startMin);
                            const topPx = ((startMin - GRID_START_HOUR * 60) / 60) * HOUR_HEIGHT;
                            const exactHeightPx = (rawDurMin / 60) * HOUR_HEIGHT;
                            // Reserve a crisp 2px breathing seam at the end so back-to-back capsules look airy and never overlap
                            const renderHeightPx = Math.max(12, exactHeightPx - 2);
                            const leftPct = (lane / laneCount) * 100;
                            const widthPct = 100 / laneCount;
                            const subj = getSlotVisualMeta(slot);
                            const school = isSchoolSlot(slot);
                            const accentHex = slot.accentColorOverride || subj.accentHex;
                            const isSlotDone = (
                              dailyLogs[slice.originDateISO]?.completedSlotIds ?? []
                            ).includes(slot.id);
                            const hzTitleClampClass =
                              renderHeightPx >= 72 ? 'line-clamp-2 break-words' : 'truncate';
                            const tightSlot = renderHeightPx < 28;
                            const radiusClass = slice.isOvernightHead
                              ? 'rounded-t-[20px] rounded-b-[7px] border-b-dashed'
                              : slice.isOvernightTail
                                ? 'rounded-t-[7px] rounded-b-[20px] border-t-dashed'
                                : tightSlot
                                  ? 'rounded-full'
                                  : 'rounded-[20px]';

                            const isPairedHover =
                              (slice.isOvernightHead || slice.isOvernightTail) &&
                              hoveredOvernightSlotId === slot.id;
                            const sliceNetMins = getSliceNetMinutes(slice);

                            return (
                              <div
                                key={`hz-slot-${wd.dateISO}-${slot.id}-${slice.isOvernightTail ? 'tail' : 'head'}`}
                                role="button"
                                tabIndex={0}
                                onMouseEnter={() => {
                                  if (slice.isOvernightHead || slice.isOvernightTail) {
                                    setHoveredOvernightSlotId(slot.id);
                                  }
                                }}
                                onMouseLeave={() => {
                                  if (hoveredOvernightSlotId === slot.id) {
                                    setHoveredOvernightSlotId(null);
                                  }
                                }}
                                onPointerDown={(e) => {
                                  if (!slice.isOvernightTail) {
                                    handleSlotPointerDown(e, slot, slice.originDateISO, colIdx, false);
                                  }
                                }}
                                style={{
                                  top: `${topPx}px`,
                                  height: `${renderHeightPx}px`,
                                  left: laneCount > 1 ? `calc(${leftPct}% + 2px)` : '3px',
                                  width: laneCount > 1 ? `calc(${widthPct}% - 4px)` : 'calc(100% - 6px)',
                                  backgroundImage:
                                    !school && slot.accentColorOverride
                                      ? `linear-gradient(142deg, ${accentHex}e8, ${accentHex})`
                                      : undefined,
                                }}
                                onClick={() => handleGridSlotTap(slot, slice.originDateISO)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleGridSlotTap(slot, slice.originDateISO);
                                  }
                                }}
                                onContextMenu={(e) => e.preventDefault()}
                                className={`timetable-fluid-slot group absolute flex cursor-pointer flex-col overflow-hidden ${radiusClass} ${
                                  tightSlot ? 'justify-center py-0 pl-3 pr-1.5' : 'py-1.5 pl-3.5 pr-2'
                                } text-left text-[#07142B] select-none dark:text-white ${
                                  getSlotGlassClass(slot)
                                } ${
                                  isPairedHover
                                    ? 'ring-2 ring-cyan-400/90 shadow-lg dark:ring-cyan-300/90'
                                    : ''
                                } ${isSlotDone ? 'opacity-70 saturate-[0.78]' : ''}`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`absolute left-1.5 w-[3.5px] rounded-full shadow-sm ${
                                    tightSlot ? 'bottom-1 top-1' : 'bottom-2 top-2'
                                  } ${subj.bar}`}
                                  style={!school && slot.accentColorOverride ? { backgroundColor: accentHex } : undefined}
                                />
                                <div className="flex items-start justify-between gap-1">
                                  <p
                                    className={`${hzTitleClampClass} ${
                                      tightSlot ? 'text-[9.5px] leading-none' : 'text-[10.5px] leading-tight'
                                    } font-bold`}
                                  >
                                    {slice.isOvernightTail ? `↳ ${slot.title}` : slot.title}
                                  </p>
                                  {!tightSlot && !slot.rescheduleLocked && !slice.isOvernightTail && (
                                    <button
                                      type="button"
                                      data-no-tab-swipe="true"
                                      aria-label={`Drag ${slot.title}`}
                                      onClick={(e) => e.stopPropagation()}
                                      onPointerDown={(e) => {
                                        e.stopPropagation();
                                        handleSlotPointerDown(e, slot, slice.originDateISO, colIdx, true);
                                      }}
                                      className="touch-none shrink-0 rounded p-0.5 text-current opacity-65 hover:opacity-100"
                                    >
                                      <GripVertical className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                                {renderHeightPx >= 36 && (
                                  <p className="tabular-nums mt-0.5 truncate text-[9.5px] opacity-85">
                                    {slice.isOvernightTail
                                      ? `12:00 AM–${formatTime12h(slot.endTime)} (${formatDuration(sliceNetMins)}) · From ${slice.originDay}`
                                      : slice.isOvernightHead
                                        ? `${formatTime12h(slot.startTime)}–12:00 AM (${formatDuration(sliceNetMins)}) → ${slice.continuationDay}`
                                        : `${formatTime12h(slot.startTime)}–${formatTime12h(slot.endTime)}`}
                                    {getSessionIntervalWindow(slot) ? ' · Brk' : ''}
                                    {isSlotDone ? ' · Done' : ''}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}

      <div key={`${viewMode}-${weekMondayISO}`} className="animate-panel-in">
      {viewMode === 'grid' ? (
        <div className="atelier-panel mt-4 overflow-hidden rounded-[36px]">
            <div
              ref={!horizontalOpen ? gridScrollRef : undefined}
              data-grid-swipe-area="true"
              data-no-tab-swipe={activeDrag ? 'true' : undefined}
              className={`sheet-scroll max-h-[66dvh] overscroll-contain no-scrollbar ${
                activeDrag ? 'overflow-hidden touch-none' : 'overflow-auto'
              }`}
            >
              <div className="min-w-[820px]">
                <div className="sticky top-0 z-20 grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-white/40 bg-[#E0EDFF]/95 dark:border-sky-300/15 dark:bg-[#061A4A]/95">
                  <div className="flex flex-col items-center justify-center py-3 text-[11px] font-medium text-[#0B234A]/60 dark:text-sky-200/60">
                    <span>24h</span>
                  </div>
                  {weekDays.map((wd) => {
                    const dayMins = weeklyTelemetry.perDayMins[wd.day];
                    return (
                      <button
                        key={wd.dateISO}
                        type="button"
                        onClick={() => openCreatorForDay(wd.day)}
                        className={`mx-1 my-1.5 flex flex-col items-center justify-center rounded-[18px] py-1.5 text-center transition-colors hover:bg-white/35 dark:hover:bg-blue-400/15 ${
                          wd.isToday
                            ? 'bg-blue-500/20 text-blue-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:bg-cyan-400/20 dark:text-cyan-200'
                            : 'text-[#07142B] dark:text-sky-50'
                        }`}
                      >
                        <span className="flex items-center gap-1 text-xs font-semibold">
                          {wd.isToday && (
                            <span className="h-1.5 w-1.5 rounded-full bg-cyan-500 dark:bg-cyan-300" />
                          )}
                          <span>
                            {wd.day} {wd.dateNum}
                          </span>
                        </span>
                        <span className="tabular-nums text-[10px] font-medium opacity-70">
                          {formatMinutesCompact(dayMins)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div
                  ref={!horizontalOpen ? gridBodyRef : undefined}
                  className="relative grid grid-cols-[64px_repeat(7,minmax(0,1fr))]"
                  style={{ height: `${(GRID_END_HOUR - GRID_START_HOUR) * HOUR_HEIGHT}px` }}
                >
                  <div className="relative border-r border-white/30 dark:border-sky-300/10">
                    {hours.slice(0, -1).map((hour, i) => (
                      <div
                        key={hour}
                        style={{ top: `${i * HOUR_HEIGHT}px` }}
                        className={`tabular-nums absolute left-0 right-0 flex items-center justify-end gap-1.5 text-[10.5px] font-medium text-[#0B234A]/65 dark:text-sky-200/65 ${
                          i === 0 ? 'translate-y-0 pt-0.5' : '-translate-y-1/2'
                        }`}
                      >
                        <span>{formatGridHourLabel(hour)}</span>
                        <span aria-hidden="true" className="h-[1px] w-1.5 bg-[#0B234A]/22 dark:bg-sky-200/22" />
                      </div>
                    ))}
                    <div className="tabular-nums absolute bottom-0 left-0 right-0 flex items-center justify-end gap-1.5 text-[10px] font-medium text-[#0B234A]/50 dark:text-sky-200/50">
                      <span>12 AM</span>
                      <span aria-hidden="true" className="h-[1px] w-1.5 bg-[#0B234A]/22 dark:bg-sky-200/22" />
                    </div>
                  </div>

                  {weekDays.map((wd, colIdx) => {
                    const colSlots = filteredSlotsByDay[wd.day] ?? [];
                    const colSlices = filteredSlicesByDay[wd.day] ?? [];
                    const positionedSlices = layoutDaySlices(colSlices);
                    const travelVisuals = computePhysicalTravelVisuals(colSlots, wd.day);
                    const isTodayCol = wd.isToday;
                    const isGhostInThisCol = activeDrag && activeDrag.targetColIdx === colIdx;
                    const ghostSpillMins =
                      activeDrag &&
                      activeDrag.targetColIdx === colIdx - 1 &&
                      activeDrag.targetStartMin + activeDrag.durMin > 1440
                        ? activeDrag.targetStartMin + activeDrag.durMin - 1440
                        : 0;

                    return (
                      <div
                        key={wd.dateISO}
                        className={`timetable-grid-lines relative border-r border-white/25 last:border-r-0 dark:border-sky-300/[0.07] ${
                          isTodayCol ? 'bg-blue-400/[0.06] dark:bg-cyan-400/[0.04]' : ''
                        } ${isGhostInThisCol || ghostSpillMins > 0 ? 'bg-cyan-400/[0.06]' : ''}`}
                      >

                        {/* Live Current Time Crystal Beam with Pulsing Beacon & Timestamp */}
                        {isTodayCol && (
                          <div
                            aria-hidden="true"
                            style={{ top: `${nowLineTopPx}px` }}
                            className="pointer-events-none absolute left-0 right-0 z-10 flex items-center"
                          >
                            <span className="animate-beacon -ml-1 h-2 w-2 shrink-0 rounded-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.98)]" />
                            <span className="tabular-nums ml-1 rounded-full bg-cyan-400/90 px-1.5 py-0.5 text-[9px] font-bold text-[#041434] shadow-sm">
                              {formatTime12h(nowTimeHHMM)}
                            </span>
                            <div className="h-[1.5px] flex-1 bg-gradient-to-r from-cyan-400 to-blue-400/35" />
                          </div>
                        )}

                        {/* Diagonal Transit-Hatch Commute Wings (Phone Lock Always Off) */}
                        {colSlots.map((slot) => {
                          const tv = travelVisuals[slot.id];
                          if (!tv) return null;
                          const slotStartMin = toMinutes(slot.startTime);
                          const slotDurMin = Math.min(1440 - slotStartMin, getDurationMinutes(slot.startTime, slot.endTime));
                          const slotEndMin = slotStartMin + slotDurMin;

                          return (
                            <div key={`tv-${slot.id}`}>
                              {tv.beforeStartMin !== null && tv.beforeMins > 0 && (
                                <div
                                  style={{
                                    top: `${(tv.beforeStartMin / 60) * HOUR_HEIGHT}px`,
                                    height: `${(tv.beforeMins / 60) * HOUR_HEIGHT}px`,
                                  }}
                                  className="transit-hatch pointer-events-none absolute left-1.5 right-1.5 flex items-center justify-center rounded-t-[14px] border border-dashed border-sky-400/55 px-1.5 text-center dark:border-sky-300/35"
                                >
                                  <span className="truncate text-[9px] font-semibold text-sky-900/80 dark:text-sky-100/85">
                                    {formatDuration(tv.beforeMins)} commute · open
                                  </span>
                                </div>
                              )}

                              {tv.afterEndMin !== null && tv.afterMins > 0 && (
                                <div
                                  style={{
                                    top: `${(slotEndMin / 60) * HOUR_HEIGHT}px`,
                                    height: `${((tv.afterEndMin - slotEndMin) / 60) * HOUR_HEIGHT}px`,
                                  }}
                                  className="transit-hatch pointer-events-none absolute left-1.5 right-1.5 flex items-center justify-center rounded-b-[14px] border border-dashed border-sky-400/55 px-1.5 text-center dark:border-sky-300/35"
                                >
                                  <span className="truncate text-[9px] font-semibold text-sky-900/80 dark:text-sky-100/85">
                                    {formatDuration(tv.afterMins)} return · open
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* Physical Drag-and-Drop Snap Target Ghost with Floating Time Pill & Conflict Alert */}
                        {isGhostInThisCol && activeDrag && (() => {
                          const dragConflicts = findConflictsForTarget(
                            wd.day,
                            activeDrag.targetStartMin,
                            activeDrag.durMin,
                            activeDrag.slot.id,
                          );
                          const hasDragConflict = dragConflicts.length > 0;
                          const ghostExtEnd = activeDrag.targetStartMin + activeDrag.durMin;
                          const ghostClampedDur = Math.max(
                            0,
                            Math.min(1440, ghostExtEnd) - activeDrag.targetStartMin,
                          );
                          const ghostHeightPx = (ghostClampedDur / 60) * HOUR_HEIGHT;
                          const ghostStartStr = formatTime12h(minutesToHHMM(activeDrag.targetStartMin));
                          const ghostEndStr = formatTime12h(minutesToHHMM(ghostExtEnd));
                          const spansMidnightDrag = ghostExtEnd > 1440;
                          return (
                            <div
                              aria-hidden="true"
                              style={{
                                top: `${(activeDrag.targetStartMin / 60) * HOUR_HEIGHT}px`,
                                height: `${Math.max(12, ghostHeightPx - 1)}px`,
                              }}
                              className={`pointer-events-none absolute left-1 right-1 z-30 scale-[1.03] -rotate-[0.8deg] overflow-visible rounded-[18px] border-2 border-dashed py-1 pl-3.5 pr-2 shadow-2xl transition-transform ${
                                hasDragConflict
                                  ? 'animate-conflict-shake border-rose-500 bg-rose-500/20 dark:bg-rose-500/25'
                                  : `border-cyan-400 ${getSlotGlassClass(activeDrag.slot)}`
                              }`}
                            >
                              <div
                                className={`tabular-nums absolute -top-6 left-0 z-40 whitespace-nowrap rounded-full px-2 py-0.5 text-[9.5px] font-bold text-white shadow-lg ${
                                  hasDragConflict ? 'bg-rose-600' : 'bg-blue-600 dark:bg-cyan-500 dark:text-[#04143B]'
                                }`}
                              >
                                → {wd.day} {ghostStartStr}–{ghostEndStr}
                                {spansMidnightDrag ? ' (+1d)' : ''}
                                {hasDragConflict ? ` · Conflict (${dragConflicts[0]})` : ''}
                              </div>
                              <span
                                className={`absolute bottom-1.5 left-1.5 top-1.5 w-1 rounded-full ${
                                  hasDragConflict ? 'bg-rose-500' : getSlotVisualMeta(activeDrag.slot).bar
                                }`}
                              />
                              <p className="truncate text-[11px] font-bold leading-tight">
                                {activeDrag.slot.title}
                              </p>
                              {ghostHeightPx >= 34 && (
                                <p
                                  className={`tabular-nums truncate text-[10px] font-semibold ${
                                    hasDragConflict
                                      ? 'text-rose-700 dark:text-rose-200'
                                      : 'text-cyan-700 dark:text-cyan-200'
                                  }`}
                                >
                                  {ghostStartStr} – {ghostEndStr}{spansMidnightDrag ? ' (+1d)' : ''}
                                </p>
                              )}
                            </div>
                          );
                        })()}

                        {/* Overnight Drag Spillover Ghost in Next Day Column */}
                        {ghostSpillMins > 0 && activeDrag && (
                          <div
                            aria-hidden="true"
                            style={{
                              top: '0px',
                              height: `${Math.max(12, (ghostSpillMins / 60) * HOUR_HEIGHT - 1)}px`,
                            }}
                            className={`pointer-events-none absolute left-1 right-1 z-30 overflow-hidden rounded-t-[6px] rounded-b-[18px] border-2 border-dashed border-cyan-400 py-0.5 pl-3 pr-2 opacity-90 shadow-xl ${
                              getSlotGlassClass(activeDrag.slot)
                            }`}
                          >
                            <p className="truncate text-[10.5px] font-bold leading-tight">
                              ↳ {activeDrag.slot.title}
                            </p>
                            {(ghostSpillMins / 60) * HOUR_HEIGHT >= 32 && (
                              <p className="tabular-nums truncate text-[9.5px] font-semibold text-cyan-800 dark:text-cyan-200">
                                12:00 AM – {formatTime12h(minutesToHHMM(ghostSpillMins))}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Ghost Deadline Need-To-Land Slots (#2) */}
                        {(ghostSlotsByDay[wd.day] ?? []).map((g) => {
                          const ghostDurPx = (g.durMin / 60) * HOUR_HEIGHT;
                          return (
                            <button
                              key={`ghost-${g.session.id}`}
                              type="button"
                              onClick={() => {
                                haptics.tap();
                                onOpenPlannerForTask?.(g.task.id);
                              }}
                              style={{
                                top: `${(g.startMin / 60) * HOUR_HEIGHT}px`,
                                height: `${Math.max(12, ghostDurPx - 1)}px`,
                              }}
                              className="absolute left-1 right-1 z-[5] overflow-hidden rounded-[16px] border border-dashed border-amber-500/55 bg-amber-500/8 px-2 py-0.5 text-left opacity-80 transition-opacity hover:opacity-100 dark:border-amber-300/45 dark:bg-amber-400/10"
                            >
                              <p className="flex items-center gap-1 truncate text-[9.5px] font-bold leading-tight text-amber-800 dark:text-amber-200">
                                <CrystalGhostIcon className="h-3 w-3 shrink-0" />
                                <span className="truncate">Ghost · {g.session.title}</span>
                              </p>
                              {ghostDurPx >= 32 && (
                                <p className="tabular-nums truncate text-[8.5px] font-medium text-amber-700/80 dark:text-amber-200/75">
                                  Before {formatShortDateISO(g.task.deadlineISO!)} · Tap to schedule
                                </p>
                              )}
                            </button>
                          );
                        })}

                        {positionedSlices.map(({ slice, lane, laneCount }) => {
                          const slot = slice.slot;
                          const startMin = slice.renderStartMin;
                          const endMin = slice.renderEndMin;
                          const rawDurMin = Math.max(1, endMin - startMin);
                          const topPx = ((startMin - GRID_START_HOUR * 60) / 60) * HOUR_HEIGHT;
                          const exactHeightPx = (rawDurMin / 60) * HOUR_HEIGHT;
                          // Crisp 2px breathing seam between back-to-back capsules so e.g. ending 1 AM & starting 1 AM look airy and NEVER overlap
                          const heightPx = Math.max(12, exactHeightPx - 2);
                          const leftPct = (lane / laneCount) * 100;
                          const widthPct = 100 / laneCount;
                          const compact = rawDurMin <= 45;
                          const tightSlot = heightPx < 28;
                          const subj = getSlotVisualMeta(slot);
                          const school = isSchoolSlot(slot);
                          const kindGlyph = getSessionIconGlyph(slot, studio);
                          const isBeingDragged =
                            activeDrag?.slot.id === slot.id &&
                            activeDrag?.originDateISO === slice.originDateISO;
                          const originLog = dailyLogs?.[slice.originDateISO];
                          const isSlotDone = (originLog?.completedSlotIds ?? []).includes(slot.id);
                          const loggedPartialMins = originLog?.loggedMinutesBySlot?.[slot.id] ?? 0;
                          const fullDurMin = Math.max(15, getDurationMinutes(slot.startTime, slot.endTime));
                          const isPartial =
                            !isSlotDone &&
                            (Boolean(originLog?.incompleteSlotIds?.includes(slot.id)) ||
                              loggedPartialMins > 0);
                          const partialPct = isPartial
                            ? Math.min(95, Math.max(12, Math.round((Math.max(15, loggedPartialMins) / fullDurMin) * 100)))
                            : 0;
                          const accentHex = slot.accentColorOverride || subj.accentHex;
                          const titleClampClass =
                            heightPx >= 96
                              ? 'line-clamp-3 break-words'
                              : heightPx >= 56
                                ? 'line-clamp-2 break-words'
                                : 'truncate';
                          const chkProgress = countChecklistProgress(slot.checklist);
                          const sliceRadiusClass = slice.isOvernightHead
                            ? 'rounded-t-[22px] rounded-b-[8px] border-b-2 border-b-dashed'
                            : slice.isOvernightTail
                              ? 'rounded-t-[8px] rounded-b-[22px] border-t-2 border-t-dashed'
                              : tightSlot
                                ? 'rounded-full'
                                : 'rounded-[22px]';

                          // Ordered badges capped at 2 + overflow
                          const gridBadges: Array<{
                            id: string;
                            label?: string;
                            icon?: 'lock' | 'sword' | 'commute';
                          }> = [];
                          const rk = resolveSlotSessionKind(slot);
                          if (rk === 'recording' && slot.playbackSpeed && slot.playbackSpeed !== 1) {
                            gridBadges.push({ id: 'speed', label: `${slot.playbackSpeed}×` });
                          }
                          if ((studio?.showAutoLockBadge ?? true) && slot.autoBlock && !school) {
                            gridBadges.push({ id: 'lock', icon: 'lock' });
                          }
                          if (slot.isRescueSlot) gridBadges.push({ id: 'rescue', icon: 'sword' });
                          if (slot.rescheduleLocked) gridBadges.push({ id: '2nd', label: '2nd' });
                          if (slot.mode === 'physical' && !school) gridBadges.push({ id: 'commute', icon: 'commute' });
                          const visibleGridBadges = gridBadges.slice(0, 2);
                          const extraGridBadges = Math.max(0, gridBadges.length - 2);

                          const isPairedHover =
                            (slice.isOvernightHead || slice.isOvernightTail) &&
                            hoveredOvernightSlotId === slot.id;
                          const sliceNetMins = getSliceNetMinutes(slice);

                          return (
                            <div
                              key={`${wd.dateISO}-${slot.id}-${slice.isOvernightTail ? 'tail' : 'head'}`}
                              role="button"
                              tabIndex={0}
                              onMouseEnter={() => {
                                if (slice.isOvernightHead || slice.isOvernightTail) {
                                  setHoveredOvernightSlotId(slot.id);
                                }
                              }}
                              onMouseLeave={() => {
                                if (hoveredOvernightSlotId === slot.id) {
                                  setHoveredOvernightSlotId(null);
                                }
                              }}
                              onPointerDown={(e) => {
                                if (!slice.isOvernightTail) {
                                  handleSlotPointerDown(e, slot, slice.originDateISO, colIdx, false);
                                }
                              }}
                              onContextMenu={(e) => e.preventDefault()}
                              onClick={() => handleGridSlotTap(slot, slice.originDateISO)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleGridSlotTap(slot, slice.originDateISO);
                                }
                              }}
                              style={{
                                top: `${topPx}px`,
                                height: `${heightPx}px`,
                                left: laneCount > 1 ? `calc(${leftPct}% + 2px)` : '3px',
                                width: laneCount > 1 ? `calc(${widthPct}% - 4px)` : 'calc(100% - 6px)',
                                backgroundImage:
                                  !school && slot.accentColorOverride
                                    ? `linear-gradient(155deg, ${accentHex}dc, ${accentHex})`
                                    : undefined,
                                WebkitTouchCallout: 'none',
                              }}
                              className={`timetable-fluid-slot group absolute cursor-pointer select-none overflow-hidden ${sliceRadiusClass} ${
                                tightSlot ? 'flex flex-col justify-center py-0 pl-3 pr-2' : 'py-2 pl-4 pr-2.5'
                              } text-left text-[#07142B] dark:text-white ${
                                getSlotGlassClass(slot)
                              } ${
                                isPairedHover
                                  ? 'ring-2 ring-cyan-400/90 shadow-lg dark:ring-cyan-300/90'
                                  : ''
                              } ${slot.isRescueSlot ? 'border border-dashed border-rose-500/60' : ''} ${
                                isBeingDragged
                                  ? 'border-dashed opacity-30'
                                  : isSlotDone
                                    ? 'opacity-72 saturate-[0.78]'
                                    : school
                                      ? 'opacity-92 saturate-[0.82]'
                                      : 'opacity-100'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`absolute left-2 w-[3.5px] rounded-full shadow-sm ${
                                  tightSlot ? 'bottom-1 top-1' : 'bottom-2.5 top-2.5'
                                } ${subj.bar}`}
                                style={!school && slot.accentColorOverride ? { backgroundColor: accentHex } : undefined}
                              />
                              <div className="flex items-start justify-between gap-1">
                                <p
                                  className={`${titleClampClass} ${
                                    tightSlot ? 'text-[9.5px] leading-none' : 'text-[11px] leading-snug'
                                  } font-bold ${
                                    school ? subj.text : ''
                                  } ${isSlotDone ? 'line-through decoration-1 opacity-85' : ''}`}
                                >
                                  <span className="mr-1 inline-flex align-text-bottom" aria-hidden="true">
                                    <CustomGlyphIcon
                                      glyph={school ? 'school' : kindGlyph}
                                      fallbackKind={school ? 'school' : rk}
                                      className="h-3.5 w-3.5"
                                    />
                                  </span>
                                  {slice.isOvernightTail ? `↳ ${slot.title}` : slot.title}
                                </p>
                                <div className="flex shrink-0 items-center gap-0.5">
                                  {isSlotDone && (
                                    <Check className="mt-0.5 h-2.5 w-2.5 text-emerald-700 dark:text-emerald-300" />
                                  )}
                                  {school && !isSlotDone && (
                                    <Lock className="mt-0.5 h-2.5 w-2.5 opacity-60" />
                                  )}
                                  {visibleGridBadges.map((bg) => (
                                    <span
                                      key={bg.id}
                                      className="inline-flex items-center justify-center rounded-full bg-white/55 px-1 py-0.5 text-[8px] font-bold text-[#07142B] dark:bg-sky-950/60 dark:text-sky-100"
                                    >
                                      {bg.icon === 'lock' ? (
                                        <CrystalLockIcon className="h-2.5 w-2.5" />
                                      ) : bg.icon === 'sword' ? (
                                        <CrystalSwordIcon className="h-2.5 w-2.5" />
                                      ) : bg.icon === 'commute' ? (
                                        <CrystalCommuteIcon className="h-2.5 w-2.5" />
                                      ) : (
                                        bg.label
                                      )}
                                    </span>
                                  ))}
                                  {extraGridBadges > 0 && (
                                    <span className="rounded-full bg-slate-500/20 px-1 text-[8px] font-bold">
                                      +{extraGridBadges}
                                    </span>
                                  )}
                                  {!slot.rescheduleLocked && !slice.isOvernightTail && (
                                    <span
                                      data-no-tab-swipe="true"
                                      aria-label={`Drag handle for ${slot.title}`}
                                      onClick={(e) => e.stopPropagation()}
                                      onPointerDown={(e) => {
                                        e.stopPropagation();
                                        handleSlotPointerDown(e, slot, slice.originDateISO, colIdx, true);
                                      }}
                                      className="touch-none -mr-0.5 inline-flex h-5 w-5 items-center justify-center rounded-md opacity-70 hover:bg-white/25 hover:opacity-100"
                                    >
                                      <GripVertical className="h-3 w-3" />
                                    </span>
                                  )}
                                </div>
                              </div>
                              {slice.isOvernightTail ? (
                                <p className="tabular-nums mt-0.5 truncate text-[9.5px] font-semibold opacity-90">
                                  12:00 AM–{formatTime12h(slot.endTime)} ({formatDuration(sliceNetMins)})
                                </p>
                              ) : slice.isOvernightHead ? (
                                <p className="tabular-nums mt-0.5 truncate text-[9.5px] font-semibold opacity-90">
                                  {formatTime12h(slot.startTime)}–12:00 AM ({formatDuration(sliceNetMins)})
                                </p>
                              ) : (
                                !compact && (
                                  <p className="mt-0.5 truncate text-[10px] opacity-85">
                                    {(() => {
                                      const linkedTask = slot.linkedTaskId
                                        ? taskById.get(slot.linkedTaskId)
                                        : undefined;
                                      const sOrd = slot.seriesOrder ?? slot.seriesDayIndex;
                                      const seasonLbl = seasonLabelBySlotId.get(slot.id);
                                      if (linkedTask && seasonLbl) {
                                        return `${linkedTask.title} · ${seasonLbl} · ${
                                          SESSION_KIND_META[resolveSlotSessionKind(slot)].label
                                        }`;
                                      }
                                      if (linkedTask && sOrd) {
                                        const totalD = Math.max(1, linkedTask.plannedDays ?? 1, sOrd);
                                        return `${linkedTask.title} · S${sOrd}/${totalD} · ${
                                          SESSION_KIND_META[resolveSlotSessionKind(slot)].label
                                        }`;
                                      }
                                      return slot.notes || (school ? slot.subtitle : formatSessionKindLabel(slot));
                                    })()}
                                  </p>
                                )
                              )}
                              {heightPx >= 46 && (() => {
                                const iv = getSessionIntervalWindow(slot);
                                return (
                                  <div className="mt-0.5 flex items-center justify-between gap-1">
                                    <p className="tabular-nums truncate text-[9.5px] font-semibold tracking-[-0.01em] opacity-80">
                                      {slice.isOvernightTail
                                        ? `From ${slice.originDay} ${formatTime12h(slot.startTime)}`
                                        : slice.isOvernightHead
                                          ? `→ ${slice.continuationDay} ${formatTime12h(slot.endTime)}`
                                          : `${formatTime12h(slot.startTime)}–${formatTime12h(slot.endTime)}`}
                                      {iv && (studio?.showBreakIntervals ?? true)
                                        ? ` · Brk ${formatDuration(iv.durationMins)}`
                                        : ''}
                                      {chkProgress.total > 0
                                        ? ` · ${chkProgress.done}/${chkProgress.total}`
                                        : ''}
                                    </p>
                                    {heightPx >= 72 && !slice.isOvernightHead && !slice.isOvernightTail && (
                                      <span className="tabular-nums shrink-0 rounded-full bg-white/45 px-1.5 py-0.5 text-[8.5px] font-bold opacity-85 dark:bg-black/25">
                                        {formatDuration(sliceNetMins)}
                                      </span>
                                    )}
                                  </div>
                                );
                              })()}
                              {(studio?.showBreakIntervals ?? true) && (() => {
                                const iv = getSessionIntervalWindow(slot);
                                if (!iv || heightPx < 92) return null;
                                const ivStart = slice.isOvernightTail ? iv.startMin - 1440 : iv.startMin;
                                const ivEnd = slice.isOvernightTail ? iv.endMin - 1440 : iv.endMin;
                                if (ivStart < startMin || ivEnd > endMin) return null;
                                const offsetPx = ((ivStart - startMin) / 60) * HOUR_HEIGHT;
                                const ivHeightPx = Math.max(18, (iv.durationMins / 60) * HOUR_HEIGHT);
                                if (offsetPx < 56 || offsetPx + ivHeightPx > heightPx - 6) return null;
                                return (
                                  <div
                                    aria-hidden="true"
                                    style={{ top: `${offsetPx}px`, height: `${ivHeightPx}px` }}
                                    className="break-interval-hatch pointer-events-none absolute left-1 right-1 flex items-center justify-center gap-1 border-y border-dashed border-amber-500/55 px-1.5 text-center dark:border-amber-300/40"
                                  >
                                    <Coffee className="h-2.5 w-2.5 shrink-0 text-amber-700 dark:text-amber-300" />
                                    <span className="tabular-nums truncate text-[9px] font-semibold text-amber-900 dark:text-amber-100">
                                      Break {iv.startTime}–{iv.endTime}
                                    </span>
                                  </div>
                                );
                              })()}
                              {isPartial && (
                                <div className="absolute bottom-0 left-0 right-0 h-1 bg-amber-500/20">
                                  <div
                                    className="h-full bg-amber-500"
                                    style={{ width: `${partialPct}%` }}
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4">
            {/* Day Selector Ribbon with Scheduled Load Dots */}
            <div className="ios-glass relative grid grid-cols-7 gap-1 rounded-[26px] p-1.5">
              {weekDays.map((wd) => {
                const active = activeDay === wd.day;
                const hasSlots = weeklyTelemetry.perDayMins[wd.day] > 0;
                return (
                  <button
                    key={wd.dateISO}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setActiveDay(wd.day);
                    }}
                    className={`flex min-h-[48px] flex-col items-center justify-center rounded-[20px] text-xs font-semibold transition-colors duration-150 active:scale-95 ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                        : 'text-[#0B234A]/75 dark:text-sky-200/80'
                    }`}
                  >
                    <span className="text-[10px] opacity-80">{wd.day}</span>
                    <span className="tabular-nums text-xs font-bold">{wd.dateNum}</span>
                    {hasSlots && (
                      <span
                        className={`mt-0.5 h-1 w-1 rounded-full ${
                          active ? 'bg-cyan-200' : 'bg-blue-500/70 dark:bg-cyan-300/75'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Active Day Agenda Summary */}
            <div className="ios-glass mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[22px] px-4 py-3 text-xs">
              <span className="font-semibold text-[#07142B] dark:text-white">
                {activeDay} {weekDays.find((d) => d.day === activeDay)?.shortDate} ·{' '}
                {formatMinutesCompact(weeklyTelemetry.perDayMins[activeDay])} planned
              </span>
              <span className="tabular-nums text-[#0B234A]/70 dark:text-sky-200/75">
                {daySlices.length} {daySlices.length === 1 ? 'session' : 'sessions'}
                {activeDayTransitMins > 0 &&
                  ` · ${formatDuration(activeDayTransitMins)} unlocked transit`}
              </span>
            </div>

            {daySlices.length === 0 ? (
              <div className="ios-glass mt-4 rounded-[28px] px-6 py-10 text-center">
                <p className="text-sm font-semibold text-[#07142B] dark:text-white">
                  {isFilterActive
                    ? `No matching slots on ${activeDay}`
                    : `No slots on ${activeDay}`}
                </p>
                <p className="mt-1 text-xs text-[#0B234A]/70 dark:text-sky-200/75">
                  {isFilterActive
                    ? 'Clear your Timetable filter above to view hidden slots.'
                    : 'Tap Add Slot to schedule a class or self-study block.'}
                </p>
              </div>
            ) : (
              <div
                key={activeDay}
                className="animate-panel-in relative mt-4 space-y-2.5 pl-4 before:absolute before:bottom-4 before:left-1.5 before:top-4 before:w-[2px] before:rounded-full before:bg-gradient-to-b before:from-blue-400/55 before:via-cyan-400/45 before:to-blue-400/15"
              >
                {daySlices.map((slice, slotIdx) => {
                  const slot = slice.slot;
                  const mins = getSliceNetMinutes(slice);
                  const slotIv = getSessionIntervalWindow(slot);
                  const subj = getSlotVisualMeta(slot);
                  const school = isSchoolSlot(slot);
                  const accentHex = slot.accentColorOverride || subj.accentHex;
                  const tv = slice.isOvernightTail ? undefined : dayTravelVisuals[slot.id];
                  const originLog = dailyLogs?.[slice.originDateISO];
                  const isSlotDone = (originLog?.completedSlotIds ?? []).includes(slot.id);
                  const chk = countChecklistProgress(slot.checklist);

                  return (
                    <div
                      key={`${activeDay}-${slot.id}-${slice.isOvernightTail ? 'tail' : 'head'}`}
                      className="animate-card-cascade space-y-2"
                      style={{ '--stagger-i': slotIdx } as CSSProperties}
                    >
                      {/* Outbound Physical Transit Card */}
                      {tv && tv.beforeStartMin !== null && tv.beforeMins > 0 && (
                        <div className="transit-hatch relative flex items-center justify-between gap-3 rounded-[22px] border border-dashed border-cyan-400/55 px-4 py-2.5 dark:border-cyan-300/35">
                          <span
                            aria-hidden="true"
                            className="absolute -left-[15px] h-2 w-2 rounded-full border border-cyan-400 bg-cyan-200 dark:bg-cyan-900"
                          />
                          <div className="flex items-center gap-2 text-xs font-medium text-cyan-900 dark:text-cyan-100">
                            <Unlock className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
                            <span>
                              Going Transit to {slot.title} · Phone Unlocked
                            </span>
                          </div>
                          <span className="tabular-nums text-[11px] font-semibold text-cyan-800 dark:text-cyan-200">
                            {formatDuration(tv.beforeMins)}
                          </span>
                        </div>
                      )}

                      {/* Main Class or Self-Study Block */}
                      <button
                        type="button"
                        onClick={() => openExistingSlot(slot)}
                        style={{
                          backgroundImage:
                            !school && slot.accentColorOverride
                              ? `linear-gradient(142deg, ${accentHex}e8, ${accentHex})`
                              : undefined,
                        }}
                        className={`perf-card tactile-press relative flex w-full items-center justify-between gap-4 overflow-hidden rounded-[24px] py-4 pl-6 pr-5 text-left text-[#07142B] dark:text-white ${
                          getSlotGlassClass(slot)
                        } ${
                          slice.isOvernightHead
                            ? 'border-b-2 border-b-dashed'
                            : slice.isOvernightTail
                              ? 'border-t-2 border-t-dashed'
                              : ''
                        } ${isSlotDone ? 'opacity-70' : ''}`}
                      >
                        <span
                          aria-hidden="true"
                          style={
                            slot.accentColorOverride
                              ? { backgroundColor: accentHex }
                              : undefined
                          }
                          className={`absolute bottom-3 left-2.5 top-3 w-1.5 rounded-full ${subj.bar}`}
                        />

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className={`font-bold ${school ? subj.text : ''}`}>{subj.name}</span>
                            <span className="opacity-50">·</span>
                            <span className="opacity-85">
                              {(() => {
                                if (slice.isOvernightTail) {
                                  return `Same slot · From ${slice.originDay} ${formatTime12h(slot.startTime)}`;
                                }
                                const linkedTask = slot.linkedTaskId
                                  ? taskById.get(slot.linkedTaskId)
                                  : undefined;
                                const sOrd = slot.seriesOrder ?? slot.seriesDayIndex;
                                if (school) return 'School Day · Unlocked';
                                const kindStr = formatSessionKindLabel(slot);
                                const seasonLbl = seasonLabelBySlotId.get(slot.id);
                                if (linkedTask && seasonLbl) {
                                  return `${linkedTask.title} · ${seasonLbl} · ${
                                    SESSION_KIND_META[resolveSlotSessionKind(slot)].label
                                  }`;
                                }
                                if (linkedTask && sOrd) {
                                  const totalD = Math.max(
                                    1,
                                    linkedTask.plannedDays ?? 1,
                                    sOrd,
                                  );
                                  return `${linkedTask.title} · S${sOrd}/${totalD} · ${
                                    SESSION_KIND_META[resolveSlotSessionKind(slot)].label
                                  }`;
                                }
                                if (sOrd) {
                                  return `S${sOrd} · ${kindStr}`;
                                }
                                if (slot.revisionStage) {
                                  return `Revise ${slot.revisionStage.toUpperCase()} · ${kindStr}`;
                                }
                                return kindStr;
                              })()}
                            </span>
                            {slice.isOvernightHead && (
                              <>
                                <span className="opacity-50">·</span>
                                <span className="inline-flex items-center gap-1 font-semibold">
                                  <MoonStar className="h-3 w-3" />
                                  <span>Cont. → {slice.continuationDay} 12:00 AM–{formatTime12h(slot.endTime)}</span>
                                </span>
                              </>
                            )}
                            {slot.unitId && (() => {
                              const u = findSyllabusUnit(slot.unitId);
                              return u ? (
                                <>
                                  <span className="opacity-50">·</span>
                                  <span className="font-semibold opacity-90">{u.code}</span>
                                </>
                              ) : null;
                            })()}
                            {slot.specificDateISO && (
                              <>
                                <span className="opacity-50">·</span>
                                <span className="font-semibold text-blue-700 dark:text-cyan-300">
                                  One-off
                                </span>
                              </>
                            )}
                            {slot.autoBlock && (
                              <>
                                <span className="opacity-50">·</span>
                                <span className="inline-flex items-center gap-1 opacity-85">
                                  <Lock className="h-3 w-3" />
                                  <span>Locked</span>
                                </span>
                              </>
                            )}
                          </div>
                          <p
                            className={`mt-1 truncate text-sm font-semibold text-[#07142B] dark:text-white ${
                              isSlotDone ? 'line-through opacity-80' : ''
                            }`}
                          >
                            {slice.isOvernightTail ? `↳ ${slot.title}` : slot.title}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[#0B234A]/80 dark:text-sky-100/85">
                            {slot.notes || slot.subtitle}
                          </p>
                          {chk.total > 0 && (
                            <div className="mt-2 flex items-center gap-2">
                              <div className="h-1 flex-1 overflow-hidden rounded-full bg-blue-500/15 dark:bg-sky-300/15">
                                <div
                                  className={`h-full rounded-full ${subj.bar}`}
                                  style={{ width: `${Math.round((chk.done / chk.total) * 100)}%` }}
                                />
                              </div>
                              <span className="tabular-nums text-[10.5px] font-semibold opacity-85">
                                {chk.done}/{chk.total} checks
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="shrink-0 text-right tabular-nums">
                          <p className="text-xs font-semibold text-[#07142B] dark:text-white">
                            {slice.isOvernightTail
                              ? `12:00 AM – ${formatTime12h(slot.endTime)}`
                              : slice.isOvernightHead
                                ? `${formatTime12h(slot.startTime)} – 12:00 AM`
                                : `${formatTime12h(slot.startTime)} – ${formatTime12h(slot.endTime)}`}
                          </p>
                          <p className="text-[11px] text-[#0B234A]/75 dark:text-sky-100/80">
                            {formatDuration(mins)}
                            {(slice.isOvernightHead || slice.isOvernightTail)
                              ? ` of ${formatDuration(getEffectiveDurationMinutes(slot))}`
                              : ''}
                            {!slice.isOvernightTail && slotIv
                              ? ` · ${formatDuration(slotIv.durationMins)} break`
                              : ''}
                          </p>
                        </div>
                      </button>

                      {/* Return Physical Transit Card */}
                      {tv && tv.afterEndMin !== null && tv.afterMins > 0 && (
                        <div className="transit-hatch relative flex items-center justify-between gap-3 rounded-[22px] border border-dashed border-sky-400/55 px-4 py-2.5 dark:border-sky-300/35">
                          <span
                            aria-hidden="true"
                            className="absolute -left-[15px] h-2 w-2 rounded-full border border-sky-400 bg-sky-200 dark:bg-sky-900"
                          />
                          <div className="flex items-center gap-2 text-xs font-medium text-sky-900 dark:text-sky-100">
                            <Unlock className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-300" />
                            <span>
                              Return Transit from {slot.title} · Phone Unlocked
                            </span>
                          </div>
                          <span className="tabular-nums text-[11px] font-semibold text-sky-800 dark:text-cyan-200">
                            {formatDuration(tv.afterMins)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create / View / Edit Slot Sheet */}
      <CrystalSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        zIndexClass={horizontalOpen ? 'z-[95]' : 'z-50'}
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex flex-wrap items-center gap-2">
            {editingSlotId && (
              <button
                type="button"
                onClick={handleDeleteCurrentSlot}
                aria-label="Remove session"
                className="ios-glass-control tactile-press inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold text-orange-600 dark:text-orange-300 whitespace-nowrap"
              >
                <Trash2 className="h-4 w-4" />
                <span>Remove</span>
              </button>
            )}
            {editingSlotId && !(category === 'class' && selectedPreset.isSchool) && onUnscheduleSlot && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onUnscheduleSlot(editingSlotId);
                  setSheetOpen(false);
                }}
                title="Move back to Queued without losing its name or checkboxes"
                className="ios-glass-control tactile-press inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-sky-700 dark:text-cyan-300 whitespace-nowrap"
              >
                <Inbox className="h-3.5 w-3.5" />
                <span>Unschedule</span>
              </button>
            )}
            <button
              type="button"
              disabled={invalidTimeRange || invalidIntervalRange}
              onClick={handleSaveSlot}
              className="min-h-[46px] flex-1 rounded-full bg-blue-600 px-4 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition-transform duration-100 active:scale-[0.98] disabled:opacity-45 dark:bg-blue-500 whitespace-nowrap"
            >
              {editingSlotId
                ? 'Save Changes'
                : repeatScope === 'one-off'
                  ? `Add to ${formatShortDateISO(specificDateInput)}`
                  : repeatWeekPattern === 'biweekly'
                    ? `Add Biweekly (${formDay})`
                    : repeatWeekPattern === 'week-a'
                      ? `Add Week A (${formDay})`
                      : repeatWeekPattern === 'week-b'
                        ? `Add Week B (${formDay})`
                        : `Add Weekly (${formDay})`}
            </button>
          </div>
        }
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-[#0B234A]/70 dark:text-sky-200/75">
              {formDay} ·{' '}
              {invalidTimeRange
                ? 'Pick valid range'
                : activeIntervalWindow
                  ? `${formatDuration(previewNetDuration)} work · ${formatDuration(activeIntervalWindow.durationMins)} break`
                  : formatDuration(previewDuration)}
            </p>
            <h2 className="text-lg font-semibold text-[#07142B] dark:text-white">
              {editingSlotId ? 'Edit Session' : 'Add Session'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setSheetOpen(false)}
            aria-label="Close slot sheet"
            className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full text-[#07142B] transition-transform duration-100 active:scale-90 dark:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {editingSlotId && onToggleSlotComplete && (() => {
          const targetDateISO =
            editingSlotSpecificDate ??
            weekDays.find((d) => d.day === formDay)?.dateISO ??
            getTodayISO();
          const isSlotDone = (dailyLogs?.[targetDateISO]?.completedSlotIds ?? []).includes(
            editingSlotId,
          );
          return (
            <button
              type="button"
              onClick={() => {
                haptics.success();
                onToggleSlotComplete(targetDateISO, editingSlotId);
              }}
              className={`mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full px-4 text-xs font-bold transition-transform duration-100 active:scale-[0.98] ${
                isSlotDone
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'ios-glass-control border border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              <Check className="h-4 w-4 stroke-[2.5]" />
              <span>
                {isSlotDone
                  ? `Completed (${formatShortDateISO(targetDateISO)})`
                  : `Mark Complete (${formatUsdFull(previewCashUsd, true)} · ${formatShortDateISO(targetDateISO)})`}
              </span>
            </button>
          );
        })()}

        {editingLinkedTaskId && onOpenPlannerForTask && (
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setSheetOpen(false);
              onOpenPlannerForTask(editingLinkedTaskId);
            }}
            className="ios-glass-control mt-3 flex min-h-[40px] w-full items-center justify-between rounded-full px-4 text-xs font-semibold text-blue-700 transition-transform duration-100 active:scale-[0.98] dark:text-cyan-200"
          >
            <span className="inline-flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5" />
              <span>
                {(() => {
                  const linkedTask = taskById.get(editingLinkedTaskId);
                  const matchingSlot = editingSlotId
                    ? slots.find((s) => s.id === editingSlotId)
                    : undefined;
                  const seasonLbl = matchingSlot ? seasonLabelBySlotId.get(matchingSlot.id) : undefined;
                  if (linkedTask && seasonLbl) {
                    return `${seasonLbl} · Open Series`;
                  }
                  if (linkedTask && matchingSlot?.seriesDayIndex) {
                    const totalD = Math.max(
                      1,
                      linkedTask.plannedDays ?? 1,
                      matchingSlot.seriesDayIndex,
                    );
                    return `Series Day ${matchingSlot.seriesDayIndex}/${totalD} · Open Series`;
                  }
                  return 'Linked Series · Open Details';
                })()}
              </span>
            </span>
            <span>Open</span>
          </button>
        )}

        {editingSlotId &&
          !editingLinkedTaskId &&
          !editingLinkedMissedId &&
          category === 'self-study' &&
          onConvertSlotToSeries && (
            <button
              type="button"
              onClick={() => {
                const target = slots.find((s) => s.id === editingSlotId);
                if (!target) return;
                haptics.tap();
                setSheetOpen(false);
                onConvertSlotToSeries(target);
              }}
              className="ios-glass-control mt-2.5 flex min-h-[38px] w-full items-center justify-between rounded-full px-4 text-xs font-semibold text-blue-700 transition-transform duration-100 active:scale-[0.98] dark:text-cyan-200"
            >
              <span className="inline-flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5" />
                <span>Turn into Multi-Day Study Series</span>
              </span>
              <span>Convert →</span>
            </button>
          )}

        {editingLinkedMissedId && onOpenMissedPage && (
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setSheetOpen(false);
              onOpenMissedPage();
            }}
            className="ios-glass-control mt-3 flex min-h-[40px] w-full items-center justify-between rounded-full px-4 text-xs font-semibold text-blue-700 transition-transform duration-100 active:scale-[0.98] dark:text-cyan-200"
          >
            <span className="inline-flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5" />
              <span>Linked to Missed Lesson Catch-Up · Open</span>
            </span>
            <span>View</span>
          </button>
        )}

        {editingIsCatchUp && editingSlotId && (
          <button
            type="button"
            onClick={handleDeleteCurrentSlot}
            className="mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-emerald-500/20 px-4 text-xs font-semibold text-emerald-800 transition-transform duration-100 active:scale-[0.98] dark:text-emerald-200"
          >
            <span>Mark Catch-Up Lesson Finished (Remove from Timetable)</span>
          </button>
        )}

        {/* Repeat Scope: Weekly Recurring vs One-Off Exact Date */}
        <div className="mt-4 space-y-2.5">
          <div className="ios-glass-control relative grid grid-cols-2 gap-1 rounded-full p-1">
            {(
              [
                { id: 'recurring', label: 'Weekly Recurring' },
                { id: 'one-off', label: 'One-Off Date' },
              ] as const
            ).map((opt) => {
              const active = repeatScope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setRepeatScope(opt.id);
                    if (opt.id === 'one-off') {
                      const matched = weekDays.find((d) => d.day === formDay)?.dateISO;
                      if (matched) setSpecificDateInput(matched);
                    }
                  }}
                  className={`min-h-[34px] rounded-full text-xs font-semibold transition-colors duration-150 ${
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

          {repeatScope === 'one-off' ? (
            <div className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-4 py-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07142B] dark:text-white">
                <Calendar className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                <span>Exact Date</span>
              </span>
              <input
                type="date"
                value={specificDateInput}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  setSpecificDateInput(val);
                  setFormDay(getDayOfWeek(parseISODateLocal(val)));
                }}
                className="bg-transparent text-xs font-semibold text-blue-700 focus:outline-none dark:text-cyan-200"
              />
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="ios-glass-control relative grid grid-cols-7 gap-1 rounded-full p-1">
                {DAYS_ORDER.map((day) => {
                  const active = formDay === day;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        setFormDay(day);
                        const matched = weekDays.find((d) => d.day === day)?.dateISO;
                        if (matched) setSpecificDateInput(matched);
                      }}
                      className={`min-h-[36px] rounded-full text-xs font-semibold transition-colors duration-150 ${
                        active
                          ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                          : 'text-[#07142B] dark:text-sky-100'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              <div className="ios-glass-control grid grid-cols-4 gap-1 rounded-full p-1">
                {(
                  [
                    { id: 'every', label: 'Every Week' },
                    { id: 'biweekly', label: 'Biweekly' },
                    { id: 'week-a', label: 'Week A' },
                    { id: 'week-b', label: 'Week B' },
                  ] as const
                ).map((pat) => {
                  const active = repeatWeekPattern === pat.id;
                  return (
                    <button
                      key={pat.id}
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        setRepeatWeekPattern(pat.id);
                      }}
                      className={`min-h-[32px] rounded-full px-1 text-[11px] font-semibold transition-colors duration-150 whitespace-nowrap ${
                        active
                          ? 'bg-cyan-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                          : 'text-[#0B234A]/75 dark:text-sky-200/80'
                      }`}
                    >
                      {pat.label}
                    </button>
                  );
                })}
              </div>

              {repeatWeekPattern === 'biweekly' && (
                <div className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3.5 py-1.5">
                  <span className="text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                    Biweekly Parity
                  </span>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'this-week', label: 'This Week' },
                        { id: 'next-week', label: 'Next Week' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setBiweeklyParity(opt.id);
                        }}
                        className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold transition ${
                          biweeklyParity === opt.id
                            ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                            : 'bg-white/60 text-[#0B234A]/75 dark:bg-white/10 dark:text-sky-100/80'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="ios-glass-control relative mt-4 grid grid-cols-2 gap-1 rounded-full p-1">
          {(
            [
              { id: 'class', label: 'Class' },
              { id: 'self-study', label: 'Self-Study' },
            ] as { id: SlotCategory; label: string }[]
          ).map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  haptics.tick();
                  setCategory(cat.id);
                  if (!editingSlotId) {
                    setRepeatScope(
                      cat.id === 'self-study'
                        ? 'one-off'
                        : activeWeekOffset === 0
                          ? 'recurring'
                          : 'one-off',
                    );
                  }
                }}
                className={`min-h-[38px] rounded-full text-xs font-semibold transition-colors duration-150 ${
                  active
                    ? 'bg-white/85 text-[#07142B] shadow-sm dark:bg-blue-500 dark:text-white'
                    : 'text-[#0B234A]/75 dark:text-sky-200/80'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {category === 'class' ? (
          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Class
              </label>

              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  setClassDropdownOpen((open) => !open);
                }}
                aria-expanded={classDropdownOpen}
                className="ios-glass-control mt-1.5 flex min-h-[54px] w-full items-center justify-between gap-3 rounded-[24px] px-4 py-2.5 text-left"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#07142B] dark:text-white">
                    {selectedPreset.title}
                  </p>
                  <p className="truncate text-xs text-[#0B234A]/70 dark:text-sky-200/75">
                    <span
                      className={
                        selectedPreset.isSchool
                          ? SCHOOL_VISUAL_META.text
                          : SUBJECT_META[selectedPreset.subject].text
                      }
                    >
                      {selectedPreset.isSchool
                        ? SCHOOL_VISUAL_META.short
                        : SUBJECT_META[selectedPreset.subject].short}
                    </span>
                    {' · '}
                    {selectedPreset.teacher}
                  </p>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#0B234A]/70 transition-transform duration-150 dark:text-sky-200 ${
                    classDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {classDropdownOpen && (
                <div className="ios-glass-control mt-2 max-h-60 divide-y divide-white/30 overflow-y-auto rounded-[24px] dark:divide-sky-300/15">
                  {CLASS_PRESETS.map((preset) => {
                    const meta = preset.isSchool
                      ? SCHOOL_VISUAL_META
                      : SUBJECT_META[preset.subject];
                    const active = resolvedPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          applyPresetDefaults(preset.id);
                          setClassDropdownOpen(false);
                        }}
                        className={`flex min-h-[46px] w-full items-center justify-between px-4 py-2.5 text-left transition-colors ${
                          active
                            ? 'bg-blue-500/20 font-semibold'
                            : 'hover:bg-white/30 dark:hover:bg-blue-400/10'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-semibold text-[#07142B] dark:text-white">
                            {preset.title}
                          </p>
                          <p className="text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                            {preset.teacher}
                          </p>
                        </div>
                        <span className={`text-xs font-semibold ${meta.text}`}>
                          {meta.short}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {!selectedPreset.isSchool && (
              <>
                <div>
                  <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={classTitle}
                    onChange={(e) => setClassTitle(e.target.value)}
                    placeholder={selectedPreset.title}
                    className="ios-glass-control mt-1 min-h-[42px] w-full rounded-full px-4 text-sm font-medium placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    Class Format
                  </label>
                  <div className="ios-glass-control mt-1 grid grid-cols-3 gap-1 rounded-full p-1">
                    {CLASS_SESSION_KINDS.map((kindId) => {
                      const meta = SESSION_KIND_META[kindId];
                      const active = classSessionKind === kindId;
                      return (
                        <button
                          key={kindId}
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            setClassSessionKind(kindId);
                          }}
                          className={`min-h-[34px] rounded-full px-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? meta.pillActive
                              : 'text-[#0B234A]/75 dark:text-sky-200/80'
                          }`}
                        >
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>
                  {classSessionKind === 'recording' && (
                    <div className="mt-2 flex items-center justify-between gap-2 px-1">
                      <span className="text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                        Playback Speed
                      </span>
                      <div className="flex gap-1">
                        {([1, 1.25, 1.5, 2] as const).map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => {
                              haptics.tick();
                              setPlaybackSpeed(spd);
                            }}
                            className={`tabular-nums min-h-[28px] rounded-full px-2.5 text-[11px] font-semibold ${
                              playbackSpeed === spd
                                ? 'bg-sky-600 text-white dark:bg-cyan-500'
                                : 'ios-glass-control'
                            }`}
                          >
                            {spd}×
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {tasks.filter((t) => t.status === 'active' || t.id === seriesLinkId).length > 0 && (
                  <div>
                    <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                      Series Link
                    </label>
                    <select
                      value={seriesLinkId}
                      onChange={(e) => {
                        haptics.tick();
                        setSeriesLinkId(e.target.value);
                      }}
                      className="ios-glass-control mt-1 min-h-[40px] w-full rounded-full px-4 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                    >
                      <option value="" className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white">
                        Standalone Session
                      </option>
                      {tasks
                        .filter((t) => t.status === 'active' || t.id === seriesLinkId)
                        .map((t) => (
                          <option
                            key={t.id}
                            value={t.id}
                            className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                          >
                            Series · {t.title} ({SUBJECT_META[t.subject].short})
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </>
            )}

            {/* Online vs Physical Mode + Editable Travel Buffers (Hidden for School) */}
            {!selectedPreset.isSchool && (
              <div className="ios-glass-control rounded-[24px] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#07142B] dark:text-white">
                    Attendance Mode
                  </span>
                  <div className="relative flex items-center gap-1 rounded-full bg-blue-500/12 p-1">
                    {(['online', 'physical'] as ClassMode[]).map((m) => {
                      const active = classMode === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            setClassMode(m);
                            if (m === 'online') {
                              setTravelBeforeMins(0);
                              setTravelAfterMins(0);
                            } else {
                              if (travelBeforeMins === 0) setTravelBeforeMins(120);
                              if (travelAfterMins === 0) setTravelAfterMins(120);
                            }
                          }}
                          className={`min-h-[30px] rounded-full px-3 text-[11px] font-semibold transition-colors duration-150 ${
                            active
                              ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                              : 'text-[#0B234A]/75 dark:text-sky-200/80'
                          }`}
                        >
                          {m === 'online' ? 'Online · Home' : 'Physical · Commute'}
                        </button>
                      );
                    })}
                  </div>
                </div>

              {classMode === 'physical' && (
                <div className="mt-3 grid grid-cols-2 gap-2.5 overflow-hidden border-t border-white/30 pt-3 dark:border-sky-300/15">
                  <div>
                    <label className="flex items-center gap-1 text-[10px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                      <span>Going Commute</span>
                      <InfoTip
                        title="Going Commute"
                        text="Travel buffer before class starts. Your phone stays unlocked during commute time."
                      />
                    </label>
                    <select
                      value={travelBeforeMins}
                      onChange={(e) => setTravelBeforeMins(Number(e.target.value))}
                      className="ios-glass-control mt-1 min-h-[36px] w-full rounded-full px-3 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                    >
                      {COMMUTE_OPTIONS.map((m) => (
                        <option
                          key={m}
                          value={m}
                          className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                        >
                          {m === 0 ? 'None' : `${formatDuration(m)} before`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="flex items-center gap-1 text-[10px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                      <span>Return Commute</span>
                      <InfoTip
                        title="Return Commute"
                        text="Travel buffer after class ends. Your phone stays unlocked during commute time."
                      />
                    </label>
                    <select
                      value={travelAfterMins}
                      onChange={(e) => setTravelAfterMins(Number(e.target.value))}
                      className="ios-glass-control mt-1 min-h-[36px] w-full rounded-full px-3 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                    >
                      {COMMUTE_OPTIONS.map((m) => (
                        <option
                          key={m}
                          value={m}
                          className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                        >
                          {m === 0 ? 'None' : `${formatDuration(m)} after`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
              </div>
            )}

            {/* Optional Checklist & Unit Prep for Classes */}
            {!selectedPreset.isSchool && (
              <div className="ios-glass-control rounded-[24px] p-3.5">
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setClassChecklistOpen((v) => !v);
                  }}
                  className="flex min-h-[32px] w-full items-center justify-between gap-2 text-left text-xs font-semibold text-[#07142B] dark:text-white"
                >
                  <span>
                    Class Prep / Checkboxes
                    {(() => {
                      const clsChk = countChecklistProgress(slotChecklist);
                      return clsChk.total > 0 ? ` · ${clsChk.done}/${clsChk.total}` : '';
                    })()}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                      classChecklistOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {classChecklistOpen && (
                  <div className="mt-3 space-y-2.5 border-t border-white/30 pt-3 dark:border-sky-300/15">
                    {SYLLABUS_UNITS[selectedPreset.subject].length > 0 && (
                      <div>
                        <label className="block text-[10.5px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                          Unit
                        </label>
                        <select
                          value={selfUnitId}
                          onChange={(e) => setSelfUnitId(e.target.value)}
                          className="ios-glass-control mt-1 min-h-[38px] w-full rounded-full px-3 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                        >
                          <option value="" className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white">
                            No specific unit
                          </option>
                          {SYLLABUS_UNITS[selectedPreset.subject].map((u) => (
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

                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                          <span>Prep Checkboxes (+{formatUsdFull(ACADEMIC_PAYOUTS_USD.subtaskItem)} each)</span>
                        </span>
                        {slotChecklist.some(
                          (c) => c.done || c.subtasks?.some((s) => s.done),
                        ) && (
                          <button
                            type="button"
                            onClick={handleResetSlotChecks}
                            className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-blue-700 dark:text-cyan-300"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Reset Checks</span>
                          </button>
                        )}
                      </div>
                      <div className="mt-1.5 flex gap-1.5">
                        <input
                          type="text"
                          value={slotChecklistDraft}
                          onChange={(e) => setSlotChecklistDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddChecklistItem();
                            }
                          }}
                          placeholder="e.g., Bring 2023 tute, revise notes..."
                          className="ios-glass-control min-h-[38px] flex-1 rounded-full px-3 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                        />
                        <button
                          type="button"
                          onClick={handleAddChecklistItem}
                          disabled={!slotChecklistDraft.trim()}
                          className="ios-glass-control min-h-[38px] rounded-full px-3 text-xs font-semibold disabled:opacity-40"
                        >
                          Add
                        </button>
                      </div>
                      {renderEditorChecklistItems()}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Session Name
              </label>
              <input
                type="text"
                value={selfTitle}
                onChange={(e) => setSelfTitle(e.target.value)}
                placeholder="e.g., Wave Mechanics Questions, Unit 4 Flashcards..."
                className="ios-glass-control mt-1 min-h-[44px] w-full rounded-full px-4 text-sm font-medium placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
              />
            </div>

            <div className="ios-glass-control relative grid grid-cols-4 gap-1 rounded-full p-1">
              {(['biology', 'physics', 'chemistry', 'other'] as SubjectId[]).map((subj) => {
                const meta = SUBJECT_META[subj];
                const active = selfSubject === subj;
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setSelfSubject(subj);
                      setSelfUnitId('');
                    }}
                    className={`min-h-[38px] rounded-full text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                        : meta.text
                    }`}
                  >
                    {subj === 'other' ? meta.name : meta.short}
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Self-Study Type
              </label>
              <div className="ios-glass-control mt-1 grid grid-cols-3 gap-1 rounded-[20px] p-1">
                {SELF_STUDY_SESSION_KINDS.map((kindId) => {
                  const meta = SESSION_KIND_META[kindId];
                  const active = selfSessionKind === kindId;
                  return (
                    <button
                      key={kindId}
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        setSelfSessionKind(kindId);
                      }}
                      className={`min-h-[34px] rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? meta.pillActive
                          : 'text-[#0B234A]/75 dark:text-sky-200/80'
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {tasks.filter((t) => t.status === 'active' || t.id === seriesLinkId).length > 0 && (
              <div>
                <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                  Series Link
                </label>
                <select
                  value={seriesLinkId}
                  onChange={(e) => {
                    haptics.tick();
                    setSeriesLinkId(e.target.value);
                  }}
                  className="ios-glass-control mt-1 min-h-[40px] w-full rounded-full px-4 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                >
                  <option value="" className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white">
                    Standalone Session
                  </option>
                  {tasks
                    .filter((t) => t.status === 'active' || t.id === seriesLinkId)
                    .map((t) => (
                      <option
                        key={t.id}
                        value={t.id}
                        className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                      >
                        Series · {t.title} ({SUBJECT_META[t.subject].short})
                      </option>
                    ))}
                </select>
              </div>
            )}

            {!editingLinkedTaskId && (
              <div>
                <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                  Focus Tag
                </label>
                <div className="ios-glass-control mt-1 grid grid-cols-4 gap-1 rounded-full p-1">
                  {(
                    [
                      { id: 'general', label: 'General' },
                      { id: 'unit-covering', label: 'Unit' },
                      { id: 'homework', label: 'Homework' },
                      { id: 'missed', label: 'Missed' },
                    ] as { id: RegularSlotKind; label: string }[]
                  ).map((opt) => {
                    const active = selfTaskKind === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setSelfTaskKind(opt.id);
                        }}
                        className={`min-h-[34px] rounded-full px-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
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
            )}

            {!editingLinkedTaskId && selfTaskKind === 'homework' && classOptions.length > 0 && (
              <div>
                <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                  From Class
                </label>
                <select
                  value={selfSourceClassSlotId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    setSelfSourceClassSlotId(cid);
                    const picked = classOptions.find((c) => c.id === cid);
                    if (picked) {
                      haptics.tick();
                      setSelfSubject(picked.subject);
                      setSelfUnitId('');
                    }
                  }}
                  className="ios-glass-control mt-1 min-h-[42px] w-full rounded-full px-4 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                >
                  <option value="" className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white">
                    Any / General Homework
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
            )}

            {SYLLABUS_UNITS[selfSubject].length > 0 && (
              <div>
                <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                  Unit
                </label>
                <select
                  value={selfUnitId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelfUnitId(val);
                    if (
                      val &&
                      (!selfTitle.trim() || selfTitle.startsWith('Self-Study · '))
                    ) {
                      const u = findSyllabusUnit(val);
                      if (u) setSelfTitle(`${u.code}: ${u.title}`);
                    }
                  }}
                  className="ios-glass-control mt-1 min-h-[42px] w-full rounded-full px-4 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                >
                  <option value="" className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white">
                    General / No Specific Unit
                  </option>
                  {SYLLABUS_UNITS[selfSubject].map((u) => (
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

            {/* Task Checkboxes Builder */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                  Task Checkboxes (+{formatUsdFull(ACADEMIC_PAYOUTS_USD.subtaskItem)} each)
                </label>
                {slotChecklist.some(
                  (c) => c.done || c.subtasks?.some((s) => s.done),
                ) && (
                  <button
                    type="button"
                    onClick={handleResetSlotChecks}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-cyan-300"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset Checks</span>
                  </button>
                )}
              </div>
              <div className="mt-1 flex gap-2">
                <input
                  type="text"
                  value={slotChecklistDraft}
                  onChange={(e) => setSlotChecklistDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddChecklistItem();
                    }
                  }}
                  placeholder="Add task..."
                  className="ios-glass-control min-h-[42px] flex-1 rounded-full px-4 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                />
                <button
                  type="button"
                  onClick={handleAddChecklistItem}
                  disabled={!slotChecklistDraft.trim()}
                  className="ios-glass-control tactile-press min-h-[42px] rounded-full px-4 text-xs font-semibold disabled:opacity-40"
                >
                  Add
                </button>
              </div>
              {renderEditorChecklistItems()}
            </div>

            {/* Optional Priority & Deadline Accordion */}
            {!editingLinkedTaskId && (
              <div className="ios-glass-control rounded-[22px] p-3">
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setShowSlotMetaExtras((v) => !v);
                  }}
                  className="flex min-h-[28px] w-full items-center justify-between text-xs font-semibold text-[#07142B] dark:text-white"
                >
                  <span>
                    Priority &amp; Deadline
                    {(selfDeadlineISO || selfImportance !== 'medium') &&
                      ` · ${IMPORTANCE_META[selfImportance].short}${
                        selfDeadlineISO ? ` · Due ${formatShortDateISO(selfDeadlineISO)}` : ''
                      }`}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                      showSlotMetaExtras ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showSlotMetaExtras && (
                  <div className="mt-2.5 space-y-2.5 border-t border-white/30 pt-2.5 dark:border-sky-300/15">
                    <div>
                      <label className="block text-[10.5px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                        Priority
                      </label>
                      <div className="ios-glass-control mt-1 grid grid-cols-4 gap-1 rounded-full p-1">
                        {(['low', 'medium', 'high', 'urgent'] as TaskImportance[]).map((imp) => (
                          <button
                            key={imp}
                            type="button"
                            onClick={() => {
                              haptics.tick();
                              setSelfImportance(imp);
                            }}
                            className={`min-h-[30px] rounded-full text-[10.5px] font-semibold transition-colors ${
                              selfImportance === imp
                                ? IMPORTANCE_META[imp].activeClass
                                : IMPORTANCE_META[imp].text
                            }`}
                          >
                            {IMPORTANCE_META[imp].short}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label className="text-[10.5px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                          Deadline
                        </label>
                        {selfDeadlineISO && (
                          <button
                            type="button"
                            onClick={() => setSelfDeadlineISO('')}
                            className="text-[10.5px] font-semibold text-orange-600 dark:text-orange-300"
                          >
                            No Deadline
                          </button>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelfDeadlineISO('')}
                          className={`min-h-[30px] rounded-full px-2.5 text-[10.5px] font-semibold ${
                            !selfDeadlineISO
                              ? 'bg-blue-600 text-white dark:bg-blue-500'
                              : 'ios-glass-control'
                          }`}
                        >
                          None
                        </button>
                        {[
                          { label: 'Today', days: 0 },
                          { label: 'Tomorrow', days: 1 },
                          { label: '+3d', days: 3 },
                        ].map((preset) => {
                          const iso = addDaysISO(getTodayISO(), preset.days);
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => setSelfDeadlineISO(iso)}
                              className={`min-h-[30px] rounded-full px-2.5 text-[10.5px] font-semibold ${
                                selfDeadlineISO === iso
                                  ? 'bg-blue-600 text-white dark:bg-blue-500'
                                  : 'ios-glass-control'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                        <input
                          type="date"
                          value={selfDeadlineISO}
                          min={getTodayISO()}
                          onChange={(e) => setSelfDeadlineISO(e.target.value)}
                          className="ios-glass-control tabular-nums min-h-[30px] flex-1 rounded-full px-2.5 text-[11px] font-semibold focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <textarea
              rows={2}
              value={selfNote}
              onChange={(e) => setSelfNote(e.target.value)}
              placeholder="Notes..."
              className="ios-glass-control w-full rounded-[24px] px-4 py-3 text-sm text-[#07142B] placeholder:text-[#0B234A]/45 focus:outline-none dark:text-white dark:placeholder:text-sky-200/45"
            />
          </div>
        )}

        {(() => {
          const effectivePreviewDay: DayOfWeek =
            repeatScope === 'one-off'
              ? getDayOfWeek(parseISODateLocal(specificDateInput))
              : formDay;
          const isOvernightPreview = toExtendedEndMinutes(startTime, endTime) > 1440;
          const nextPreviewDay = getNextDayOfWeek(effectivePreviewDay);

          return (
            <>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    Start Time
                  </label>
                  <button
                    type="button"
                    onClick={() => setClockTarget('start')}
                    className="ios-glass-control tabular-nums mt-1 flex min-h-[46px] w-full items-center justify-between rounded-full px-4 text-sm font-semibold text-[#07142B] transition-transform duration-100 active:scale-[0.98] dark:text-white"
                  >
                    <span>{formatTime12h(startTime)}</span>
                    <Clock className="h-4 w-4 text-blue-600 dark:text-sky-300" />
                  </button>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    End Time
                  </label>
                  <button
                    type="button"
                    onClick={() => setClockTarget('end')}
                    className="ios-glass-control tabular-nums mt-1 flex min-h-[46px] w-full items-center justify-between rounded-full px-4 text-sm font-semibold text-[#07142B] transition-transform duration-100 active:scale-[0.98] dark:text-white"
                  >
                    <span>
                      {formatTime12h(endTime)}
                      {isOvernightPreview ? ' (+1d)' : ''}
                    </span>
                    <Clock className="h-4 w-4 text-blue-600 dark:text-sky-300" />
                  </button>
                </div>
              </div>

              {/* Quick Time Span Selector */}
              <div className="mt-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    Time Span
                  </label>
                  <span className="tabular-nums text-[11px] font-semibold text-blue-700 dark:text-cyan-300">
                    {invalidTimeRange ? 'Pick duration' : formatDuration(previewDuration)}
                  </span>
                </div>
                <div className="no-scrollbar mt-1.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {TIME_SPAN_PRESETS.map((mins) => {
                    const active = !invalidTimeRange && previewDuration === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          const nextEndMin = (toMinutes(startTime) + mins) % 1440;
                          setEndTime(minutesToHHMM(nextEndMin));
                        }}
                        className={`tactile-press shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold tabular-nums whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                            : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100'
                        }`}
                      >
                        {formatMinutesCompact(mins)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {isOvernightPreview && !invalidTimeRange && (
                <div className="mt-2.5 flex items-center gap-2 rounded-full border border-indigo-400/35 bg-indigo-500/12 px-3.5 py-2 text-[11px] font-semibold text-indigo-800 dark:border-indigo-300/30 dark:bg-indigo-400/15 dark:text-indigo-200">
                  <MoonStar className="h-3.5 w-3.5 shrink-0" />
                  <span className="tabular-nums">
                    Spans 2 days: {effectivePreviewDay} {formatTime12h(startTime)} → {nextPreviewDay}{' '}
                    {formatTime12h(endTime)}
                  </span>
                </div>
              )}
            </>
          );
        })()}

        {/* Optional Interval / Break inside Session */}
        {!invalidTimeRange && (
          <div className="ios-glass-control mt-3 rounded-[24px] px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex items-center gap-2">
                <Coffee className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-cyan-300" />
                <div className="min-w-0">
                  <span className="block text-xs font-medium text-[#07142B] dark:text-white">
                    Interval / Break inside Session
                  </span>
                  <span className="block text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                    Excluded from working hours &amp; unlocks phone
                  </span>
                </div>
              </div>
              <LiquidSwitch
                checked={hasInterval}
                onToggle={() => {
                  const next = !hasInterval;
                  if (next) {
                    const currentOk = getSessionIntervalWindow({
                      startTime,
                      endTime,
                      intervalStartTime,
                      intervalEndTime,
                    });
                    if (!currentOk) {
                      const defIv = computeDefaultIntervalWindow(startTime, endTime);
                      setIntervalStartTime(defIv.intervalStartTime);
                      setIntervalEndTime(defIv.intervalEndTime);
                    }
                  }
                  setHasInterval(next);
                }}
                ariaLabel="Toggle Session Interval"
              />
            </div>

            {hasInterval && (
              <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/25 pt-3 dark:border-sky-300/15">
                <div>
                  <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    Interval Start
                  </label>
                  <button
                    type="button"
                    onClick={() => setClockTarget('intervalStart')}
                    className="ios-glass-tile tabular-nums mt-1 flex min-h-[42px] w-full items-center justify-between rounded-full px-3.5 text-xs font-semibold text-[#07142B] transition-transform duration-100 active:scale-[0.98] dark:text-white"
                  >
                    <span>{formatTime12h(intervalStartTime)}</span>
                    <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-300" />
                  </button>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    Interval End
                  </label>
                  <button
                    type="button"
                    onClick={() => setClockTarget('intervalEnd')}
                    className="ios-glass-tile tabular-nums mt-1 flex min-h-[42px] w-full items-center justify-between rounded-full px-3.5 text-xs font-semibold text-[#07142B] transition-transform duration-100 active:scale-[0.98] dark:text-white"
                  >
                    <span>{formatTime12h(intervalEndTime)}</span>
                    <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-300" />
                  </button>
                </div>
                {invalidIntervalRange && (
                  <p className="col-span-2 text-[11px] font-medium text-orange-600 dark:text-orange-300">
                    Interval must fit cleanly inside {formatTime12h(startTime)} – {formatTime12h(endTime)}.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {invalidTimeRange ? (
          <p className="mt-2 px-2 text-xs font-medium text-orange-600 dark:text-orange-300">
            End time cannot be identical to start time.
          </p>
        ) : (
          <div className="ios-glass-control mt-3 flex items-center justify-between gap-2 rounded-full px-4 py-2 text-xs">
            <span className="font-medium text-[#0B234A]/80 dark:text-sky-200/85">
              {previewActivityKind === 'school'
                ? 'School · Flat Rate'
                : previewActivityKind === 'class'
                  ? classMode === 'physical'
                    ? `Physical Class (${formatUsdCompact(ACADEMIC_PAYOUTS_USD.physicalCommuteGrit, true)} commute)`
                    : 'Online Class'
                  : previewActivityKind === 'recording'
                    ? 'Missed Recording Catch-Up'
                    : 'Active Self-Study'}{' '}
              · {formatDuration(previewNetDuration)}
              {activeIntervalWindow ? ` (${formatDuration(activeIntervalWindow.durationMins)} break)` : ''}
            </span>
            <span className="tabular-nums inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
              <span>{formatUsdFull(previewCashUsd, true)}</span>
            </span>
          </div>
        )}

        {category === 'class' && selectedPreset.isSchool ? (
          <div className="ios-glass-school mt-4 flex items-center justify-between rounded-full border px-4 py-3 text-xs font-semibold">
            <span className="inline-flex items-center gap-2">
              <Unlock className="h-3.5 w-3.5" />
              <span>Phone stays unlocked during School</span>
            </span>
            <span className="text-[11px] opacity-80">No Auto-Lock</span>
          </div>
        ) : (
          <div className="ios-glass-control mt-4 flex items-center justify-between rounded-full px-4 py-3">
            <div className="flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-medium text-[#07142B] dark:text-white">
                Auto-Lock Phone (Class/Study only)
              </span>
            </div>
            <LiquidSwitch
              checked={autoBlock}
              onToggle={() => setAutoBlock((v) => !v)}
              ariaLabel="Toggle Auto-Lock Phone"
              activeColorClass="bg-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.45)]"
            />
          </div>
        )}

        {/* 4-Pass Recall Cadence Option on Classes (Skipped for School) */}
        {category === 'class' && !selectedPreset.isSchool && !editingSlotId && (
          <div className="ios-glass-control mt-3 flex items-center justify-between rounded-full px-4 py-3">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
              <span className="text-xs font-medium text-[#07142B] dark:text-white">
                4-Pass Recall Cadence (+0 · +1 · +4 · +6d, 40m)
              </span>
            </div>
            <LiquidSwitch
              checked={planReviseLoop}
              onToggle={() => setPlanReviseLoop((v) => !v)}
              ariaLabel="Toggle 4-Pass Recall Cadence"
            />
          </div>
        )}

        {category === 'class' && !selectedPreset.isSchool && editingSlotId && (
          <button
            type="button"
            onClick={() => {
              const target = slots.find((s) => s.id === editingSlotId);
              if (!target) return;
              haptics.tap();
              setSheetOpen(false);
              onOpenReviseLoop({
                ...target,
                day: formDay,
                startTime,
                endTime,
                mode: classMode,
                travelBeforeMins: classMode === 'physical' ? travelBeforeMins : 0,
                travelAfterMins: classMode === 'physical' ? travelAfterMins : 0,
              });
            }}
            className="ios-glass-control mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full text-xs font-semibold text-blue-700 transition-transform duration-100 active:scale-[0.98] dark:text-cyan-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Plan / Refresh 4-Pass Recall Cadence</span>
          </button>
        )}

        <div className="mt-3 flex items-center gap-2 px-1 text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
          <Bell className="h-3.5 w-3.5 text-blue-600 dark:text-sky-300" />
          <span>10-minute reminder alert before start</span>
        </div>

        {editingSlotId &&
          !selectedPreset.isSchool &&
          onRequestCutSlot &&
          getDurationMinutes(startTime, endTime) >= 30 && (
            <button
              type="button"
              onClick={() => {
                const target = slots.find((s) => s.id === editingSlotId);
                if (!target) return;
                const dateForSlot =
                  target.specificDateISO ??
                  weekDays.find((d) => d.day === target.day)?.dateISO ??
                  getTodayISO();
                haptics.tap();
                setSheetOpen(false);
                onRequestCutSlot(target, dateForSlot);
              }}
              className="ios-glass-control mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full text-xs font-semibold text-amber-700 transition-transform duration-100 active:scale-[0.98] dark:text-amber-300"
            >
              <Scissors className="h-3.5 w-3.5" />
              <span>Cut Session into Parts</span>
            </button>
          )}

        {editingSlotId && !editingSlotSpecificDate && onSkipSlotForDate && (
          <button
            type="button"
            onClick={() => {
              const dateForSlot =
                weekDays.find((d) => d.day === formDay)?.dateISO ?? getTodayISO();
              haptics.tap();
              onSkipSlotForDate(editingSlotId, dateForSlot);
              setSheetOpen(false);
            }}
            className="ios-glass-control mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full text-xs font-semibold text-orange-700 transition-transform duration-100 active:scale-[0.98] dark:text-orange-300"
          >
            <X className="h-3.5 w-3.5" />
            <span>
              Skip / Cancel on{' '}
              {formatShortDateISO(
                weekDays.find((d) => d.day === formDay)?.dateISO ?? getTodayISO(),
              )}{' '}
              Only
            </span>
          </button>
        )}
      </CrystalSheet>

      {/* Recurring Slot Drag Choice Sheet (Move This Week Only vs Move Every Week) */}
      <CrystalSheet
        open={pendingRecurringDrop !== null}
        onClose={() => setPendingRecurringDrop(null)}
        maxWidthClass="max-w-md"
      >
        {pendingRecurringDrop && (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-blue-700 dark:text-cyan-300">
                  Moved Recurring Slot
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-[#07142B] dark:text-white">
                  {pendingRecurringDrop.slot.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingRecurringDrop(null)}
                aria-label="Cancel move"
                className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-xs text-[#0B234A]/80 dark:text-sky-100/85">
              Target:{' '}
              <span className="font-semibold text-[#07142B] dark:text-white">
                {pendingRecurringDrop.targetDay}{' '}
                {formatShortDateISO(pendingRecurringDrop.targetDateISO)} ·{' '}
                {formatTime12h(pendingRecurringDrop.newStartTime)} –{' '}
                {formatTime12h(pendingRecurringDrop.newEndTime)}
              </span>
            </p>

            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  haptics.success();
                  onMoveRecurringSlotOneWeekOnly?.(
                    pendingRecurringDrop.slot,
                    pendingRecurringDrop.originDateISO,
                    pendingRecurringDrop.targetDay,
                    pendingRecurringDrop.targetDateISO,
                    pendingRecurringDrop.newStartTime,
                    pendingRecurringDrop.newEndTime,
                  );
                  setPendingRecurringDrop(null);
                }}
                className="min-h-[46px] w-full rounded-full bg-blue-600 px-4 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 transition-transform duration-100 active:scale-[0.98] dark:bg-blue-500"
              >
                Move This Week Only ({formatShortDateISO(pendingRecurringDrop.targetDateISO)})
              </button>

              <button
                type="button"
                onClick={() => {
                  haptics.success();
                  onUpdateSlot({
                    ...pendingRecurringDrop.slot,
                    day: pendingRecurringDrop.targetDay,
                    startTime: pendingRecurringDrop.newStartTime,
                    endTime: pendingRecurringDrop.newEndTime,
                    allowOvernight:
                      toExtendedEndMinutes(
                        pendingRecurringDrop.newStartTime,
                        pendingRecurringDrop.newEndTime,
                      ) > 1440
                        ? true
                        : pendingRecurringDrop.slot.allowOvernight,
                  });
                  setPendingRecurringDrop(null);
                }}
                className="ios-glass-control min-h-[46px] w-full rounded-full px-4 text-xs font-semibold text-[#07142B] transition-transform duration-100 active:scale-[0.98] dark:text-white"
              >
                Move Every Week ({pendingRecurringDrop.targetDay})
              </button>
            </div>
          </>
        )}
      </CrystalSheet>

      {/* Drag-and-Drop Conflict Confirmation Sheet (#25) */}
      <CrystalSheet
        open={pendingConflictDrop !== null}
        onClose={() => setPendingConflictDrop(null)}
        maxWidthClass="max-w-md"
      >
        {pendingConflictDrop && (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-rose-600 dark:text-rose-300">
                  Time Overlap Warning
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-[#07142B] dark:text-white">
                  {pendingConflictDrop.slot.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingConflictDrop(null)}
                className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-[#0B234A]/80 dark:text-sky-100/85">
              Dropping onto{' '}
              <span className="font-semibold">
                {pendingConflictDrop.targetDay} {formatTime12h(pendingConflictDrop.newStartTime)}–
                {formatTime12h(pendingConflictDrop.newEndTime)}
              </span>{' '}
              overlaps{' '}
              <span className="font-bold text-rose-700 dark:text-rose-300">
                {pendingConflictDrop.conflictTitles.join(', ')}
              </span>
              . Keep it there anyway?
            </p>
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => setPendingConflictDrop(null)}
                className="ios-glass-control min-h-[44px] flex-1 rounded-full px-4 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  haptics.success();
                  onUpdateSlot({
                    ...pendingConflictDrop.slot,
                    day: pendingConflictDrop.targetDay,
                    specificDateISO: pendingConflictDrop.targetDateISO,
                    startTime: pendingConflictDrop.newStartTime,
                    endTime: pendingConflictDrop.newEndTime,
                    allowOvernight:
                      toExtendedEndMinutes(
                        pendingConflictDrop.newStartTime,
                        pendingConflictDrop.newEndTime,
                      ) > 1440
                        ? true
                        : pendingConflictDrop.slot.allowOvernight,
                  });
                  setPendingConflictDrop(null);
                }}
                className="min-h-[44px] flex-1 rounded-full bg-rose-600 px-4 text-xs font-semibold text-white shadow-lg shadow-rose-600/25"
              >
                Place Anyway
              </button>
            </div>
          </>
        )}
      </CrystalSheet>

      {clockTarget !== null && (
        <GlassTimePicker
          open
          label={
            clockTarget === 'start'
              ? 'Start Time'
              : clockTarget === 'end'
                ? 'End Time'
                : clockTarget === 'intervalStart'
                  ? 'Interval Start'
                  : 'Interval End'
          }
          value={
            clockTarget === 'start'
              ? startTime
              : clockTarget === 'end'
                ? endTime
                : clockTarget === 'intervalStart'
                  ? intervalStartTime
                  : intervalEndTime
          }
          onChange={(newVal) => {
            if (clockTarget === 'start') setStartTime(newVal);
            if (clockTarget === 'end') setEndTime(newVal);
            if (clockTarget === 'intervalStart') setIntervalStartTime(newVal);
            if (clockTarget === 'intervalEnd') setIntervalEndTime(newVal);
          }}
          onClose={() => setClockTarget(null)}
        />
      )}

      {/* Timetable Session Search Sheet */}
      <CrystalSheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        zIndexClass="z-[75]"
        maxWidthClass="max-w-lg"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-blue-700 dark:text-cyan-300">
              Timetable
            </p>
            <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-[#07142B] dark:text-white">
              Search Sessions
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label="Close session search"
            className="ios-glass-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#07142B] transition-transform active:scale-90 dark:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="ios-glass-control mt-3.5 flex items-center gap-2 rounded-full px-3.5 py-2">
          <Search className="h-4 w-4 shrink-0 text-blue-600 dark:text-cyan-300" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by session name, subject, day or series..."
            className="min-w-0 flex-1 bg-transparent text-sm text-[#07142B] placeholder:text-[#0B234A]/45 focus:outline-none dark:text-white dark:placeholder:text-sky-200/45"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                setSearchQuery('');
              }}
              aria-label="Clear search"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-[#0B234A] dark:text-sky-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between px-1 text-[11px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
          <span>
            {searchQuery.trim()
              ? `${searchResults.length} match${searchResults.length === 1 ? '' : 'es'}`
              : `${searchResults.length} session${searchResults.length === 1 ? '' : 's'} total`}
          </span>
          <span>Tap to jump &amp; edit</span>
        </div>

        <div className="mt-2.5 space-y-2 pb-1">
          {searchResults.length === 0 ? (
            <div className="ios-glass-control rounded-[24px] px-4 py-8 text-center">
              <p className="text-sm font-semibold text-[#07142B] dark:text-white">
                No matching sessions
              </p>
              <p className="mt-1 text-xs text-[#0B234A]/65 dark:text-sky-200/70">
                Try another keyword like a subject, teacher, or series name.
              </p>
            </div>
          ) : (
            searchResults.slice(0, 60).map((slot) => {
              const meta = getSlotVisualMeta(slot);
              const linked = slot.linkedTaskId ? taskById.get(slot.linkedTaskId) : undefined;
              const durMins = slot.isUnscheduled && slot.plannedDurationMins
                ? slot.plannedDurationMins
                : getDurationMinutes(slot.startTime, slot.endTime);
              return (
                <button
                  key={`search-${slot.id}`}
                  type="button"
                  onClick={() => handleJumpToSearchResult(slot)}
                  className="ios-glass-control tactile-press flex w-full items-center justify-between gap-3 rounded-[22px] px-3.5 py-3 text-left transition-colors"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: meta.accentHex }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#07142B] dark:text-white">
                        {slot.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                        {slot.isUnscheduled
                          ? `Queued · ${formatDuration(durMins)}`
                          : `${slot.specificDateISO ? formatShortDateISO(slot.specificDateISO) : slot.day} · ${formatTime12h(slot.startTime)}–${formatTime12h(slot.endTime)} · ${formatDuration(durMins)}`}
                        {linked ? ` · ${linked.title}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {slot.isUnscheduled ? (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                        Queued
                      </span>
                    ) : slot.specificDateISO ? (
                      <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-cyan-300">
                        One-off
                      </span>
                    ) : null}
                    <ChevronRight className="h-4 w-4 opacity-45" />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </CrystalSheet>

      {/* Stylish 1-Tap Session Quick-Peek Popup (Tap 2 / Button jumps straight to Full View) */}
      {peekSlot && peekTarget && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Session details for ${peekSlot.title}`}
          onClick={(e) => {
            const elapsed = performance.now() - peekOpenedAtRef.current;
            if (elapsed < 350) {
              lastSlotTapRef.current = null;
              closePeekImmediate();
              openExistingSlot(peekSlot);
              return;
            }
            if (e.target === e.currentTarget) {
              haptics.tick();
              closePeekSmooth();
            }
          }}
          className={`${peekClosing ? 'animate-scrim-out' : 'animate-scrim-in'} fixed inset-0 z-[90] flex items-center justify-center bg-[#040E28]/58 p-4 dark:bg-[#020618]/74`}
        >
          {(() => {
            const subj = getSlotVisualMeta(peekSlot);
            const school = isSchoolSlot(peekSlot);
            const linkedTask = peekSlot.linkedTaskId
              ? taskById.get(peekSlot.linkedTaskId)
              : undefined;
            const unitObj = peekSlot.unitId ? findSyllabusUnit(peekSlot.unitId) : undefined;
            const durMins = getEffectiveDurationMinutes(peekSlot);
            const peekIv = getSessionIntervalWindow(peekSlot);
            const isSlotDone = (dailyLogs[peekTarget.dateISO]?.completedSlotIds ?? []).includes(
              peekSlot.id,
            );
            const sOrd = peekSlot.seriesOrder ?? peekSlot.seriesDayIndex;
            const totalSeries = linkedTask
              ? Math.max(1, linkedTask.plannedDays ?? 1, sOrd ?? 1)
              : undefined;
            const checklist = peekSlot.checklist ?? [];
            const peekCheckProgress = countChecklistProgress(checklist);
            const peekIsOvernight =
              toExtendedEndMinutes(peekSlot.startTime, peekSlot.endTime) > 1440;
            const peekAccentHex = peekSlot.accentColorOverride || subj.accentHex;
            const seriesPeers = linkedTask
              ? slots
                  .filter((s) => s.linkedTaskId === linkedTask.id)
                  .sort((a, b) => (a.seriesOrder ?? a.seriesDayIndex ?? 999) - (b.seriesOrder ?? b.seriesDayIndex ?? 999))
              : [];

            const upgradeToFullView = () => {
              lastSlotTapRef.current = null;
              closePeekImmediate();
              openExistingSlot(peekSlot);
            };

            return (
              <div
                onClick={(e) => {
                  const elapsed = performance.now() - peekOpenedAtRef.current;
                  if (elapsed < 350) {
                    e.stopPropagation();
                    upgradeToFullView();
                  }
                }}
                className={`${peekClosing ? 'animate-water-bubble-out' : 'animate-water-bubble-in'} ios-glass-modal relative w-full max-w-sm overflow-hidden rounded-[30px] p-5 text-[#07142B] shadow-2xl dark:text-white`}
              >
                {/* Grab Handle Bar */}
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#07142B]/20 dark:bg-sky-200/25" />

                {/* Top Row: Subject & Date Metadata + Status Pill + Close */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#0B234A]/75 dark:text-sky-200/80">
                      <span
                        className="inline-block h-2.5 w-1 rounded-full"
                        style={{ backgroundColor: subj.accentHex }}
                      />
                      <CustomGlyphIcon
                        glyph={school ? 'school' : getSessionIconGlyph(peekSlot, studio)}
                        fallbackKind={school ? 'school' : resolveSlotSessionKind(peekSlot)}
                        className="h-4 w-4 shrink-0"
                      />
                      <span className={`font-bold ${subj.text}`}>{subj.name}</span>
                      <span aria-hidden="true" className="opacity-45">·</span>
                      <span className="tabular-nums">
                        {peekSlot.day} {formatShortDateISO(peekTarget.dateISO)}
                      </span>
                      <StatusPill
                        compact
                        status={
                          isSlotDone
                            ? 'completed'
                            : peekSlot.isRescueSlot
                              ? 'rescue'
                              : dailyLogs?.[peekTarget.dateISO]?.incompleteSlotIds?.includes(peekSlot.id)
                                ? 'partial'
                                : 'upcoming'
                        }
                      />
                    </div>

                    {/* Full Unwrapped Session Name (tapping title upgrades to Full View) */}
                    <button
                      type="button"
                      onClick={upgradeToFullView}
                      className="mt-1.5 w-full text-left focus-visible:outline-none"
                    >
                      <h3 className="text-balance text-xl font-bold leading-snug tracking-tight text-[#07142B] dark:text-white">
                        {peekSlot.title}
                      </h3>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      closePeekSmooth();
                    }}
                    aria-label="Close session preview"
                    className="ios-glass-control tactile-press inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#07142B] dark:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Start & End Time Highlight Card */}
                <button
                  type="button"
                  onClick={upgradeToFullView}
                  style={{
                    backgroundImage:
                      !school && peekSlot.accentColorOverride
                        ? `linear-gradient(142deg, ${peekAccentHex}e8, ${peekAccentHex})`
                        : undefined,
                  }}
                  className={`tactile-press mt-3.5 flex w-full items-center justify-between gap-3 rounded-[22px] px-4 py-3 text-left text-[#07142B] dark:text-white ${getSlotGlassClass(
                    peekSlot,
                  )}`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="ios-glass-control flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
                      <Clock className="h-4.5 w-4.5 text-blue-600 dark:text-cyan-300" />
                    </div>
                    <div className="min-w-0">
                      <p className="tabular-nums text-sm font-bold text-[#07142B] dark:text-white">
                        {formatTime12h(peekSlot.startTime)} – {formatTime12h(peekSlot.endTime)}
                        {peekIsOvernight ? ' (+1d)' : ''}
                      </p>
                      <p className="tabular-nums mt-0.5 text-[11px] font-medium text-[#0B234A]/80 dark:text-sky-100/85">
                        {peekSlot.startTime} – {peekSlot.endTime} ·{' '}
                        {peekSlot.specificDateISO
                          ? 'One-off session'
                          : peekSlot.weekPattern === 'biweekly'
                            ? 'Biweekly (every 2w)'
                            : peekSlot.weekPattern === 'week-a'
                              ? 'Week A (Bio+Chem)'
                              : peekSlot.weekPattern === 'week-b'
                                ? 'Week B (Chem-Only)'
                                : 'Weekly recurring'}
                      </p>
                      {peekIsOvernight && (
                        <p className="tabular-nums mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-cyan-300">
                          <MoonStar className="h-3 w-3 shrink-0" />
                          <span>
                            {peekSlot.day}: {formatTime12h(peekSlot.startTime)}–12:00 AM ·{' '}
                            {getNextDayOfWeek(peekSlot.day)}: 12:00 AM–{formatTime12h(peekSlot.endTime)}
                          </span>
                        </p>
                      )}
                      {peekIv && (
                        <p className="tabular-nums mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                          <Coffee className="h-3 w-3" />
                          <span>
                            Booked {formatDuration(getDurationMinutes(peekSlot.startTime, peekSlot.endTime))} · Effective {formatDuration(durMins)}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <span className="block text-sm font-bold text-blue-700 dark:text-cyan-300">
                      {formatDuration(durMins)}
                    </span>
                    {peekIv && (
                      <span className="block text-[10px] font-medium opacity-70">net work</span>
                    )}
                  </div>
                </button>

                {/* Context Details: Mini Series Rail, Syllabus Unit, Mode/Notes */}
                {(linkedTask || unitObj || peekSlot.notes || peekSlot.subtitle) && (
                  <div className="mt-3 space-y-2 border-t border-white/30 pt-3 text-xs dark:border-sky-300/15">
                    {linkedTask && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-blue-700 dark:text-cyan-300">
                            <Layers className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                              {linkedTask.title}
                              {sOrd && totalSeries ? ` · S${sOrd}/${totalSeries}` : ''}
                            </span>
                          </span>
                          {onOpenPlannerForTask && (
                            <button
                              type="button"
                              onClick={() => {
                                haptics.tap();
                                closePeekImmediate();
                                onOpenPlannerForTask(linkedTask.id);
                              }}
                              className="shrink-0 font-semibold text-blue-700 hover:underline dark:text-cyan-300"
                            >
                              Series Studio →
                            </button>
                          )}
                        </div>
                        {seriesPeers.length > 1 && (
                          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5">
                            {seriesPeers.map((peer, idx) => {
                              const peerOrd = peer.seriesOrder ?? peer.seriesDayIndex ?? idx + 1;
                              const isCurr = peer.id === peekSlot.id;
                              const isPeerDone = Boolean(peer.isCompleted);
                              return (
                                <button
                                  key={peer.id}
                                  type="button"
                                  onClick={() => {
                                    haptics.tick();
                                    closePeekImmediate();
                                    onOpenPlannerForTask?.(linkedTask.id);
                                  }}
                                  className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold transition-transform active:scale-95 ${
                                    isCurr
                                      ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                                      : isPeerDone
                                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                        : 'ios-glass-control opacity-75'
                                  }`}
                                >
                                  {isPeerDone && <Check className="h-2.5 w-2.5 stroke-[2.75]" />}
                                  <span>S{peerOrd}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {unitObj && (
                      <p className="font-medium text-[#0B234A]/85 dark:text-sky-100/85">
                        {unitObj.code} · {unitObj.title}
                      </p>
                    )}

                    {(peekSlot.notes || peekSlot.subtitle) && (
                      <p className="text-[12.5px] leading-relaxed text-[#0B234A]/80 dark:text-sky-100/85">
                        {peekSlot.notes || peekSlot.subtitle}
                      </p>
                    )}
                  </div>
                )}

                {/* Quick Interactive Checkboxes */}
                {checklist.length > 0 && (
                  <div className="mt-3 border-t border-white/30 pt-3 dark:border-sky-300/15">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                      <span>Checklist</span>
                      <span className="tabular-nums">
                        {peekCheckProgress.done}/{peekCheckProgress.total} done
                      </span>
                    </div>
                    <div className="sheet-scroll max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
                      {checklist.map((item) => {
                        const subs = item.subtasks ?? [];
                        const subDone = subs.filter((s) => s.done).length;
                        return (
                          <div
                            key={item.id}
                            className="ios-glass-control rounded-[16px] px-3 py-1.5 text-xs"
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                haptics.tick();
                                const nextChecklist = toggleParentChecklistItem(
                                  checklist,
                                  item.id,
                                );
                                onUpdateSlot({ ...peekSlot, checklist: nextChecklist });
                              }}
                              className={`tactile-press flex min-h-[32px] w-full items-center gap-2.5 text-left ${
                                item.done ? 'opacity-65' : ''
                              }`}
                            >
                              <span
                                className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                  item.done
                                    ? 'border-emerald-500 bg-emerald-500 text-white'
                                    : 'border-[#0B234A]/35 dark:border-sky-200/45'
                                }`}
                              >
                                {item.done && <Check className="animate-check-pop h-3 w-3 stroke-[2.6]" />}
                              </span>
                              <span
                                className={`flex-1 ${item.done ? 'line-through' : 'font-semibold'}`}
                              >
                                {item.text}
                              </span>
                              {subs.length > 0 && (
                                <span className="tabular-nums shrink-0 rounded-full bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-cyan-400/15 dark:text-cyan-200">
                                  {subDone}/{subs.length}
                                </span>
                              )}
                            </button>

                            {subs.length > 0 && (
                              <div className="mt-1 space-y-1 border-l-2 border-blue-400/35 pl-2.5 dark:border-cyan-300/30">
                                {subs.map((sub) => (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      haptics.tick();
                                      const nextChecklist = toggleSubtaskItem(
                                        checklist,
                                        item.id,
                                        sub.id,
                                      );
                                      onUpdateSlot({ ...peekSlot, checklist: nextChecklist });
                                    }}
                                    className={`tactile-press flex min-h-[26px] w-full items-center gap-2 text-left text-[11px] ${
                                      sub.done ? 'opacity-60' : ''
                                    }`}
                                  >
                                    <span
                                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                        sub.done
                                          ? 'border-emerald-500 bg-emerald-500 text-white'
                                          : 'border-[#0B234A]/35 dark:border-sky-200/45'
                                      }`}
                                    >
                                      {sub.done && (
                                        <Check className="animate-check-pop h-2.5 w-2.5 stroke-[2.6]" />
                                      )}
                                    </span>
                                    <span className={sub.done ? 'line-through' : 'font-medium'}>
                                      {sub.text}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Primary Bottom Actions: Mark Done Primary + Live Focus + Edit Secondary */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {onToggleSlotComplete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        haptics.success();
                        if (!isSlotDone) emitWaterSplashAtElement(e.currentTarget);
                        onToggleSlotComplete(peekTarget.dateISO, peekSlot.id);
                      }}
                      className={`tactile-press inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap ${
                        isSlotDone
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-blue-600 text-white shadow-lg shadow-blue-600/25 dark:bg-blue-500'
                      }`}
                    >
                      <Check className="h-4 w-4 stroke-[2.5]" />
                      <span>{isSlotDone ? 'Completed' : 'Mark Complete'}</span>
                    </button>
                  )}
                  {onStartFocusSession && !isSlotDone && !school && (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        closePeekImmediate();
                        onStartFocusSession(peekSlot);
                      }}
                      className="ios-glass-control tactile-press inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-blue-700 dark:text-cyan-300"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Focus</span>
                    </button>
                  )}
                  {!school &&
                    onRequestCutSlot &&
                    getDurationMinutes(peekSlot.startTime, peekSlot.endTime) >= 30 && (
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          closePeekImmediate();
                          onRequestCutSlot(peekSlot, peekTarget.dateISO);
                        }}
                        className="ios-glass-control tactile-press inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-amber-700 dark:text-amber-300"
                      >
                        <Scissors className="h-3.5 w-3.5" />
                        <span>Cut</span>
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={upgradeToFullView}
                    className="ios-glass-control tactile-press inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-[#07142B] whitespace-nowrap dark:text-white"
                  >
                    <PencilLine className="h-4 w-4" />
                    <span>Edit</span>
                  </button>
                </div>

                <p className="mt-2.5 text-center text-[10.5px] text-[#0B234A]/60 dark:text-sky-200/60">
                  Double-tap any timetable card to jump straight to Full View
                </p>
              </div>
            );
          })()}
        </div>,
        document.body,
      )}
    </div>
  );
});
