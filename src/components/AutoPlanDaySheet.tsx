import { CalendarPlus, Check, Lock, Sparkles, X } from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { SUBJECT_GLASS_CARD, SUBJECT_META } from '../data/previewData';
import {
  DayCompletionLog,
  FridayAnchor,
  FridayWeekOverrides,
  MissedLessonItem,
  PaperEntry,
  StudyTask,
  TimeExclusionWindow,
  TimetableSlot,
} from '../types';
import { AutoPlanDraftBlock, buildAutoPlanForDay } from '../utils/autoPlanDay';
import { formatShortDateISO } from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import { formatUsdCompact, useCurrencySync } from '../utils/exchangeRate';
import { evaluateDailyStudyGrade } from '../utils/studyGrades';
import { formatDuration, formatTime12h } from '../utils/timeUtils';
import { computeSelfStudyEarningsForSession } from '../utils/wealthEngine';
import { CrystalWandIcon, SubjectCrystalIcon } from './CrystalIcons';
import { CrystalSheet, LiquidSwitch } from './FluidControls';
import { TimeExclusionPicker } from './TimeExclusionPicker';

interface AutoPlanDaySheetProps {
  open: boolean;
  dateISO?: string;
  slots: TimetableSlot[];
  tasks: StudyTask[];
  missedItems: MissedLessonItem[];
  papers: PaperEntry[];
  dailyLogs: Record<string, DayCompletionLog>;
  unitCoveredMap: Record<string, boolean>;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  onApplyBlocks: (blocks: AutoPlanDraftBlock[]) => void;
  onClose: () => void;
}

