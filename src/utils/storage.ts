import { resolveSlotSessionKind } from '../data/previewData';
import {
  AppearanceStudioConfig,
  DayCompletionLog,
  FridayAnchor,
  FridayWeekMode,
  FridayWeekOverrides,
  KavindiProfileState,
  ManagedClassEntry,
  MissedLessonItem,
  PaperEntry,
  ProgressionState,
  SeriesTemplate,
  SessionKind,
  StudyTask,
  TimetableSlot,
  WealthState,
} from '../types';
import { loadCachedExchangeRate } from './exchangeRate';
import {
  createDefaultProgressionState,
  DEFAULT_STUDIO_CONFIG,
} from './progressionEngine';
import { getEffectiveDurationMinutes } from './timeUtils';
import {
  createDefaultKavindiProfileState,
  createInitialWealthState,
  migrateProgressionToWealth,
} from './wealthEngine';

const KEYS = {
  slots: 'thisweek_slots_v1',
  scheduleSeededV222: 'thisweek_schedule_v222_clean',
  commutePatchV223: 'thisweek_commute_patch_v223',
  fridayWeekMode: 'thisweek_friday_mode_v1',
  fridayAnchor: 'thisweek_friday_anchor_v311',
  fridayAnchorLocked20261123: 'thisweek_friday_lock_20261123',
  fridayOverrides: 'thisweek_friday_overrides_v311',
  papers: 'thisweek_papers_v1',
  dailyLogs: 'thisweek_daily_logs_v1',
  tasks: 'thisweek_planner_tasks_v2',
  missed: 'thisweek_missed_v1',
  unitCovered: 'thisweek_unit_covered_v1',
  theme: 'thisweek_theme_v1',
  manualLockUntil: 'thisweek_manual_lock_until_v1',
  notifiedSlots: 'thisweek_notified_slots_v1',
  glassTransparency: 'thisweek_glass_transparency_v1',
  calmBackdrop: 'thisweek_calm_backdrop_v1',
  progression: 'thisweek_progression_v320',
  studio: 'thisweek_studio_v320',
  legacyRevCleanedV501: 'thisweek_legacy_rev_cleaned_v501',
  unifiedSessionsV503: 'thisweek_unified_sessions_v503',
  seriesTemplates: 'thisweek_series_templates_v599',
  wealth: 'thisweek_wealth_v8',
  kavindiProfile: 'thisweek_kavindi_profile_v1',
  managedClasses: 'thisweek_managed_classes_v1',
  savedTutors: 'thisweek_saved_tutors_v1',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (parsed === null || parsed === undefined) return fallback;
    return parsed as T;
  } catch {
    return fallback;
  }
}

function safeReadArray<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function safeReadObject<T extends Record<string, unknown>>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as T)
      : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues
  }
}

const MODERN_RECALL_SUBTITLES = new Set([
  'Fresh Spark (+0d)',
  '24h Recall (+1d)',
  'Fade Guard (+4d)',
  'Pre-Class Lock (+6d)',
]);

function isModernRecallTask(task: Partial<StudyTask> | undefined): boolean {
  if (!task || task.kind !== 'revision-loop') return false;
  if (typeof task.plannedDays === 'number' && task.plannedDays >= 4) return true;
  if (typeof task.title === 'string' && task.title.includes('Recall Cadence')) return true;
  if (typeof task.notes === 'string' && task.notes.includes('4-Pass Recall Cadence')) return true;
  return false;
}

export function stripLegacyThreeDayRevisionData(
  rawSlots: TimetableSlot[],
  rawTasks: StudyTask[],
): {
  slots: TimetableSlot[];
  tasks: StudyTask[];
  removedSlotsCount: number;
  removedTasksCount: number;
} {
  const slots = Array.isArray(rawSlots)
    ? rawSlots.filter((s): s is TimetableSlot => Boolean(s && typeof s === 'object'))
    : [];
  const tasks = Array.isArray(rawTasks)
    ? rawTasks.filter((t): t is StudyTask => Boolean(t && typeof t === 'object'))
    : [];
  const modernTaskIds = new Set<string>();
  const legacyRevTaskIds = new Set<string>();

  for (const t of tasks) {
    if (t.kind === 'revision-loop') {
      if (isModernRecallTask(t)) {
        modernTaskIds.add(t.id);
      } else {
        legacyRevTaskIds.add(t.id);
      }
    }
  }

  const protectedGroupKeys = new Set<string>();
  for (const s of slots) {
    const isModernSlot =
      s.revisionStage === 'r4' ||
      (typeof s.subtitle === 'string' && MODERN_RECALL_SUBTITLES.has(s.subtitle)) ||
      (s.linkedTaskId ? modernTaskIds.has(s.linkedTaskId) : false);
    if (isModernSlot) {
      if (s.sourceClassSlotId) protectedGroupKeys.add(`src:${s.sourceClassSlotId}`);
      if (s.linkedTaskId) protectedGroupKeys.add(`task:${s.linkedTaskId}`);
    }
  }

  const keptSlots = slots.filter((s) => {
    const isRevisionSlot =
      Boolean(s.revisionStage) ||
      (typeof s.id === 'string' && s.id.startsWith('slot-rev-')) ||
      (s.linkedTaskId ? legacyRevTaskIds.has(s.linkedTaskId) : false);
    if (!isRevisionSlot) return true;
    const isProtected =
      (s.sourceClassSlotId && protectedGroupKeys.has(`src:${s.sourceClassSlotId}`)) ||
      (s.linkedTaskId && protectedGroupKeys.has(`task:${s.linkedTaskId}`)) ||
      s.revisionStage === 'r4' ||
      (typeof s.subtitle === 'string' && MODERN_RECALL_SUBTITLES.has(s.subtitle));
    return Boolean(isProtected);
  });

  const survivingTaskIds = new Set(
    keptSlots.map((s) => s.linkedTaskId).filter((id): id is string => Boolean(id)),
  );

  const keptTasks = tasks.filter((t) => {
    if (t.kind !== 'revision-loop') return true;
    if (isModernRecallTask(t)) return true;
    return survivingTaskIds.has(t.id);
  });

  return {
    slots: keptSlots,
    tasks: keptTasks,
    removedSlotsCount: slots.length - keptSlots.length,
    removedTasksCount: tasks.length - keptTasks.length,
  };
}

