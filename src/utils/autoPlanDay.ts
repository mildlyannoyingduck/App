import { isSchoolSlot, SUBJECT_META, SYLLABUS_UNITS } from '../data/previewData';
import {
  DayCompletionLog,
  DayOfWeek,
  FridayAnchor,
  FridayWeekOverrides,
  MissedLessonItem,
  PaperEntry,
  StudyTask,
  SubjectId,
  TaskImportance,
  TimeExclusionWindow,
  TimetableSlot,
} from '../types';
import { getDayOfWeek, getTodayISO, parseISODateLocal } from './dateUtils';
import {
  BusyInterval,
  expandTimeExclusionsToBusyIntervals,
  FridayWeekResolver,
  getDayBusyIntervals,
  isSlotActiveOnDate,
  minutesToHHMM,
  suggestLeastSelfStudyFocus,
} from './schedulerEngine';
import {
  computeDatePureMinutes,
  evaluateDailyStudyGrade,
  GradeTierSpec,
} from './studyGrades';
import { formatTime12h, getDurationMinutes, getEffectiveDurationMinutes, toMinutes } from './timeUtils';

export interface AutoPlanDraftBlock {
  id: string;
  selected: boolean;
  subject: SubjectId;
  title: string;
  subtitle: string;
  reason: string;
  source: 'task' | 'missed' | 'paper' | 'syllabus' | 'balanced-drill';
  day: DayOfWeek;
  dateISO: string;
  startTime: string;
  endTime: string;
  durationMins: number;
  autoBlock: boolean;
  unitId?: string;
  linkedTaskId?: string;
  linkedMissedId?: string;
}

export interface AutoPlanDayResult {
  dateISO: string;
  day: DayOfWeek;
  openWindowTotalMins: number;
  currentSelfMins: number;
  plannedSelfMins: number;
  currentClassMins: number;
  currentGrade: GradeTierSpec;
  projectedGrade: GradeTierSpec;
  projectedTotalSelfMins: number;
  blocks: AutoPlanDraftBlock[];
}

const IMPORTANCE_SCORE: Record<TaskImportance, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

interface CandidateTopic {
  subject: SubjectId;
  title: string;
  subtitle: string;
  reason: string;
  source: AutoPlanDraftBlock['source'];
  preferredDurationMins: number;
  unitId?: string;
  linkedTaskId?: string;
  linkedMissedId?: string;
  priority: number;
}

