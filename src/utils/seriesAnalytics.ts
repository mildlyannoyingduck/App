import {
  DayCompletionLog,
  SeriesRarity,
  StudyChecklistItem,
  StudyTask,
  SubjectId,
  TimetableSlot,
} from '../types';
import { addDaysISO, getMondayISOForDate, getTodayISO, parseISODateLocal } from './dateUtils';
import { countChecklistProgress } from './checklistUtils';
import { getEffectiveDurationMinutes } from './timeUtils';

export interface SeriesMomentumMetrics {
  totalSessions: number;
  completedSessions: number;
  queuedSessions: number;
  scheduledSessions: number;
  sessionPct: number;
  checklistTotal: number;
  checklistDone: number;
  checklistPct: number;
  completedMinutes: number;
  plannedMinutes: number;
  targetMinutes: number;
  remainingMinutes: number;
  avgSessionsPerWeek: number;
  weeklyVelocity: number[]; // 4 weekly bars (oldest -> newest)
  projectedFinishISO: string | null;
  daysVsDeadline: number | null; // negative = early, positive = late, 0 = exact
  paceStatus: 'done' | 'ahead' | 'on-pace' | 'behind' | 'idle';
  paceLabel: string;
  tMinusDays: number | null;
  tMinusLabel: string | null;
  tMinusTone: 'none' | 'calm' | 'amber' | 'red';
  rarity: SeriesRarity;
  rarityColorClass: string;
  streakCount: number;
}

export function computeSeriesRarity(totalSessions: number, targetMins: number): SeriesRarity {
  if (totalSessions >= 11 || targetMins >= 600) return 'Legendary';
  if (totalSessions >= 7 || targetMins >= 360) return 'Epic';
  if (totalSessions >= 5 || targetMins >= 240) return 'Rare';
  if (totalSessions >= 3 || targetMins >= 120) return 'Uncommon';
  return 'Common';
}

export function getRarityColorClass(rarity: SeriesRarity): string {
  switch (rarity) {
    case 'Legendary':
      return 'text-amber-600 dark:text-amber-300 bg-amber-500/15 border-amber-500/40';
    case 'Epic':
      return 'text-violet-700 dark:text-violet-300 bg-violet-500/15 border-violet-500/40';
    case 'Rare':
      return 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/15 border-cyan-500/40';
    case 'Uncommon':
      return 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/40';
    default:
      return 'text-slate-700 dark:text-slate-300 bg-slate-500/12 border-slate-500/30';
  }
}

export function isSessionDoneForSeries(
  slot: TimetableSlot,
  dailyLogs: Record<string, DayCompletionLog>,
): boolean {
  if (!slot) return false;
  if (slot.isCompleted) return true;
  const safeLogs = dailyLogs ?? {};
  if (slot.specificDateISO) {
    return Boolean(safeLogs[slot.specificDateISO]?.completedSlotIds?.includes(slot.id));
  }
  return Object.values(safeLogs).some((l) => Boolean(l?.completedSlotIds?.includes(slot.id)));
}