function inferSeriesDefaultSessionKind(task: StudyTask): SessionKind {
  if (task.kind === 'missed') return 'recording';
  const low = (task.title ?? '').toLowerCase();
  if (low.includes('discussion') || low.includes('review')) return 'discussion';
  if (low.includes('question') || low.includes('paper') || low.includes('mcq') || low.includes('essay')) {
    return 'questions';
  }
  return 'study';
}

const RECALL_CADENCE_NAMES = [
  'Fresh Spark',
  '24h Recall',
  'Fade Guard',
  'Pre-Class Lock',
];

export function migrateUnifiedSessionsAndSeries(
  rawSlotsInput: TimetableSlot[],
  rawTasksInput: StudyTask[],
): {
  slots: TimetableSlot[];
  tasks: StudyTask[];
  changed: boolean;
} {
  let changed = false;
  const rawSlots = Array.isArray(rawSlotsInput)
    ? rawSlotsInput.filter((s): s is TimetableSlot => Boolean(s && typeof s === 'object' && s.id))
    : [];
  const rawTasks = Array.isArray(rawTasksInput)
    ? rawTasksInput.filter((t): t is StudyTask => Boolean(t && typeof t === 'object' && t.id))
    : [];

  // 1. Normalize every slot as a unified Session
  const normalizedSlots: TimetableSlot[] = rawSlots.map((slot) => {
    const inferredKind = resolveSlotSessionKind(slot);
    const inferredDuration =
      slot.plannedDurationMins ??
      Math.max(15, getEffectiveDurationMinutes(slot) || 60);
    const safeChecklist = Array.isArray(slot.checklist)
      ? slot.checklist.filter(
          (c): c is TimetableSlot['checklist'] extends Array<infer U> | undefined ? U : never =>
            Boolean(c && typeof c === 'object' && typeof c.id === 'string' && typeof c.text === 'string'),
        )
      : undefined;
    const checklistInvalid = Boolean(slot.checklist && !Array.isArray(slot.checklist)) ||
      (Array.isArray(slot.checklist) && safeChecklist && safeChecklist.length !== slot.checklist.length);
    if (
      slot.sessionKind !== inferredKind ||
      slot.plannedDurationMins !== inferredDuration ||
      checklistInvalid
    ) {
      changed = true;
      return {
        ...slot,
        sessionKind: slot.sessionKind ?? inferredKind,
        plannedDurationMins: inferredDuration,
        checklist: safeChecklist && safeChecklist.length > 0 ? safeChecklist : undefined,
      };
    }
    return slot;
  });

  const nextSlots = [...normalizedSlots];
  const nextTasks: StudyTask[] = [];

  for (const task of rawTasks) {
    const linked = nextSlots
      .filter((s) => s.linkedTaskId === task.id && !s.isRescueSlot)
      .sort((a, b) => {
        const oa = a.seriesOrder ?? a.seriesDayIndex ?? 999;
        const ob = b.seriesOrder ?? b.seriesDayIndex ?? 999;
        if (oa !== ob) return oa - ob;
        return (a.specificDateISO ?? '9999-12-31').localeCompare(
          b.specificDateISO ?? '9999-12-31',
        );
      });

    const rawTaskChecklist = Array.isArray(task.checklist) ? task.checklist : [];
    const safeTaskChecklist = rawTaskChecklist.filter(
      (c): c is StudyTask['checklist'][number] =>
        Boolean(c && typeof c === 'object' && typeof c.id === 'string' && typeof c.text === 'string'),
    );
    if (!Array.isArray(task.checklist) || safeTaskChecklist.length !== rawTaskChecklist.length) {
      changed = true;
    }
    const maxChecklistDay = safeTaskChecklist.reduce(
      (max, c) => (c && typeof c.dayIndex === 'number' && c.dayIndex > max ? c.dayIndex : max),
      0,
    );
    const maxSlotDay = linked.reduce(
      (max, s) => Math.max(max, s.seriesOrder ?? s.seriesDayIndex ?? 0),
      0,
    );

    const usedDayNums = new Set<number>();
    linked.forEach((s, idx) => {
      const targetOrder = s.seriesDayIndex ?? s.seriesOrder ?? idx + 1;
      usedDayNums.add(targetOrder);
      const slotIdx = nextSlots.findIndex((item) => item.id === s.id);
      if (slotIdx < 0) return;

      const dayChecklist = safeTaskChecklist.filter(
        (c) => c && c.dayIndex === targetOrder,
      );
      let mergedChecklist = Array.isArray(nextSlots[slotIdx].checklist) ? nextSlots[slotIdx].checklist! : [];
      if (dayChecklist.length > 0) {
        const existingIds = new Set(mergedChecklist.map((c) => c.id));
        const toAppend = dayChecklist
          .filter((c) => !existingIds.has(c.id))
          .map(({ id, text, done }) => ({ id, text, done }));
        if (toAppend.length > 0) {
          mergedChecklist = [...mergedChecklist, ...toAppend];
          changed = true;
        }
      }

      if (
        nextSlots[slotIdx].seriesOrder !== targetOrder ||
        nextSlots[slotIdx].seriesDayIndex !== targetOrder ||
        mergedChecklist !== nextSlots[slotIdx].checklist
      ) {
        changed = true;
        nextSlots[slotIdx] = {
          ...nextSlots[slotIdx],
          seriesOrder: targetOrder,
          seriesDayIndex: targetOrder,
          checklist: mergedChecklist.length > 0 ? mergedChecklist : undefined,
        };
      }
    });

    const totalDays =
      task.kind === 'revision-loop'
        ? Math.max(4, maxChecklistDay, maxSlotDay)
        : Math.max(
            1,
            task.plannedDays ?? 1,
            maxChecklistDay,
            maxSlotDay,
            usedDayNums.size,
          );

    // Materialize unscheduled Queued Sessions for any missing planned Day 1..totalDays
    // (For revision-loop, only materialize missing stages among 1..4 if linked slots are incomplete)
    const shouldMaterializeMissing =
      task.kind === 'revision-loop'
        ? linked.length > 0 && usedDayNums.size < Math.min(4, totalDays)
        : task.status === 'active' || linked.length > 0 || maxChecklistDay > 0;
    if (shouldMaterializeMissing && usedDayNums.size < totalDays) {
      const defaultKind = inferSeriesDefaultSessionKind(task);
      const defaultCat =
        defaultKind === 'recording' || defaultKind === 'discussion' || defaultKind === 'live'
          ? 'class'
          : 'self-study';

      for (let d = 1; d <= totalDays; d++) {
        if (usedDayNums.has(d)) continue;
        const dayChecklist = safeTaskChecklist
          .filter((c) => c && c.dayIndex === d)
          .map(({ id, text, done }) => ({ id, text, done }));

        const defaultName =
          task.kind === 'revision-loop'
            ? `${RECALL_CADENCE_NAMES[d - 1] ?? `Recall ${d}`} · ${task.sourceClassTitle ?? task.title}`
            : totalDays === 1
              ? task.title
              : `${task.title} · Session ${d}`;

        const dur = Math.max(
          15,
          task.defaultSessionMins || (task.kind === 'revision-loop' ? 40 : 60),
        );
        const queuedSession: TimetableSlot = {
          id: `session-${task.id}-d${d}`,
          day: 'Mon',
          startTime: '18:00',
          endTime: '19:00',
          category: defaultCat,
          sessionKind: defaultKind,
          subject: task.subject,
          unitId: task.unitId,
          title: defaultName,
          subtitle: `Session ${d}/${totalDays}`,
          autoBlock: task.autoBlockDefault,
          mode: 'online',
          travelBeforeMins: 0,
          travelAfterMins: 0,
          linkedTaskId: task.id,
          seriesDayIndex: d,
          seriesOrder: d,
          isUnscheduled: true,
          plannedDurationMins: dur,
          isCompleted: task.status === 'completed',
          importance: task.importance,
          deadlineISO: task.deadlineISO,
          taskKind:
            task.kind === 'homework'
              ? 'homework'
              : task.kind === 'missed'
                ? 'missed'
                : 'unit-covering',
          sourceClassSlotId: task.sourceClassSlotId,
          checklist: dayChecklist.length > 0 ? dayChecklist : undefined,
        };
        nextSlots.push(queuedSession);
        usedDayNums.add(d);
        changed = true;
      }
    }

    // Keep only unassigned backlog items on task.checklist (dayIndex items now live on their Sessions)
    const remainingBacklog = safeTaskChecklist.filter((c) => c && !c.dayIndex);
    if (remainingBacklog.length !== safeTaskChecklist.length || task.plannedDays !== totalDays) {
      changed = true;
      nextTasks.push({
        ...task,
        plannedDays: totalDays,
        checklist: remainingBacklog,
      });
    } else {
      nextTasks.push(task);
    }
  }

  return {
    slots: nextSlots,
    tasks: nextTasks,
    changed,
  };
}