export function buildAutoPlanForDay(options: {
  dateISO?: string;
  slots: TimetableSlot[];
  tasks: StudyTask[];
  missedItems: MissedLessonItem[];
  papers: PaperEntry[];
  dailyLogs: Record<string, DayCompletionLog>;
  unitCoveredMap: Record<string, boolean>;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  excludedTimeWindows?: TimeExclusionWindow[];
  now?: Date;
}): AutoPlanDayResult {
  const {
    slots,
    tasks,
    missedItems,
    papers,
    dailyLogs,
    unitCoveredMap,
    fridayAnchor,
    fridayOverrides,
    excludedTimeWindows = [],
    now = new Date(),
  } = options;

  const targetDateISO = options.dateISO ?? getTodayISO(now);
  const isToday = targetDateISO === getTodayISO(now);
  const day = getDayOfWeek(parseISODateLocal(targetDateISO));

  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : 'bio-week';

  const activeDaySlots = slots
    .filter((s) => {
      if (s.isUnscheduled) return false;
      const sDay = s.specificDateISO ? getDayOfWeek(parseISODateLocal(s.specificDateISO)) : s.day;
      return sDay === day && isSlotActiveOnDate(s, resolver, targetDateISO);
    })
    .map((s) => (s.specificDateISO ? { ...s, day } : s))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const pure = computeDatePureMinutes(targetDateISO, slots, dailyLogs, papers, resolver);

  let plannedSelfMins = 0;
  let plannedClassMins = 0;
  const scheduledTaskIdsToday = new Set<string>();
  const scheduledMissedIdsToday = new Set<string>();
  const scheduledTitlesToday = new Set<string>();
  const plannedSubjectCountsToday: Record<SubjectId, number> = {
    biology: 0,
    chemistry: 0,
    physics: 0,
    other: 0,
  };

  for (const s of activeDaySlots) {
    const dur = getEffectiveDurationMinutes(s);
    if (s.linkedTaskId) scheduledTaskIdsToday.add(s.linkedTaskId);
    if (s.linkedMissedId) scheduledMissedIdsToday.add(s.linkedMissedId);
    scheduledTitlesToday.add(s.title.trim().toLowerCase());
    if (isSchoolSlot(s)) continue;
    if (s.category === 'class') {
      plannedClassMins += dur;
    } else {
      plannedSelfMins += dur;
      plannedSubjectCountsToday[s.subject] += 1;
    }
  }

  const effectiveClassContext = Math.max(pure.classMins, plannedClassMins);
  const currentGrade = evaluateDailyStudyGrade(pure.selfMins, effectiveClassContext);

  // Determine open self-study gaps across the day respecting physical 2h travel buffers & temporary excluded times
  const excludedBusy = expandTimeExclusionsToBusyIntervals(excludedTimeWindows);
  const busy: BusyInterval[] = getDayBusyIntervals(activeDaySlots, day, excludedBusy);
  const nowMin = isToday ? now.getHours() * 60 + now.getMinutes() + 10 : 5 * 60 + 30;
  const searchStart = Math.max(5 * 60 + 30, Math.ceil(nowMin / 15) * 15);
  const searchEnd = 23 * 60 + 45;

  const freeWindows: { start: number; end: number }[] = [];
  if (searchStart < searchEnd) {
    let cursor = searchStart;
    for (const block of busy) {
      if (block.endMin <= cursor) continue;
      if (block.startMin >= searchEnd) break;
      if (block.startMin > cursor) {
        freeWindows.push({ start: cursor, end: Math.min(block.startMin, searchEnd) });
      }
      const breather = block.kind === 'transit' || block.kind === 'excluded' ? 0 : 10;
      cursor = Math.max(cursor, block.endMin + breather);
    }
    if (cursor < searchEnd) {
      freeWindows.push({ start: cursor, end: searchEnd });
    }
  }

  const cleanWindows = freeWindows.filter((w) => w.end - w.start >= 45);
  const openWindowTotalMins = cleanWindows.reduce((acc, w) => acc + (w.end - w.start), 0);

  // Determine weekly subject priority so Bio / Chem / Phy stay balanced
  const weekFocus = suggestLeastSelfStudyFocus({
    slots,
    tasks,
    missedItems,
    papers,
    unitCoveredMap,
    fridayAnchor,
    fridayOverrides,
    now,
  });
  const subjectRankBonus: Record<SubjectId, number> = {
    biology: 20,
    chemistry: 20,
    physics: 20,
    other: 24,
  };
  weekFocus.selfStudyRankings.forEach((stat, idx) => {
    subjectRankBonus[stat.subject] = idx * 8 + plannedSubjectCountsToday[stat.subject] * 14;
  });

  // Build candidate study pool
  const pool: CandidateTopic[] = [];

  // 1. Active Planner Series, Class Homework & Missed Series
  for (const t of tasks) {
    if (t.status !== 'active' || scheduledTaskIdsToday.has(t.id)) continue;
    const isHomework = t.kind === 'homework';
    const isMissedSeries = t.kind === 'missed';
    const deadlineBonus =
      t.deadlineISO && t.deadlineISO <= targetDateISO
        ? -25
        : t.deadlineISO
          ? isHomework || isMissedSeries
            ? -6
            : 0
          : 12;
    const hwLabel = t.sourceClassTitle ? `Homework · ${t.sourceClassTitle}` : 'Class Homework';
    pool.push({
      subject: t.subject,
      title: isHomework ? `HW: ${t.title}` : isMissedSeries ? `Catch Up: ${t.title}` : t.title,
      subtitle: isHomework
        ? t.deadlineISO
          ? `${hwLabel} · Due ${t.deadlineISO}`
          : hwLabel
        : isMissedSeries
          ? t.deadlineISO
            ? `Missed Catch-Up · Due ${t.deadlineISO}`
            : 'Missed Catch-Up Series'
          : t.deadlineISO
            ? `Series deadline · ${t.importance ?? 'medium'} priority`
            : 'Active study series',
      reason: t.deadlineISO && t.deadlineISO <= targetDateISO
        ? isHomework
          ? 'Homework due today · prioritized first'
          : isMissedSeries
            ? 'Missed catch-up due today'
            : 'Due today · prioritized first'
        : isHomework
          ? 'Saved class homework'
          : isMissedSeries
            ? 'Saved missed catch-up series'
            : 'Open active series in Planner',
      source: 'task',
      preferredDurationMins: Math.max(15, t.defaultSessionMins || 60),
      unitId: t.unitId,
      linkedTaskId: t.id,
      priority:
        IMPORTANCE_SCORE[t.importance ?? 'medium'] * 12 +
        deadlineBonus +
        (isHomework ? -4 : isMissedSeries ? -3 : 0) +
        subjectRankBonus[t.subject],
    });
  }

  // 2. Pending Missed items
  for (const m of missedItems) {
    if (m.status !== 'active' || m.rescheduleLocked || scheduledMissedIdsToday.has(m.id)) continue;
    const missedTitle = `${m.category === 'recording' ? 'Catch Up' : 'HW'}: ${m.title}`;
    if (scheduledTitlesToday.has(missedTitle.toLowerCase())) continue;
    pool.push({
      subject: m.subject,
      title: missedTitle,
      subtitle: 'Pending Missed queue item',
      reason: 'Clears Missed backlog before lock',
      source: 'missed',
      preferredDurationMins: Math.max(15, m.estimatedMins || 60),
      linkedMissedId: m.id,
      priority: 15 + IMPORTANCE_SCORE[m.importance] * 10 + subjectRankBonus[m.subject],
    });
  }

  // 3. Papers needing review
  for (const p of papers) {
    if (p.reviewStatus !== 'needs-review') continue;
    const reviewTitle = `Review: ${p.paperName}`;
    if (scheduledTitlesToday.has(reviewTitle.toLowerCase())) continue;
    pool.push({
      subject: p.subject,
      title: reviewTitle,
      subtitle: `Scored ${p.combinedPercent}% · Mistake audit`,
      reason: 'Converts paper errors into locked marks',
      source: 'paper',
      preferredDurationMins: 60,
      priority: 24 + (p.combinedPercent < 65 ? -8 : 4) + subjectRankBonus[p.subject],
    });
  }

  // 4. Uncovered Syllabus Units & Balanced Drills across Bio, Chem, Phy
  for (const stat of weekFocus.selfStudyRankings) {
    const subj = stat.subject;
    const nextUnit = SYLLABUS_UNITS[subj].find((u) => !unitCoveredMap[u.id]);
    if (nextUnit) {
      const sylTitle = `${SUBJECT_META[subj].short} ${nextUnit.code}: ${nextUnit.title}`;
      if (!scheduledTitlesToday.has(sylTitle.toLowerCase())) {
        pool.push({
          subject: subj,
          title: sylTitle,
          subtitle: `Next uncovered ${SUBJECT_META[subj].name} syllabus unit`,
          reason: `Balances ${SUBJECT_META[subj].name} weekly study`,
          source: 'syllabus',
          preferredDurationMins: 90,
          unitId: nextUnit.id,
          priority: 36 + subjectRankBonus[subj],
        });
      }
    }
    pool.push({
      subject: subj,
      title: `${SUBJECT_META[subj].name} Timed Drill & Recall`,
      subtitle: 'Focused MCQ + Structured Past Paper practice',
      reason: `High-yield ${SUBJECT_META[subj].name} self-study boost`,
      source: 'balanced-drill',
      preferredDurationMins: 60,
      priority: 48 + subjectRankBonus[subj],
    });
  }

  pool.sort((a, b) => a.priority - b.priority);

  // Carve up to 4 clean blocks from today's free windows with 15m breathers between blocks
  const draftedBlocks: AutoPlanDraftBlock[] = [];
  const usedTopicKeys = new Set<string>();
  let previousSubject: SubjectId | null = null;

  for (const win of cleanWindows) {
    let cursor = win.start;
    while (win.end - cursor >= 45 && draftedBlocks.length < 4) {
      const avail = win.end - cursor;
      // Pick best unused candidate avoiding immediate back-to-back same subject when possible
      const unused = pool.filter((item) => {
        const key = `${item.source}:${item.linkedTaskId ?? item.linkedMissedId ?? item.title}`;
        return !usedTopicKeys.has(key);
      });
      if (unused.length === 0) break;

      const varied = unused.find((item) => item.subject !== previousSubject) ?? unused[0];
      const targetDur =
        avail >= varied.preferredDurationMins
          ? varied.preferredDurationMins
          : avail >= 60
            ? 60
            : 45;

      const blockStart = cursor;
      const blockEnd = blockStart + targetDur;
      const key = `${varied.source}:${varied.linkedTaskId ?? varied.linkedMissedId ?? varied.title}`;
      usedTopicKeys.add(key);
      previousSubject = varied.subject;

      draftedBlocks.push({
        id: `auto-day-${targetDateISO}-${draftedBlocks.length}-${blockStart}`,
        selected: true,
        subject: varied.subject,
        title: varied.title,
        subtitle: varied.subtitle,
        reason: `${varied.reason} · ${formatTime12h(minutesToHHMM(blockStart))}`,
        source: varied.source,
        day,
        dateISO: targetDateISO,
        startTime: minutesToHHMM(blockStart),
        endTime: minutesToHHMM(blockEnd),
        durationMins: targetDur,
        autoBlock: true,
        unitId: varied.unitId,
        linkedTaskId: varied.linkedTaskId,
        linkedMissedId: varied.linkedMissedId,
      });

      cursor = blockEnd + 15; // 15-min clean breather
    }
    if (draftedBlocks.length >= 4) break;
  }

  const addedSelfMins = draftedBlocks.reduce((acc, b) => acc + b.durationMins, 0);
  const projectedTotalSelfMins = Math.max(pure.selfMins, plannedSelfMins) + addedSelfMins;
  const projectedGrade = evaluateDailyStudyGrade(projectedTotalSelfMins, effectiveClassContext);

  return {
    dateISO: targetDateISO,
    day,
    openWindowTotalMins,
    currentSelfMins: pure.selfMins,
    plannedSelfMins,
    currentClassMins: effectiveClassContext,
    currentGrade,
    projectedGrade,
    projectedTotalSelfMins,
    blocks: draftedBlocks,
  };
}