export function evaluateSeriesMomentum(params: {
  task: StudyTask;
  sessions: TimetableSlot[];
  dailyLogs: Record<string, DayCompletionLog>;
  todayISO?: string;
}): SeriesMomentumMetrics {
  const { task, sessions, dailyLogs } = params;
  const todayISO = params.todayISO ?? getTodayISO();

  const sorted = [...sessions].sort(
    (a, b) => (a.seriesOrder ?? a.seriesDayIndex ?? 999) - (b.seriesOrder ?? b.seriesDayIndex ?? 999),
  );
  const totalSessions = Math.max(sorted.length, task.plannedDays ?? 1, 1);

  let completedSessions = 0;
  let queuedSessions = 0;
  let scheduledSessions = 0;
  let checklistDone = 0;
  let checklistTotal = 0;
  let completedMinutes = 0;
  let plannedMinutes = 0;

  // Weekly velocity over past 4 weeks
  const currentMonday = getMondayISOForDate(todayISO);
  const weekBuckets = [0, 0, 0, 0]; // index 3 = current week, 0 = 3 weeks ago
  const weekStarts = [
    addDaysISO(currentMonday, -21),
    addDaysISO(currentMonday, -14),
    addDaysISO(currentMonday, -7),
    currentMonday,
  ];

  let streakCount = task.seriesStreakCount ?? 0;
  let consecutiveTrailing = 0;

  for (const s of sorted) {
    const dur = Math.max(15, getEffectiveDurationMinutes(s) || task.defaultSessionMins || 60);
    plannedMinutes += dur;
    const done = isSessionDoneForSeries(s, dailyLogs);
    if (done) {
      completedSessions += 1;
      completedMinutes += dur;
      consecutiveTrailing += 1;

      const completionDate =
        s.specificDateISO ??
        Object.values(dailyLogs ?? {}).find((l) => l?.completedSlotIds?.includes(s.id))?.dateISO ??
        todayISO;
      const mon = getMondayISOForDate(completionDate);
      const wIdx = weekStarts.indexOf(mon);
      if (wIdx >= 0) weekBuckets[wIdx] += 1;
    } else {
      consecutiveTrailing = 0;
      if (s.isUnscheduled) queuedSessions += 1;
      else scheduledSessions += 1;
    }

    const sProg = countChecklistProgress(s.checklist);
    checklistTotal += sProg.total;
    checklistDone += sProg.done;
  }

  const tProg = countChecklistProgress(task.checklist);
  checklistTotal += tProg.total;
  checklistDone += tProg.done;

  streakCount = Math.max(streakCount, consecutiveTrailing);
  const targetMinutes = Math.max(plannedMinutes, task.targetMinutes ?? plannedMinutes);
  const remainingMinutes = Math.max(0, targetMinutes - completedMinutes);
  const sessionPct = totalSessions > 0 ? Math.round((completedSessions / totalSessions) * 100) : 0;
  const checklistPct =
    checklistTotal > 0 ? Math.round((checklistDone / checklistTotal) * 100) : sessionPct;

  const activeWeeks = Math.max(1, weekBuckets.filter((v) => v > 0).length || 1);
  const totalRecentDone = weekBuckets.reduce((a, b) => a + b, 0);
  const avgSessionsPerWeek =
    completedSessions > 0
      ? Number(Math.max(1, totalRecentDone / activeWeeks).toFixed(1))
      : 0;

  const remainingSessions = Math.max(0, totalSessions - completedSessions);

  const openDatedDates = sorted
    .filter((s) => !isSessionDoneForSeries(s, dailyLogs) && Boolean(s.specificDateISO))
    .map((s) => s.specificDateISO as string)
    .sort();
  const overdueOpenCount = openDatedDates.filter((d) => d < todayISO).length;
  const latestOpenDateISO = openDatedDates[openDatedDates.length - 1] ?? null;

  let projectedFinishISO: string | null = null;
  if (remainingSessions === 0 || task.status === 'completed') {
    projectedFinishISO = todayISO;
  } else if (task.kind === 'revision-loop' && latestOpenDateISO) {
    projectedFinishISO = latestOpenDateISO;
  } else if (avgSessionsPerWeek > 0) {
    const weeksNeeded = remainingSessions / Math.max(0.5, avgSessionsPerWeek);
    const daysNeeded = Math.max(1, Math.ceil(weeksNeeded * 7));
    projectedFinishISO = addDaysISO(todayISO, daysNeeded);
  } else {
    // Assume 2 sessions per week baseline when unstarted
    const daysNeeded = Math.max(1, Math.ceil((remainingSessions / 2) * 7));
    projectedFinishISO = addDaysISO(todayISO, daysNeeded);
  }

  let tMinusDays: number | null = null;
  let tMinusLabel: string | null = null;
  let tMinusTone: SeriesMomentumMetrics['tMinusTone'] = 'none';
  let daysVsDeadline: number | null = null;

  if (task.deadlineISO && task.status !== 'completed') {
    const todayMs = parseISODateLocal(todayISO).getTime();
    const deadMs = parseISODateLocal(task.deadlineISO).getTime();
    tMinusDays = Math.round((deadMs - todayMs) / 86400000);
    if (tMinusDays < 0) {
      tMinusLabel = `${Math.abs(tMinusDays)}d overdue`;
      tMinusTone = 'red';
    } else if (tMinusDays === 0) {
      tMinusLabel = 'Due today';
      tMinusTone = 'red';
    } else if (tMinusDays === 1) {
      tMinusLabel = 'T-1d';
      tMinusTone = 'red';
    } else if (tMinusDays <= 3) {
      tMinusLabel = `T-${tMinusDays}d`;
      tMinusTone = 'amber';
    } else {
      tMinusLabel = `T-${tMinusDays}d`;
      tMinusTone = 'calm';
    }

    if (projectedFinishISO) {
      const projMs = parseISODateLocal(projectedFinishISO).getTime();
      daysVsDeadline = Math.round((projMs - deadMs) / 86400000);
    }
  }

  let paceStatus: SeriesMomentumMetrics['paceStatus'] = 'idle';
  let paceLabel = 'Queued';
  if (task.status === 'completed' || remainingSessions === 0) {
    paceStatus = 'done';
    paceLabel =
      task.kind === 'revision-loop' && remainingSessions > 0 ? 'Cycle Closed' : 'Complete';
  } else if (task.kind === 'revision-loop') {
    if (tMinusDays !== null && tMinusDays < 0) {
      paceStatus = 'behind';
      paceLabel = `Behind · ${Math.abs(tMinusDays)}d overdue`;
    } else if (overdueOpenCount > 0) {
      paceStatus = 'behind';
      paceLabel = `${overdueOpenCount} overdue pass${overdueOpenCount === 1 ? '' : 'es'}`;
    } else {
      paceStatus = 'on-pace';
      paceLabel =
        task.cycleWeekISO && task.deadlineISO
          ? `1-Wk Cycle (${task.recurrencePattern && task.recurrencePattern !== 'none' ? 'Auto-Revive' : 'One-Off'})`
          : '1-Wk Cycle';
    }
  } else if (tMinusDays !== null && tMinusDays < 0) {
    paceStatus = 'behind';
    paceLabel = `Behind · ${Math.abs(tMinusDays)}d overdue`;
  } else if (daysVsDeadline !== null) {
    if (daysVsDeadline <= -1) {
      paceStatus = 'ahead';
      paceLabel = `Ahead · ${Math.abs(daysVsDeadline)}d early`;
    } else if (daysVsDeadline === 0) {
      paceStatus = 'on-pace';
      paceLabel = 'On pace';
    } else {
      paceStatus = 'behind';
      paceLabel = `Behind by ${daysVsDeadline}d`;
    }
  } else if (completedSessions > 0) {
    paceStatus = 'on-pace';
    paceLabel = `${avgSessionsPerWeek}/wk pace`;
  }

  const rarity = computeSeriesRarity(totalSessions, targetMinutes);

  return {
    totalSessions,
    completedSessions,
    queuedSessions,
    scheduledSessions,
    sessionPct,
    checklistTotal,
    checklistDone,
    checklistPct,
    completedMinutes,
    plannedMinutes,
    targetMinutes,
    remainingMinutes,
    avgSessionsPerWeek,
    weeklyVelocity: weekBuckets,
    projectedFinishISO,
    daysVsDeadline,
    paceStatus,
    paceLabel,
    tMinusDays,
    tMinusLabel,
    tMinusTone,
    rarity,
    rarityColorClass: getRarityColorClass(rarity),
    streakCount,
  };
}

