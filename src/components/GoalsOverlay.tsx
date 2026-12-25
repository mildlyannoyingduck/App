import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  FileBarChart2,
  Flame,
  Layers,
  Minus,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Trophy,
} from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { SUBJECT_META } from '../data/previewData';
import {
  GoalHoursScope,
  GoalPaperMetric,
  GoalTimeframe,
  GoalType,
  StudyGoal,
  StudyTask,
  SubjectId,
} from '../types';
import { formatUsdCompact, useCurrencySync } from '../utils/exchangeRate';
import { EvaluatedGoal, GoalsSummary } from '../utils/goalsEngine';
import { haptics } from '../utils/haptics';
import {
  CrystalSheet,
  InfoTip,
  LiquidSegmentedControl,
  LiquidSwitch,
} from './FluidControls';

interface GoalsOverlayProps {
  open: boolean;
  todayISO: string;
  goals: StudyGoal[];
  evaluatedGoals: EvaluatedGoal[];
  summary: GoalsSummary;
  tasks: StudyTask[];
  onClose: () => void;
  onAddGoal: (goal: Omit<StudyGoal, 'id' | 'createdAtISO'>) => void;
  onUpdateGoal: (goal: StudyGoal) => void;
  onDeleteGoal: (goalId: string) => void;
  onAdjustManualGoal: (goalId: string, delta: number) => void;
  onClaimReward: (goalId: string, periodKey: string, rewardUsd: number, title: string) => void;
}

type ViewFilter = 'active' | 'completed' | 'all';

const VIEW_TABS: { id: ViewFilter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'all', label: 'All Goals' },
];

const TYPE_OPTIONS: { id: GoalType; label: string; Icon: typeof Clock }[] = [
  { id: 'hours', label: 'Study Hours', Icon: Clock },
  { id: 'papers', label: 'Past Papers', Icon: FileBarChart2 },
  { id: 'streak', label: 'Streak', Icon: Flame },
  { id: 'series', label: 'Series Link', Icon: Layers },
  { id: 'custom', label: 'Custom', Icon: Target },
];

const TIMEFRAME_OPTIONS: { id: GoalTimeframe; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'deadline', label: 'Deadline' },
  { id: 'all-time', label: 'All-Time' },
];

const SUBJECT_OPTIONS: { id: SubjectId | 'all'; label: string }[] = [
  { id: 'all', label: 'All Subjects' },
  { id: 'biology', label: 'Biology' },
  { id: 'physics', label: 'Physics' },
  { id: 'chemistry', label: 'Chemistry' },
  { id: 'other', label: 'Other' },
];

const HOURS_SCOPE_OPTIONS: { id: GoalHoursScope; label: string }[] = [
  { id: 'total', label: 'Total Hours' },
  { id: 'class', label: 'Class Hours' },
  { id: 'self-study', label: 'Self-Study' },
];

const PAPER_METRIC_OPTIONS: { id: GoalPaperMetric; label: string }[] = [
  { id: 'count', label: 'Paper Count' },
  { id: 'avg-score', label: 'Average %' },
];

const REWARD_PRESETS = [0, 2500, 5000, 10000, 25000];

interface GoalTemplate {
  id: string;
  label: string;
  title: string;
  type: GoalType;
  timeframe: GoalTimeframe;
  targetValue: number;
  unitLabel: string;
  subject: SubjectId | 'all';
  hoursScope?: GoalHoursScope;
  paperMetric?: GoalPaperMetric;
  recurring?: boolean;
  rewardCashUsd: number;
}

