import { MissedLessonItem, StudyTask, TimetableSlot, UndoEntry } from '../types';

const MAX_UNDO_ENTRIES = 20;

export function createUndoEntry(
  label: string,
  state: {
    slots: TimetableSlot[];
    tasks: StudyTask[];
    missedItems: MissedLessonItem[];
    unitCoveredMap: Record<string, boolean>;
  },
): UndoEntry {
  return {
    id: `undo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label,
    timestampMs: Date.now(),
    slots: state.slots.map((s) => ({
      ...s,
      checklist: s.checklist ? s.checklist.map((c) => ({ ...c })) : undefined,
      dependsOn: s.dependsOn ? [...s.dependsOn] : undefined,
      skippedDates: s.skippedDates ? [...s.skippedDates] : undefined,
    })),
    tasks: state.tasks.map((t) => ({
      ...t,
      checklist: (t.checklist ?? []).map((c) => ({ ...c })),
    })),
    missedItems: state.missedItems.map((m) => ({ ...m })),
    unitCoveredMap: { ...state.unitCoveredMap },
  };
}

export function pushUndoEntry(stack: UndoEntry[], entry: UndoEntry): UndoEntry[] {
  return [entry, ...stack].slice(0, MAX_UNDO_ENTRIES);
}

export function popUndoEntry(stack: UndoEntry[]): {
  entry: UndoEntry | null;
  remaining: UndoEntry[];
} {
  if (stack.length === 0) return { entry: null, remaining: [] };
  const [entry, ...remaining] = stack;
  return { entry, remaining };
}
