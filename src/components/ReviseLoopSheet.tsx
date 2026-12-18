import { Check, Clock, Lock, RefreshCw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DAYS_ORDER, SUBJECT_META } from '../data/previewData';
import {
  DayOfWeek,
  FridayAnchor,
  FridayWeekMode,
  FridayWeekOverrides,
  RevisionStage,
  SlotSuggestion,
  TimetableSlot,
} from '../types';
import { addDaysISO, formatShortDateISO, getDayOfWeek, parseISODateLocal } from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import {
  minutesToHHMM,
  resolveClassCycleStartISO,
  suggestRecallCadence,
} from '../utils/schedulerEngine';
import { formatDuration, formatTime12h, toMinutes } from '../utils/timeUtils';
import { CrystalSheet } from './FluidControls';
import { GlassTimePicker } from './GlassTimePicker';

interface ReviseLoopSheetProps {
  open: boolean;
  classSlot: TimetableSlot | null;
  allSlots: TimetableSlot[];
  fridayWeekMode?: FridayWeekMode;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  onApproveLoop: (
    classSlot: TimetableSlot,
    stages: Record<RevisionStage, SlotSuggestion>,
  ) => void;
  onClose: () => void;
}

const STAGE_META: Record<
  RevisionStage,
  { badge: string; dayTag: string; title: string }
> = {
  r1: {
    badge: 'P1',
    dayTag: 'Same Day',
    title: 'Fresh Spark',
  },
  r2: {
    badge: 'P2',
    dayTag: 'Next Day',
    title: '24h Recall',
  },
  r3: {
    badge: 'P3',
    dayTag: '+4 Days',
    title: 'Fade Guard',
  },
  r4: {
    badge: 'P4',
    dayTag: '+6 Days',
    title: 'Pre-Class Lock',
  },
};

const QUICK_DURATION_OPTIONS = [20, 30, 40, 45, 60];

