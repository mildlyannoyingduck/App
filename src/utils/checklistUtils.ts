import { StudyChecklistItem, StudySubtaskItem } from '../types';

/**
 * Expands shorthand ranges like "Q1-Q9", "1-9", "q1 - q5", or comma-separated
 * lists like "Q1, Q2, Q3" into individual subtask labels.
 */
export function parseSubtaskInputList(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // Match range patterns like "Q1-Q9", "Q 1 - Q 9", "1-9", "Part 1-5"
  const rangeMatch = trimmed.match(/^(.*?)(\d+)\s*[-–to]+\s*\1?(\d+)$/i);
  if (rangeMatch) {
    const prefix = rangeMatch[1];
    const startNum = Number(rangeMatch[2]);
    const endNum = Number(rangeMatch[3]);
    if (
      Number.isInteger(startNum) &&
      Number.isInteger(endNum) &&
      endNum >= startNum &&
      endNum - startNum >= 1 &&
      endNum - startNum <= 50
    ) {
      const out: string[] = [];
      for (let n = startNum; n <= endNum; n++) {
        out.push(`${prefix}${n}`.trim());
      }
      return out;
    }
  }

  // Match comma-separated list (if more than one non-empty entry)
  if (trimmed.includes(',')) {
    const parts = trimmed
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 1) return parts;
  }

  return [trimmed];
}

export function countChecklistProgress(items: StudyChecklistItem[] | undefined): {
  total: number;
  done: number;
  parentTotal: number;
  parentDone: number;
} {
  if (!items || items.length === 0) {
    return { total: 0, done: 0, parentTotal: 0, parentDone: 0 };
  }
  let total = 0;
  let done = 0;
  let parentDone = 0;
  for (const item of items) {
    const subs = item.subtasks ?? [];
    if (subs.length > 0) {
      total += subs.length;
      const subDone = subs.filter((s) => s.done).length;
      done += subDone;
      if (item.done || subDone === subs.length) parentDone += 1;
    } else {
      total += 1;
      if (item.done) {
        done += 1;
        parentDone += 1;
      }
    }
  }
  return { total, done, parentTotal: items.length, parentDone };
}

export function collectChecklistLeafStates(
  items: StudyChecklistItem[] | undefined,
): Array<{ key: string; label: string; done: boolean }> {
  if (!items || items.length === 0) return [];
  const out: Array<{ key: string; label: string; done: boolean }> = [];
  for (const item of items) {
    const subs = item.subtasks ?? [];
    if (subs.length > 0) {
      for (const sub of subs) {
        out.push({
          key: `${item.id}::sub::${sub.id}`,
          label: `${item.text} · ${sub.text}`,
          done: sub.done,
        });
      }
    } else {
      out.push({
        key: item.id,
        label: item.text,
        done: item.done,
      });
    }
  }
  return out;
}

export function toggleParentChecklistItem(
  items: StudyChecklistItem[],
  itemId: string,
): StudyChecklistItem[] {
  return items.map((c) => {
    if (c.id !== itemId) return c;
    const nextDone = !c.done;
    return {
      ...c,
      done: nextDone,
      subtasks: c.subtasks?.map((s) => ({ ...s, done: nextDone })),
    };
  });
}

export function toggleSubtaskItem(
  items: StudyChecklistItem[],
  parentId: string,
  subId: string,
): StudyChecklistItem[] {
  return items.map((c) => {
    if (c.id !== parentId) return c;
    const nextSubs = (c.subtasks ?? []).map((s) =>
      s.id === subId ? { ...s, done: !s.done } : s,
    );
    const allDone = nextSubs.length > 0 ? nextSubs.every((s) => s.done) : c.done;
    return {
      ...c,
      done: allDone,
      subtasks: nextSubs,
    };
  });
}

