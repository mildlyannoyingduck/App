import {
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  Coffee,
  Inbox,
  Layers,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Shield,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import {
  CLASS_SESSION_KINDS,
  findSyllabusUnit,
  formatSessionKindLabel,
  getSlotVisualMeta,
  IMPORTANCE_META,
  isSchoolSlot,
  resolveSlotSessionKind,
  SELF_STUDY_SESSION_KINDS,
  SESSION_KIND_META,
  SUBJECT_META,
  SYLLABUS_UNITS,
} from '../data/previewData';
import {
  RegularSlotKind,
  SessionKind,
  SlotCategory,
  StudyChecklistItem,
  StudyTask,
  SubjectId,
  TaskImportance,
  TimetableSlot,
} from '../types';
import {
  addSubtasksToParent,
  countChecklistProgress,
  removeSubtaskFromParent,
  resetAllChecklistItems,
  toggleParentChecklistItem,
  toggleSubtaskItem,
} from '../utils/checklistUtils';
import { addDaysISO, formatShortDateISO, getTodayISO } from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import { formatUsdFull, useCurrencySync } from '../utils/exchangeRate';
import { ACADEMIC_PAYOUTS_USD, computeSlotCashPreview } from '../utils/wealthEngine';
import {
  computeDefaultIntervalWindow,
  formatDuration,
  formatTime12h,
  getDurationMinutes,
  getEffectiveDurationMinutes,
  getSessionIntervalWindow,
} from '../utils/timeUtils';
import {
  CUSTOM_SESSION_GLYPH_OPTIONS,
  CustomGlyphIcon,
} from './CrystalIcons';
import { CrystalSheet, LiquidSwitch } from './FluidControls';
import { GlassTimePicker } from './GlassTimePicker';

interface RegularSlotDetailSheetProps {
  slot: TimetableSlot | null;
  allSlots: TimetableSlot[];
  tasks?: StudyTask[];
  dateISO: string;
  isCompleted: boolean;
  xpReward?: number;
  cashRewardUsd?: number;
  onClose: () => void;
  onToggleComplete: () => void;
  onUpdateSlot: (updated: TimetableSlot) => void;
  onDeleteSlot?: (slotId: string) => void;
  onUnscheduleSlot?: (slotId: string) => void;
  onLinkSlotToSeries?: (slotId: string, seriesId: string | null) => void;
  onScheduleSlot?: (slot: TimetableSlot) => void;
  onConvertToSeries?: (slot: TimetableSlot) => void;
  onOpenTimetable?: () => void;
  onStartFocusSession?: (slot: TimetableSlot) => void;
  onCutSlot?: (slot: TimetableSlot, dateISO: string) => void;
}

const TASK_KIND_OPTIONS: { id: RegularSlotKind; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'unit-covering', label: 'Unit Covering' },
  { id: 'homework', label: 'Homework' },
  { id: 'missed', label: 'Missed' },
];

const PLAYBACK_SPEEDS: Array<1 | 1.25 | 1.5 | 2> = [1, 1.25, 1.5, 2];
const SESSION_ICON_CHOICES = CUSTOM_SESSION_GLYPH_OPTIONS;
const SESSION_COLOR_SWATCHES = ['', '#10B981', '#0EA5E9', '#F59E0B', '#8B5CF6', '#EC4899'];

