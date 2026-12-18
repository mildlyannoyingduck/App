import { SeriesTemplate, StudyTask, SubjectId, TimetableSlot } from '../types';
import { resolveSlotSessionKind, SESSION_KIND_META } from '../data/previewData';
import { getEffectiveDurationMinutes } from './timeUtils';

export const BUILTIN_SERIES_TEMPLATES: SeriesTemplate[] = [
  {
    id: 'tpl-chem-cover',
    name: 'Missed Lesson Cover (Full Mix)',
    description: 'Watch missed recording at speed, consolidate revision notes, then drill questions.',
    isBuiltIn: true,
    defaultSessionMins: 60,
    sessions: [
      {
        titleSuffix: 'Watch {unit} Recording',
        sessionKind: 'recording',
        durationMins: 120,
        checklist: ['Watch full explanation & pause to copy derivations', 'Flag tough spots'],
      },
      {
        titleSuffix: 'Consolidate {unit} Revision Notes',
        sessionKind: 'revision',
        durationMins: 45,
        dependsOnIndex: 0,
        checklist: ['Write concise 1-page summary', 'Verify key equations & definitions'],
      },
      {
        titleSuffix: '{unit} Tute & Past Questions',
        sessionKind: 'questions',
        durationMins: 60,
        dependsOnIndex: 1,
        checklist: ['Complete 10 MCQs timed', 'Attempt 2 structured questions'],
      },
    ],
    backlog: ['Cross-check marking scheme', 'Update syllabus unit mastery'],
  },
  {
    id: 'tpl-past-paper-cycle',
    name: 'Weekly Past-Paper Cycle',
    description: 'Timed full paper sitting followed by structured marking review and weak-spot drill.',
    isBuiltIn: true,
    defaultSessionMins: 90,
    sessions: [
      {
        titleSuffix: '{chapter} Timed Paper Sitting',
        sessionKind: 'questions',
        durationMins: 120,
        checklist: ['Part I MCQs strict timing', 'Part II structured + essay'],
      },
      {
        titleSuffix: '{chapter} Marking & Error Log',
        sessionKind: 'discussion',
        durationMins: 60,
        dependsOnIndex: 0,
        checklist: ['Self-mark with official scheme', 'List careless vs concept errors'],
      },
      {
        titleSuffix: '{chapter} Weak-Spot Fix',
        sessionKind: 'revision',
        durationMins: 45,
        dependsOnIndex: 1,
        checklist: ['Re-do missed questions unseen'],
      },
    ],
  },
  {
    id: 'tpl-chapter-pipeline',
    name: 'Chapter Mastery Pipeline',
    description: 'Theory deep-dive → active summary → mixed practice questions.',
    isBuiltIn: true,
    defaultSessionMins: 60,
    sessions: [
      {
        titleSuffix: '{unit} Theory Deep-Dive',
        sessionKind: 'study',
        durationMins: 75,
        checklist: ['Read core theory & annotate mechanisms'],
      },
      {
        titleSuffix: '{unit} Recall & Formula Sheet',
        sessionKind: 'revision',
        durationMins: 45,
        dependsOnIndex: 0,
        checklist: ['Active blank-page recall', 'Highlight examiner traps'],
      },
      {
        titleSuffix: '{unit} Problem Set',
        sessionKind: 'questions',
        durationMins: 60,
        dependsOnIndex: 1,
        checklist: ['Solve mixed-difficulty questions'],
      },
    ],
  },
  {
    id: 'tpl-recordings-binge',
    name: 'Recordings Catch-Up Binge',
    description: 'Back-to-back high-speed recording blocks + fast closing summary.',
    isBuiltIn: true,
    defaultSessionMins: 120,
    sessions: [
      {
        titleSuffix: '{class} Recording Part 1',
        sessionKind: 'recording',
        durationMins: 120,
      },
      {
        titleSuffix: '{class} Recording Part 2',
        sessionKind: 'recording',
        durationMins: 120,
        dependsOnIndex: 0,
      },
      {
        titleSuffix: '{class} Wrap-Up Revision',
        sessionKind: 'revision',
        durationMins: 45,
        dependsOnIndex: 1,
      },
    ],
  },
  {
    id: 'tpl-homework-sprint',
    name: 'Homework & Tute Sprint',
    description: 'Fast focused execution sprint for pending tutes and class assignments.',
    isBuiltIn: true,
    defaultSessionMins: 60,
    sessions: [
      {
        titleSuffix: '{class} Quick Formula Warm-up',
        sessionKind: 'revision',
        durationMins: 30,
      },
      {
        titleSuffix: '{class} Tute Execution',
        sessionKind: 'questions',
        durationMins: 90,
        dependsOnIndex: 0,
      },
    ],
  },
];

export function applyTemplateVariables(
  raw: string,
  vars: { chapter?: string; unit?: string; className?: string },
): string {
  return raw
    .replace(/\{chapter\}/gi, vars.chapter?.trim() || 'Chapter')
    .replace(/\{unit\}/gi, vars.unit?.trim() || 'Unit')
    .replace(/\{class\}/gi, vars.className?.trim() || 'Class')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildTemplateFromSeries(
  task: StudyTask,
  sessions: TimetableSlot[],
  customName?: string,
): SeriesTemplate {
  const sorted = [...sessions].sort(
    (a, b) => (a.seriesOrder ?? a.seriesDayIndex ?? 999) - (b.seriesOrder ?? b.seriesDayIndex ?? 999),
  );
  const idToIndex = new Map<string, number>();
  sorted.forEach((s, idx) => idToIndex.set(s.id, idx));

  return {
    id: `tpl-user-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: customName?.trim() || `${task.title} Template`,
    description: `${sorted.length} sessions · Saved from ${task.title}`,
    isBuiltIn: false,
    subject: task.subject as SubjectId,
    defaultSessionMins: task.defaultSessionMins || 60,
    sessions: sorted.map((s, idx) => {
      const kind = resolveSlotSessionKind(s);
      const depId = s.dependsOn?.[0];
      const depIdx = depId ? idToIndex.get(depId) : undefined;
      return {
        titleSuffix: s.title || `${SESSION_KIND_META[kind].label} ${idx + 1}`,
        sessionKind: kind,
        durationMins: Math.max(15, getEffectiveDurationMinutes(s) || task.defaultSessionMins || 60),
        dependsOnIndex: typeof depIdx === 'number' && depIdx < idx ? depIdx : undefined,
        checklist: (s.checklist ?? []).map((c) => c.text),
      };
    }),
    backlog: (task.checklist ?? []).map((c) => c.text),
  };
}
