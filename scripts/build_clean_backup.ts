import * as fs from 'fs';
import * as path from 'path';
import {
  FridayAnchor,
  FridayWeekOverrides,
  MissedLessonItem,
  StudyTask,
  TimetableSlot,
} from '../src/types';
import {
  addDaysISO,
  getDayOfWeek,
  parseISODateLocal,
} from '../src/utils/dateUtils';
import {
  getActiveSlotsForExactDate,
  getDayBusyIntervals,
} from '../src/utils/schedulerEngine';
import { toMinutes, toExtendedEndMinutes } from '../src/utils/timeUtils';
import { parseVaultBundleWithReport } from '../src/utils/storage';

const SOURCE_PATH = path.resolve(
  'public/assets/aistudio/ThisWeek-Backup-2026-12-14_1c66ab0f.json',
);
const TARGET_PATH_DEC15 = path.resolve(
  'public/assets/aistudio/ThisWeek-Backup-2026-12-15.json',
);
const TARGET_PATH_DEC14 = path.resolve(
  'public/assets/aistudio/ThisWeek-Backup-2026-12-14.json',
);
const ARTIFACT_PATH_DEC15 = path.resolve(
  '/.aistudio/artifacts/brain/35ee0e95-8ecb-40e2-8385-80241bafc14c/ThisWeek-Backup-2026-12-15.json',
);

const raw = JSON.parse(fs.readFileSync(SOURCE_PATH, 'utf8'));
const baseData = raw.data || raw;

console.log('Loading source backup:', SOURCE_PATH);
console.log('Source slot count:', baseData.slots?.length);
console.log('Source task count:', baseData.tasks?.length);
console.log('Source missed count:', baseData.missedItems?.length);

const TODAY_ISO = '2026-12-15'; // Tuesday Dec 15, 2026

const fridayAnchor: FridayAnchor = baseData.fridayAnchor || {
  mondayISO: '2026-11-23',
  mode: 'bio-week',
};
const fridayOverrides: FridayWeekOverrides = baseData.fridayOverrides || {};
const resolver = { anchor: fridayAnchor, overrides: fridayOverrides };

// Build set of all slot IDs logged completed in dailyLogs
const dailyLogs = baseData.dailyLogs || {};
const loggedCompletedSlotIds = new Set<string>();
for (const log of Object.values(dailyLogs) as Array<{ completedSlotIds?: string[] }>) {
  if (Array.isArray(log.completedSlotIds)) {
    log.completedSlotIds.forEach((id) => loggedCompletedSlotIds.add(id));
  }
}

const isTheoryOrRevisionOrCatchUpClass = (cls: TimetableSlot): boolean => {
  const title = (cls.title || '').toLowerCase();
  const subtitle = (cls.subtitle || '').toLowerCase();
  return !(
    title.includes('paper') ||
    title.includes('disc') ||
    subtitle.includes('paper') ||
    subtitle.includes('discussion')
  );
};

// 1. Clean & upgrade slots while preserving all user progress and travel times
const RECURRING_REVISION_IDS = new Set([
  'cls-tue-phy-rev-5h',
  'cls-wed-chem-rev-4h',
]);