function runLegacyRevisionMigrationOnce(): void {
  try {
    if (window.localStorage.getItem(KEYS.legacyRevCleanedV501)) return;
    window.localStorage.setItem(KEYS.legacyRevCleanedV501, '1');
    const storedSlots = safeReadArray<TimetableSlot>(KEYS.slots, []);
    const storedTasks = safeReadArray<StudyTask>(KEYS.tasks, []);
    if (storedSlots.length === 0 && storedTasks.length === 0) return;
    const cleaned = stripLegacyThreeDayRevisionData(storedSlots, storedTasks);
    if (cleaned.removedSlotsCount > 0) {
      safeWrite(KEYS.slots, cleaned.slots);
    }
    if (cleaned.removedTasksCount > 0) {
      safeWrite(KEYS.tasks, cleaned.tasks);
    }
  } catch {
    // Ignore storage migration errors
  }
}

function runUnifiedSessionsMigrationOnce(): void {
  try {
    if (window.localStorage.getItem(KEYS.unifiedSessionsV503)) return;
    window.localStorage.setItem(KEYS.unifiedSessionsV503, '1');
    const storedSlots = safeReadArray<TimetableSlot>(KEYS.slots, []);
    const storedTasks = safeReadArray<StudyTask>(KEYS.tasks, []);
    if (storedSlots.length === 0 && storedTasks.length === 0) return;
    const migrated = migrateUnifiedSessionsAndSeries(storedSlots, storedTasks);
    if (migrated.changed) {
      safeWrite(KEYS.slots, migrated.slots);
      safeWrite(KEYS.tasks, migrated.tasks);
    }
  } catch {
    // Ignore unified migration errors
  }
}

