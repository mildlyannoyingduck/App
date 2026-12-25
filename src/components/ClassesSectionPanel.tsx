import {
  CalendarCheck,
  Check,
  ChevronDown,
  Clock,
  GraduationCap,
  Layers,
  Lock,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  UserCheck,
  Wifi,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CLASS_PRESETS, SUBJECT_META } from '../data/previewData';
import {
  ClassFixture,
  ClassMode,
  DayCompletionLog,
  DayOfWeek,
  ManagedClassEntry,
  RevisionStage,
  StudyTask,
  SubjectId,
  TimetableSlot,
  WeekPattern,
} from '../types';
import {
  addDaysISO,
  diffDaysISO,
  formatShortDateISO,
  getDayOfWeek,
  getMondayISOForDate,
  getTodayISO,
  parseISODateLocal,
} from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import { isSessionDoneForSeries } from '../utils/seriesAnalytics';
import { formatDuration, formatTime12h, getDurationMinutes } from '../utils/timeUtils';
import { CrystalSheet, LiquidAccordion, LiquidSwitch } from './FluidControls';
import { GlassTimePicker } from './GlassTimePicker';

const DAYS_OF_WEEK: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const SUBJECT_CARD_THEME: Record<
  SubjectId,
  {
    shell: string;
    glow: string;
    crest: string;
    accentPill: string;
    dot: string;
    progressBar: string;
  }
> = {
  biology: {
    shell:
      'border-emerald-400/40 bg-gradient-to-br from-emerald-500/[0.11] via-white/55 to-teal-400/[0.08] dark:border-emerald-400/28 dark:from-emerald-500/[0.14] dark:via-[#08162D]/82 dark:to-teal-500/[0.08]',
    glow: 'from-emerald-400/30 via-teal-300/15 to-transparent',
    crest:
      'border-emerald-400/50 bg-gradient-to-br from-emerald-400/28 to-teal-500/18 text-emerald-800 dark:text-emerald-200',
    accentPill: 'bg-emerald-500/16 text-emerald-800 border-emerald-500/30 dark:text-emerald-200',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
    progressBar: 'from-emerald-400 to-teal-400',
  },
  physics: {
    shell:
      'border-amber-400/40 bg-gradient-to-br from-amber-500/[0.12] via-white/55 to-orange-400/[0.08] dark:border-amber-400/28 dark:from-amber-500/[0.14] dark:via-[#08162D]/82 dark:to-orange-500/[0.08]',
    glow: 'from-amber-400/30 via-orange-300/15 to-transparent',
    crest:
      'border-amber-400/50 bg-gradient-to-br from-amber-400/28 to-orange-500/18 text-amber-800 dark:text-amber-200',
    accentPill: 'bg-amber-500/16 text-amber-800 border-amber-500/30 dark:text-amber-200',
    dot: 'bg-amber-500 dark:bg-amber-400',
    progressBar: 'from-amber-400 to-orange-400',
  },
  chemistry: {
    shell:
      'border-cyan-400/40 bg-gradient-to-br from-sky-500/[0.12] via-white/55 to-cyan-400/[0.08] dark:border-cyan-400/28 dark:from-sky-500/[0.15] dark:via-[#08162D]/82 dark:to-cyan-500/[0.09]',
    glow: 'from-cyan-400/30 via-sky-300/15 to-transparent',
    crest:
      'border-cyan-400/50 bg-gradient-to-br from-sky-400/28 to-cyan-500/18 text-sky-900 dark:text-cyan-200',
    accentPill: 'bg-cyan-500/16 text-sky-800 border-cyan-500/30 dark:text-cyan-200',
    dot: 'bg-cyan-500 dark:bg-cyan-400',
    progressBar: 'from-sky-400 to-cyan-400',
  },
  other: {
    shell:
      'border-violet-400/40 bg-gradient-to-br from-violet-500/[0.11] via-white/55 to-fuchsia-400/[0.08] dark:border-violet-400/28 dark:from-violet-500/[0.14] dark:via-[#08162D]/82 dark:to-purple-500/[0.08]',
    glow: 'from-violet-400/30 via-purple-300/15 to-transparent',
    crest:
      'border-violet-400/50 bg-gradient-to-br from-violet-400/28 to-purple-500/18 text-violet-900 dark:text-violet-200',
    accentPill: 'bg-violet-500/16 text-violet-800 border-violet-500/30 dark:text-violet-200',
    dot: 'bg-violet-500 dark:bg-violet-400',
    progressBar: 'from-violet-400 to-fuchsia-400',
  },
};

const STAGE_LABELS: Record<RevisionStage, { code: string; name: string; offset: string }> = {
  r1: { code: 'P1', name: 'Fresh Spark', offset: '+0d' },
  r2: { code: 'P2', name: '24h Recall', offset: '+1d' },
  r3: { code: 'P3', name: 'Fade Guard', offset: '+4d' },
  r4: { code: 'P4', name: 'Pre-Class Lock', offset: '+6d' },
};

const STAGE_ORDER: RevisionStage[] = ['r1', 'r2', 'r3', 'r4'];

const FIXTURE_CADENCE_OPTIONS: Array<{
  id: WeekPattern | 'one-off';
  label: string;
  short: string;
}> = [
  { id: 'every', label: 'Weekly', short: 'Weekly' },
  { id: 'biweekly', label: 'Biweekly', short: 'Every 2w' },
  { id: 'week-a', label: 'Week A', short: 'Week A' },
  { id: 'week-b', label: 'Week B', short: 'Week B' },
  { id: 'one-off', label: 'One-Off', short: 'One-Off' },
];

function describeFixtureCadence(fix: ClassFixture, todayISO: string): string {
  const pat = fix.repeatPattern ?? 'every';
  if (pat === 'one-off') {
    return fix.specificDateISO ? `One-Off · ${formatShortDateISO(fix.specificDateISO)}` : 'One-Off';
  }
  if (pat === 'biweekly') {
    const curMon = getMondayISOForDate(todayISO);
    const ancMon = getMondayISOForDate(fix.biweeklyAnchorISO ?? todayISO);
    const weeksDiff = Math.round(diffDaysISO(ancMon, curMon) / 7);
    const isActiveThisWeek = ((weeksDiff % 2) + 2) % 2 === 0;
    return isActiveThisWeek ? 'Biweekly · This Wk' : 'Biweekly · Next Wk';
  }
  if (pat === 'week-a') return 'Week A (Bio+Chem)';
  if (pat === 'week-b') return 'Week B (Chem-Only)';
  return 'Weekly';
}

const DAY_FULL_NAMES: Record<DayOfWeek, string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
  Sun: 'Sunday',
};