const cleanedSlots: TimetableSlot[] = [];
for (const slot of (baseData.slots || []) as TimetableSlot[]) {
  // Ensure Sunday night Physics Revision class and its recall sessions are completely absent
  if (
    slot.id === 'cls-sun-phy-revision' ||
    slot.sourceClassSlotId === 'cls-sun-phy-revision' ||
    slot.linkedTaskId === 'task-loop-cls-sun-phy-revision' ||
    slot.id.startsWith('slot-rev-cls-sun-phy-revision')
  ) {
    continue;
  }

  let updated: TimetableSlot = { ...slot };

  // Make Tue 5h Physics Revision & Wed 4h Chemistry Revision permanent weekly recurring classes
  if (RECURRING_REVISION_IDS.has(updated.id)) {
    delete updated.specificDateISO;
    updated.isUnscheduled = false;
  }

  // Sync isCompleted: true for specific-date / non-recurring slots present in dailyLogs.completedSlotIds
  // (Keep recurring cls-* slots without global isCompleted so weekly completion continues per-date in dailyLogs)
  if (
    !updated.id.startsWith('cls-') &&
    loggedCompletedSlotIds.has(updated.id) &&
    updated.isCompleted !== true
  ) {
    updated.isCompleted = true;
    if (
      updated.id === 'session-bio-cornell-5' &&
      updated.subtitle &&
      !updated.subtitle.includes('(Completed)')
    ) {
      updated.subtitle = 'Unit 5 Biology · Session 5 (Completed)';
    }
  }

  // Normalize scheduled 10-Hour Physics Recording catch-up slot metadata
  if (updated.id === 'slot-missed-1797177559366') {
    updated.sessionKind = 'recording';
    updated.plannedDurationMins = 600;
    updated.isUnscheduled = false;
    if (updated.isCompleted === undefined) {
      updated.isCompleted = false;
    }
  }

  // Normalize unscheduled Bio Cornell Session 6 default time/day to match Sessions 7-9
  if (updated.id === 'session-bio-cornell-6' && updated.isUnscheduled) {
    updated.day = 'Mon';
    updated.startTime = '18:00';
    updated.endTime = '20:00';
  }

  cleanedSlots.push(updated);
}

// 2. Clean & upgrade tasks
const classById = new Map<string, TimetableSlot>();
for (const s of cleanedSlots) {
  if (s.category === 'class') {
    classById.set(s.id, s);
  }
}

const cleanedTasks: StudyTask[] = [];
const allowedRecallTaskIds = new Set<string>();

for (const task of (baseData.tasks || []) as StudyTask[]) {
  if (
    task.id === 'task-loop-cls-sun-phy-revision' ||
    task.sourceClassSlotId === 'cls-sun-phy-revision'
  ) {
    continue;
  }

  let updated: StudyTask = { ...task };

  if (updated.kind === 'revision-loop') {
    const srcCls = updated.sourceClassSlotId
      ? classById.get(updated.sourceClassSlotId)
      : undefined;
    if (!srcCls || !isTheoryOrRevisionOrCatchUpClass(srcCls)) {
      continue;
    }
    if (
      updated.sourceClassSlotId &&
      RECURRING_REVISION_IDS.has(updated.sourceClassSlotId)
    ) {
      updated.recurrencePattern = 'weekly';
    }
    allowedRecallTaskIds.add(updated.id);
  }

  cleanedTasks.push(updated);
}

// Filter out any orphaned revision-loop slots belonging to non-theory/paper classes
const finalSlots = cleanedSlots.filter((s) => {
  if (
    s.revisionStage &&
    s.linkedTaskId &&
    s.linkedTaskId.startsWith('task-loop-') &&
    !allowedRecallTaskIds.has(s.linkedTaskId)
  ) {
    return false;
  }
  return true;
});

const finalMissedItems: MissedLessonItem[] = [...(baseData.missedItems || [])];

console.log('Final slots count:', finalSlots.length);
console.log('Final tasks count:', finalTasksCount(cleanedTasks));
console.log('Final missed items count:', finalMissedItems.length);

function finalTasksCount(tasks: StudyTask[]) {
  return tasks.length;
}

// Verify travel times on physical classes are preserved
for (const cls of finalSlots.filter((s) => s.id.startsWith('cls-') && s.mode === 'physical')) {
  console.log(
    `Physical class ${cls.id} (${cls.day} ${cls.startTime}-${cls.endTime}): travelBefore=${cls.travelBeforeMins}m, travelAfter=${cls.travelAfterMins}m`,
  );
}