export function loadSlots(): TimetableSlot[] {
  try {
    const seeded = window.localStorage.getItem(KEYS.scheduleSeededV222);
    if (!seeded) {
      window.localStorage.setItem(KEYS.scheduleSeededV222, '1');
      window.localStorage.setItem(KEYS.commutePatchV223, '1');
      safeWrite(KEYS.slots, []);
      return [];
    }

    const stored = safeReadArray<TimetableSlot>(KEYS.slots, []);
    const patched = window.localStorage.getItem(KEYS.commutePatchV223);
    if (!patched && stored.length > 0) {
      const updated = stored.map((slot) => {
        if (slot.id === 'cls-thu-phy-paper') {
          return {
            ...slot,
            travelBeforeMins: 120,
            travelAfterMins: 210,
            subtitle: 'Physical · Leave 5:00 AM · Home ~4:30 PM',
          };
        }
        if (slot.id === 'cls-fri-bio-paper-a') {
          return {
            ...slot,
            travelBeforeMins: 120,
            travelAfterMins: 120,
            subtitle: 'Bi-weekly Physical · Leave 6:00 AM',
          };
        }
        if (slot.id === 'cls-fri-chem-paper-a') {
          return {
            ...slot,
            travelBeforeMins: 120,
            travelAfterMins: 90,
            subtitle: 'Physical (Bio Week) · Home ~4:30 PM',
          };
        }
        if (slot.id === 'cls-fri-chem-paper-b') {
          return {
            ...slot,
            travelBeforeMins: 120,
            travelAfterMins: 150,
            subtitle: 'Physical (No-Bio Week) · Leave 6:00 AM · Home ~2:30 PM',
          };
        }
        return slot;
      });
      window.localStorage.setItem(KEYS.commutePatchV223, '1');
      safeWrite(KEYS.slots, updated);
      return updated;
    }
    runLegacyRevisionMigrationOnce();
    runUnifiedSessionsMigrationOnce();
    return safeReadArray<TimetableSlot>(KEYS.slots, []).filter(
      (s): s is TimetableSlot => Boolean(s && typeof s === 'object' && typeof s.id === 'string'),
    );
  } catch {
    // Fallback below
  }
  return safeReadArray<TimetableSlot>(KEYS.slots, []).filter(
    (s): s is TimetableSlot => Boolean(s && typeof s === 'object' && typeof s.id === 'string'),
  );
}

export function saveSlots(slots: TimetableSlot[]): void {
  safeWrite(KEYS.slots, slots);
}

export function loadFridayWeekMode(): FridayWeekMode {
  return safeRead<FridayWeekMode>(KEYS.fridayWeekMode, 'bio-week');
}

export function saveFridayWeekMode(mode: FridayWeekMode): void {
  safeWrite(KEYS.fridayWeekMode, mode);
}

/**
 * Canonical bi-weekly calendar anchor:
 * Week of Mon 2026-11-23 (Fri Nov 27) = Bio + Chem ('bio-week').
 * Next week Mon 2026-11-30 (Fri Dec 4) = Chem Only ('chem-only-week'), alternating automatically.
 */
export const CANONICAL_FRIDAY_ANCHOR: FridayAnchor = {
  mondayISO: '2026-11-23',
  mode: 'bio-week',
};

export function loadFridayAnchor(): FridayAnchor {
  try {
    const locked = window.localStorage.getItem(KEYS.fridayAnchorLocked20261123);
    if (!locked) {
      window.localStorage.setItem(KEYS.fridayAnchorLocked20261123, '1');
      safeWrite(KEYS.fridayAnchor, CANONICAL_FRIDAY_ANCHOR);
      safeWrite(KEYS.fridayWeekMode, CANONICAL_FRIDAY_ANCHOR.mode);
      return CANONICAL_FRIDAY_ANCHOR;
    }
  } catch {
    // Ignore storage access issues
  }
  const stored = safeRead<Partial<FridayAnchor> | null>(KEYS.fridayAnchor, null);
  if (stored && typeof stored.mondayISO === 'string' && stored.mondayISO >= '2026-11-23') {
    return {
      mondayISO: stored.mondayISO,
      mode: stored.mode === 'chem-only-week' ? 'chem-only-week' : 'bio-week',
    };
  }
  return CANONICAL_FRIDAY_ANCHOR;
}

export function saveFridayAnchor(anchor: FridayAnchor): void {
  safeWrite(KEYS.fridayAnchor, anchor);
  saveFridayWeekMode(anchor.mode);
}

export function loadFridayOverrides(): FridayWeekOverrides {
  return safeReadObject<FridayWeekOverrides>(KEYS.fridayOverrides, {});
}

export function saveFridayOverrides(overrides: FridayWeekOverrides): void {
  safeWrite(KEYS.fridayOverrides, overrides);
}

export function loadPapers(): PaperEntry[] {
  return safeReadArray<PaperEntry>(KEYS.papers, []).filter(
    (p): p is PaperEntry => Boolean(p && typeof p === 'object' && typeof p.id === 'string'),
  );
}

export function savePapers(papers: PaperEntry[]): void {
  safeWrite(KEYS.papers, papers);
}

export function loadDailyLogs(): Record<string, DayCompletionLog> {
  const raw = safeReadObject<Record<string, DayCompletionLog>>(KEYS.dailyLogs, {});
  const out: Record<string, DayCompletionLog> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = {
        ...v,
        dateISO: typeof v.dateISO === 'string' ? v.dateISO : k,
        completedSlotIds: Array.isArray(v.completedSlotIds) ? v.completedSlotIds : [],
        incompleteSlotIds: Array.isArray(v.incompleteSlotIds) ? v.incompleteSlotIds : [],
        loggedMinutesBySlot:
          v.loggedMinutesBySlot && typeof v.loggedMinutesBySlot === 'object'
            ? v.loggedMinutesBySlot
            : {},
        completedMinutes:
          typeof v.completedMinutes === 'number' && Number.isFinite(v.completedMinutes)
            ? v.completedMinutes
            : 0,
      };
    }
  }
  return out;
}

export function saveDailyLogs(logs: Record<string, DayCompletionLog>): void {
  safeWrite(KEYS.dailyLogs, logs);
}

export function loadTasks(): StudyTask[] {
  runLegacyRevisionMigrationOnce();
  runUnifiedSessionsMigrationOnce();
  return safeReadArray<StudyTask>(KEYS.tasks, [])
    .filter((t): t is StudyTask => Boolean(t && typeof t === 'object' && typeof t.id === 'string'))
    .map((t) => ({
      ...t,
      checklist: Array.isArray(t.checklist) ? t.checklist : [],
    }));
}