export function buildCompressedCatchUpSessions(params: {
  task: StudyTask;
  remainingSessions: TimetableSlot[];
  todayISO?: string;
}): Array<{
  id: string;
  title: string;
  compressedMins: number;
  checklistCount: number;
}> {
  const { task, remainingSessions } = params;
  const todayISO = params.todayISO ?? getTodayISO();
  if (!Array.isArray(remainingSessions) || remainingSessions.length === 0) return [];
  const deadMs = task.deadlineISO ? parseISODateLocal(task.deadlineISO).getTime() : 0;
  const todayMs = parseISODateLocal(todayISO).getTime();
  const daysLeft = deadMs > todayMs ? Math.max(1, Math.round((deadMs - todayMs) / 86400000)) : 2;
  const totalRemMins = remainingSessions.reduce(
    (acc, s) => acc + (getEffectiveDurationMinutes(s) || task.defaultSessionMins || 60),
    0,
  );
  // Compress into max `daysLeft` blocks (at least 45m, uncapped upper bound)
  const targetCount = Math.max(1, Math.min(remainingSessions.length, daysLeft));
  const perSessionMins = Math.max(30, Math.round(totalRemMins / targetCount / 15) * 15);
  const chunks: Array<{
    id: string;
    title: string;
    compressedMins: number;
    checklistCount: number;
  }> = [];
  const groupSize = Math.ceil(remainingSessions.length / targetCount);
  for (let i = 0; i < remainingSessions.length; i += groupSize) {
    const group = remainingSessions.slice(i, i + groupSize);
    chunks.push({
      id: group[0].id,
      title:
        group.length > 1
          ? `${group[0].title} + ${group.length - 1} merged`
          : group[0].title,
      compressedMins: Math.max(perSessionMins, 45),
      checklistCount: group.reduce((sum, g) => sum + (g.checklist?.length ?? 0), 0),
    });
  }
  return chunks;
}