// Verify intra-day conflicts (including physical transit buffers) over 14 days (Dec 15 - Dec 28)
let conflictCount = 0;
for (let offset = 0; offset < 14; offset++) {
  const dISO = addDaysISO(TODAY_ISO, offset);
  const day = getDayOfWeek(parseISODateLocal(dISO));
  const dayActive = getActiveSlotsForExactDate(finalSlots, dISO, resolver);
  const prevActive = getActiveSlotsForExactDate(finalSlots, addDaysISO(dISO, -1), resolver);

  // Pairwise slot overlap check
  for (let i = 0; i < dayActive.length; i++) {
    for (let j = i + 1; j < dayActive.length; j++) {
      const a = dayActive[i];
      const b = dayActive[j];
      const aStart = toMinutes(a.startTime);
      const aEnd = Math.min(1440, toExtendedEndMinutes(a.startTime, a.endTime));
      const bStart = toMinutes(b.startTime);
      const bEnd = Math.min(1440, toExtendedEndMinutes(b.startTime, b.endTime));
      if (aStart < bEnd && aEnd > bStart) {
        conflictCount++;
        console.warn(
          `CONFLICT on ${dISO} (${day}): ${a.id} (${a.startTime}-${a.endTime}) vs ${b.id} (${b.startTime}-${b.endTime})`,
        );
      }
    }
  }

  // Check physical travel buffer overlap against non-physical slots
  const busy = getDayBusyIntervals(dayActive, day, [], prevActive);
  for (const s of dayActive) {
    if (s.mode === 'physical') continue;
    const sStart = toMinutes(s.startTime);
    const sEnd = Math.min(1440, toExtendedEndMinutes(s.startTime, s.endTime));
    for (const b of busy) {
      if (b.kind === 'transit' && sStart < b.endMin && sEnd > b.startMin) {
        conflictCount++;
        console.warn(
          `TRANSIT CONFLICT on ${dISO} (${day}): ${s.id} (${s.startTime}-${s.endTime}) overlaps transit ${b.startMin}-${b.endMin}`,
        );
      }
    }
  }
}

console.log('14-day conflict check completed. Conflicts found:', conflictCount);
if (conflictCount > 0) {
  process.exit(1);
}

// Construct bundle
const backupBundle = {
  app: 'ThisWeek' as const,
  version: 2 as const,
  exportedAtISO: new Date().toISOString(),
  data: {
    slots: finalSlots,
    fridayAnchor,
    fridayOverrides,
    papers: baseData.papers || [],
    dailyLogs,
    tasks: cleanedTasks,
    missedItems: finalMissedItems,
    unitCoveredMap: baseData.unitCoveredMap || {},
    isDark: baseData.isDark !== undefined ? baseData.isDark : true,
    glassTransparency:
      baseData.glassTransparency !== undefined ? baseData.glassTransparency : 0.12,
    calmBackdrop: baseData.calmBackdrop !== undefined ? baseData.calmBackdrop : false,
    progression: baseData.progression,
    studio: baseData.studio,
    seriesTemplates: baseData.seriesTemplates || [],
  },
};

const jsonStr = JSON.stringify(backupBundle, null, 2);
const report = parseVaultBundleWithReport(jsonStr);
if (!report || !report.bundle) {
  console.error('Failed to parse vault bundle report!');
  process.exit(1);
}
const parsed = report.bundle;
console.log(
  'parseVaultBundleWithReport success! Removed legacy revision slots:',
  report.removedLegacyRevisionSlots,
  'tasks:',
  report.removedLegacyRevisionTasks,
);
console.log('Parsed slots:', parsed.data.slots.length);
console.log('Parsed tasks:', parsed.data.tasks.length);
console.log('Parsed missed:', parsed.data.missedItems.length);
console.log('Parsed progression XP:', parsed.data.progression?.xp);
console.log('Parsed progression crystals:', parsed.data.progression?.crystals);
console.log('Parsed progression league:', parsed.data.progression?.currentLeague);

fs.writeFileSync(TARGET_PATH_DEC15, jsonStr, 'utf8');
fs.writeFileSync(TARGET_PATH_DEC14, jsonStr, 'utf8');
fs.mkdirSync(path.dirname(ARTIFACT_PATH_DEC15), { recursive: true });
fs.writeFileSync(ARTIFACT_PATH_DEC15, jsonStr, 'utf8');
console.log(`Saved cleanly to:\n - ${TARGET_PATH_DEC15}\n - ${TARGET_PATH_DEC14}\n - ${ARTIFACT_PATH_DEC15}`);