export function saveTasks(tasks: StudyTask[]): void {
  safeWrite(KEYS.tasks, tasks);
}

export function loadMissedLessons(): MissedLessonItem[] {
  return safeReadArray<MissedLessonItem>(KEYS.missed, []).filter(
    (m): m is MissedLessonItem => Boolean(m && typeof m === 'object' && typeof m.id === 'string'),
  );
}

export function saveMissedLessons(items: MissedLessonItem[]): void {
  safeWrite(KEYS.missed, items);
}

export function loadUnitCoveredMap(): Record<string, boolean> {
  return safeReadObject<Record<string, boolean>>(KEYS.unitCovered, {});
}

export function saveUnitCoveredMap(map: Record<string, boolean>): void {
  safeWrite(KEYS.unitCovered, map);
}

export function loadThemeDark(): boolean {
  const val = safeRead<unknown>(KEYS.theme, true);
  return typeof val === 'boolean' ? val : true;
}

export function saveThemeDark(isDark: boolean): void {
  safeWrite(KEYS.theme, isDark);
}

export function loadManualLockUntil(): number {
  const val = safeRead<unknown>(KEYS.manualLockUntil, 0);
  return typeof val === 'number' && Number.isFinite(val) ? val : 0;
}

export function saveManualLockUntil(timestampMs: number): void {
  safeWrite(KEYS.manualLockUntil, timestampMs);
}

export function loadNotifiedKeys(): Record<string, boolean> {
  return safeReadObject<Record<string, boolean>>(KEYS.notifiedSlots, {});
}

export function saveNotifiedKeys(keys: Record<string, boolean>): void {
  safeWrite(KEYS.notifiedSlots, keys);
}

export function loadGlassTransparency(): number {
  const val = safeRead<unknown>(KEYS.glassTransparency, 72);
  const num = typeof val === 'number' && Number.isFinite(val) ? val : 72;
  return Math.max(0, Math.min(100, num));
}

export function saveGlassTransparency(val: number): void {
  safeWrite(KEYS.glassTransparency, Math.max(0, Math.min(100, Math.round(val))));
}

export function loadCalmBackdrop(): boolean {
  const val = safeRead<unknown>(KEYS.calmBackdrop, true);
  return typeof val === 'boolean' ? val : true;
}

export function saveCalmBackdrop(calm: boolean): void {
  safeWrite(KEYS.calmBackdrop, calm);
}

export function loadProgressionState(): ProgressionState {
  const fallback = createDefaultProgressionState();
  let hasStored = false;
  try {
    hasStored = Boolean(window.localStorage.getItem(KEYS.progression));
  } catch {
    hasStored = false;
  }
  const stored = safeReadObject<Record<string, unknown>>(KEYS.progression, {}) as Partial<ProgressionState>;
  const isObj = (v: unknown): v is Record<string, never> =>
    Boolean(v && typeof v === 'object' && !Array.isArray(v));

  return {
    ...fallback,
    ...stored,
    xp: typeof stored.xp === 'number' && Number.isFinite(stored.xp) ? Math.max(0, stored.xp) : fallback.xp,
    crystals:
      typeof stored.crystals === 'number' && Number.isFinite(stored.crystals)
        ? Math.max(0, stored.crystals)
        : fallback.crystals,
    unlockedAbilities: isObj(stored.unlockedAbilities) ? stored.unlockedAbilities : {},
    checkIns: isObj(stored.checkIns) ? stored.checkIns : {},
    rewardedEntities: isObj(stored.rewardedEntities) ? stored.rewardedEntities : {},
    claimedBounties: isObj(stored.claimedBounties) ? stored.claimedBounties : {},
    ownedArtifacts: isObj(stored.ownedArtifacts) ? stored.ownedArtifacts : {},
    equippedArtifact: stored.equippedArtifact ?? null,
    ownedRingSkins: {
      classic: true,
      ...(isObj(stored.ownedRingSkins) ? stored.ownedRingSkins : {}),
    },
    ownedCrestFrames: {
      none: true,
      ...(isObj(stored.ownedCrestFrames) ? stored.ownedCrestFrames : {}),
    },
    pardonScrollCharges:
      typeof stored.pardonScrollCharges === 'number' && Number.isFinite(stored.pardonScrollCharges)
        ? stored.pardonScrollCharges
        : 0,
    hourglassCharges:
      typeof stored.hourglassCharges === 'number' && Number.isFinite(stored.hourglassCharges)
        ? stored.hourglassCharges
        : 0,
    excusedDateISOs: Array.isArray(stored.excusedDateISOs)
      ? stored.excusedDateISOs.filter((d): d is string => typeof d === 'string')
      : [],
    xpRulesVersion:
      typeof stored.xpRulesVersion === 'number' && Number.isFinite(stored.xpRulesVersion)
        ? stored.xpRulesVersion
        : hasStored
          ? 1
          : fallback.xpRulesVersion,
    history: Array.isArray(stored.history)
      ? stored.history.filter((h) => Boolean(h && typeof h === 'object' && typeof h.id === 'string'))
      : [],
    checkInAnchorISO:
      typeof stored.checkInAnchorISO === 'string' && stored.checkInAnchorISO.length >= 10
        ? stored.checkInAnchorISO
        : fallback.checkInAnchorISO,
  };
}

export function saveProgressionState(state: ProgressionState): void {
  safeWrite(KEYS.progression, state);
}

export function loadStudioConfig(): AppearanceStudioConfig {
  const stored = safeReadObject<Record<string, unknown>>(KEYS.studio, {}) as Partial<AppearanceStudioConfig>;
  const rawKindIcons =
    stored.kindIcons && typeof stored.kindIcons === 'object' && !Array.isArray(stored.kindIcons)
      ? stored.kindIcons
      : {};
  return {
    ...DEFAULT_STUDIO_CONFIG,
    ...stored,
    kindIcons: { ...(DEFAULT_STUDIO_CONFIG.kindIcons ?? {}), ...rawKindIcons },
  };
}