export function getUnfinishedDependencyBlockers(
  session: TimetableSlot,
  allSeriesSessions: TimetableSlot[],
  dailyLogs: Record<string, DayCompletionLog>,
): TimetableSlot[] {
  const deps = session.dependsOn ?? [];
  if (deps.length === 0) return [];
  return allSeriesSessions.filter(
    (s) => deps.includes(s.id) && !isSessionDoneForSeries(s, dailyLogs),
  );
}

export function distributeBacklogEvenly(params: {
  backlog: StudyChecklistItem[];
  targetSessions: TimetableSlot[];
  mode: 'count' | 'minutes';
}): {
  assignments: Record<string, StudyChecklistItem[]>;
  remainingBacklog: StudyChecklistItem[];
} {
  const openItems = params.backlog.filter((b) => !b.done);
  const doneItems = params.backlog.filter((b) => b.done);
  const targets = params.targetSessions;
  if (openItems.length === 0 || targets.length === 0) {
    return { assignments: {}, remainingBacklog: params.backlog };
  }

  const assignments: Record<string, StudyChecklistItem[]> = {};
  targets.forEach((s) => {
    assignments[s.id] = [];
  });

  if (params.mode === 'count') {
    openItems.forEach((item, idx) => {
      const target = targets[idx % targets.length];
      assignments[target.id].push({
        ...item,
        dayIndex: undefined,
      });
    });
  } else {
    // Weighted by session duration
    const weights = targets.map((s) => Math.max(15, getEffectiveDurationMinutes(s) || 60));
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    let cursor = 0;
    targets.forEach((target, tIdx) => {
      const share =
        tIdx === targets.length - 1
          ? openItems.length - cursor
          : Math.round((weights[tIdx] / totalWeight) * openItems.length);
      const slice = openItems.slice(cursor, cursor + Math.max(0, share));
      assignments[target.id] = slice.map((item) => ({ ...item, dayIndex: undefined }));
      cursor += slice.length;
    });
    if (cursor < openItems.length) {
      const last = targets[targets.length - 1];
      openItems.slice(cursor).forEach((item) => {
        assignments[last.id].push({ ...item, dayIndex: undefined });
      });
    }
  }

  return { assignments, remainingBacklog: doneItems };
}

export function getSubjectMasteryTier(
  subject: SubjectId,
  completedSeriesCount: number,
): { title: string; tier: number; nextAt: number } {
  const nounMap: Record<SubjectId, [string, string, string]> = {
    biology: ['Bio Apprentice', 'Cell Strategist', 'Biologist Master'],
    physics: ['Mechanics Apprentice', 'Field Theorist', 'Physicist Sovereign'],
    chemistry: ['Lab Initiate', 'Reaction Architect', 'Alchemist Master'],
    other: ['Scholar Initiate', 'Polymath', 'Grand Scholar'],
  };
  const labels = nounMap[subject] ?? nounMap.other;
  if (completedSeriesCount >= 10) return { title: labels[2], tier: 3, nextAt: 10 };
  if (completedSeriesCount >= 5) return { title: labels[1], tier: 2, nextAt: 10 };
  if (completedSeriesCount >= 2) return { title: labels[0], tier: 1, nextAt: 5 };
  return { title: 'Novice', tier: 0, nextAt: 2 };
}