export function ReviseLoopSheet({
  open,
  classSlot,
  allSlots,
  fridayWeekMode = 'bio-week',
  fridayAnchor,
  fridayOverrides,
  onApproveLoop,
  onClose,
}: ReviseLoopSheetProps) {
  const [durations, setDurations] = useState<Record<RevisionStage, number>>({
    r1: 40,
    r2: 40,
    r3: 40,
    r4: 40,
  });
  const [drafts, setDrafts] = useState<Record<RevisionStage, SlotSuggestion> | null>(null);
  const [clockStage, setClockStage] = useState<RevisionStage | null>(null);

  const recompute = (
    slot: TimetableSlot,
    durs: Record<RevisionStage, number>,
  ) => {
    const generated = suggestRecallCadence({
      classSlot: slot,
      allSlots,
      r1Mins: durs.r1,
      r2Mins: durs.r2,
      r3Mins: durs.r3,
      r4Mins: durs.r4,
      autoBlockDefault: slot.autoBlock,
      fridayWeekMode,
      fridayAnchor,
      fridayOverrides,
    });
    setDrafts(generated);
  };

  useEffect(() => {
    if (!open || !classSlot) return;
    const defaults: Record<RevisionStage, number> = {
      r1: 40,
      r2: 40,
      r3: 40,
      r4: 40,
    };
    setDurations(defaults);
    recompute(classSlot, defaults);
  }, [open, classSlot]);

  const updateStageDuration = (stage: RevisionStage, mins: number) => {
    haptics.tick();
    setDurations((prev) => ({ ...prev, [stage]: mins }));

    setDrafts((prev) => {
      if (!prev) return prev;
      const cur = prev[stage];
      const startMin = toMinutes(cur.startTime);
      const nextEndMin = Math.min(1440, startMin + mins);
      return {
        ...prev,
        [stage]: {
          ...cur,
          durationMins: mins,
          endTime: minutesToHHMM(nextEndMin),
        },
      };
    });
  };

  const updateStageField = <K extends keyof SlotSuggestion>(
    stage: RevisionStage,
    key: K,
    value: SlotSuggestion[K],
  ) => {
    setDrafts((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [stage]: {
          ...prev[stage],
          [key]: value,
        },
      };
    });
  };

  const updateStageDay = (stage: RevisionStage, nextDay: DayOfWeek) => {
    setDrafts((prev) => {
      if (!prev) return prev;
      let nextDateISO = prev[stage].dateISO;
      if (classSlot) {
        const resolver = fridayAnchor
          ? { anchor: fridayAnchor, overrides: fridayOverrides }
          : fridayWeekMode;
        const cycleStartISO = resolveClassCycleStartISO(classSlot, resolver);
        for (let offset = 0; offset < 7; offset++) {
          const candidateISO = addDaysISO(cycleStartISO, offset);
          if (getDayOfWeek(parseISODateLocal(candidateISO)) === nextDay) {
            nextDateISO = candidateISO;
            break;
          }
        }
      }
      return {
        ...prev,
        [stage]: {
          ...prev[stage],
          day: nextDay,
          dateISO: nextDateISO,
        },
      };
    });
  };

  const isVisible = Boolean(open && classSlot && drafts);
  const subj = classSlot ? SUBJECT_META[classSlot.subject] : null;
  const stages: RevisionStage[] = ['r1', 'r2', 'r3', 'r4'];

  return (
    <>
      <CrystalSheet
        open={isVisible}
        onClose={onClose}
        zIndexClass="z-[60]"
        maxWidthClass="max-w-lg"
        footer={
          classSlot &&
          drafts && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="ios-glass-control tactile-press min-h-[46px] rounded-full px-5 text-xs font-semibold"
              >
                Skip
              </button>
              <button
                type="button"
                onClick={() => {
                  haptics.success();
                  onApproveLoop(classSlot, drafts);
                }}
                className="tactile-press inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-blue-600 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 dark:bg-blue-500"
              >
                <Check className="h-4 w-4" />
                <span>Activate 4-Pass Cadence</span>
              </button>
            </div>
          )
        }
      >
        {classSlot && drafts && subj && (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                  <span className={`font-semibold ${subj.text}`}>{subj.name}</span> · {classSlot.day}{' '}
                  {formatTime12h(classSlot.startTime)} · +0 · +1 · +4 · +6d
                </p>
                <h2 className="mt-0.5 truncate text-lg font-semibold">
                  1-Week Recall Cadence
                </h2>
                <p className="text-[11px] text-[#0B234A]/65 dark:text-sky-200/70">
                  4 sessions for this week · closes after 7d &amp; auto-revives weekly
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    recompute(classSlot, durations);
                  }}
                  aria-label="Regenerate cadence"
                  className="ios-glass-control tactile-press inline-flex h-10 w-10 items-center justify-center rounded-full text-[#07142B] dark:text-white"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close recall cadence"
                  className="ios-glass-control tactile-press inline-flex h-10 w-10 items-center justify-center rounded-full text-[#07142B] dark:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {stages.map((stage) => {
                const info = STAGE_META[stage];
                const item = drafts[stage];
                return (
                  <div
                    key={stage}
                    className="ios-glass-tile rounded-[22px] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-semibold">
                          <span className={`text-xs font-bold ${subj.text}`}>{info.badge}</span>
                          <span className="opacity-40">·</span>
                          <span>{info.title}</span>
                          <span className="text-xs font-medium text-[#0B234A]/60 dark:text-sky-200/65">
                            ({info.dayTag})
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[#0B234A]/68 dark:text-sky-200/72">
                          {item.reason}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          updateStageField(stage, 'autoBlock', !item.autoBlock);
                        }}
                        className={`tactile-press inline-flex min-h-[32px] items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          item.autoBlock
                            ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                            : 'bg-blue-500/10 text-[#0B234A]/75 dark:text-sky-200/75'
                        }`}
                      >
                        <Lock className="h-3 w-3" />
                        <span>{item.autoBlock ? 'Lock' : 'Open'}</span>
                      </button>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <select
                        value={item.day}
                        onChange={(e) => {
                          haptics.tick();
                          updateStageDay(stage, e.target.value as DayOfWeek);
                        }}
                        className="ios-glass-control min-h-[38px] rounded-full px-3 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                      >
                        {DAYS_ORDER.map((d) => (
                          <option
                            key={d}
                            value={d}
                            className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                          >
                            {d}{item.day === d && item.dateISO ? ` (${formatShortDateISO(item.dateISO)})` : ''}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          setClockStage(stage);
                        }}
                        className="ios-glass-control tactile-press tabular-nums inline-flex min-h-[38px] flex-1 items-center justify-between gap-2 rounded-full px-3.5 text-xs font-semibold"
                      >
                        <span>
                          {formatTime12h(item.startTime)} – {formatTime12h(item.endTime)}
                        </span>
                        <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-sky-300" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      <span className="mr-1 shrink-0 text-[11px] text-[#0B234A]/60 dark:text-sky-200/65">
                        Duration:
                      </span>
                      {QUICK_DURATION_OPTIONS.map((mins) => {
                        const active = item.durationMins === mins;
                        return (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => updateStageDuration(stage, mins)}
                            className={`tactile-press tabular-nums min-h-[30px] rounded-full px-2.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                              active
                                ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                                : 'bg-blue-500/10 text-[#0B234A]/80 dark:text-sky-100/80'
                            }`}
                          >
                            {formatDuration(mins)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </CrystalSheet>

      {clockStage !== null && (
        <GlassTimePicker
          open
          label={`${STAGE_META[clockStage].title} Start Time`}
          value={drafts ? drafts[clockStage].startTime : '16:00'}
          onChange={(newStart) => {
            const dur = drafts?.[clockStage].durationMins ?? 40;
            const startMin = toMinutes(newStart);
            const nextEnd = minutesToHHMM(Math.min(1440, startMin + dur));
            setDrafts((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                [clockStage]: {
                  ...prev[clockStage],
                  startTime: newStart,
                  endTime: nextEnd,
                },
              };
            });
          }}
          onClose={() => setClockStage(null)}
        />
      )}
    </>
  );
}