const STARTER_TEMPLATES: GoalTemplate[] = [
  {
    id: 'tpl-6h-day',
    label: '6h Today',
    title: 'Daily 6h Study Sprint',
    type: 'hours',
    timeframe: 'daily',
    targetValue: 6,
    unitLabel: 'h',
    subject: 'all',
    hoursScope: 'total',
    recurring: true,
    rewardCashUsd: 2500,
  },
  {
    id: 'tpl-30h-wk',
    label: '30h Week',
    title: '30h Weekly Self-Study',
    type: 'hours',
    timeframe: 'weekly',
    targetValue: 30,
    unitLabel: 'h',
    subject: 'all',
    hoursScope: 'self-study',
    recurring: true,
    rewardCashUsd: 10000,
  },
  {
    id: 'tpl-10-bio',
    label: '10 Bio Papers',
    title: 'Complete 10 Biology Papers',
    type: 'papers',
    timeframe: 'monthly',
    targetValue: 10,
    unitLabel: ' papers',
    subject: 'biology',
    paperMetric: 'count',
    recurring: true,
    rewardCashUsd: 10000,
  },
  {
    id: 'tpl-14d-streak',
    label: '14d Streak',
    title: '14-Day Study Streak',
    type: 'streak',
    timeframe: 'all-time',
    targetValue: 14,
    unitLabel: 'd',
    subject: 'all',
    recurring: false,
    rewardCashUsd: 25000,
  },
  {
    id: 'tpl-custom',
    label: 'Custom Target',
    title: 'Finish Revision Cards',
    type: 'custom',
    timeframe: 'deadline',
    targetValue: 20,
    unitLabel: ' sets',
    subject: 'all',
    recurring: false,
    rewardCashUsd: 5000,
  },
];

function getGoalTypeMeta(type: GoalType): { Icon: typeof Clock; chipClass: string } {
  switch (type) {
    case 'hours':
      return {
        Icon: Clock,
        chipClass: 'bg-blue-500/15 text-blue-700 dark:bg-cyan-400/18 dark:text-cyan-200',
      };
    case 'papers':
      return {
        Icon: FileBarChart2,
        chipClass: 'bg-purple-500/15 text-purple-700 dark:bg-purple-400/20 dark:text-purple-200',
      };
    case 'streak':
      return {
        Icon: Flame,
        chipClass: 'bg-amber-500/18 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200',
      };
    case 'series':
      return {
        Icon: Layers,
        chipClass: 'bg-sky-500/15 text-sky-700 dark:bg-sky-400/18 dark:text-sky-200',
      };
    default:
      return {
        Icon: Target,
        chipClass: 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/18 dark:text-emerald-200',
      };
  }
}

function defaultUnitFor(type: GoalType, paperMetric: GoalPaperMetric): string {
  if (type === 'hours') return 'h';
  if (type === 'papers') return paperMetric === 'avg-score' ? '%' : ' papers';
  if (type === 'streak') return 'd';
  if (type === 'series') return ' sessions';
  return ' items';
}

function isRecurringEligible(tf: GoalTimeframe): boolean {
  return tf === 'daily' || tf === 'weekly' || tf === 'monthly';
}

