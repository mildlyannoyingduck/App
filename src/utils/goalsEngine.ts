import {
  DayCompletionLog,
  FridayAnchor,
  FridayWeekOverrides,
  GoalTimeframe,
  PaperEntry,
  StudyGoal,
  StudyTask,
  TimetableSlot,
} from '../types';
import { diffDaysISO, getMondayISOForDate } from './dateUtils';
import { computeStudyRecords, DayRecordEntry } from './studyRecords';

const GOALS_STORAGE_KEY = 'thisweek_study_goals_v1';

export function loadStudyGoals(): StudyGoal[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GOALS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (g): g is StudyGoal =>
        Boolean(g && typeof g === 'object' && typeof g.id === 'string' && typeof g.title === 'string'),
    );
  } catch {
    return [];
  }
}

export function saveStudyGoals(goals: StudyGoal[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(goals));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function getGoalPeriodKey(timeframe: GoalTimeframe, todayISO: string): string {
  switch (timeframe) {
    case 'daily':
      return todayISO;
    case 'weekly':
      return `wk:${getMondayISOForDate(todayISO)}`;
    case 'monthly':
      return `mo:${todayISO.slice(0, 7)}`;
    case 'deadline':
    case 'all-time':
      return 'once';
  }
}

export interface EvaluatedGoal {
  goal: StudyGoal;
  currentValue: number;
  targetValue: number;
  progressPct: number;
  isComplete: boolean;
  periodKey: string;
  rewardClaimed: boolean;
  canClaimReward: boolean;
  daysLeft: number | null;
  progressDisplay: string;
  timeframeLabel: string;
  scopeHint: string;
}

export interface GoalsSummary {
  activeCount: number;
  completedCount: number;
  claimableCount: number;
  topLabel?: string;
  topPct?: number;
}

function getDayMetricHours(
  day: DayRecordEntry,
  scope: StudyGoal['hoursScope'],
  subject: StudyGoal['subject'],
): number {
  const hasSubjectFilter = Boolean(subject && subject !== 'all');
  if (hasSubjectFilter) {
    let mins = 0;
    for (const s of day.sessions) {
      if (s.subject !== subject) continue;
      if (scope === 'class' && s.category !== 'class') continue;
      if (scope === 'self-study' && s.category === 'class') continue;
      mins += s.minutes;
    }
    return mins / 60;
  }
  if (scope === 'class') return day.classMins / 60;
  if (scope === 'self-study') return day.selfMins / 60;
  return day.totalMins / 60;
}

function isDateInGoalRange(
  dateISO: string,
  goal: StudyGoal,
  todayISO: string,
  mondayISO: string,
): boolean {
  switch (goal.timeframe) {
    case 'daily':
      return dateISO === todayISO;
    case 'weekly':
      return dateISO >= mondayISO && dateISO <= todayISO;
    case 'monthly':
      return dateISO.slice(0, 7) === todayISO.slice(0, 7);
    case 'deadline':
      if (goal.createdAtISO && dateISO < goal.createdAtISO) return false;
      if (goal.deadlineISO && dateISO > goal.deadlineISO) return false;
      return true;
    case 'all-time':
      return true;
  }
}

export function formatGoalValue(val: number, unitLabel: string): string {
  const rounded = Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\.0$/, '');
  return `${rounded}${unitLabel}`;
}

export function getTimeframeLabel(timeframe: GoalTimeframe): string {
  switch (timeframe) {
    case 'daily':
      return 'Daily';
    case 'weekly':
      return 'Weekly';
    case 'monthly':
      return 'Monthly';
    case 'deadline':
      return 'Deadline';
    case 'all-time':
      return 'All-Time';
  }
}