interface ClassesSectionPanelProps {
  managedClasses: ManagedClassEntry[];
  savedTutors: string[];
  slots: TimetableSlot[];
  tasks: StudyTask[];
  dailyLogs: Record<string, DayCompletionLog>;
  subjectFilter?: SubjectId | 'all';
  onAddManagedClass: (
    entry: ManagedClassEntry,
    syncToTimetable: boolean,
    openReviseAfterSave?: boolean,
  ) => void;
  onUpdateManagedClass: (
    entry: ManagedClassEntry,
    syncToTimetable: boolean,
    openReviseAfterSave?: boolean,
  ) => void;
  onDeleteManagedClass: (entryId: string, removeLinkedSlots: boolean) => void;
  onSyncClassFixtures: (entry: ManagedClassEntry) => void;
  onPlanClassReviseLoop: (entry: ManagedClassEntry, fixtureId?: string) => void;
  onToggleReviseSlotComplete: (slot: TimetableSlot) => void;
  onOpenReviseSeriesTask?: (taskId: string) => void;
  onAddSavedTutor: (name: string) => void;
  onDeleteSavedTutor: (name: string) => void;
}

function makeFixtureId() {
  return `fix-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function getTutorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function ClassesSectionPanel({
  managedClasses,
  savedTutors,
  slots,
  tasks,
  dailyLogs,
  subjectFilter: controlledSubjectFilter,
  onAddManagedClass,
  onUpdateManagedClass,
  onDeleteManagedClass,
  onSyncClassFixtures,
  onPlanClassReviseLoop,
  onToggleReviseSlotComplete,
  onOpenReviseSeriesTask,
  onAddSavedTutor,
  onDeleteSavedTutor,
}: ClassesSectionPanelProps) {
  const todayISO = getTodayISO();
  const currentMondayISO = useMemo(() => getMondayISOForDate(todayISO), [todayISO]);
  const nextMondayISO = useMemo(() => addDaysISO(currentMondayISO, 7), [currentMondayISO]);

  const [internalSubjectFilter, setInternalSubjectFilter] = useState<SubjectId | 'all'>('all');
  const subjectFilter = controlledSubjectFilter ?? internalSubjectFilter;

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [classPickerOpen, setClassPickerOpen] = useState<boolean>(false);
  const [editingCadenceKey, setEditingCadenceKey] = useState<string | null>(null);

  const [presetSubFilter, setPresetSubFilter] = useState<SubjectId | 'all'>('all');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(CLASS_PRESETS[0]?.id ?? 'bio-theory');
  const [customTitle, setCustomTitle] = useState<string>(CLASS_PRESETS[0]?.title ?? 'Bio Theory');
  const [tutorInput, setTutorInput] = useState<string>('');
  const [selectedTutor, setSelectedTutor] = useState<string>(CLASS_PRESETS[0]?.teacher ?? '');
  const [fixtures, setFixtures] = useState<ClassFixture[]>([
    {
      id: makeFixtureId(),
      day: 'Sat',
      startTime: '08:00',
      endTime: '11:00',
      mode: 'online',
      travelBeforeMins: 0,
      travelAfterMins: 0,
      repeatPattern: 'every',
      biweeklyAnchorISO: currentMondayISO,
    },
  ]);
  const [autoBlock, setAutoBlock] = useState<boolean>(true);
  const [syncToTimetable, setSyncToTimetable] = useState<boolean>(true);
  const [planReviseAfterSave, setPlanReviseAfterSave] = useState<boolean>(true);
  const [clockTarget, setClockTarget] = useState<{
    fixtureId: string;
    field: 'startTime' | 'endTime';
  } | null>(null);

  const selectedPreset = useMemo(
    () => CLASS_PRESETS.find((p) => p.id === selectedPresetId) ?? CLASS_PRESETS[0],
    [selectedPresetId],
  );

  const filteredPresets = useMemo(() => {
    if (presetSubFilter === 'all') return CLASS_PRESETS;
    return CLASS_PRESETS.filter((p) => p.subject === presetSubFilter);
  }, [presetSubFilter]);

  const allTutorSuggestions = useMemo(() => {
    const out: string[] = [];
    for (const t of savedTutors) {
      if (t.trim() && !out.includes(t.trim())) out.push(t.trim());
    }
    return out;
  }, [savedTutors]);

  const visibleEntries = useMemo(() => {
    if (subjectFilter === 'all') return managedClasses;
    return managedClasses.filter((c) => c.subject === subjectFilter);
  }, [managedClasses, subjectFilter]);

  const totalWeeklyHours = useMemo(() => {
    let mins = 0;
    for (const entry of managedClasses) {
      for (const f of entry.fixtures) {
        if (f.repeatPattern === 'one-off') continue;
        const d = Math.max(0, getDurationMinutes(f.startTime, f.endTime));
        mins += f.repeatPattern === 'biweekly' ? Math.round(d / 2) : d;
      }
    }
    return mins;
  }, [managedClasses]);

  const openCreate = () => {
    const def = CLASS_PRESETS[0];
    setEditingId(null);
    setClassPickerOpen(false);
    setPresetSubFilter(subjectFilter !== 'all' ? subjectFilter : 'all');
    setSelectedPresetId(def?.id ?? 'bio-theory');
    setCustomTitle(def?.title ?? 'Bio Theory');
    const defaultTutor = savedTutors[0] ?? def?.teacher ?? '';
    setSelectedTutor(defaultTutor);
    setTutorInput('');
    setFixtures([
      {
        id: makeFixtureId(),
        day: 'Sat',
        startTime: '08:00',
        endTime: '11:00',
        mode: def?.defaultMode ?? 'online',
        travelBeforeMins: def?.defaultMode === 'physical' ? def.defaultTravelBeforeMins : 0,
        travelAfterMins: def?.defaultMode === 'physical' ? def.defaultTravelAfterMins : 0,
        repeatPattern: 'every',
        biweeklyAnchorISO: currentMondayISO,
      },
    ]);
    setAutoBlock(def?.defaultAutoBlock ?? true);
    setSyncToTimetable(true);
    setPlanReviseAfterSave(true);
    setEditorOpen(true);
  };

  const openEdit = (entry: ManagedClassEntry) => {
    setEditingId(entry.id);
    setClassPickerOpen(false);
    setPresetSubFilter('all');
    setSelectedPresetId(entry.classPresetId);
    setCustomTitle(entry.title);
    setSelectedTutor(entry.tutorName);
    setTutorInput('');
    setFixtures(
      entry.fixtures.length > 0
        ? entry.fixtures.map((f) => ({ ...f }))
        : [
            {
              id: makeFixtureId(),
              day: 'Mon',
              startTime: '15:30',
              endTime: '18:00',
              mode: 'online',
              travelBeforeMins: 0,
              travelAfterMins: 0,
            },
          ],
    );
    setAutoBlock(entry.autoBlock ?? true);
    setSyncToTimetable(true);
    setPlanReviseAfterSave(false);
    setEditorOpen(true);
  };

  const handleSelectPreset = (presetId: string) => {
    haptics.tick();
    setSelectedPresetId(presetId);
    const p = CLASS_PRESETS.find((item) => item.id === presetId);
    if (!p) return;
    setCustomTitle(p.title);
    if (!selectedTutor.trim() && p.teacher) {
      setSelectedTutor(p.teacher);
    }
    setAutoBlock(p.defaultAutoBlock ?? true);
    setFixtures((prev) =>
      prev.map((f, idx) =>
        idx === 0 && !editingId
          ? {
              ...f,
              mode: p.defaultMode,
              travelBeforeMins: p.defaultMode === 'physical' ? p.defaultTravelBeforeMins : 0,
              travelAfterMins: p.defaultMode === 'physical' ? p.defaultTravelAfterMins : 0,
            }
          : f,
      ),
    );
  };

  const handleAddTutorName = () => {
    const clean = tutorInput.trim();
    if (!clean) return;
    haptics.success();
    onAddSavedTutor(clean);
    setSelectedTutor(clean);
    setTutorInput('');
  };

  const handleAddFixtureRow = () => {
    haptics.tick();
    const last = fixtures[fixtures.length - 1];
    const nextDayIdx = last
      ? (DAYS_OF_WEEK.indexOf(last.day) + 2) % DAYS_OF_WEEK.length
      : 0;
    const mode = selectedPreset?.defaultMode ?? 'online';
    setFixtures((prev) => [
      ...prev,
      {
        id: makeFixtureId(),
        day: DAYS_OF_WEEK[nextDayIdx],
        startTime: last?.startTime ?? '16:00',
        endTime: last?.endTime ?? '18:30',
        mode,
        travelBeforeMins: mode === 'physical' ? (selectedPreset?.defaultTravelBeforeMins ?? 60) : 0,
        travelAfterMins: mode === 'physical' ? (selectedPreset?.defaultTravelAfterMins ?? 60) : 0,
        // Always start each newly added day as Weekly so users can independently set Monday vs Friday
        repeatPattern: 'every',
        biweeklyAnchorISO: currentMondayISO,
      },
    ]);
  };

  const handleUpdateFixture = (id: string, patch: Partial<ClassFixture>) => {
    setFixtures((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const handleInlineFixtureUpdate = (
    entry: ManagedClassEntry,
    fixtureId: string,
    patch: Partial<ClassFixture>,
  ) => {
    const nextFixtures = entry.fixtures.map((f) =>
      f.id === fixtureId ? { ...f, ...patch } : f,
    );
    const updatedEntry: ManagedClassEntry = {
      ...entry,
      fixtures: nextFixtures,
    };
    onUpdateManagedClass(updatedEntry, true, false);
  };

  const handleRemoveFixture = (id: string) => {
    if (fixtures.length <= 1) return;
    haptics.tick();
    setFixtures((prev) => prev.filter((f) => f.id !== id));
  };

  const handleSaveEntry = () => {
    const validFixtures = fixtures.filter((f) => f.startTime && f.endTime);
    if (!selectedPreset || validFixtures.length === 0) return;

    const finalTutor =
      tutorInput.trim() || selectedTutor.trim() || selectedPreset.teacher || 'Class Tutor';
    if (tutorInput.trim()) {
      onAddSavedTutor(tutorInput.trim());
    } else if (selectedTutor.trim() && !savedTutors.includes(selectedTutor.trim())) {
      onAddSavedTutor(selectedTutor.trim());
    }

    const existing = editingId ? managedClasses.find((c) => c.id === editingId) : undefined;
    const entry: ManagedClassEntry = {
      id: existing?.id ?? `mclass-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      classPresetId: selectedPreset.id,
      title: customTitle.trim() || selectedPreset.title,
      subject: selectedPreset.subject,
      tutorName: finalTutor,
      fixtures: validFixtures,
      autoBlock,
      linkedSlotIds: existing?.linkedSlotIds ?? [],
      createdAtISO: existing?.createdAtISO ?? getTodayISO(),
    };

    haptics.success();
    if (existing) {
      onUpdateManagedClass(entry, syncToTimetable, planReviseAfterSave);
    } else {
      onAddManagedClass(entry, syncToTimetable, planReviseAfterSave);
    }
    setEditorOpen(false);
  };

  const clockValue = useMemo(() => {
    if (!clockTarget) return '08:00';
    const fx = fixtures.find((f) => f.id === clockTarget.fixtureId);
    return fx ? fx[clockTarget.field] : '08:00';
  }, [clockTarget, fixtures]);

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3.5 pb-28 pt-2 sm:px-6">
      {/* Aesthetic Studio Header */}
      <div className="ios-glass-strong relative overflow-hidden rounded-[30px] border border-white/50 p-4 shadow-[0_14px_34px_rgba(7,20,43,0.12)] dark:border-cyan-300/20 sm:p-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-gradient-to-br from-cyan-400/25 via-blue-500/15 to-transparent blur-2xl"
        />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/40 bg-gradient-to-br from-cyan-400/25 to-blue-600/20 text-blue-700 shadow-inner dark:text-cyan-200">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-brand text-lg font-bold tracking-tight text-[#07142B] dark:text-white sm:text-xl">
                Classes & Recall Cadence
              </h2>
              <p className="mt-0.5 text-[11.5px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                {managedClasses.length} {managedClasses.length === 1 ? 'class' : 'classes'} ·{' '}
                {formatDuration(totalWeeklyHours)} scheduled · weekly &amp; biweekly fixtures
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              haptics.tap();
              openCreate();
            }}
            className="tactile-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-b from-cyan-400 via-blue-500 to-blue-700 px-4 text-xs font-bold text-white shadow-[0_8px_22px_rgba(37,99,235,0.34),inset_0_1.5px_0_rgba(255,255,255,0.65)]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Class</span>
          </button>
        </div>

        {/* Subject Filter Bar */}
        {controlledSubjectFilter === undefined && (
          <div className="relative z-10 mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(['all', 'biology', 'physics', 'chemistry', 'other'] as const).map((sub) => {
              const active = subjectFilter === sub;
              const label = sub === 'all' ? 'All Subjects' : SUBJECT_META[sub].name;
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setInternalSubjectFilter(sub);
                  }}
                  className={`tactile-press min-h-[32px] shrink-0 rounded-full px-3.5 text-[11.5px] font-semibold transition ${
                    active
                      ? 'bg-gradient-to-b from-blue-500 to-blue-700 text-white shadow-sm dark:from-cyan-400 dark:to-blue-600 dark:text-[#04143B]'
                      : 'bg-white/50 text-[#0B234A]/80 hover:bg-white/75 dark:bg-white/[0.07] dark:text-sky-100/80 dark:hover:bg-white/[0.12]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {/* Saved Tutors Quick Bar */}
        {allTutorSuggestions.length > 0 && (
          <div className="relative z-10 mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/25 pt-2.5 dark:border-white/10">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.09em] text-[#0B234A]/60 dark:text-sky-200/65">
              <UserCheck className="h-3 w-3 text-cyan-600 dark:text-cyan-300" />
              Saved Tutors
            </span>
            {allTutorSuggestions.map((tutor) => (
              <span
                key={tutor}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/45 bg-white/45 py-0.5 pl-1 pr-2 text-[11px] font-semibold text-[#07142B] shadow-sm dark:border-white/15 dark:bg-white/10 dark:text-sky-100"
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 text-[8.5px] font-bold text-white">
                  {getTutorInitials(tutor)}
                </span>
                <span>{tutor}</span>
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    onDeleteSavedTutor(tutor);
                  }}
                  aria-label={`Remove saved tutor ${tutor}`}
                  className="rounded-full p-0.5 opacity-55 transition hover:opacity-100"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Empty State or Stylish Class Cards */}
      {visibleEntries.length === 0 ? (
        <div className="ios-glass relative overflow-hidden rounded-[34px] border border-white/40 px-6 py-12 text-center dark:border-white/15">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[22px] border border-cyan-400/35 bg-gradient-to-br from-cyan-400/20 to-blue-500/15 text-blue-600 dark:text-cyan-300">
            <GraduationCap className="empty-float-breathe h-7 w-7" />
          </div>
          <p className="mt-3.5 text-sm font-bold text-[#07142B] dark:text-white">
            No classes scheduled here yet
          </p>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[#0B234A]/70 dark:text-sky-200/75">
            Add your tuition classes with multiple weekly times, save tutors, and plan 4-day weekly revise sessions right inside each card.
          </p>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              openCreate();
            }}
            className="tactile-press mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-gradient-to-b from-blue-500 to-blue-700 px-5 text-xs font-bold text-white shadow-lg shadow-blue-600/25"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add First Class</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {visibleEntries.map((entry) => {
            const subj = SUBJECT_META[entry.subject];
            const theme = SUBJECT_CARD_THEME[entry.subject];
            const expectedSlotIds = entry.fixtures.map(
              (f) => `cls-managed-${entry.id}-${f.id}`,
            );
            const allMatchIds = Array.from(
              new Set([...(entry.linkedSlotIds ?? []), ...expectedSlotIds]),
            );
            const syncedClassSlots = slots.filter(
              (s) => allMatchIds.includes(s.id) && s.category === 'class',
            );
            const syncedClassSlotIdSet = new Set(syncedClassSlots.map((s) => s.id));

            // Find all active/latest revision-loop tasks & 4-pass slots tied to this class's slots
            const matchingLoopTasks = tasks
              .filter(
                (t) =>
                  t.kind === 'revision-loop' &&
                  Boolean(t.sourceClassSlotId && syncedClassSlotIdSet.has(t.sourceClassSlotId)),
              )
              .sort((a, b) => (a.status === b.status ? (b.createdAtISO ?? '').localeCompare(a.createdAtISO ?? '') : a.status === 'active' ? -1 : 1));
            const primaryLoopTask = matchingLoopTasks[0] ?? null;

            const loopReviseSlots = slots
              .filter((s) => {
                if (!s.revisionStage) return false;
                if (primaryLoopTask && s.linkedTaskId === primaryLoopTask.id) return true;
                return Boolean(s.sourceClassSlotId && syncedClassSlotIdSet.has(s.sourceClassSlotId));
              })
              .sort(
                (a, b) =>
                  STAGE_ORDER.indexOf(a.revisionStage ?? 'r1') -
                  STAGE_ORDER.indexOf(b.revisionStage ?? 'r1'),
              );

            // Deduplicate latest 4 passes (r1..r4) for clean display
            const stageSlotMap = new Map<RevisionStage, TimetableSlot>();
            for (const rs of loopReviseSlots) {
              if (!rs.revisionStage) continue;
              const existing = stageSlotMap.get(rs.revisionStage);
              if (
                !existing ||
                (primaryLoopTask && rs.linkedTaskId === primaryLoopTask.id)
              ) {
                stageSlotMap.set(rs.revisionStage, rs);
              }
            }
            const revisePasses = STAGE_ORDER.map((st) => stageSlotMap.get(st)).filter(
              (x): x is TimetableSlot => Boolean(x),
            );
            const completedPasses = revisePasses.filter((s) =>
              isSessionDoneForSeries(s, dailyLogs),
            ).length;

            const weeklyEntryMins = entry.fixtures.reduce(
              (acc, f) => acc + Math.max(0, getDurationMinutes(f.startTime, f.endTime)),
              0,
            );

            return (
              <article
                key={entry.id}
                className={`animate-card-cascade perf-card relative overflow-hidden rounded-[30px] border p-4 shadow-[0_14px_34px_rgba(7,20,43,0.1)] backdrop-blur-2xl sm:p-5 ${theme.shell}`}
              >
                {/* Ambient subject light orb */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gradient-to-br blur-2xl ${theme.glow}`}
                />

                {/* Card Header */}
                <div className="relative z-10 flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    {/* Subject Monogram Crest */}
                    <div
                      className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-2xl border shadow-[inset_0_1.5px_0_rgba(255,255,255,0.75)] ${theme.crest}`}
                    >
                      <span className="text-[10px] font-extrabold uppercase tracking-wider">
                        {subj.short}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className={`font-bold ${subj.text}`}>{subj.name}</span>
                        <span className="opacity-35">·</span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/45 bg-white/55 py-0.5 pl-1 pr-2 font-semibold text-[#07142B] dark:border-white/15 dark:bg-white/10 dark:text-sky-100">
                          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-[8px] font-bold text-white dark:bg-cyan-400 dark:text-[#04143B]">
                            {getTutorInitials(entry.tutorName)}
                          </span>
                          <span>{entry.tutorName}</span>
                        </span>
                        {syncedClassSlots.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/18 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-200">
                            <CalendarCheck className="h-3 w-3" />
                            <span>Synced</span>
                          </span>
                        )}
                      </div>

                      <h4 className="mt-1 truncate font-brand text-lg font-bold tracking-tight text-[#07142B] dark:text-white">
                        {entry.title}
                      </h4>
                      <p className="mt-0.5 text-[11px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                        {entry.fixtures.length} fixture{entry.fixtures.length === 1 ? '' : 's'} ·{' '}
                        {formatDuration(weeklyEntryMins)} ·{' '}
                        {entry.autoBlock !== false ? 'Focus Lock On' : 'Focus Lock Off'}
                      </p>
                    </div>
                  </div>

                  {/* Quick Card Actions */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        openEdit(entry);
                      }}
                      aria-label={`Edit ${entry.title}`}
                      className="ios-glass-control flex h-9 w-9 items-center justify-center rounded-full text-[#0B234A]/85 transition hover:scale-105 dark:text-sky-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        onDeleteManagedClass(entry.id, syncedClassSlots.length > 0);
                      }}
                      aria-label={`Delete ${entry.title}`}
                      className="ios-glass-control flex h-9 w-9 items-center justify-center rounded-full text-rose-600 transition hover:scale-105 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Class Time Fixtures — airy borderless tiles with direct per-day recurrence picker */}
                <div className="relative z-10 mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {entry.fixtures.map((fix) => {
                    const dur = Math.max(15, getDurationMinutes(fix.startTime, fix.endTime));
                    const cadenceLabel = describeFixtureCadence(fix, todayISO);
                    const currentPat = fix.repeatPattern ?? 'every';
                    const isBiweekly = currentPat === 'biweekly';
                    const isOneOff = currentPat === 'one-off';
                    const cadenceKey = `${entry.id}:${fix.id}`;
                    const cadenceOpen = editingCadenceKey === cadenceKey;
                    const anchorMon = getMondayISOForDate(fix.biweeklyAnchorISO ?? currentMondayISO);
                    const isActiveThisWeek =
                      ((Math.round(diffDaysISO(anchorMon, currentMondayISO) / 7) % 2) + 2) % 2 === 0;

                    return (
                      <div
                        key={fix.id}
                        className="flex flex-col gap-2 rounded-[22px] bg-white/55 px-3 py-2.5 shadow-[0_4px_12px_rgba(14,48,122,0.05)] dark:bg-white/[0.06]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`inline-flex h-7 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold uppercase ${theme.crest}`}
                            >
                              {fix.day}
                            </span>
                            <div className="min-w-0">
                              <p className="tabular-nums truncate text-xs font-bold text-[#07142B] dark:text-white">
                                {formatTime12h(fix.startTime)} – {formatTime12h(fix.endTime)}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
                                <span>{formatDuration(dur)}</span>
                                <span>·</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    haptics.tick();
                                    setEditingCadenceKey((prev) =>
                                      prev === cadenceKey ? null : cadenceKey,
                                    );
                                  }}
                                  aria-expanded={cadenceOpen}
                                  title={`Change repeat schedule for ${DAY_FULL_NAMES[fix.day]} only`}
                                  className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-bold transition ${
                                    isBiweekly
                                      ? 'bg-cyan-500/18 text-cyan-800 hover:bg-cyan-500/28 dark:bg-cyan-400/20 dark:text-cyan-200'
                                      : isOneOff
                                        ? 'bg-amber-500/18 text-amber-800 hover:bg-amber-500/28 dark:bg-amber-400/20 dark:text-amber-200'
                                        : 'bg-blue-500/12 text-blue-700 hover:bg-blue-500/22 dark:bg-sky-300/15 dark:text-sky-200'
                                  }`}
                                >
                                  <span>{cadenceLabel}</span>
                                  <ChevronDown
                                    className={`h-2.5 w-2.5 transition-transform duration-200 ${
                                      cadenceOpen ? 'rotate-180' : ''
                                    }`}
                                  />
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {fix.mode === 'physical' ? (
                              <span
                                title="Physical class"
                                className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300"
                              >
                                <MapPin className="h-3 w-3" />
                              </span>
                            ) : (
                              <span
                                title="Online class"
                                className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-cyan-500/18 text-cyan-700 dark:text-cyan-300"
                              >
                                <Wifi className="h-3 w-3" />
                              </span>
                            )}
                            {entry.fixtures.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  haptics.tap();
                                  onPlanClassReviseLoop(entry, fix.id);
                                }}
                                title={`Plan Revise from ${fix.day}`}
                                className="ios-glass-control inline-flex h-6 items-center gap-1 rounded-full px-2 text-[10px] font-bold text-blue-700 dark:text-cyan-200"
                              >
                                <Sparkles className="h-2.5 w-2.5" />
                                <span>Revise</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Inline Single-Day Recurrence Switcher */}
                        <LiquidAccordion open={cadenceOpen}>
                          <div className="space-y-2 border-t border-[#07142B]/10 pt-2 dark:border-white/10">
                            <p className="text-[10px] font-semibold text-[#0B234A]/68 dark:text-sky-200/72">
                              Repeat for <span className="font-bold">{DAY_FULL_NAMES[fix.day]}</span> only:
                            </p>
                            <div className="flex flex-wrap gap-1">
                              {FIXTURE_CADENCE_OPTIONS.map((opt) => {
                                const active = currentPat === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                      haptics.tick();
                                      if (opt.id === 'one-off') {
                                        const dIso = fix.specificDateISO ?? todayISO;
                                        handleInlineFixtureUpdate(entry, fix.id, {
                                          repeatPattern: 'one-off',
                                          specificDateISO: dIso,
                                          day: getDayOfWeek(parseISODateLocal(dIso)),
                                        });
                                      } else {
                                        handleInlineFixtureUpdate(entry, fix.id, {
                                          repeatPattern: opt.id,
                                          biweeklyAnchorISO:
                                            opt.id === 'biweekly'
                                              ? (fix.biweeklyAnchorISO ?? currentMondayISO)
                                              : fix.biweeklyAnchorISO,
                                          specificDateISO: undefined,
                                        });
                                      }
                                    }}
                                    className={`min-h-[28px] rounded-full px-2.5 text-[10px] font-bold transition ${
                                      active
                                        ? 'bg-gradient-to-b from-cyan-500 to-blue-600 text-white shadow-sm dark:from-cyan-400 dark:to-blue-600 dark:text-[#04143B]'
                                        : 'bg-white/65 text-[#0B234A]/80 hover:bg-white dark:bg-white/10 dark:text-sky-100/80'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>

                            {isBiweekly && (
                              <div className="flex items-center justify-between gap-2 pt-0.5">
                                <span className="text-[10px] font-semibold text-[#0B234A]/68 dark:text-sky-200/72">
                                  Starts
                                </span>
                                <div className="flex items-center gap-1">
                                  {(
                                    [
                                      { label: 'This Week', anchor: currentMondayISO, active: isActiveThisWeek },
                                      { label: 'Next Week', anchor: nextMondayISO, active: !isActiveThisWeek },
                                    ] as const
                                  ).map((choice) => (
                                    <button
                                      key={choice.label}
                                      type="button"
                                      onClick={() => {
                                        haptics.tick();
                                        handleInlineFixtureUpdate(entry, fix.id, {
                                          biweeklyAnchorISO: choice.anchor,
                                        });
                                      }}
                                      className={`min-h-[26px] rounded-full px-2.5 text-[10px] font-bold transition ${
                                        choice.active
                                          ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                                          : 'bg-white/70 text-[#0B234A]/75 dark:bg-white/10 dark:text-sky-100/80'
                                      }`}
                                    >
                                      {choice.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {isOneOff && (
                              <div className="flex items-center justify-between gap-2 pt-0.5">
                                <span className="text-[10px] font-semibold text-[#0B234A]/68 dark:text-sky-200/72">
                                  Date
                                </span>
                                <input
                                  type="date"
                                  value={fix.specificDateISO ?? todayISO}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (!val) return;
                                    handleInlineFixtureUpdate(entry, fix.id, {
                                      specificDateISO: val,
                                      day: getDayOfWeek(parseISODateLocal(val)),
                                    });
                                  }}
                                  className="bg-transparent text-[11px] font-bold text-blue-700 outline-none dark:text-cyan-300"
                                />
                              </div>
                            )}
                          </div>
                        </LiquidAccordion>
                      </div>
                    );
                  })}
                </div>

                {/* Embedded Weekly / Biweekly Revise Cadence Inside Class Card (1-4 Days, Hairline Separated) */}
                <div className="relative z-10 mt-3.5 border-t border-white/35 pt-3 dark:border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <RefreshCw className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                      <span className="text-xs font-bold text-[#07142B] dark:text-white">
                        {revisePasses.length > 0 ? `${revisePasses.length}-Day` : 'Class'} Revise
                      </span>
                      <span className="text-[10.5px] font-semibold text-cyan-800 dark:text-cyan-200">
                        ·{' '}
                        {primaryLoopTask?.recurrencePattern === 'biweekly' ||
                        (revisePasses.length === 0 &&
                          entry.fixtures.every((f) => f.repeatPattern === 'biweekly'))
                          ? 'Revives Biweekly'
                          : primaryLoopTask?.recurrencePattern === 'none'
                            ? 'Single Cycle'
                            : entry.fixtures.some((f) => (f.repeatPattern ?? 'every') !== (entry.fixtures[0]?.repeatPattern ?? 'every'))
                              ? 'Custom Per-Day Cadence'
                              : 'Revives Weekly'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {primaryLoopTask && onOpenReviseSeriesTask && (
                        <button
                          type="button"
                          onClick={() => {
                            haptics.tap();
                            onOpenReviseSeriesTask(primaryLoopTask.id);
                          }}
                          className="ios-glass-control inline-flex min-h-[30px] items-center gap-1 rounded-full px-3 text-[10.5px] font-semibold text-[#07142B] dark:text-sky-100"
                        >
                          <Layers className="h-3 w-3" />
                          <span>Series</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          onPlanClassReviseLoop(entry, entry.fixtures[0]?.id);
                        }}
                        className="tactile-press inline-flex min-h-[30px] items-center gap-1 rounded-full bg-gradient-to-b from-blue-500 to-blue-700 px-3.5 text-[10.5px] font-bold text-white shadow-sm dark:from-cyan-400 dark:to-blue-600 dark:text-[#04143B]"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{revisePasses.length > 0 ? 'Edit Days' : 'Plan Revise'}</span>
                      </button>
                    </div>
                  </div>

                  {revisePasses.length > 0 ? (
                    <div className="mt-2.5 space-y-2">
                      {/* Dynamic segment progress track */}
                      <div className="flex items-center gap-2">
                        <div
                          style={{
                            gridTemplateColumns: `repeat(${revisePasses.length}, minmax(0, 1fr))`,
                          }}
                          className="grid flex-1 gap-1.5"
                        >
                          {revisePasses.map((slotItem) => {
                            const isDone = isSessionDoneForSeries(slotItem, dailyLogs);
                            return (
                              <div
                                key={slotItem.id}
                                className={`h-1.5 rounded-full transition-all ${
                                  isDone
                                    ? `bg-gradient-to-r ${theme.progressBar}`
                                    : 'bg-blue-500/22 dark:bg-sky-300/20'
                                }`}
                              />
                            );
                          })}
                        </div>
                        <span className="tabular-nums text-[10.5px] font-bold text-[#0B234A]/75 dark:text-sky-200/80">
                          {completedPasses}/{revisePasses.length} done
                        </span>
                      </div>

                      {/* Visible planned revise session rows */}
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {revisePasses.map((passSlot) => {
                          const stage = passSlot.revisionStage ?? 'r1';
                          const meta = STAGE_LABELS[stage];
                          const isDone = isSessionDoneForSeries(passSlot, dailyLogs);
                          const dur = Math.max(
                            15,
                            passSlot.plannedDurationMins ??
                              getDurationMinutes(passSlot.startTime, passSlot.endTime),
                          );
                          return (
                            <div
                              key={passSlot.id}
                              className={`flex items-center gap-2 rounded-full px-3 py-1.5 transition ${
                                isDone
                                  ? 'bg-emerald-500/14 opacity-80 dark:bg-emerald-500/12'
                                  : 'bg-white/55 dark:bg-white/[0.06]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (!isDone) haptics.success();
                                  else haptics.tick();
                                  onToggleReviseSlotComplete(passSlot);
                                }}
                                aria-label={`Toggle ${meta.name}`}
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                                  isDone
                                    ? 'border-emerald-500 bg-emerald-500 text-white'
                                    : 'border-blue-500/50 bg-white/70 text-transparent dark:border-cyan-400/50 dark:bg-white/10'
                                }`}
                              >
                                <Check className="h-3 w-3 stroke-[3]" />
                              </button>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1 text-[10.5px]">
                                  <span className={`font-extrabold ${subj.text}`}>{meta.code}</span>
                                  <span className="truncate font-bold text-[#07142B] dark:text-white">
                                    {meta.name}
                                  </span>
                                  <span className="text-[9.5px] opacity-60">({meta.offset})</span>
                                </div>
                                <p className="tabular-nums truncate text-[10px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                                  {passSlot.day}
                                  {passSlot.specificDateISO
                                    ? ` ${formatShortDateISO(passSlot.specificDateISO)}`
                                    : ''}{' '}
                                  · {formatTime12h(passSlot.startTime)} ({formatDuration(dur)})
                                </p>
                              </div>
                              {passSlot.autoBlock && (
                                <Lock className="h-3 w-3 shrink-0 text-emerald-600/80 dark:text-emerald-300/80" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[11px] leading-snug text-[#0B234A]/68 dark:text-sky-200/70">
                      Plan 1 to 4 weekly-reviving recall days (+0d, +1d, +4d, +6d) for this class.
                    </p>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div className="relative z-10 mt-3 flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <span className="text-[10.5px] font-medium text-[#0B234A]/60 dark:text-sky-200/65">
                    {syncedClassSlots.length} {syncedClassSlots.length === 1 ? 'slot' : 'slots'} on timetable
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.success();
                      onSyncClassFixtures(entry);
                    }}
                    className="ios-glass-control tactile-press inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold text-[#07142B] dark:text-sky-100"
                  >
                    <CalendarCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" />
                    <span>{syncedClassSlots.length > 0 ? 'Sync Timetable' : 'Add to Timetable'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Stylish Add / Edit Class Sheet */}
      {editorOpen && (
        <CrystalSheet
          open={editorOpen}
          onClose={() => setEditorOpen(false)}
          maxWidthClass="max-w-lg"
          footer={
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="ios-glass-control min-h-[44px] rounded-full px-5 text-xs font-semibold text-[#07142B] dark:text-sky-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEntry}
                className="tactile-press min-h-[44px] flex-1 rounded-full bg-gradient-to-b from-cyan-400 via-blue-500 to-blue-700 px-5 text-xs font-bold text-white shadow-lg shadow-blue-600/30"
              >
                {editingId
                  ? planReviseAfterSave
                    ? 'Save & Plan Revise'
                    : 'Save Changes'
                  : planReviseAfterSave && syncToTimetable
                    ? 'Save & Plan Revise'
                    : 'Save Class'}
              </button>
            </div>
          }
        >
          <div className="mb-4 flex items-center justify-between border-b border-white/25 pb-3 dark:border-white/10">
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-blue-700 dark:text-cyan-300">
                Class Studio
              </p>
              <h3 className="font-brand text-lg font-bold text-[#07142B] dark:text-white">
                {editingId ? 'Edit Class & Fixtures' : 'Add Class'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              aria-label="Close"
              className="ios-glass-control flex h-9 w-9 items-center justify-center rounded-full text-[#07142B] dark:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-5">
            {/* 1. Collapsible Class Picker */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#0B234A]/70 dark:text-sky-200/75">
                  1. Choose Class
                </label>
                <span className="text-[10.5px] font-medium text-[#0B234A]/55 dark:text-sky-200/60">
                  {CLASS_PRESETS.length} available
                </span>
              </div>

              {/* Selected Class Trigger Row */}
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  setClassPickerOpen((v) => !v);
                }}
                aria-expanded={classPickerOpen}
                className="ios-glass-control tactile-press mt-2 flex min-h-[46px] w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                      SUBJECT_CARD_THEME[selectedPreset?.subject ?? 'biology'].dot
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-[#07142B] dark:text-white">
                      {selectedPreset?.title ?? customTitle}
                    </p>
                    <p className="text-[10.5px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
                      {SUBJECT_META[selectedPreset?.subject ?? 'biology'].name}
                    </p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-blue-700 dark:text-cyan-300">
                  <span>{classPickerOpen ? 'Hide list' : 'Change'}</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-200 ${
                      classPickerOpen ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              <LiquidAccordion open={classPickerOpen} className="mt-2">
                <div className="space-y-2 rounded-[22px] bg-white/45 p-2.5 dark:bg-white/[0.06]">
                  <div className="flex flex-wrap items-center gap-1 rounded-full bg-white/55 p-0.5 dark:bg-white/10">
                    {(['all', 'biology', 'physics', 'chemistry', 'other'] as const).map((sub) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setPresetSubFilter(sub);
                        }}
                        className={`flex-1 rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                          presetSubFilter === sub
                            ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                            : 'text-[#0B234A]/75 hover:text-[#07142B] dark:text-sky-100/80'
                        }`}
                      >
                        {sub === 'all' ? 'All' : SUBJECT_META[sub].short}
                      </button>
                    ))}
                  </div>

                  <div className="sheet-scroll max-h-52 space-y-1 overflow-y-auto pr-0.5">
                    {filteredPresets.map((preset) => {
                      const active = preset.id === selectedPresetId;
                      const meta = SUBJECT_META[preset.subject];
                      const subjTheme = SUBJECT_CARD_THEME[preset.subject];
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            handleSelectPreset(preset.id);
                            setClassPickerOpen(false);
                          }}
                          className={`tactile-press flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
                            active
                              ? 'bg-blue-600 font-bold text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                              : 'bg-white/60 text-[#07142B] hover:bg-white/85 dark:bg-white/[0.06] dark:text-sky-100 dark:hover:bg-white/[0.12]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                active ? 'bg-white dark:bg-[#04143B]' : subjTheme.dot
                              }`}
                            />
                            <span className="truncate font-semibold">{preset.title}</span>
                          </div>
                          <span
                            className={`shrink-0 text-[10px] font-bold ${
                              active ? 'text-white/85 dark:text-[#04143B]/75' : meta.text
                            }`}
                          >
                            {meta.short}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </LiquidAccordion>

              <div className="mt-3">
                <label className="text-[10.5px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                  Display Title
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Class title"
                  className="ios-glass-input mt-1 w-full rounded-full px-4 py-2.5 text-xs font-semibold text-[#07142B] outline-none dark:text-white"
                />
              </div>
            </div>

            {/* 2. Tutor name — type and Add to save */}
            <div className="border-t border-white/25 pt-4 dark:border-white/10">
              <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#0B234A]/70 dark:text-sky-200/75">
                2. Tutor Name (Type & Save)
              </label>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="text"
                  value={tutorInput}
                  onChange={(e) => setTutorInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTutorName();
                    }
                  }}
                  placeholder={selectedTutor ? `Selected: ${selectedTutor}` : 'Type tutor name...'}
                  className="ios-glass-input min-w-0 flex-1 rounded-full px-4 py-2.5 text-xs font-semibold text-[#07142B] outline-none dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleAddTutorName}
                  disabled={!tutorInput.trim()}
                  className="tactile-press inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-full bg-blue-600 px-4 text-xs font-bold text-white shadow-sm disabled:opacity-40 dark:bg-cyan-400 dark:text-[#04143B]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Tutor</span>
                </button>
              </div>

              {(allTutorSuggestions.length > 0 || selectedTutor) && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {Array.from(
                    new Set(
                      [selectedTutor, ...allTutorSuggestions].filter(
                        (x): x is string => Boolean(x && x.trim()),
                      ),
                    ),
                  ).map((name) => {
                    const isPicked = selectedTutor === name;
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setSelectedTutor(name);
                          if (!savedTutors.includes(name)) {
                            onAddSavedTutor(name);
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full py-1.5 pl-1.5 pr-3.5 text-[11px] font-semibold transition ${
                          isPicked
                            ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                            : 'bg-white/60 text-[#0B234A]/85 shadow-sm hover:bg-white/80 dark:bg-white/10 dark:text-sky-100'
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-extrabold ${
                            isPicked
                              ? 'bg-white/25 text-white dark:bg-[#04143B]/20 dark:text-[#04143B]'
                              : 'bg-blue-500/20 text-blue-700 dark:text-cyan-200'
                          }`}
                        >
                          {getTutorInitials(name)}
                        </span>
                        <span>{name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. Time / fixtures (multiple per week) */}
            <div className="border-t border-white/25 pt-4 dark:border-white/10">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#0B234A]/70 dark:text-sky-200/75">
                  3. Weekly Time Fixtures ({fixtures.length})
                </label>
                <button
                  type="button"
                  onClick={handleAddFixtureRow}
                  className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 px-3 py-1.5 text-[11px] font-bold text-blue-700 hover:bg-blue-500/25 dark:bg-cyan-400/15 dark:text-cyan-200"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Time</span>
                </button>
              </div>

              <div className="mt-2.5 space-y-2.5">
                {fixtures.map((fix, idx) => (
                  <div
                    key={fix.id}
                    className="space-y-2.5 rounded-[26px] bg-white/55 p-3.5 shadow-[0_6px_16px_rgba(14,48,122,0.06)] dark:bg-white/[0.06]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/70">
                        {DAY_FULL_NAMES[fix.day]} · {formatDuration(Math.max(15, getDurationMinutes(fix.startTime, fix.endTime)))}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const nextMode: ClassMode =
                              fix.mode === 'online' ? 'physical' : 'online';
                            handleUpdateFixture(fix.id, {
                              mode: nextMode,
                              travelBeforeMins:
                                nextMode === 'physical'
                                  ? (selectedPreset?.defaultTravelBeforeMins ?? 60)
                                  : 0,
                              travelAfterMins:
                                nextMode === 'physical'
                                  ? (selectedPreset?.defaultTravelAfterMins ?? 60)
                                  : 0,
                            });
                          }}
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10.5px] font-semibold ${
                            fix.mode === 'physical'
                              ? 'bg-amber-500/20 text-amber-700 dark:text-amber-200'
                              : 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-200'
                          }`}
                        >
                          {fix.mode === 'physical' ? (
                            <>
                              <MapPin className="h-3 w-3" />
                              <span>Physical</span>
                            </>
                          ) : (
                            <>
                              <Wifi className="h-3 w-3" />
                              <span>Online</span>
                            </>
                          )}
                        </button>
                        {fixtures.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveFixture(fix.id)}
                            aria-label="Remove fixture"
                            className="rounded-full p-1.5 text-rose-500 hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Schedule Cadence for THIS day only: Weekly / Biweekly / Week A / Week B / One-Off */}
                    <div className="space-y-2">
                      <p className="text-[10px] font-semibold text-[#0B234A]/65 dark:text-sky-200/68">
                        Repeat for {DAY_FULL_NAMES[fix.day]} only
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {FIXTURE_CADENCE_OPTIONS.map((opt) => {
                          const currentPat = fix.repeatPattern ?? 'every';
                          const active = currentPat === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                haptics.tick();
                                if (opt.id === 'one-off') {
                                  const dIso = fix.specificDateISO ?? todayISO;
                                  handleUpdateFixture(fix.id, {
                                    repeatPattern: 'one-off',
                                    specificDateISO: dIso,
                                    day: getDayOfWeek(parseISODateLocal(dIso)),
                                  });
                                } else {
                                  handleUpdateFixture(fix.id, {
                                    repeatPattern: opt.id,
                                    biweeklyAnchorISO:
                                      opt.id === 'biweekly'
                                        ? (fix.biweeklyAnchorISO ?? currentMondayISO)
                                        : fix.biweeklyAnchorISO,
                                    specificDateISO: undefined,
                                  });
                                }
                              }}
                              className={`min-h-[28px] rounded-full px-3 text-[10.5px] font-bold transition ${
                                active
                                  ? 'bg-gradient-to-b from-cyan-500 to-blue-600 text-white shadow-sm dark:from-cyan-400 dark:to-blue-600 dark:text-[#04143B]'
                                  : 'bg-white/60 text-[#0B234A]/75 hover:bg-white/85 dark:bg-white/5 dark:text-sky-100/75'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      {fix.repeatPattern === 'biweekly' && (
                        <div className="flex items-center justify-between gap-2 rounded-full bg-white/55 px-3 py-1.5 dark:bg-white/[0.06]">
                          <span className="text-[10.5px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                            Active Week Parity
                          </span>
                          <div className="flex items-center gap-1">
                            {(
                              [
                                { label: 'Starts This Week', anchor: currentMondayISO },
                                { label: 'Starts Next Week', anchor: nextMondayISO },
                              ] as const
                            ).map((choice) => {
                              const anchorMon = getMondayISOForDate(
                                fix.biweeklyAnchorISO ?? currentMondayISO,
                              );
                              const activeParity =
                                choice.anchor === currentMondayISO
                                  ? ((Math.round(diffDaysISO(anchorMon, currentMondayISO) / 7) % 2) + 2) % 2 === 0
                                  : ((Math.round(diffDaysISO(anchorMon, currentMondayISO) / 7) % 2) + 2) % 2 !== 0;
                              return (
                                <button
                                  key={choice.label}
                                  type="button"
                                  onClick={() => {
                                    haptics.tick();
                                    handleUpdateFixture(fix.id, {
                                      biweeklyAnchorISO: choice.anchor,
                                    });
                                  }}
                                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                                    activeParity
                                      ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                                      : 'bg-white/70 text-[#0B234A]/75 dark:bg-white/10 dark:text-sky-100/80'
                                  }`}
                                >
                                  {choice.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Smooth Pill Day Selector OR Exact One-Off Date */}
                    {fix.repeatPattern === 'one-off' ? (
                      <div className="flex items-center justify-between gap-2 rounded-full bg-white/60 px-3.5 py-2 dark:bg-white/[0.07]">
                        <span className="text-[11px] font-semibold text-[#07142B] dark:text-white">
                          Exact Date ({fix.day})
                        </span>
                        <input
                          type="date"
                          value={fix.specificDateISO ?? todayISO}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) return;
                            handleUpdateFixture(fix.id, {
                              specificDateISO: val,
                              day: getDayOfWeek(parseISODateLocal(val)),
                            });
                          }}
                          className="bg-transparent text-xs font-bold text-blue-700 outline-none dark:text-cyan-300"
                        />
                      </div>
                    ) : (
                      <div className="grid grid-cols-7 gap-1">
                        {DAYS_OF_WEEK.map((d) => {
                          const isDay = fix.day === d;
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => {
                                haptics.tick();
                                handleUpdateFixture(fix.id, { day: d });
                              }}
                              className={`min-h-[32px] rounded-full text-[10.5px] font-bold transition ${
                                isDay
                                  ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                                  : 'bg-white/60 text-[#0B234A]/75 hover:bg-white/85 dark:bg-white/5 dark:text-sky-100/75'
                              }`}
                            >
                              {d}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Rounded Glass Time Buttons */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          setClockTarget({ fixtureId: fix.id, field: 'startTime' });
                        }}
                        className="ios-glass-control flex min-h-[40px] items-center justify-between rounded-full px-3.5 text-xs font-bold text-[#07142B] dark:text-white"
                      >
                        <span className="text-[10px] font-semibold opacity-65">Start</span>
                        <span className="tabular-nums flex items-center gap-1">
                          {formatTime12h(fix.startTime)}
                          <Clock className="h-3 w-3 text-blue-600 dark:text-cyan-300" />
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          setClockTarget({ fixtureId: fix.id, field: 'endTime' });
                        }}
                        className="ios-glass-control flex min-h-[40px] items-center justify-between rounded-full px-3.5 text-xs font-bold text-[#07142B] dark:text-white"
                      >
                        <span className="text-[10px] font-semibold opacity-65">End</span>
                        <span className="tabular-nums flex items-center gap-1">
                          {formatTime12h(fix.endTime)}
                          <Clock className="h-3 w-3 text-blue-600 dark:text-cyan-300" />
                        </span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Fluid Toggles (soft surface, no nested border frame) */}
            <div className="divide-y divide-white/25 rounded-[26px] bg-white/50 px-4 py-1 dark:divide-white/10 dark:bg-white/[0.06]">
              <div className="flex items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-[#07142B] dark:text-white">
                    Auto-Sync to Timetable
                  </p>
                  <p className="text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                    Adds weekly, biweekly, or dated blocks for every fixture
                  </p>
                </div>
                <LiquidSwitch
                  checked={syncToTimetable}
                  onToggle={() => setSyncToTimetable((v) => !v)}
                />
              </div>

              <div className="flex items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-[#07142B] dark:text-white">
                    Plan Revise Cadence After Saving
                  </p>
                  <p className="text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                    Pick 1–4 recall days (+0d, +1d, +4d, +6d) matching class cadence
                  </p>
                </div>
                <LiquidSwitch
                  checked={planReviseAfterSave}
                  onToggle={() => setPlanReviseAfterSave((v) => !v)}
                />
              </div>

              <div className="flex items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-[#07142B] dark:text-white">
                    Focus Lock During Class
                  </p>
                  <p className="text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                    Automatically locks apps while class is live
                  </p>
                </div>
                <LiquidSwitch
                  checked={autoBlock}
                  onToggle={() => setAutoBlock((v) => !v)}
                />
              </div>
            </div>
          </div>
        </CrystalSheet>
      )}

      {clockTarget !== null && (
        <GlassTimePicker
          open
          label={clockTarget.field === 'startTime' ? 'Class Start Time' : 'Class End Time'}
          value={clockValue}
          onChange={(newTime) =>
            handleUpdateFixture(clockTarget.fixtureId, {
              [clockTarget.field]: newTime,
            })
          }
          onClose={() => setClockTarget(null)}
        />
      )}
    </div>
  );
}