export function saveStudioConfig(studio: AppearanceStudioConfig): void {
  safeWrite(KEYS.studio, studio);
}

export function loadSeriesTemplates(): SeriesTemplate[] {
  return safeReadArray<SeriesTemplate>(KEYS.seriesTemplates, []);
}

export function saveSeriesTemplates(templates: SeriesTemplate[]): void {
  safeWrite(KEYS.seriesTemplates, templates);
}

export function loadWealthState(): WealthState | null {
  try {
    const raw = window.localStorage.getItem(KEYS.wealth);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WealthState>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.liquidCashUsd !== 'number') {
      return null;
    }
    const base = createInitialWealthState();
    return {
      ...base,
      ...parsed,
      ownedAssets: Array.isArray(parsed.ownedAssets) ? parsed.ownedAssets : [],
      wishlistIds: Array.isArray(parsed.wishlistIds) ? parsed.wishlistIds : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      rewardedSources:
        parsed.rewardedSources && typeof parsed.rewardedSources === 'object'
          ? parsed.rewardedSources
          : {},
      unlockedAchievements:
        parsed.unlockedAchievements && typeof parsed.unlockedAchievements === 'object'
          ? parsed.unlockedAchievements
          : {},
      employment:
        parsed.employment && typeof parsed.employment === 'object'
          ? { ...base.employment, ...parsed.employment }
          : base.employment,
      historySnapshots:
        Array.isArray(parsed.historySnapshots) && parsed.historySnapshots.length > 0
          ? parsed.historySnapshots
          : base.historySnapshots,
    };
  } catch {
    return null;
  }
}

export function saveWealthState(wealth: WealthState): void {
  safeWrite(KEYS.wealth, wealth);
}

export function loadManagedClasses(): ManagedClassEntry[] {
  return safeReadArray<ManagedClassEntry>(KEYS.managedClasses, []).filter(
    (entry): entry is ManagedClassEntry =>
      Boolean(entry && typeof entry === 'object' && typeof entry.id === 'string' && Array.isArray(entry.fixtures)),
  );
}

export function saveManagedClasses(entries: ManagedClassEntry[]): void {
  safeWrite(KEYS.managedClasses, entries);
}

export function loadSavedTutors(): string[] {
  return safeReadArray<string>(KEYS.savedTutors, [])
    .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    .map((t) => t.trim());
}

export function saveSavedTutors(tutors: string[]): void {
  const unique = Array.from(new Set(tutors.map((t) => t.trim()).filter(Boolean)));
  safeWrite(KEYS.savedTutors, unique);
}

export function loadKavindiProfile(): KavindiProfileState {
  const base = createDefaultKavindiProfileState();
  const raw = safeReadObject<Partial<KavindiProfileState>>(KEYS.kavindiProfile, {});
  return {
    ...base,
    ...raw,
    dailySalaryUsd:
      typeof raw.dailySalaryUsd === 'number' && Number.isFinite(raw.dailySalaryUsd)
        ? Math.max(0, Math.round(raw.dailySalaryUsd))
        : base.dailySalaryUsd,
    netWorthUsd:
      typeof raw.netWorthUsd === 'number' && Number.isFinite(raw.netWorthUsd)
        ? Math.max(0, Math.round(raw.netWorthUsd))
        : base.netWorthUsd,
    totalSalaryPaidUsd:
      typeof raw.totalSalaryPaidUsd === 'number' && Number.isFinite(raw.totalSalaryPaidUsd)
        ? Math.max(0, Math.round(raw.totalSalaryPaidUsd))
        : base.totalSalaryPaidUsd,
    daysEmployed:
      typeof raw.daysEmployed === 'number' && Number.isFinite(raw.daysEmployed)
        ? Math.max(1, Math.round(raw.daysEmployed))
        : base.daysEmployed,
    payrollHistory: Array.isArray(raw.payrollHistory) ? raw.payrollHistory : [],
  };
}

export function saveKavindiProfile(profile: KavindiProfileState): void {
  safeWrite(KEYS.kavindiProfile, profile);
}

export interface ThisWeekBackupData {
  slots: TimetableSlot[];
  fridayAnchor: FridayAnchor;
  fridayOverrides: FridayWeekOverrides;
  papers: PaperEntry[];
  dailyLogs: Record<string, DayCompletionLog>;
  tasks: StudyTask[];
  missedItems: MissedLessonItem[];
  unitCoveredMap: Record<string, boolean>;
  isDark: boolean;
  glassTransparency: number;
  calmBackdrop: boolean;
  progression?: ProgressionState;
  wealth?: WealthState;
  kavindiProfile?: KavindiProfileState;
  studio?: AppearanceStudioConfig;
  seriesTemplates?: SeriesTemplate[];
  managedClasses?: ManagedClassEntry[];
  savedTutors?: string[];
}

export interface ThisWeekBackupBundle {
  app: 'ThisWeek';
  version: 1 | 2;
  exportedAtISO: string;
  data: ThisWeekBackupData;
}

export function buildVaultSnapshot(custom?: Partial<ThisWeekBackupData>): ThisWeekBackupBundle {
  return {
    app: 'ThisWeek',
    version: 2,
    exportedAtISO: new Date().toISOString(),
    data: {
      slots: custom?.slots ?? loadSlots(),
      fridayAnchor: custom?.fridayAnchor ?? loadFridayAnchor(),
      fridayOverrides: custom?.fridayOverrides ?? loadFridayOverrides(),
      papers: custom?.papers ?? loadPapers(),
      dailyLogs: custom?.dailyLogs ?? loadDailyLogs(),
      tasks: custom?.tasks ?? loadTasks(),
      missedItems: custom?.missedItems ?? loadMissedLessons(),
      unitCoveredMap: custom?.unitCoveredMap ?? loadUnitCoveredMap(),
      isDark: custom?.isDark ?? loadThemeDark(),
      glassTransparency: custom?.glassTransparency ?? loadGlassTransparency(),
      calmBackdrop: custom?.calmBackdrop ?? loadCalmBackdrop(),
      progression: custom?.progression ?? loadProgressionState(),
      wealth: custom?.wealth ?? loadWealthState() ?? undefined,
      kavindiProfile: custom?.kavindiProfile ?? loadKavindiProfile(),
      studio: custom?.studio ?? loadStudioConfig(),
      seriesTemplates: custom?.seriesTemplates ?? loadSeriesTemplates(),
      managedClasses: custom?.managedClasses ?? loadManagedClasses(),
      savedTutors: custom?.savedTutors ?? loadSavedTutors(),
    },
  };
}