export function evaluateStudyGoals(params: {
  goals: StudyGoal[];
  todayISO: string;
  slots: TimetableSlot[];
  dailyLogs: Record<string, DayCompletionLog>;
  papers: PaperEntry[];
  tasks: StudyTask[];
  streakDays: number;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
}): EvaluatedGoal[] {
  const {
    goals,
    todayISO,
    slots,
    dailyLogs,
    papers,
    tasks,
    streakDays,
    fridayAnchor,
    fridayOverrides,
  } = params;

  if (goals.length === 0) return [];

  const records = computeStudyRecords(
    todayISO,
    slots,
    dailyLogs,
    papers,
    fridayAnchor,
    fridayOverrides,
  );
  const mondayISO = getMondayISOForDate(todayISO);

  return goals.map((goal) => {
    const periodKey = getGoalPeriodKey(goal.timeframe, todayISO);
    const targetValue = Math.max(0.1, goal.targetValue);
    let currentValue = 0;
    let scopeHint = '';

    if (goal.type === 'hours') {
      const scope = goal.hoursScope ?? 'total';
      const scopeName =
        scope === 'class'
          ? 'Class Hours'
          : scope === 'self-study'
            ? 'Self-Study'
            : 'Total Hours';
      const subjName =
        goal.subject && goal.subject !== 'all'
          ? `${goal.subject.charAt(0).toUpperCase()}${goal.subject.slice(1)} · `
          : '';
      scopeHint = `${subjName}${scopeName}`;

      let sumHours = 0;
      for (const d of records.allDays) {
        if (!isDateInGoalRange(d.dateISO, goal, todayISO, mondayISO)) continue;
        sumHours += getDayMetricHours(d, scope, goal.subject);
      }
      currentValue = Math.round(sumHours * 10) / 10;
    } else if (goal.type === 'papers') {
      const metric = goal.paperMetric ?? 'count';
      const matching = papers.filter((p) => {
        if (goal.subject && goal.subject !== 'all' && p.subject !== goal.subject) return false;
        return isDateInGoalRange(p.date, goal, todayISO, mondayISO);
      });
      if (metric === 'avg-score') {
        const scored = matching.filter((p) => typeof p.combinedPercent === 'number' && p.combinedPercent > 0);
        currentValue =
          scored.length > 0
            ? Math.round(
                scored.reduce((sum, p) => sum + p.combinedPercent, 0) / scored.length,
              )
            : 0;
        scopeHint = scored.length > 0 ? `Avg of ${scored.length} papers` : 'No scored papers yet';
      } else {
        currentValue = matching.length;
        const subjName =
          goal.subject && goal.subject !== 'all'
            ? `${goal.subject.charAt(0).toUpperCase()}${goal.subject.slice(1)} papers`
            : 'All past papers';
        scopeHint = subjName;
      }
    } else if (goal.type === 'streak') {
      currentValue = Math.max(0, Math.round(streakDays));
      scopeHint = 'Active study streak';
    } else if (goal.type === 'series') {
      const linked = tasks.find((t) => t.id === goal.linkedTaskId);
      if (linked && Array.isArray(linked.checklist) && linked.checklist.length > 0) {
        const done = linked.checklist.filter((item) => item.done).length;
        const total = linked.checklist.length;
        currentValue = done;
        scopeHint = `${linked.title} (${done}/${total})`;
        const effectiveTarget = Math.max(1, total);
        const pct = Math.min(100, Math.round((done / effectiveTarget) * 100));
        const isComplete = done >= effectiveTarget;
        const rewardClaimed = Boolean(goal.claimedPeriodKeys?.includes(periodKey));
        const canClaimReward =
          isComplete && !rewardClaimed && Boolean(goal.rewardCashUsd && goal.rewardCashUsd > 0);
        const daysLeft =
          goal.deadlineISO ? diffDaysISO(todayISO, goal.deadlineISO) : null;
        return {
          goal,
          currentValue,
          targetValue: effectiveTarget,
          progressPct: pct,
          isComplete,
          periodKey,
          rewardClaimed,
          canClaimReward,
          daysLeft,
          progressDisplay: `${done} / ${effectiveTarget} sessions`,
          timeframeLabel: getTimeframeLabel(goal.timeframe),
          scopeHint,
        };
      }
      scopeHint = linked ? linked.title : 'Series unavailable';
      currentValue = 0;
    } else {
      currentValue = Math.max(0, goal.currentManualValue ?? 0);
      scopeHint = 'Custom tracker';
    }

    const progressPct = Math.min(100, Math.round((currentValue / targetValue) * 100));
    const isComplete = currentValue >= targetValue;
    const rewardClaimed = Boolean(goal.claimedPeriodKeys?.includes(periodKey));
    const canClaimReward =
      isComplete && !rewardClaimed && Boolean(goal.rewardCashUsd && goal.rewardCashUsd > 0);
    const daysLeft = goal.deadlineISO ? diffDaysISO(todayISO, goal.deadlineISO) : null;

    return {
      goal,
      currentValue,
      targetValue,
      progressPct,
      isComplete,
      periodKey,
      rewardClaimed,
      canClaimReward,
      daysLeft,
      progressDisplay: `${formatGoalValue(currentValue, goal.unitLabel)} / ${formatGoalValue(targetValue, goal.unitLabel)}`,
      timeframeLabel: getTimeframeLabel(goal.timeframe),
      scopeHint,
    };
  });
}

export function summarizeGoals(evaluated: EvaluatedGoal[]): GoalsSummary {
  const unarchived = evaluated.filter((e) => !e.goal.archived);
  const active = unarchived.filter((e) => !e.isComplete);
  const completed = unarchived.filter((e) => e.isComplete);
  const claimableCount = unarchived.filter((e) => e.canClaimReward).length;
  const topActive = [...active].sort((a, b) => b.progressPct - a.progressPct)[0];
  return {
    activeCount: active.length,
    completedCount: completed.length,
    claimableCount,
    topLabel: topActive?.goal.title,
    topPct: topActive?.progressPct,
  };
}