export const GoalsOverlay = memo(function GoalsOverlay({
  open,
  todayISO,
  goals,
  evaluatedGoals,
  summary,
  tasks,
  onClose,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
  onAdjustManualGoal,
  onClaimReward,
}: GoalsOverlayProps) {
  useCurrencySync();
  const [filter, setFilter] = useState<ViewFilter>('active');
  const [showArchived, setShowArchived] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add / Edit modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<GoalType>('hours');
  const [timeframe, setTimeframe] = useState<GoalTimeframe>('weekly');
  const [subject, setSubject] = useState<SubjectId | 'all'>('all');
  const [hoursScope, setHoursScope] = useState<GoalHoursScope>('total');
  const [paperMetric, setPaperMetric] = useState<GoalPaperMetric>('count');
  const [linkedTaskId, setLinkedTaskId] = useState<string>('');
  const [targetStr, setTargetStr] = useState('10');
  const [unitLabel, setUnitLabel] = useState('h');
  const [deadlineISO, setDeadlineISO] = useState('');
  const [recurring, setRecurring] = useState(true);
  const [rewardCashUsd, setRewardCashUsd] = useState<number>(5000);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !editorOpen) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, editorOpen, onClose]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const seriesTasks = useMemo(
    () => tasks.filter((t) => Array.isArray(t.checklist) && t.checklist.length > 0),
    [tasks],
  );

  const visibleGoals = useMemo(() => {
    const base = evaluatedGoals.filter((e) => (showArchived ? true : !e.goal.archived));
    if (filter === 'active') return base.filter((e) => !e.isComplete);
    if (filter === 'completed') return base.filter((e) => e.isComplete);
    return base;
  }, [evaluatedGoals, filter, showArchived]);

  const archivedCount = useMemo(
    () => goals.filter((g) => g.archived).length,
    [goals],
  );

  const openCreateModal = (tpl?: GoalTemplate) => {
    haptics.tick();
    setEditingId(null);
    setFormError(null);
    if (tpl) {
      setTitle(tpl.title);
      setType(tpl.type);
      setTimeframe(tpl.timeframe);
      setSubject(tpl.subject);
      setHoursScope(tpl.hoursScope ?? 'total');
      setPaperMetric(tpl.paperMetric ?? 'count');
      setLinkedTaskId('');
      setTargetStr(String(tpl.targetValue));
      setUnitLabel(tpl.unitLabel);
      setDeadlineISO(tpl.timeframe === 'deadline' ? todayISO : '');
      setRecurring(Boolean(tpl.recurring && isRecurringEligible(tpl.timeframe)));
      setRewardCashUsd(tpl.rewardCashUsd);
    } else {
      setTitle('');
      setType('hours');
      setTimeframe('weekly');
      setSubject('all');
      setHoursScope('total');
      setPaperMetric('count');
      setLinkedTaskId(seriesTasks[0]?.id ?? '');
      setTargetStr('15');
      setUnitLabel('h');
      setDeadlineISO('');
      setRecurring(true);
      setRewardCashUsd(5000);
    }
    setEditorOpen(true);
  };

  const openEditModal = (goal: StudyGoal) => {
    haptics.tick();
    setEditingId(goal.id);
    setFormError(null);
    setTitle(goal.title);
    setType(goal.type);
    setTimeframe(goal.timeframe);
    setSubject(goal.subject ?? 'all');
    setHoursScope(goal.hoursScope ?? 'total');
    setPaperMetric(goal.paperMetric ?? 'count');
    setLinkedTaskId(goal.linkedTaskId ?? seriesTasks[0]?.id ?? '');
    setTargetStr(String(goal.targetValue));
    setUnitLabel(goal.unitLabel);
    setDeadlineISO(goal.deadlineISO ?? '');
    setRecurring(Boolean(goal.recurring));
    setRewardCashUsd(goal.rewardCashUsd ?? 0);
    setEditorOpen(true);
  };

  const handleSelectType = (nextType: GoalType) => {
    haptics.tick();
    setType(nextType);
    setFormError(null);
    if (nextType === 'series' && !linkedTaskId && seriesTasks[0]) {
      setLinkedTaskId(seriesTasks[0].id);
      setTargetStr(String(seriesTasks[0].checklist.length || 1));
    }
    if (nextType === 'hours') {
      setUnitLabel('h');
    } else if (nextType === 'papers') {
      setUnitLabel(defaultUnitFor('papers', paperMetric));
    } else if (nextType === 'streak') {
      setUnitLabel('d');
      setTimeframe('all-time');
      setRecurring(false);
    } else if (nextType === 'series') {
      setUnitLabel(' sessions');
      setTimeframe('all-time');
      setRecurring(false);
    } else {
      setUnitLabel(' items');
    }
  };

  const handleSave = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Enter a goal title.');
      return;
    }

    if (type === 'series' && !linkedTaskId) {
      setFormError('Select a series to track.');
      return;
    }

    let numericTarget = Number(targetStr);
    if (type === 'series') {
      const linked = seriesTasks.find((t) => t.id === linkedTaskId);
      numericTarget = Math.max(1, linked?.checklist.length ?? 1);
    } else if (!Number.isFinite(numericTarget) || numericTarget <= 0) {
      setFormError('Enter a target greater than 0.');
      return;
    }

    if (timeframe === 'deadline' && !deadlineISO) {
      setFormError('Choose a target deadline date.');
      return;
    }

    const cleanUnit =
      unitLabel.trim().length > 0
        ? unitLabel
        : defaultUnitFor(type, paperMetric);

    const payload: Omit<StudyGoal, 'id' | 'createdAtISO'> = {
      title: cleanTitle,
      type,
      timeframe,
      targetValue: Math.round(numericTarget * 10) / 10,
      unitLabel: cleanUnit,
      subject: type === 'hours' || type === 'papers' ? subject : undefined,
      hoursScope: type === 'hours' ? hoursScope : undefined,
      paperMetric: type === 'papers' ? paperMetric : undefined,
      linkedTaskId: type === 'series' ? linkedTaskId : undefined,
      deadlineISO: timeframe === 'deadline' ? deadlineISO : undefined,
      recurring: isRecurringEligible(timeframe) ? recurring : false,
      rewardCashUsd: rewardCashUsd > 0 ? rewardCashUsd : undefined,
    };

    if (editingId) {
      const existing = goals.find((g) => g.id === editingId);
      if (existing) {
        onUpdateGoal({
          ...existing,
          ...payload,
        });
      }
    } else {
      onAddGoal({
        ...payload,
        currentManualValue: type === 'custom' ? 0 : undefined,
        claimedPeriodKeys: [],
        archived: false,
      });
    }

    haptics.success();
    setEditorOpen(false);
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Goals and Targets"
      className="animate-overlay-in sheet-scroll fixed inset-0 z-[73] overflow-y-auto overscroll-contain bg-[#EAF2FF]/[0.97] text-[#07142B] dark:bg-[#03091B]/[0.97] dark:text-white"
    >
      {/* Ambient Halo */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="arctic-grid-bg absolute inset-0 opacity-70" />
        <div
          className="absolute left-1/2 top-[-140px] h-[420px] w-[520px] -translate-x-1/2 rounded-full opacity-75"
          style={{
            background:
              'radial-gradient(circle, rgba(16,185,129,0.22) 0%, rgba(56,189,248,0.08) 45%, rgba(37,99,235,0) 72%)',
          }}
        />
      </div>

      {/* Sticky TopBar */}
      <header className="ios-glass-topbar sticky top-0 z-20">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-2 px-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => {
              haptics.tick();
              onClose();
            }}
            className="ios-glass-control inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#07142B] transition-transform active:scale-95 dark:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <Target className="h-4 w-4 shrink-0 text-emerald-500" />
            <span className="font-brand truncate text-sm font-bold tracking-tight text-[#07142B] dark:text-white sm:text-base">
              Goals &amp; Targets
            </span>
          </div>

          <button
            type="button"
            onClick={() => openCreateModal()}
            className="tactile-press inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-3 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-500 dark:bg-emerald-500 dark:text-[#031F16]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Goal</span>
          </button>
        </div>
      </header>

      <div className="relative z-10 mx-auto max-w-4xl space-y-4 px-3.5 pb-20 pt-4 sm:px-6">
        {/* Hero Summary */}
        <section className="ios-glass rounded-[28px] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-bold text-[#07142B] dark:text-white sm:text-base">
                Target Overview
              </h1>
              <InfoTip
                title="Goals & Targets"
                text="Create auto-tracked goals for study hours, past papers, streak days, or linked series, plus custom counters. Recurring targets reset automatically each period and pay out bonus cash when claimed."
              />
            </div>
            {archivedCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  setShowArchived((prev) => !prev);
                }}
                className={`ios-glass-control tactile-press inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold ${
                  showArchived
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-[#0B234A]/70 dark:text-sky-200/75'
                }`}
              >
                <Archive className="h-3 w-3" />
                <span>{showArchived ? 'Hide Archived' : `Archived (${archivedCount})`}</span>
              </button>
            )}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2.5">
            <div className="ios-glass-tile rounded-[20px] p-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/70">
                Active
              </p>
              <p className="tabular-nums mt-0.5 text-xl font-extrabold text-blue-700 dark:text-cyan-300">
                {summary.activeCount}
              </p>
            </div>
            <div className="ios-glass-tile rounded-[20px] p-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/70">
                Done
              </p>
              <p className="tabular-nums mt-0.5 text-xl font-extrabold text-emerald-600 dark:text-emerald-300">
                {summary.completedCount}
              </p>
            </div>
            <div
              className={`ios-glass-tile rounded-[20px] border p-3 text-center ${
                summary.claimableCount > 0
                  ? 'border-amber-400/60 bg-amber-400/12'
                  : 'border-transparent'
              }`}
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/70">
                Claimable
              </p>
              <p className="tabular-nums mt-0.5 text-xl font-extrabold text-amber-600 dark:text-amber-300">
                {summary.claimableCount}
              </p>
            </div>
          </div>

          <div className="mt-3">
            <LiquidSegmentedControl
              options={VIEW_TABS}
              value={filter}
              onChange={setFilter}
              activeClassName="bg-emerald-600 shadow-sm dark:bg-emerald-500"
            />
          </div>
        </section>

        {/* Empty State */}
        {visibleGoals.length === 0 ? (
          <section className="ios-glass rounded-[28px] p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
              <Target className="h-6 w-6" />
            </div>
            <h2 className="mt-3 text-sm font-bold text-[#07142B] dark:text-white">
              {goals.length === 0
                ? 'Set your first study target'
                : filter === 'active'
                  ? 'No active goals left'
                  : 'No goals match this filter'}
            </h2>
            <p className="mt-1 text-xs text-[#0B234A]/70 dark:text-sky-200/75">
              Start from a quick preset or build a custom goal.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {STARTER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => openCreateModal(tpl)}
                  className="ios-glass-control tactile-press inline-flex min-h-[34px] items-center gap-1 rounded-full px-3 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{tpl.label}</span>
                </button>
              ))}
            </div>
          </section>
        ) : (
          <section className="space-y-3">
            {visibleGoals.map((entry) => {
              const {
                goal,
                progressPct,
                isComplete,
                periodKey,
                rewardClaimed,
                canClaimReward,
                daysLeft,
                progressDisplay,
                timeframeLabel,
                scopeHint,
              } = entry;
              const { Icon: TypeIcon, chipClass } = getGoalTypeMeta(goal.type);
              const isConfirmingDelete = confirmDeleteId === goal.id;
              const subjMeta =
                goal.subject && goal.subject !== 'all' ? SUBJECT_META[goal.subject] : null;

              return (
                <article
                  key={goal.id}
                  className={`ios-glass rounded-[26px] border p-4 transition-colors ${
                    goal.archived
                      ? 'opacity-70 border-white/25'
                      : canClaimReward
                        ? 'border-amber-400/65 shadow-[0_10px_28px_-14px_rgba(245,158,11,0.45)]'
                        : isComplete
                          ? 'border-emerald-400/55'
                          : 'border-white/40 dark:border-sky-300/15'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${chipClass}`}
                      >
                        <TypeIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="truncate text-sm font-bold text-[#07142B] dark:text-white">
                            {goal.title}
                          </h3>
                          {goal.archived && (
                            <span className="rounded-full bg-slate-500/20 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                              Archived
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold text-[#0B234A]/72 dark:text-sky-200/78">
                          <span>{timeframeLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className={subjMeta ? subjMeta.text : ''}>{scopeHint}</span>
                          {goal.recurring && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-sky-700 dark:text-cyan-300">Auto-reset</span>
                            </>
                          )}
                          {daysLeft !== null && (
                            <span
                              className={`tabular-nums inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                daysLeft < 0
                                  ? 'bg-red-500/18 text-red-700 dark:text-red-300'
                                  : daysLeft <= 3
                                    ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                                    : 'bg-blue-500/12 text-blue-700 dark:bg-cyan-400/15 dark:text-cyan-200'
                              }`}
                            >
                              <Calendar className="h-2.5 w-2.5" />
                              {daysLeft < 0
                                ? `${Math.abs(daysLeft)}d overdue`
                                : daysLeft === 0
                                  ? 'Due today'
                                  : `${daysLeft}d left`}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span
                        className={`tabular-nums text-base font-extrabold ${
                          isComplete
                            ? 'text-emerald-600 dark:text-emerald-300'
                            : 'text-[#07142B] dark:text-white'
                        }`}
                      >
                        {progressPct}%
                      </span>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="mt-3">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-blue-950/12 dark:bg-white/12">
                      <div
                        style={{ width: `${progressPct}%` }}
                        className={`liquid-bar h-full rounded-full transition-[width] duration-300 ${
                          isComplete
                            ? 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                            : 'bg-gradient-to-r from-blue-600 to-cyan-400'
                        }`}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold">
                      <span className="tabular-nums text-[#0B234A]/80 dark:text-sky-100/85">
                        {progressDisplay}
                      </span>
                      {goal.rewardCashUsd && goal.rewardCashUsd > 0 ? (
                        <span
                          className={`tabular-nums inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            rewardClaimed
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : canClaimReward
                                ? 'bg-amber-500/22 text-amber-800 dark:text-amber-200'
                                : 'bg-blue-500/12 text-blue-700 dark:bg-white/10 dark:text-sky-200'
                          }`}
                        >
                          <Trophy className="h-2.5 w-2.5" />
                          {rewardClaimed
                            ? `Claimed ${formatUsdCompact(goal.rewardCashUsd, true)}`
                            : `Bonus ${formatUsdCompact(goal.rewardCashUsd, true)}`}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Actions row */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#0B234A]/8 pt-2.5 dark:border-white/10">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {goal.type === 'custom' && !goal.archived && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              haptics.tick();
                              onAdjustManualGoal(goal.id, -1);
                            }}
                            aria-label="Decrease progress by 1"
                            className="ios-glass-control tactile-press inline-flex h-8 items-center gap-0.5 rounded-full px-2.5 text-xs font-bold text-[#07142B] dark:text-white"
                          >
                            <Minus className="h-3 w-3" />
                            <span>1</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              haptics.tap();
                              onAdjustManualGoal(goal.id, 1);
                            }}
                            aria-label="Increase progress by 1"
                            className="tactile-press inline-flex h-8 items-center gap-0.5 rounded-full bg-blue-600 px-3 text-xs font-bold text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]"
                          >
                            <Plus className="h-3 w-3" />
                            <span>1</span>
                          </button>
                        </>
                      )}

                      {canClaimReward && goal.rewardCashUsd && (
                        <button
                          type="button"
                          onClick={() => {
                            haptics.success();
                            onClaimReward(goal.id, periodKey, goal.rewardCashUsd!, goal.title);
                          }}
                          className="tactile-press inline-flex h-8 items-center gap-1 rounded-full bg-emerald-600 px-3.5 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-emerald-500 dark:bg-emerald-500 dark:text-[#031F16]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Claim +{formatUsdCompact(goal.rewardCashUsd, true)}</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isConfirmingDelete ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              haptics.tap();
                              onDeleteGoal(goal.id);
                              setConfirmDeleteId(null);
                            }}
                            className="tactile-press inline-flex h-8 items-center rounded-full bg-red-600 px-3 text-[11px] font-bold text-white"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="ios-glass-control tactile-press inline-flex h-8 items-center rounded-full px-2.5 text-[11px] font-semibold text-[#07142B] dark:text-white"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              haptics.tick();
                              onUpdateGoal({ ...goal, archived: !goal.archived });
                            }}
                            aria-label={goal.archived ? 'Restore goal' : 'Archive goal'}
                            className="ios-glass-control tactile-press inline-flex h-8 w-8 items-center justify-center rounded-full text-[#0B234A]/70 dark:text-sky-200/80"
                          >
                            {goal.archived ? (
                              <ArchiveRestore className="h-3.5 w-3.5" />
                            ) : (
                              <Archive className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(goal)}
                            aria-label="Edit goal"
                            className="ios-glass-control tactile-press inline-flex h-8 w-8 items-center justify-center rounded-full text-[#0B234A]/70 dark:text-sky-200/80"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              haptics.tick();
                              setConfirmDeleteId(goal.id);
                            }}
                            aria-label="Delete goal"
                            className="ios-glass-control tactile-press inline-flex h-8 w-8 items-center justify-center rounded-full text-red-600/85 dark:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* Quick presets row when goals exist */}
        {goals.length > 0 && (
          <section className="ios-glass rounded-[24px] p-3.5">
            <div className="mb-2 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
              <span className="text-xs font-bold text-[#07142B] dark:text-white">
                Quick Templates
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {STARTER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => openCreateModal(tpl)}
                  className="ios-glass-control tactile-press inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 text-[11px] font-semibold text-[#07142B] dark:text-sky-100"
                >
                  <Plus className="h-3 w-3 text-emerald-500" />
                  <span>{tpl.label}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Add / Edit Goal CrystalSheet */}
      <CrystalSheet
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        zIndexClass="z-[90]"
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="ios-glass-control tactile-press min-h-[42px] flex-1 rounded-full text-xs font-bold text-[#07142B] dark:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="tactile-press min-h-[42px] flex-1 rounded-full bg-emerald-600 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-500 dark:bg-emerald-500 dark:text-[#031F16]"
            >
              {editingId ? 'Save Changes' : 'Create Goal'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-emerald-500" />
              <h2 className="text-base font-extrabold text-[#07142B] dark:text-white">
                {editingId ? 'Edit Goal' : 'New Goal'}
              </h2>
            </div>
            <InfoTip
              title="Goal Tracking"
              text="Study Hours, Past Papers, Streak, and Series Link update automatically from your logged data. Custom goals let you adjust progress with +1 / -1 buttons."
            />
          </div>

          {!editingId && (
            <div className="flex flex-wrap gap-1.5">
              {STARTER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => openCreateModal(tpl)}
                  className="ios-glass-control tactile-press rounded-full px-2.5 py-1 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          )}

          {/* Title */}
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/75">
              Goal Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="e.g. 30h Weekly Self-Study"
              className="ios-glass-control w-full rounded-2xl px-3.5 py-2.5 text-sm font-semibold text-[#07142B] placeholder:text-[#0B234A]/40 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 dark:text-white dark:placeholder:text-sky-200/35"
            />
          </div>

          {/* Type */}
          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/75">
              Tracking Type
            </label>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {TYPE_OPTIONS.map((opt) => {
                const Icon = opt.Icon;
                const active = type === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectType(opt.id)}
                    className={`tactile-press flex min-h-[36px] items-center justify-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-bold transition-colors ${
                      active
                        ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm dark:border-emerald-400 dark:bg-emerald-500 dark:text-[#031F16]'
                        : 'ios-glass-control border-transparent text-[#0B234A]/80 dark:text-sky-100/85'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Subject (Hours & Papers) */}
          {(type === 'hours' || type === 'papers') && (
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/75">
                Subject Focus
              </label>
              <div className="flex flex-wrap gap-1.5">
                {SUBJECT_OPTIONS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setSubject(s.id);
                    }}
                    className={`tactile-press rounded-full border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                      subject === s.id
                        ? 'border-blue-600 bg-blue-600 text-white dark:border-cyan-400 dark:bg-cyan-400 dark:text-[#04143B]'
                        : 'ios-glass-control border-transparent text-[#0B234A]/80 dark:text-sky-100/85'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Hours Scope */}
          {type === 'hours' && (
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/75">
                Hours Scope
              </label>
              <LiquidSegmentedControl
                options={HOURS_SCOPE_OPTIONS}
                value={hoursScope}
                onChange={setHoursScope}
              />
            </div>
          )}

          {/* Paper Metric */}
          {type === 'papers' && (
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/75">
                Paper Metric
              </label>
              <LiquidSegmentedControl
                options={PAPER_METRIC_OPTIONS}
                value={paperMetric}
                onChange={(m) => {
                  setPaperMetric(m);
                  setUnitLabel(defaultUnitFor('papers', m));
                }}
              />
            </div>
          )}

          {/* Series picker */}
          {type === 'series' && (
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/75">
                Linked Series
              </label>
              {seriesTasks.length === 0 ? (
                <p className="ios-glass-tile rounded-2xl p-3 text-xs text-[#0B234A]/70 dark:text-sky-200/75">
                  No multi-session series found yet. Create a series in Planner first.
                </p>
              ) : (
                <select
                  value={linkedTaskId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setLinkedTaskId(id);
                    const found = seriesTasks.find((t) => t.id === id);
                    if (found?.checklist) setTargetStr(String(found.checklist.length));
                  }}
                  className="ios-glass-control w-full rounded-2xl px-3.5 py-2.5 text-sm font-semibold text-[#07142B] focus:outline-none focus:ring-2 focus:ring-emerald-500/50 dark:text-white"
                >
                  {seriesTasks.map((t) => (
                    <option key={t.id} value={t.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                      {t.title} ({t.checklist.length} sessions)
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Timeframe */}
          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/75">
              Timeframe
            </label>
            <div className="flex flex-wrap gap-1.5">
              {TIMEFRAME_OPTIONS.map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setTimeframe(tf.id);
                    if (!isRecurringEligible(tf.id)) setRecurring(false);
                    if (tf.id === 'deadline' && !deadlineISO) setDeadlineISO(todayISO);
                  }}
                  className={`tactile-press rounded-full border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                    timeframe === tf.id
                      ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-400 dark:bg-emerald-500 dark:text-[#031F16]'
                      : 'ios-glass-control border-transparent text-[#0B234A]/80 dark:text-sky-100/85'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>
          </div>

          {/* Deadline Date */}
          {timeframe === 'deadline' && (
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/75">
                Target Date
              </label>
              <input
                type="date"
                value={deadlineISO}
                onChange={(e) => setDeadlineISO(e.target.value)}
                className="ios-glass-control w-full rounded-2xl px-3.5 py-2.5 text-sm font-semibold text-[#07142B] focus:outline-none focus:ring-2 focus:ring-emerald-500/50 dark:text-white"
              />
            </div>
          )}

          {/* Target Value & Unit */}
          {type !== 'series' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/75">
                  Target
                </label>
                <input
                  type="number"
                  min="0.5"
                  step={type === 'hours' ? '0.5' : '1'}
                  value={targetStr}
                  onChange={(e) => {
                    setTargetStr(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  className="ios-glass-control tabular-nums w-full rounded-2xl px-3.5 py-2.5 text-sm font-bold text-[#07142B] focus:outline-none focus:ring-2 focus:ring-emerald-500/50 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/75">
                  Unit Label
                </label>
                <input
                  type="text"
                  value={unitLabel}
                  onChange={(e) => setUnitLabel(e.target.value)}
                  disabled={type !== 'custom'}
                  className="ios-glass-control w-full rounded-2xl px-3.5 py-2.5 text-sm font-semibold text-[#07142B] disabled:opacity-65 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 dark:text-white"
                />
              </div>
            </div>
          )}

          {/* Auto-reset toggle */}
          {isRecurringEligible(timeframe) && (
            <div className="ios-glass-tile flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-[#07142B] dark:text-white">
                  Auto-reset each period
                </span>
                <InfoTip
                  title="Auto-reset"
                  text="Automatically starts fresh progress and unlocks a new bonus claim every day, week, or month."
                />
              </div>
              <LiquidSwitch
                checked={recurring}
                onToggle={() => setRecurring((prev) => !prev)}
                ariaLabel="Toggle auto-reset each period"
              />
            </div>
          )}

          {/* Reward Bonus */}
          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/75">
              Cash Reward Bonus
            </label>
            <div className="flex flex-wrap gap-1.5">
              {REWARD_PRESETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setRewardCashUsd(amt);
                  }}
                  className={`tabular-nums tactile-press rounded-full border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                    rewardCashUsd === amt
                      ? 'border-amber-500 bg-amber-500 text-[#1F1200] shadow-sm'
                      : 'ios-glass-control border-transparent text-[#0B234A]/80 dark:text-sky-100/85'
                  }`}
                >
                  {amt === 0 ? 'None' : formatUsdCompact(amt, true)}
                </button>
              ))}
            </div>
          </div>

          {formError && (
            <p className="rounded-xl bg-red-500/15 px-3 py-2 text-xs font-bold text-red-700 dark:text-red-300">
              {formError}
            </p>
          )}
        </div>
      </CrystalSheet>
    </div>,
    document.body,
  );
});