export function exportVaultJson(custom?: Partial<ThisWeekBackupData>): string {
  return JSON.stringify(buildVaultSnapshot(custom));
}

export interface ParsedVaultReport {
  bundle: ThisWeekBackupBundle;
  removedLegacyRevisionSlots: number;
  removedLegacyRevisionTasks: number;
}

export function parseVaultBundleWithReport(rawJson: string): ParsedVaultReport | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<ThisWeekBackupBundle>;
    if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
      return null;
    }
    const d = parsed.data as Partial<ThisWeekBackupData>;
    if (!Array.isArray(d.slots)) {
      return null;
    }
    const rawTasks = Array.isArray(d.tasks) ? d.tasks : [];
    const cleanedRevision = stripLegacyThreeDayRevisionData(d.slots, rawTasks);
    const unified = migrateUnifiedSessionsAndSeries(cleanedRevision.slots, cleanedRevision.tasks);
    const defProg = createDefaultProgressionState();
    const bundle: ThisWeekBackupBundle = {
      app: 'ThisWeek',
      version: 2,
      exportedAtISO:
        typeof parsed.exportedAtISO === 'string'
          ? parsed.exportedAtISO
          : new Date().toISOString(),
      data: {
        slots: unified.slots,
        fridayAnchor: CANONICAL_FRIDAY_ANCHOR,
        fridayOverrides:
          d.fridayOverrides && typeof d.fridayOverrides === 'object' ? d.fridayOverrides : {},
        papers: Array.isArray(d.papers) ? d.papers : [],
        dailyLogs: d.dailyLogs && typeof d.dailyLogs === 'object' ? d.dailyLogs : {},
        tasks: unified.tasks,
        missedItems: Array.isArray(d.missedItems) ? d.missedItems : [],
        unitCoveredMap:
          d.unitCoveredMap && typeof d.unitCoveredMap === 'object' ? d.unitCoveredMap : {},
        isDark: typeof d.isDark === 'boolean' ? d.isDark : true,
        glassTransparency:
          typeof d.glassTransparency === 'number' && Number.isFinite(d.glassTransparency)
            ? Math.max(0, Math.min(100, Math.round(d.glassTransparency)))
            : 72,
        calmBackdrop: typeof d.calmBackdrop === 'boolean' ? d.calmBackdrop : true,
        progression:
          d.progression && typeof d.progression === 'object'
            ? {
                ...defProg,
                ...d.progression,
                unlockedAbilities: d.progression.unlockedAbilities ?? {},
                checkIns: d.progression.checkIns ?? {},
                rewardedEntities: d.progression.rewardedEntities ?? {},
                claimedBounties: d.progression.claimedBounties ?? {},
                ownedArtifacts: d.progression.ownedArtifacts ?? {},
                equippedArtifact: d.progression.equippedArtifact ?? null,
                ownedRingSkins: { classic: true, ...(d.progression.ownedRingSkins ?? {}) },
                ownedCrestFrames: { none: true, ...(d.progression.ownedCrestFrames ?? {}) },
                pardonScrollCharges:
                  typeof d.progression.pardonScrollCharges === 'number'
                    ? d.progression.pardonScrollCharges
                    : 0,
                hourglassCharges:
                  typeof d.progression.hourglassCharges === 'number'
                    ? d.progression.hourglassCharges
                    : 0,
                xpRulesVersion:
                  typeof d.progression.xpRulesVersion === 'number'
                    ? d.progression.xpRulesVersion
                    : 1,
                history: Array.isArray(d.progression.history) ? d.progression.history : [],
              }
            : {
                ...defProg,
                xpRulesVersion: 1,
              },
        studio:
          d.studio && typeof d.studio === 'object'
            ? { ...DEFAULT_STUDIO_CONFIG, ...d.studio }
            : DEFAULT_STUDIO_CONFIG,
        seriesTemplates: Array.isArray(d.seriesTemplates) ? d.seriesTemplates : [],
        managedClasses: Array.isArray(d.managedClasses) ? d.managedClasses : [],
        savedTutors: Array.isArray(d.savedTutors) ? d.savedTutors : [],
      },
    };
    const parsedProg = bundle.data.progression ?? defProg;
    if (d.wealth && typeof d.wealth === 'object' && typeof d.wealth.liquidCashUsd === 'number') {
      const wBase = createInitialWealthState();
      bundle.data.wealth = {
        ...wBase,
        ...d.wealth,
        ownedAssets: Array.isArray(d.wealth.ownedAssets) ? d.wealth.ownedAssets : [],
        wishlistIds: Array.isArray(d.wealth.wishlistIds) ? d.wealth.wishlistIds : [],
        transactions: Array.isArray(d.wealth.transactions) ? d.wealth.transactions : [],
        rewardedSources:
          d.wealth.rewardedSources && typeof d.wealth.rewardedSources === 'object'
            ? d.wealth.rewardedSources
            : {},
        unlockedAchievements:
          d.wealth.unlockedAchievements && typeof d.wealth.unlockedAchievements === 'object'
            ? d.wealth.unlockedAchievements
            : {},
        employment:
          d.wealth.employment && typeof d.wealth.employment === 'object'
            ? { ...wBase.employment, ...d.wealth.employment }
            : wBase.employment,
        historySnapshots:
          Array.isArray(d.wealth.historySnapshots) && d.wealth.historySnapshots.length > 0
            ? d.wealth.historySnapshots
            : wBase.historySnapshots,
      };
    } else {
      // Uploaded legacy JSON backup with XP & Crystals -> auto-convert cleanly to WealthState
      const cachedFx = loadCachedExchangeRate();
      bundle.data.wealth = migrateProgressionToWealth({
        progression: parsedProg,
        slots: bundle.data.slots,
        dailyLogs: bundle.data.dailyLogs,
        papers: bundle.data.papers,
        unitCoveredMap: bundle.data.unitCoveredMap,
        fridayAnchor: bundle.data.fridayAnchor,
        fridayOverrides: bundle.data.fridayOverrides,
        exchangeRateSnapshot: cachedFx.usdToLkr,
      });
    }
    return {
      bundle,
      removedLegacyRevisionSlots: cleanedRevision.removedSlotsCount,
      removedLegacyRevisionTasks: cleanedRevision.removedTasksCount,
    };
  } catch {
    return null;
  }
}