export const RegularSlotDetailSheet = memo(function RegularSlotDetailSheet({
  slot,
  allSlots,
  tasks = [],
  dateISO,
  isCompleted,
  xpReward: _xpReward,
  cashRewardUsd,
  onClose,
  onToggleComplete,
  onUpdateSlot,
  onDeleteSlot,
  onUnscheduleSlot,
  onLinkSlotToSeries,
  onScheduleSlot,
  onConvertToSeries,
  onOpenTimetable,
  onStartFocusSession,
  onCutSlot,
}: RegularSlotDetailSheetProps) {
  useCurrencySync();
  const todayISO = getTodayISO();

  const [titleDraft, setTitleDraft] = useState('');
  const [subjectDraft, setSubjectDraft] = useState<SubjectId>('biology');
  const [categoryDraft, setCategoryDraft] = useState<SlotCategory>('self-study');
  const [sessionKindDraft, setSessionKindDraft] = useState<SessionKind>('study');
  const [playbackSpeedDraft, setPlaybackSpeedDraft] = useState<1 | 1.25 | 1.5 | 2>(1.5);
  const [taskKindDraft, setTaskKindDraft] = useState<RegularSlotKind>('general');
  const [seriesIdDraft, setSeriesIdDraft] = useState('');
  const [unitIdDraft, setUnitIdDraft] = useState('');
  const [sourceClassIdDraft, setSourceClassIdDraft] = useState('');
  const [importanceDraft, setImportanceDraft] = useState<TaskImportance>('medium');
  const [deadlineDraft, setDeadlineDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [autoBlockDraft, setAutoBlockDraft] = useState(true);
  const [metadataLockedDraft, setMetadataLockedDraft] = useState(false);
  const [iconOverrideDraft, setIconOverrideDraft] = useState('');
  const [accentColorDraft, setAccentColorDraft] = useState('');
  const [hasIntervalDraft, setHasIntervalDraft] = useState(false);
  const [intervalStartDraft, setIntervalStartDraft] = useState('12:00');
  const [intervalEndDraft, setIntervalEndDraft] = useState('12:30');
  const [clockTarget, setClockTarget] = useState<'intervalStart' | 'intervalEnd' | null>(null);
  const [newCheckText, setNewCheckText] = useState('');
  const [openSubInputs, setOpenSubInputs] = useState<Record<string, boolean>>({});
  const [subDrafts, setSubDrafts] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!slot) return;
    const resolvedKind = resolveSlotSessionKind(slot);
    const existingIv = getSessionIntervalWindow(slot);
    setTitleDraft(slot.title);
    setSubjectDraft(slot.subject);
    setCategoryDraft(slot.category);
    setSessionKindDraft(resolvedKind);
    setPlaybackSpeedDraft(slot.playbackSpeed ?? 1.5);
    setTaskKindDraft(slot.taskKind ?? 'general');
    setSeriesIdDraft(slot.linkedTaskId ?? '');
    setUnitIdDraft(slot.unitId ?? '');
    setSourceClassIdDraft(slot.sourceClassSlotId ?? '');
    setImportanceDraft(slot.importance ?? 'medium');
    setDeadlineDraft(slot.deadlineISO ?? '');
    setNotesDraft(
      slot.notes ??
        (slot.subtitle && slot.subtitle !== 'Focused revision block' ? slot.subtitle : ''),
    );
    setAutoBlockDraft(slot.autoBlock);
    setMetadataLockedDraft(Boolean(slot.metadataLocked));
    setIconOverrideDraft(slot.iconOverride ?? '');
    setAccentColorDraft(slot.accentColorOverride ?? '');
    setHasIntervalDraft(Boolean(existingIv));
    if (existingIv) {
      setIntervalStartDraft(existingIv.startTime);
      setIntervalEndDraft(existingIv.endTime);
    } else {
      const defIv = computeDefaultIntervalWindow(slot.startTime, slot.endTime);
      setIntervalStartDraft(defIv.intervalStartTime);
      setIntervalEndDraft(defIv.intervalEndTime);
    }
    setClockTarget(null);
    setNewCheckText('');
    setOpenSubInputs({});
    setSubDrafts({});
    setConfirmDelete(false);
  }, [slot?.id]);

  const classOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{
      id: string;
      title: string;
      subject: SubjectId;
      day: TimetableSlot['day'];
      label: string;
    }> = [];
    for (const s of allSlots) {
      if (s.category !== 'class' || isSchoolSlot(s) || s.isUnscheduled) continue;
      const key = `${s.subject}::${s.title}::${s.day}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        id: s.id,
        title: s.title,
        subject: s.subject,
        day: s.day,
        label: `${s.title} (${s.day})`,
      });
    }
    return list;
  }, [allSlots]);

  const activeSeriesOptions = useMemo(
    () => tasks.filter((t) => t.status === 'active' || t.id === slot?.linkedTaskId),
    [tasks, slot?.linkedTaskId],
  );

  if (!slot) return null;

  const isSchool = isSchoolSlot(slot);
  const isQueued = Boolean(slot.isUnscheduled);
  const visual = getSlotVisualMeta({ ...slot, subject: isSchool ? slot.subject : subjectDraft });
  const spanMins = isQueued
    ? slot.plannedDurationMins ?? 60
    : getDurationMinutes(slot.startTime, slot.endTime);
  const draftIntervalWindow =
    !isQueued && !isSchool && hasIntervalDraft
      ? getSessionIntervalWindow({
          startTime: slot.startTime,
          endTime: slot.endTime,
          intervalStartTime: intervalStartDraft,
          intervalEndTime: intervalEndDraft,
        })
      : undefined;
  const invalidIntervalRange = !isQueued && !isSchool && hasIntervalDraft && !draftIntervalWindow;
  const durationMins = isQueued
    ? slot.plannedDurationMins ?? 60
    : getEffectiveDurationMinutes({
        startTime: slot.startTime,
        endTime: slot.endTime,
        intervalStartTime: hasIntervalDraft ? intervalStartDraft : undefined,
        intervalEndTime: hasIntervalDraft ? intervalEndDraft : undefined,
      });
  const checklist = slot.checklist ?? [];
  const { total: checkTotalCount, done: doneCount } = countChecklistProgress(checklist);
  const pct = checkTotalCount > 0 ? Math.round((doneCount / checkTotalCount) * 100) : 0;

  const linkedSeries = tasks.find((t) => t.id === (seriesIdDraft || slot.linkedTaskId));
  const seriesOrder = slot.seriesOrder ?? slot.seriesDayIndex;
  const seriesTotal = linkedSeries
    ? Math.max(
        1,
        allSlots.filter((s) => s.linkedTaskId === linkedSeries.id).length,
        linkedSeries.plannedDays ?? 1,
      )
    : undefined;

  const handleToggleItem = (itemId: string) => {
    haptics.tick();
    onUpdateSlot({
      ...slot,
      checklist: toggleParentChecklistItem(checklist, itemId),
    });
  };

  const handleToggleSubtask = (parentId: string, subId: string) => {
    haptics.tick();
    onUpdateSlot({
      ...slot,
      checklist: toggleSubtaskItem(checklist, parentId, subId),
    });
  };

  const handleAddSubtasks = (parentId: string) => {
    const raw = (subDrafts[parentId] ?? '').trim();
    if (!raw) return;
    haptics.tick();
    onUpdateSlot({
      ...slot,
      checklist: addSubtasksToParent(checklist, parentId, raw),
    });
    setSubDrafts((prev) => ({ ...prev, [parentId]: '' }));
  };

  const handleRemoveSubtask = (parentId: string, subId: string) => {
    haptics.tap();
    onUpdateSlot({
      ...slot,
      checklist: removeSubtaskFromParent(checklist, parentId, subId),
    });
  };

  const handleAddItem = () => {
    const clean = newCheckText.trim();
    if (!clean) return;
    haptics.tick();
    const item: StudyChecklistItem = {
      id: `chk-${Date.now()}-${checklist.length}`,
      text: clean,
      done: false,
    };
    onUpdateSlot({
      ...slot,
      checklist: [...checklist, item],
    });
    setNewCheckText('');
  };

  const handleDeleteItem = (itemId: string) => {
    haptics.tap();
    onUpdateSlot({
      ...slot,
      checklist: checklist.filter((c) => c.id !== itemId),
    });
  };

  const handleResetChecks = () => {
    if (checklist.length === 0) return;
    haptics.tap();
    onUpdateSlot({
      ...slot,
      checklist: resetAllChecklistItems(checklist),
    });
  };

  const handleSaveMetadata = () => {
    haptics.success();
    const unitObj = findSyllabusUnit(unitIdDraft);
    const cleanTitle = titleDraft.trim();
    const fallbackTitle = isSchool
      ? slot.title
      : unitObj
        ? `${unitObj.code}: ${unitObj.title}`
        : `${SESSION_KIND_META[sessionKindDraft].label} · ${SUBJECT_META[subjectDraft].short}`;
    const cleanNotes = notesDraft.trim();
    const kindLabel = formatSessionKindLabel({
      category: categoryDraft,
      sessionKind: sessionKindDraft,
      playbackSpeed: sessionKindDraft === 'recording' ? playbackSpeedDraft : undefined,
      title: cleanTitle || fallbackTitle,
      subtitle: slot.subtitle,
      linkedMissedId: slot.linkedMissedId,
      isSchool,
      classPresetId: slot.classPresetId,
    });

    const updatedSlot: TimetableSlot = isSchool
      ? {
          ...slot,
          notes: cleanNotes || undefined,
          autoBlock: false,
        }
      : {
          ...slot,
          subject: subjectDraft,
          category: categoryDraft,
          sessionKind: sessionKindDraft,
          playbackSpeed: sessionKindDraft === 'recording' ? playbackSpeedDraft : undefined,
          title: cleanTitle || fallbackTitle,
          subtitle:
            cleanNotes ||
            (unitObj ? `${unitObj.code} · ${unitObj.title}` : kindLabel),
          notes: cleanNotes || undefined,
          unitId: unitIdDraft || undefined,
          taskKind: categoryDraft === 'self-study' ? taskKindDraft : undefined,
          sourceClassSlotId:
            categoryDraft === 'self-study' &&
            taskKindDraft === 'homework' &&
            sourceClassIdDraft
              ? sourceClassIdDraft
              : undefined,
          importance: importanceDraft,
          deadlineISO: deadlineDraft || undefined,
          autoBlock: autoBlockDraft,
          metadataLocked: metadataLockedDraft || undefined,
          iconOverride: iconOverrideDraft || undefined,
          accentColorOverride: accentColorDraft || undefined,
          intervalStartTime:
            !isQueued && hasIntervalDraft && draftIntervalWindow ? intervalStartDraft : undefined,
          intervalEndTime:
            !isQueued && hasIntervalDraft && draftIntervalWindow ? intervalEndDraft : undefined,
        };

    onUpdateSlot(updatedSlot);

    if (!isSchool && onLinkSlotToSeries && seriesIdDraft !== (slot.linkedTaskId ?? '')) {
      onLinkSlotToSeries(slot.id, seriesIdDraft || null);
    }

    onClose();
  };

  return (
    <>
      <CrystalSheet
        open={true}
        onClose={onClose}
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex flex-wrap items-center gap-2">
            {onDeleteSlot && !confirmDelete && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setConfirmDelete(true);
                }}
                aria-label="Delete session"
                className="ios-glass-control tactile-press inline-flex min-h-[46px] items-center justify-center rounded-full px-4 text-xs font-semibold text-orange-600 dark:text-orange-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            {onDeleteSlot && confirmDelete && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onDeleteSlot(slot.id);
                  onClose();
                }}
                className="min-h-[46px] whitespace-nowrap rounded-full bg-rose-600 px-4 text-xs font-semibold text-white"
              >
                Confirm Delete
              </button>
            )}
            {!isQueued && !isSchool && onUnscheduleSlot && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onUnscheduleSlot(slot.id);
                  onClose();
                }}
                title="Move back to Queued without losing its name or checkboxes"
                className="ios-glass-control tactile-press inline-flex min-h-[46px] items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold text-sky-700 dark:text-cyan-300"
              >
                <Inbox className="h-3.5 w-3.5" />
                <span>Unschedule</span>
              </button>
            )}
            {!isSchool && !slot.linkedTaskId && !seriesIdDraft && onConvertToSeries && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onConvertToSeries(slot);
                  onClose();
                }}
                title="Convert this Session into a connected Series"
                className="ios-glass-control tactile-press inline-flex min-h-[46px] items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold text-blue-700 dark:text-cyan-300"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>To Series</span>
              </button>
            )}
            <button
              type="button"
              disabled={invalidIntervalRange}
              onClick={handleSaveMetadata}
              className="min-h-[46px] flex-1 whitespace-nowrap rounded-full bg-blue-600 px-4 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition-transform duration-100 active:scale-[0.98] disabled:opacity-45 dark:bg-blue-500"
            >
              Save &amp; Close
            </button>
          </div>
        }
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className={`font-bold ${visual.text}`}>{visual.name}</span>
              <span className="opacity-45">·</span>
              <span className="font-semibold text-[#0B234A]/80 dark:text-sky-200/85">
                {isSchool
                  ? 'School'
                  : `${SESSION_KIND_META[sessionKindDraft].label}${
                      sessionKindDraft === 'recording' && playbackSpeedDraft !== 1
                        ? ` ${playbackSpeedDraft}×`
                        : ''
                    }`}
              </span>
              <span className="opacity-45">·</span>
              {isQueued ? (
                <span className="tabular-nums font-semibold text-sky-700 dark:text-cyan-300">
                  Queued · {formatDuration(durationMins)}
                </span>
              ) : (
                <>
                  <span className="tabular-nums text-[#0B234A]/75 dark:text-sky-200/80">
                    {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                  </span>
                  <span className="opacity-45">·</span>
                  <span className="font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                    {slot.specificDateISO
                      ? formatShortDateISO(slot.specificDateISO)
                      : slot.weekPattern === 'biweekly'
                        ? `Biweekly ${slot.day}`
                        : slot.weekPattern === 'week-a'
                          ? `Week A ${slot.day}`
                          : slot.weekPattern === 'week-b'
                            ? `Week B ${slot.day}`
                            : `Weekly ${slot.day}`}
                  </span>
                </>
              )}
            </div>
            {!isQueued && (
              <p className="tabular-nums mt-0.5 text-[10.5px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                Booked {formatDuration(spanMins)} · Effective {formatDuration(durationMins)}
                {draftIntervalWindow ? ` (${formatDuration(draftIntervalWindow.durationMins)} break)` : ''}
              </p>
            )}
            <h2 className="mt-1 flex items-center gap-1.5 truncate text-lg font-bold text-[#07142B] dark:text-white">
              {iconOverrideDraft && (
                <CustomGlyphIcon
                  glyph={iconOverrideDraft}
                  fallbackKind={sessionKindDraft}
                  className="h-4.5 w-4.5 shrink-0"
                />
              )}
              <span className="truncate">{titleDraft || slot.title}</span>
            </h2>
            {linkedSeries && (
              <p className="mt-0.5 truncate text-[11px] font-semibold text-blue-700 dark:text-cyan-300">
                {linkedSeries.title} · S{seriesOrder ?? 1}/{seriesTotal ?? 1}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close session details"
            className="ios-glass-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Complete Toggle + Focus + Schedule / Open Timetable */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              haptics.success();
              onToggleComplete();
            }}
            className={`flex min-h-[42px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-xs font-bold transition-colors ${
              isCompleted
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'ios-glass-control border border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
            <span>
              {isCompleted
                ? isQueued
                  ? 'Completed'
                  : `Completed (${formatShortDateISO(dateISO)})`
                : `Mark Complete (+${formatUsdFull(cashRewardUsd ?? computeSlotCashPreview(slot))})`}
            </span>
          </button>

          {!isSchool && !isCompleted && onStartFocusSession && (
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                onClose();
                onStartFocusSession(slot);
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-full bg-blue-600 px-3.5 text-xs font-bold text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Focus</span>
            </button>
          )}

          {isQueued && onScheduleSlot && (
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                onClose();
                onScheduleSlot(slot);
              }}
              className="ios-glass-control inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold text-blue-700 dark:text-cyan-300"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>Schedule</span>
            </button>
          )}

          {!isQueued && !isSchool && spanMins >= 30 && onCutSlot && (
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                onCutSlot(slot, dateISO);
              }}
              className="ios-glass-control inline-flex min-h-[42px] items-center gap-1 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold text-amber-700 dark:text-amber-300"
            >
              <Scissors className="h-3.5 w-3.5" />
              <span>Cut</span>
            </button>
          )}

          {!isQueued && onOpenTimetable && (
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                onClose();
                onOpenTimetable();
              }}
              className="ios-glass-control inline-flex min-h-[42px] items-center gap-1 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold text-blue-700 dark:text-cyan-300"
            >
              <Clock className="h-3.5 w-3.5" />
              <span>Timetable</span>
            </button>
          )}
        </div>

        {/* Checklist Card */}
        <div className="ios-glass-tile mt-4 rounded-[24px] p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[#07142B] dark:text-white">
                Session Checkboxes
              </h3>
              <p className="tabular-nums inline-flex items-center gap-1 text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                {checkTotalCount === 0 ? (
                  <span>+{formatUsdFull(ACADEMIC_PAYOUTS_USD.subtaskItem)} per check</span>
                ) : (
                  `${doneCount}/${checkTotalCount} done · +${formatUsdFull(ACADEMIC_PAYOUTS_USD.subtaskItem)} each`
                )}
              </p>
            </div>
            {doneCount > 0 && (
              <button
                type="button"
                onClick={handleResetChecks}
                title="Uncheck all items manually (keeps earned payouts)"
                className="ios-glass-control tactile-press inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap rounded-full px-3 text-[11px] font-semibold text-blue-700 dark:text-cyan-300"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Checks</span>
              </button>
            )}
          </div>

          {checkTotalCount > 0 && (
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-blue-500/15 dark:bg-sky-300/15">
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${visual.bar}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          )}

          {checklist.length > 0 && (
            <div className="mt-3 space-y-2">
              {checklist.map((item) => {
                const subtasks = item.subtasks ?? [];
                const subDoneCount = subtasks.filter((s) => s.done).length;
                const subInputVisible = Boolean(openSubInputs[item.id]) || subtasks.length > 0;
                return (
                  <div
                    key={item.id}
                    className="ios-glass-control rounded-[20px] px-3 py-2"
                  >
                    <div className="flex min-h-[36px] items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleItem(item.id)}
                        className="flex min-h-[34px] min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            item.done
                              ? 'border-emerald-500 bg-emerald-500 text-white shadow-sm'
                              : 'border-blue-500/45 bg-white/40 dark:border-cyan-300/45 dark:bg-white/5'
                          }`}
                        >
                          {item.done && <Check className="animate-check-pop h-3.5 w-3.5 stroke-[3]" />}
                        </span>
                        <span
                          className={`truncate text-xs ${
                            item.done
                              ? 'line-through opacity-60 font-medium'
                              : 'font-semibold text-[#07142B] dark:text-white'
                          }`}
                        >
                          {item.text}
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        {subtasks.length > 0 && (
                          <span className="tabular-nums text-[10.5px] font-bold text-blue-700 dark:text-cyan-300">
                            {subDoneCount}/{subtasks.length}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setOpenSubInputs((prev) => ({
                              ...prev,
                              [item.id]: !prev[item.id],
                            }))
                          }
                          title="Add sub-tasks (e.g. Q1-Q9)"
                          className="inline-flex h-7 items-center gap-0.5 rounded-full px-2 text-[10px] font-semibold text-blue-700 hover:bg-blue-500/15 dark:text-cyan-300"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Sub</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item.id)}
                          aria-label={`Remove ${item.text}`}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-orange-600/80 hover:bg-orange-500/15 dark:text-orange-300/80"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {subtasks.length > 0 && (
                      <div className="mt-2 ml-2 space-y-1 border-l-2 border-blue-500/25 pl-3 dark:border-cyan-400/25">
                        {subtasks.map((sub) => (
                          <div
                            key={sub.id}
                            className="flex min-h-[32px] items-center justify-between gap-2 rounded-xl bg-white/35 px-2.5 py-1 dark:bg-sky-950/35"
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleSubtask(item.id, sub.id)}
                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
                              <span
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                  sub.done
                                    ? 'border-emerald-500 bg-emerald-500 text-white'
                                    : 'border-blue-500/45 bg-white/40 dark:border-cyan-300/45 dark:bg-white/5'
                                }`}
                              >
                                {sub.done && <Check className="animate-check-pop h-2.5 w-2.5 stroke-[3]" />}
                              </span>
                              <span
                                className={`truncate text-[11.5px] ${
                                  sub.done
                                    ? 'line-through opacity-60'
                                    : 'font-medium text-[#07142B] dark:text-white'
                                }`}
                              >
                                {sub.text}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveSubtask(item.id, sub.id)}
                              aria-label={`Remove ${sub.text}`}
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#0B234A]/50 hover:text-orange-600 dark:text-sky-200/50"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {subInputVisible && (
                      <div className="mt-2 ml-2 flex items-center gap-1.5 border-l-2 border-blue-500/25 pl-3 dark:border-cyan-400/25">
                        <input
                          type="text"
                          value={subDrafts[item.id] ?? ''}
                          onChange={(e) =>
                            setSubDrafts((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddSubtasks(item.id);
                            }
                          }}
                          placeholder="Add sub-task (e.g., Q1-Q9 or Q1, Q2)..."
                          className="ios-glass-tile min-h-[32px] flex-1 rounded-full px-3 text-[11px] placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddSubtasks(item.id)}
                          disabled={!(subDrafts[item.id] ?? '').trim()}
                          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-blue-600 px-3 text-[10.5px] font-semibold text-white disabled:opacity-40 dark:bg-blue-500"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Add</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={newCheckText}
              onChange={(e) => setNewCheckText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddItem();
                }
              }}
              placeholder={
                categoryDraft === 'class'
                  ? 'e.g., Bring tute, watch part 1, revise notes...'
                  : 'Add checkbox item (e.g., Q10–Q20, essay, revise)...'
              }
              className="ios-glass-control min-h-[42px] flex-1 rounded-full px-3.5 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
            />
            <button
              type="button"
              onClick={handleAddItem}
              disabled={!newCheckText.trim()}
              className="tactile-press inline-flex min-h-[42px] items-center gap-1 whitespace-nowrap rounded-full bg-blue-600 px-3.5 text-xs font-semibold text-white disabled:opacity-40 dark:bg-blue-500"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {/* Metadata Editor */}
        <div className="mt-4 space-y-3">
          {!isSchool && (
            <>
              <div>
                <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                  Session Name
                </label>
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  placeholder="e.g., Organic Lec 04, Mechanics Essay Q1–5..."
                  className="ios-glass-control mt-1 min-h-[44px] w-full rounded-full px-4 text-sm font-medium focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                  Subject
                </label>
                <div className="ios-glass-control mt-1 grid grid-cols-4 gap-1 rounded-full p-1">
                  {(['biology', 'physics', 'chemistry', 'other'] as SubjectId[]).map((subj) => {
                    const meta = SUBJECT_META[subj];
                    const active = subjectDraft === subj;
                    return (
                      <button
                        key={subj}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setSubjectDraft(subj);
                          if (subj === 'other') setUnitIdDraft('');
                          else {
                            const curUnit = findSyllabusUnit(unitIdDraft);
                            if (curUnit && curUnit.subject !== subj) setUnitIdDraft('');
                          }
                        }}
                        className={`min-h-[36px] whitespace-nowrap rounded-full text-xs font-semibold transition-colors ${
                          active ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500' : meta.text
                        }`}
                      >
                        {subj === 'other' ? meta.name : meta.short}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Two-Tier Session Category */}
              <div className="ios-glass-control space-y-2 rounded-[22px] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    Session Category
                  </span>
                  <span className="text-[11px] font-bold text-[#07142B] dark:text-white">
                    {categoryDraft === 'class' ? 'Class Track' : 'Self-Study Track'}
                  </span>
                </div>

                <div className="ios-glass-control grid grid-cols-2 gap-1 rounded-full p-1">
                  {(['class', 'self-study'] as const).map((tier) => {
                    const active = categoryDraft === tier;
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setCategoryDraft(tier);
                          if (tier === 'class' && SESSION_KIND_META[sessionKindDraft].category !== 'class') {
                            setSessionKindDraft('live');
                          } else if (
                            tier === 'self-study' &&
                            SESSION_KIND_META[sessionKindDraft].category !== 'self-study'
                          ) {
                            setSessionKindDraft('study');
                          }
                        }}
                        className={`min-h-[34px] whitespace-nowrap rounded-full text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                            : 'text-[#0B234A]/75 dark:text-sky-200/80'
                        }`}
                      >
                        {tier === 'class' ? 'Class' : 'Self-Study'}
                      </button>
                    );
                  })}
                </div>

                {categoryDraft === 'class' ? (
                  <div className="space-y-2">
                    <div className="ios-glass-control grid grid-cols-3 gap-1 rounded-full p-1">
                      {CLASS_SESSION_KINDS.map((kindId) => {
                        const meta = SESSION_KIND_META[kindId];
                        const active = sessionKindDraft === kindId;
                        return (
                          <button
                            key={kindId}
                            type="button"
                            onClick={() => {
                              haptics.tick();
                              setSessionKindDraft(kindId);
                            }}
                            className={`min-h-[34px] whitespace-nowrap rounded-full px-1 text-[11px] font-semibold transition-colors ${
                              active
                                ? meta.pillActive
                                : 'text-[#0B234A]/75 dark:text-sky-200/80'
                            }`}
                          >
                            {meta.label}
                          </button>
                        );
                      })}
                    </div>

                    {sessionKindDraft === 'recording' && (
                      <div className="flex items-center justify-between gap-2 px-1">
                        <span className="text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                          Playback Speed
                        </span>
                        <div className="flex gap-1">
                          {PLAYBACK_SPEEDS.map((spd) => (
                            <button
                              key={spd}
                              type="button"
                              onClick={() => {
                                haptics.tick();
                                setPlaybackSpeedDraft(spd);
                              }}
                              className={`tabular-nums min-h-[28px] rounded-full px-2.5 text-[11px] font-semibold ${
                                playbackSpeedDraft === spd
                                  ? 'bg-sky-600 text-white dark:bg-cyan-500'
                                  : 'ios-glass-control'
                              }`}
                            >
                              {spd}×
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="ios-glass-control grid grid-cols-3 gap-1 rounded-full p-1">
                    {SELF_STUDY_SESSION_KINDS.map((kindId) => {
                      const meta = SESSION_KIND_META[kindId];
                      const active = sessionKindDraft === kindId;
                      return (
                        <button
                          key={kindId}
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            setSessionKindDraft(kindId);
                          }}
                          className={`min-h-[34px] whitespace-nowrap rounded-full px-2 text-xs font-semibold transition-colors ${
                            active
                              ? meta.pillActive
                              : 'text-[#0B234A]/75 dark:text-sky-200/80'
                          }`}
                        >
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Per-Session Icon Glyph & Custom Accent Color (#33) */}
              <div className="ios-glass-control space-y-2 rounded-[22px] p-3">
                <p className="text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                  Custom Session Icon &amp; Accent Color
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {SESSION_ICON_CHOICES.map((glyph) => (
                    <button
                      key={glyph || 'auto'}
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        setIconOverrideDraft(glyph);
                      }}
                      className={`inline-flex h-8 min-w-[36px] items-center justify-center rounded-full px-2 text-xs font-semibold ${
                        iconOverrideDraft === glyph
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'ios-glass-tile text-[#07142B] dark:text-sky-100'
                      }`}
                    >
                      {glyph ? (
                        <CustomGlyphIcon
                          glyph={glyph}
                          fallbackKind={sessionKindDraft}
                          className="h-4 w-4"
                        />
                      ) : (
                        'Auto'
                      )}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {SESSION_COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex || 'default'}
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        setAccentColorDraft(hex);
                      }}
                      aria-label={hex ? `Select accent ${hex}` : 'Default subject color'}
                      className={`flex h-7 items-center justify-center rounded-full border px-2 text-[10px] font-bold ${
                        accentColorDraft === hex
                          ? 'border-blue-500 ring-2 ring-blue-500/40'
                          : 'border-white/40'
                      }`}
                      style={hex ? { backgroundColor: hex, width: 28 } : undefined}
                    >
                      {!hex ? 'Subject' : ''}
                    </button>
                  ))}
                </div>
              </div>

              {categoryDraft === 'self-study' && (
                <div>
                  <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    Focus Tag
                  </label>
                  <div className="ios-glass-control mt-1 grid grid-cols-4 gap-1 rounded-full p-1">
                    {TASK_KIND_OPTIONS.map((opt) => {
                      const active = taskKindDraft === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            setTaskKindDraft(opt.id);
                          }}
                          className={`min-h-[34px] whitespace-nowrap rounded-full px-1 text-[11px] font-semibold transition-colors ${
                            active
                              ? opt.id === 'homework'
                                ? 'bg-amber-500 text-white shadow-sm'
                                : opt.id === 'missed'
                                  ? 'bg-orange-500 text-white shadow-sm'
                                  : 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                              : 'text-[#0B234A]/75 dark:text-sky-200/80'
                          }`}
                        >
                          {opt.id === 'unit-covering' ? 'Unit' : opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {categoryDraft === 'self-study' &&
                taskKindDraft === 'homework' &&
                classOptions.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                      From Class
                    </label>
                    <select
                      value={sourceClassIdDraft}
                      onChange={(e) => {
                        const cid = e.target.value;
                        setSourceClassIdDraft(cid);
                        const picked = classOptions.find((c) => c.id === cid);
                        if (picked) setSubjectDraft(picked.subject);
                      }}
                      className="ios-glass-control mt-1 min-h-[42px] w-full rounded-full px-4 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                    >
                      <option value="" className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white">
                        Any / General Homework
                      </option>
                      {classOptions.map((c) => (
                        <option
                          key={c.id}
                          value={c.id}
                          className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                        >
                          {SUBJECT_META[c.subject].short} · {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              {/* Series Membership */}
              {onLinkSlotToSeries && (
                <div>
                  <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    Series Connection
                  </label>
                  <select
                    value={seriesIdDraft}
                    onChange={(e) => {
                      haptics.tick();
                      setSeriesIdDraft(e.target.value);
                    }}
                    className="ios-glass-control mt-1 min-h-[42px] w-full rounded-full px-4 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                  >
                    <option value="" className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white">
                      Standalone Session (Not in a Series)
                    </option>
                    {activeSeriesOptions.map((s) => (
                      <option
                        key={s.id}
                        value={s.id}
                        className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                      >
                        Series · {s.title} ({SUBJECT_META[s.subject].short})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          )}

          {/* Select a Syllabus Unit */}
          {!isSchool && SYLLABUS_UNITS[subjectDraft].length > 0 && (
            <div>
              <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Unit
              </label>
              <select
                value={unitIdDraft}
                onChange={(e) => {
                  const val = e.target.value;
                  setUnitIdDraft(val);
                  if (
                    val &&
                    (!titleDraft.trim() ||
                      titleDraft.startsWith('Self-Study · ') ||
                      titleDraft.startsWith('Study · '))
                  ) {
                    const u = findSyllabusUnit(val);
                    if (u) setTitleDraft(`${u.code}: ${u.title}`);
                  }
                }}
                className="ios-glass-control mt-1 min-h-[42px] w-full rounded-full px-4 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
              >
                <option value="" className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white">
                  General / No Specific Unit
                </option>
                {SYLLABUS_UNITS[subjectDraft].map((u) => (
                  <option
                    key={u.id}
                    value={u.id}
                    className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                  >
                    {u.code}: {u.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!isSchool && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                  Priority
                </label>
                <div className="ios-glass-control mt-1 grid grid-cols-4 gap-1 rounded-full p-1">
                  {(['low', 'medium', 'high', 'urgent'] as TaskImportance[]).map((imp) => (
                    <button
                      key={imp}
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        setImportanceDraft(imp);
                      }}
                      className={`min-h-[32px] rounded-full text-[10.5px] font-semibold transition-colors ${
                        importanceDraft === imp
                          ? IMPORTANCE_META[imp].activeClass
                          : IMPORTANCE_META[imp].text
                      }`}
                    >
                      {IMPORTANCE_META[imp].short}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                    Deadline
                  </label>
                  {deadlineDraft && (
                    <button
                      type="button"
                      onClick={() => setDeadlineDraft('')}
                      className="text-[10.5px] font-semibold text-orange-600 dark:text-orange-300"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="ios-glass-control mt-1 flex min-h-[40px] items-center justify-between gap-2 rounded-full px-3">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-cyan-300" />
                  <input
                    type="date"
                    value={deadlineDraft}
                    min={todayISO}
                    onChange={(e) => setDeadlineDraft(e.target.value)}
                    className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                  />
                  {!deadlineDraft && (
                    <button
                      type="button"
                      onClick={() => setDeadlineDraft(addDaysISO(todayISO, 1))}
                      className="shrink-0 text-[10.5px] font-semibold text-blue-700 dark:text-cyan-300"
                    >
                      +1d
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
              Notes
            </label>
            <textarea
              rows={2}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="Session notes, page numbers, questions..."
              className="ios-glass-control mt-1 w-full rounded-[22px] px-4 py-2.5 text-xs text-[#07142B] placeholder:text-[#0B234A]/45 focus:outline-none dark:text-white dark:placeholder:text-sky-200/45"
            />
          </div>

          {!isQueued && !isSchool && spanMins >= 20 && (
            <div className="ios-glass-control rounded-[22px] px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-center gap-2">
                  <Coffee className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-cyan-300" />
                  <div className="min-w-0">
                    <span className="block text-xs font-medium text-[#07142B] dark:text-white">
                      Interval / Break inside Session
                    </span>
                    <span className="block text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                      Excluded from working hours &amp; unlocks phone
                    </span>
                  </div>
                </div>
                <LiquidSwitch
                  checked={hasIntervalDraft}
                  onToggle={() => {
                    const next = !hasIntervalDraft;
                    if (next) {
                      const currentOk = getSessionIntervalWindow({
                        startTime: slot.startTime,
                        endTime: slot.endTime,
                        intervalStartTime: intervalStartDraft,
                        intervalEndTime: intervalEndDraft,
                      });
                      if (!currentOk) {
                        const defIv = computeDefaultIntervalWindow(slot.startTime, slot.endTime);
                        setIntervalStartDraft(defIv.intervalStartTime);
                        setIntervalEndDraft(defIv.intervalEndTime);
                      }
                    }
                    setHasIntervalDraft(next);
                  }}
                  ariaLabel="Toggle Session Interval"
                />
              </div>

              {hasIntervalDraft && (
                <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/25 pt-3 dark:border-sky-300/15">
                  <div>
                    <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                      Interval Start
                    </label>
                    <button
                      type="button"
                      onClick={() => setClockTarget('intervalStart')}
                      className="ios-glass-tile tabular-nums mt-1 flex min-h-[40px] w-full items-center justify-between rounded-full px-3.5 text-xs font-semibold text-[#07142B] transition-transform duration-100 active:scale-[0.98] dark:text-white"
                    >
                      <span>{formatTime12h(intervalStartDraft)}</span>
                      <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-300" />
                    </button>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                      Interval End
                    </label>
                    <button
                      type="button"
                      onClick={() => setClockTarget('intervalEnd')}
                      className="ios-glass-tile tabular-nums mt-1 flex min-h-[40px] w-full items-center justify-between rounded-full px-3.5 text-xs font-semibold text-[#07142B] transition-transform duration-100 active:scale-[0.98] dark:text-white"
                    >
                      <span>{formatTime12h(intervalEndDraft)}</span>
                      <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-300" />
                    </button>
                  </div>
                  {invalidIntervalRange && (
                    <p className="col-span-2 text-[11px] font-medium text-orange-600 dark:text-orange-300">
                      Interval must fit cleanly inside {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {!isSchool && (slot.linkedTaskId || seriesIdDraft) && (
            <div className="ios-glass-control flex items-center justify-between rounded-full px-4 py-2.5">
              <span className="inline-flex items-center gap-2 text-xs font-medium">
                <Shield className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
                <span>Lock Metadata from Series Sync</span>
              </span>
              <LiquidSwitch
                checked={metadataLockedDraft}
                onToggle={() => setMetadataLockedDraft((v) => !v)}
                ariaLabel="Toggle metadata override lock"
              />
            </div>
          )}

          {isSchool ? (
            <div className="ios-glass-school flex items-center justify-between rounded-full border px-4 py-2.5 text-xs font-semibold">
              <span className="inline-flex items-center gap-2">
                <Unlock className="h-3.5 w-3.5" />
                <span>Phone stays unlocked during School</span>
              </span>
            </div>
          ) : (
            <div className="ios-glass-control flex items-center justify-between rounded-full px-4 py-2.5">
              <span className="inline-flex items-center gap-2 text-xs font-medium">
                <Lock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Auto-Lock Phone</span>
              </span>
              <LiquidSwitch
                checked={autoBlockDraft}
                onToggle={() => setAutoBlockDraft((v) => !v)}
                ariaLabel="Toggle Auto-Lock Phone"
                activeColorClass="bg-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.45)]"
              />
            </div>
          )}
        </div>
      </CrystalSheet>
      <GlassTimePicker
        open={clockTarget !== null}
        label={clockTarget === 'intervalStart' ? 'Interval Start Time' : 'Interval End Time'}
        value={clockTarget === 'intervalStart' ? intervalStartDraft : intervalEndDraft}
        onChange={(val) => {
          if (clockTarget === 'intervalStart') setIntervalStartDraft(val);
          else setIntervalEndDraft(val);
        }}
        onClose={() => setClockTarget(null)}
      />
    </>
  );
});