export const AutoPlanDaySheet = memo(function AutoPlanDaySheet({
  open,
  dateISO,
  slots,
  tasks,
  missedItems,
  papers,
  dailyLogs,
  unitCoveredMap,
  fridayAnchor,
  fridayOverrides,
  onApplyBlocks,
  onClose,
}: AutoPlanDaySheetProps) {
  useCurrencySync();
  const [excludedTimeWindows, setExcludedTimeWindows] = useState<TimeExclusionWindow[]>([]);

  useEffect(() => {
    if (!open) {
      setExcludedTimeWindows([]);
    }
  }, [open]);

  const initialPlan = useMemo(() => {
    if (!open) return null;
    return buildAutoPlanForDay({
      dateISO,
      slots,
      tasks,
      missedItems,
      papers,
      dailyLogs,
      unitCoveredMap,
      fridayAnchor,
      fridayOverrides,
      excludedTimeWindows,
    });
  }, [
    open,
    dateISO,
    slots,
    tasks,
    missedItems,
    papers,
    dailyLogs,
    unitCoveredMap,
    fridayAnchor,
    fridayOverrides,
    excludedTimeWindows,
  ]);

  const [draftBlocks, setDraftBlocks] = useState<AutoPlanDraftBlock[]>([]);

  useEffect(() => {
    if (open && initialPlan) {
      setDraftBlocks(initialPlan.blocks);
    }
  }, [open, initialPlan]);

  if (!open || !initialPlan) return null;

  const selectedBlocks = draftBlocks.filter((b) => b.selected);
  const selectedTotalMins = selectedBlocks.reduce((acc, b) => acc + b.durationMins, 0);
  const baseSelf = Math.max(initialPlan.currentSelfMins, initialPlan.plannedSelfMins);
  const liveProjectedMins = baseSelf + selectedTotalMins;
  const liveProjectedGrade = evaluateDailyStudyGrade(
    liveProjectedMins,
    initialPlan.currentClassMins,
  );
  const livePotUsd = computeSelfStudyEarningsForSession(baseSelf, selectedTotalMins);

  const toggleBlock = (id: string) => {
    haptics.tick();
    setDraftBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, selected: !b.selected } : b)),
    );
  };

  const toggleBlockLock = (id: string) => {
    haptics.tick();
    setDraftBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, autoBlock: !b.autoBlock } : b)),
    );
  };

  return (
    <CrystalSheet open={open} onClose={onClose} zIndexClass="z-[80]" maxWidthClass="max-w-lg">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/20 via-cyan-500/25 to-amber-500/25 text-sky-700 dark:text-cyan-300">
              <CrystalWandIcon className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-base font-bold tracking-tight text-[#07142B] dark:text-white">
                Day Builder
              </h2>
              <p className="text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                All Tiers Unlocked · {formatShortDateISO(initialPlan.dateISO)} ({initialPlan.day})
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Day Builder"
          className="ios-glass-control tactile-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#07142B] dark:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Live Projected Self-Study Grade Trajectory */}
      <div className="ios-glass-hero ios-glass-prism-rim mt-3.5 rounded-[26px] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/80">
              Projected Self-Study Today
            </p>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="tabular-nums text-xl font-bold text-[#07142B] dark:text-white">
                {formatDuration(liveProjectedMins)}
              </span>
              {selectedTotalMins > 0 && (
                <span className="tabular-nums text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  +{formatDuration(selectedTotalMins)} added · +{formatUsdCompact(livePotUsd)} payout
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-extrabold ${initialPlan.currentGrade.badgeClass}`}
            >
              {initialPlan.currentGrade.letter}
            </span>
            <span className="text-xs font-bold text-[#0B234A]/50 dark:text-sky-200/55">→</span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-extrabold ${liveProjectedGrade.badgeClass}`}
            >
              <span>Grade {liveProjectedGrade.letter}</span>
            </span>
          </div>
        </div>

        <p className="mt-2 text-[11px] text-[#0B234A]/72 dark:text-sky-200/78">
          Scans classes, 2h travel buffers & urgent backlog across{' '}
          <span className="font-semibold">
            {initialPlan.openWindowTotalMins > 0
              ? `${formatDuration(initialPlan.openWindowTotalMins)} open today`
              : 'today'}
          </span>
          .
        </p>
      </div>

      <div className="mt-3">
        <TimeExclusionPicker
          value={excludedTimeWindows}
          onChange={setExcludedTimeWindows}
          title="Exclude Times Today · Updates open windows"
        />
      </div>

      {/* Drafted Blocks */}
      {draftBlocks.length === 0 ? (
        <div className="ios-glass-tile mt-3.5 rounded-[24px] p-5 text-center">
          <Sparkles className="mx-auto h-6 w-6 text-cyan-600 dark:text-cyan-300" />
          <p className="mt-2 text-sm font-bold text-[#07142B] dark:text-white">
            Today&apos;s windows are already packed
          </p>
          <p className="mt-1 text-xs text-[#0B234A]/72 dark:text-sky-200/75">
            No open 45m+ gaps remain after classes, travel buffers, and existing study blocks.
          </p>
        </div>
      ) : (
        <div className="mt-3.5 max-h-[46vh] space-y-2.5 overflow-y-auto pr-0.5">
          {draftBlocks.map((block) => {
            const meta = SUBJECT_META[block.subject];
            const cardGlass = SUBJECT_GLASS_CARD[block.subject];
            return (
              <div
                key={block.id}
                className={`rounded-[22px] p-3 transition-opacity duration-150 ${
                  block.selected ? cardGlass : 'ios-glass-tile opacity-55'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => toggleBlock(block.id)}
                    aria-label={block.selected ? `Exclude ${block.title}` : `Include ${block.title}`}
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-transform active:scale-90 ${
                      block.selected
                        ? 'border-emerald-500 bg-emerald-500 text-white shadow-sm'
                        : 'border-[#0B234A]/30 bg-white/70 text-transparent dark:border-sky-200/35 dark:bg-sky-950/60'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${meta.text}`}>
                        <SubjectCrystalIcon subject={block.subject} className="h-3.5 w-3.5" />
                        <span>{meta.name}</span>
                      </span>
                      <span className="tabular-nums text-[11px] font-bold text-[#07142B]/80 dark:text-sky-100/90">
                        {formatTime12h(block.startTime)} – {formatTime12h(block.endTime)} ·{' '}
                        {formatDuration(block.durationMins)}
                      </span>
                    </div>

                    <p className="mt-0.5 truncate text-sm font-bold text-[#07142B] dark:text-white">
                      {block.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#0B234A]/72 dark:text-sky-200/78">
                      {block.subtitle}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-black/8 pt-2 dark:border-white/10">
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                        <Lock className="h-3 w-3 text-sky-600 dark:text-cyan-300" />
                        <span>Auto-Focus Lock</span>
                      </span>
                      <LiquidSwitch
                        checked={block.autoBlock}
                        onToggle={() => toggleBlockLock(block.id)}
                        ariaLabel={`Auto-Focus Lock for ${block.title}`}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer Actions */}
      <div className="mt-4 flex items-center gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="ios-glass-control tactile-press min-h-[46px] flex-1 rounded-full text-xs font-semibold text-[#07142B] dark:text-sky-100"
        >
          Cancel
        </button>

        {draftBlocks.length > 0 && (
          <button
            type="button"
            disabled={selectedBlocks.length === 0}
            onClick={() => {
              haptics.success();
              onApplyBlocks(selectedBlocks);
              onClose();
            }}
            className="tactile-press inline-flex min-h-[46px] flex-[2] items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 via-sky-600 to-cyan-500 px-5 text-xs font-bold text-white shadow-lg shadow-sky-600/25 disabled:opacity-40"
          >
            <CalendarPlus className="h-4 w-4" />
            <span>
              Lock {selectedBlocks.length} {selectedBlocks.length === 1 ? 'Session' : 'Sessions'} Into Today
            </span>
          </button>
        )}
      </div>
    </CrystalSheet>
  );
});