export function parseVaultBundle(rawJson: string): ThisWeekBackupBundle | null {
  return parseVaultBundleWithReport(rawJson)?.bundle ?? null;
}

export function applyVaultBundle(bundle: ThisWeekBackupBundle): void {
  const { data } = bundle;
  try {
    window.localStorage.setItem(KEYS.scheduleSeededV222, '1');
    window.localStorage.setItem(KEYS.commutePatchV223, '1');
  } catch {
    // Ignore storage quota errors
  }
  saveSlots(data.slots);
  saveFridayAnchor(data.fridayAnchor);
  saveFridayOverrides(data.fridayOverrides);
  savePapers(data.papers);
  saveDailyLogs(data.dailyLogs);
  saveTasks(data.tasks);
  saveMissedLessons(data.missedItems);
  saveUnitCoveredMap(data.unitCoveredMap);
  saveThemeDark(data.isDark);
  saveGlassTransparency(data.glassTransparency);
  saveCalmBackdrop(data.calmBackdrop);
  if (data.progression) saveProgressionState(data.progression);
  if (data.wealth) saveWealthState(data.wealth);
  if (data.kavindiProfile) saveKavindiProfile(data.kavindiProfile);
  if (data.studio) saveStudioConfig(data.studio);
  if (Array.isArray(data.seriesTemplates)) saveSeriesTemplates(data.seriesTemplates);
  if (Array.isArray(data.managedClasses)) saveManagedClasses(data.managedClasses);
  if (Array.isArray(data.savedTutors)) saveSavedTutors(data.savedTutors);
}

export function importVaultJson(rawJson: string): ThisWeekBackupBundle | null {
  const bundle = parseVaultBundle(rawJson);
  if (!bundle) return null;
  applyVaultBundle(bundle);
  return bundle;
}

export function hasAnySavedLocalData(): boolean {
  try {
    return Boolean(
      window.localStorage.getItem(KEYS.slots) ||
        window.localStorage.getItem(KEYS.tasks) ||
        window.localStorage.getItem(KEYS.papers) ||
        window.localStorage.getItem(KEYS.missed) ||
        window.localStorage.getItem(KEYS.dailyLogs) ||
        window.localStorage.getItem(KEYS.unitCovered) ||
        window.localStorage.getItem(KEYS.managedClasses) ||
        window.localStorage.getItem(KEYS.progression) ||
        window.localStorage.getItem(KEYS.wealth),
    );
  } catch {
    return true;
  }
}

const VAULT_IDB_NAME = 'thisweek_vault_db';
const VAULT_IDB_STORE = 'vault';
const VAULT_IDB_KEY = 'latest';

function openVaultIDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) {
        if (db) {
          try {
            db.close();
          } catch {
            // Ignore
          }
        }
        return;
      }
      settled = true;
      window.clearTimeout(timer);
      resolve(db);
    };
    const timer = window.setTimeout(() => finish(null), 2000);
    try {
      const req = window.indexedDB.open(VAULT_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(VAULT_IDB_STORE)) {
          db.createObjectStore(VAULT_IDB_STORE);
        }
      };
      req.onsuccess = () => finish(req.result);
      req.onerror = () => finish(null);
      req.onblocked = () => finish(null);
    } catch {
      finish(null);
    }
  });
}

export async function saveVaultToIndexedDB(json: string): Promise<void> {
  const db = await openVaultIDB();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, 2000);
      const tx = db.transaction(VAULT_IDB_STORE, 'readwrite');
      tx.objectStore(VAULT_IDB_STORE).put(json, VAULT_IDB_KEY);
      tx.oncomplete = () => {
        window.clearTimeout(timer);
        resolve();
      };
      tx.onerror = () => {
        window.clearTimeout(timer);
        resolve();
      };
      tx.onabort = () => {
        window.clearTimeout(timer);
        resolve();
      };
    });
  } catch {
    // Ignore IDB errors
  } finally {
    try {
      db.close();
    } catch {
      // Ignore
    }
  }
}

export async function loadVaultFromIndexedDB(): Promise<string | null> {
  const db = await openVaultIDB();
  if (!db) return null;
  try {
    return await new Promise<string | null>((resolve) => {
      const timer = window.setTimeout(() => resolve(null), 2000);
      const tx = db.transaction(VAULT_IDB_STORE, 'readonly');
      const req = tx.objectStore(VAULT_IDB_STORE).get(VAULT_IDB_KEY);
      req.onsuccess = () => {
        window.clearTimeout(timer);
        const val = req.result;
        resolve(typeof val === 'string' && val.trim().length > 0 ? val : null);
      };
      req.onerror = () => {
        window.clearTimeout(timer);
        resolve(null);
      };
    });
  } catch {
    return null;
  } finally {
    try {
      db.close();
    } catch {
      // Ignore
    }
  }
}