export function addSubtasksToParent(
  items: StudyChecklistItem[],
  parentId: string,
  rawInput: string,
): StudyChecklistItem[] {
  const labels = parseSubtaskInputList(rawInput);
  if (labels.length === 0) return items;
  const now = Date.now();
  return items.map((c) => {
    if (c.id !== parentId) return c;
    const existing = c.subtasks ?? [];
    const created: StudySubtaskItem[] = labels.map((text, idx) => ({
      id: `sub-${now}-${existing.length + idx}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      done: false,
    }));
    const nextSubs = [...existing, ...created];
    return {
      ...c,
      done: nextSubs.every((s) => s.done),
      subtasks: nextSubs,
    };
  });
}

export function removeSubtaskFromParent(
  items: StudyChecklistItem[],
  parentId: string,
  subId: string,
): StudyChecklistItem[] {
  return items.map((c) => {
    if (c.id !== parentId) return c;
    const nextSubs = (c.subtasks ?? []).filter((s) => s.id !== subId);
    return {
      ...c,
      done: nextSubs.length > 0 ? nextSubs.every((s) => s.done) : c.done,
      subtasks: nextSubs.length > 0 ? nextSubs : undefined,
    };
  });
}

export function resetAllChecklistItems(
  items: StudyChecklistItem[],
): StudyChecklistItem[] {
  return items.map((c) => ({
    ...c,
    done: false,
    subtasks: c.subtasks?.map((s) => ({ ...s, done: false })),
  }));
}

export function moveChecklistTaskBetweenLists(
  source: StudyChecklistItem[],
  target: StudyChecklistItem[],
  taskId: string,
): { nextSource: StudyChecklistItem[]; nextTarget: StudyChecklistItem[]; moved: StudyChecklistItem | null } {
  const found = source.find((c) => c.id === taskId);
  if (!found) {
    return { nextSource: source, nextTarget: target, moved: null };
  }
  const nextSource = source.filter((c) => c.id !== taskId);
  const alreadyInTarget = target.some((c) => c.id === taskId);
  const nextTarget = alreadyInTarget ? target : [...target, found];
  return { nextSource, nextTarget, moved: found };
}

function normalizeParentGroupKey(text: string): string {
  return text
    .replace(/\s*\(cont\.?\)\s*$/i, '')
    .trim()
    .toLowerCase();
}

export function moveSubtaskBetweenLists(
  source: StudyChecklistItem[],
  target: StudyChecklistItem[],
  sourceParentId: string,
  subId: string,
): {
  nextSource: StudyChecklistItem[];
  nextTarget: StudyChecklistItem[];
  movedSub: StudySubtaskItem | null;
} {
  const sourceParent = source.find((c) => c.id === sourceParentId);
  const sub = sourceParent?.subtasks?.find((s) => s.id === subId);
  if (!sourceParent || !sub) {
    return { nextSource: source, nextTarget: target, movedSub: null };
  }

  // Remove sub from sourceParent; drop sourceParent if it has no remaining subtasks
  const remainingSourceSubs = (sourceParent.subtasks ?? []).filter((s) => s.id !== subId);
  const nextSource: StudyChecklistItem[] = [];
  for (const item of source) {
    if (item.id !== sourceParentId) {
      nextSource.push(item);
    } else if (remainingSourceSubs.length > 0) {
      nextSource.push({
        ...item,
        done: remainingSourceSubs.every((s) => s.done),
        subtasks: remainingSourceSubs,
      });
    }
  }

  // Find matching parent in target (exact id, continuation id, or normalized title)
  const normKey = normalizeParentGroupKey(sourceParent.text);
  const existingTargetIdx = target.findIndex(
    (c) =>
      c.id === sourceParent.id ||
      c.id === `${sourceParent.id}-cont` ||
      normalizeParentGroupKey(c.text) === normKey,
  );

  let nextTarget: StudyChecklistItem[];
  if (existingTargetIdx >= 0) {
    nextTarget = target.map((c, idx) => {
      if (idx !== existingTargetIdx) return c;
      const mergedSubs = [...(c.subtasks ?? []), sub];
      return {
        ...c,
        done: mergedSubs.every((s) => s.done),
        subtasks: mergedSubs,
      };
    });
  } else {
    const baseTitle = sourceParent.text.replace(/\s*\(cont\.?\)\s*$/i, '').trim();
    const contParent: StudyChecklistItem = {
      id: `${sourceParent.id}-cont-${Date.now().toString(36)}`,
      text: `${baseTitle} (cont.)`,
      done: sub.done,
      subtasks: [sub],
    };
    nextTarget = [...target, contParent];
  }

  return { nextSource, nextTarget, movedSub: sub };
}
