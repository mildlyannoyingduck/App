import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ScrollText,
  Split,
  Swords,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import { memo, useEffect, useState } from 'react';
import { getSlotVisualMeta } from '../data/previewData';
import { MissedLessonItem, TimetableSlot } from '../types';
import { formatShortDateISO } from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import { formatUsdCompact, useCurrencySync } from '../utils/exchangeRate';
import {
  ACADEMIC_PAYOUTS_USD,
  computeMissedSlotFineUsd,
  computeSlotCashPreview,
} from '../utils/wealthEngine';
import { formatDuration, formatTime12h, getEffectiveDurationMinutes, getSessionIntervalWindow } from '../utils/timeUtils';
import { CrystalSwordIcon } from './CrystalIcons';
import { CrystalSheet, LiquidSwitch } from './FluidControls';

export interface PendingCheckInItem {
  key: string; // `${dateISO}::${slot.id}`
  dateISO: string;
  slot: TimetableSlot;
}

interface SlotCheckInModalProps {
  queue: PendingCheckInItem[];
  missedItems?: MissedLessonItem[];
  pardonScrollCharges?: number;
  redemptionStats?: { attempts: number; wins: number };
  onComplete: (item: PendingCheckInItem) => void;
  onSplitAndFinish: (item: PendingCheckInItem, percentDone: number) => void;
  onMissedChooseRescue: (item: PendingCheckInItem, doubleOrNothing?: boolean) => void;
  onMissedDrop: (item: PendingCheckInItem) => void;
  onDoubleBustLock: (item: PendingCheckInItem) => void;
  onUsePardonScroll?: (item: PendingCheckInItem) => void;
  onDismissForNow: () => void;
}

export const SlotCheckInModal = memo(function SlotCheckInModal({
  queue,
  missedItems,
  pardonScrollCharges = 0,
  redemptionStats,
  onComplete,
  onSplitAndFinish,
  onMissedChooseRescue,
  onMissedDrop,
  onDoubleBustLock,
  onUsePardonScroll,
  onDismissForNow,
}: SlotCheckInModalProps) {
  useCurrencySync();
  const current = queue[0] ?? null;
  const [step, setStep] = useState<'ask' | 'split' | 'missed-rescue'>('ask');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [doubleOrNothing, setDoubleOrNothing] = useState<boolean>(false);

  useEffect(() => {
    setStep('ask');
    setSplitPercent(50);
    setDoubleOrNothing(false);
  }, [current?.key]);

  if (!current) return null;

  const { slot, dateISO } = current;
  const subj = getSlotVisualMeta(slot);
  const slotIv = getSessionIntervalWindow(slot);
  const durMins = getEffectiveDurationMinutes(slot);
  const doneMins = Math.max(5, Math.round((durMins * splitPercent) / 100));
  const remainingMins = Math.max(15, durMins - doneMins);

  const isRescue = Boolean(slot.isRescueSlot);
  const winCash = computeSlotCashPreview(slot, missedItems, 0);
  const rescueCash = computeSlotCashPreview({ ...slot, isRescueSlot: true }, missedItems, 0);
  const splitCash = Math.max(500, Math.round((winCash * splitPercent) / 100));
  const firstMissFine = computeMissedSlotFineUsd(slot, missedItems);
  const doubleBustFine = isRescue && slot.doubleOrNothing
    ? ACADEMIC_PAYOUTS_USD.doubleOrNothingLossFine
    : firstMissFine * 2;

  return (
    <CrystalSheet
      open={Boolean(current)}
      onClose={onDismissForNow}
      zIndexClass="z-[80]"
      maxWidthClass="max-w-md"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-blue-700 dark:text-cyan-300">
            End-of-Session Check-In {queue.length > 1 ? `· 1 of ${queue.length}` : ''}
          </p>
          <h2 className="mt-0.5 text-lg font-semibold text-[#07142B] dark:text-white">
            {isRescue ? 'Redemption Retry Check-In' : 'Did you finish this session?'}
          </h2>
        </div>

        {isRescue && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-1 text-[10px] font-bold text-amber-700 dark:text-amber-300">
            <Swords className="h-3 w-3" />
            {slot.doubleOrNothing ? '2× REDEMPTION RISK' : 'REDEMPTION RETRY'}
          </span>
        )}
      </div>

      {/* Session Preview Card */}
      <div className="ios-glass-control mt-3 rounded-[22px] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className={`text-xs font-bold ${subj.text}`}>{subj.name}</span>
          <span className="tabular-nums text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
            {formatShortDateISO(dateISO)} · {formatTime12h(slot.startTime)}–{formatTime12h(slot.endTime)}
          </span>
        </div>
        <p className="mt-1 text-base font-bold text-[#07142B] dark:text-white">
          {slot.title}
        </p>
        <p className="mt-0.5 text-xs text-[#0B234A]/75 dark:text-sky-200/80">
          {slot.subtitle} · {formatDuration(durMins)}
          {slotIv ? ` (${formatDuration(slotIv.durationMins)} break excluded)` : ''}
        </p>
      </div>

      {redemptionStats && redemptionStats.attempts > 0 && (
        <div className="mt-2 flex items-center justify-between rounded-full bg-amber-500/10 px-3 py-1 text-[10.5px] font-semibold text-amber-800 dark:text-amber-200">
          <span className="inline-flex items-center gap-1">
            <Swords className="h-3 w-3" />
            Redemption Record
          </span>
          <span className="tabular-nums">
            Won {redemptionStats.wins} of {redemptionStats.attempts} redemption attempts
          </span>
        </div>
      )}

      {step === 'ask' && (
        <div className="mt-4 space-y-2.5">
          {/* Option 1: Completed */}
          <button
            type="button"
            onClick={() => {
              haptics.success();
              onComplete(current);
            }}
            className="flex min-h-[50px] w-full items-center justify-between rounded-full bg-emerald-600 px-5 text-sm font-semibold text-white shadow-md transition-transform active:scale-[0.98]"
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4.5 w-4.5" />
              <span>{isRescue ? 'Won Redemption!' : 'Yes, Finished'}</span>
            </span>
            <span className="tabular-nums inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold">
              <Trophy className="h-3 w-3" />+{formatUsdCompact(winCash)}
            </span>
          </button>

          {/* Option 2: Partial & Carry Over (Zero Penalty) */}
          {!isRescue && (
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                setStep('split');
              }}
              className="ios-glass-control flex min-h-[48px] w-full items-center justify-between rounded-full px-5 text-sm font-semibold text-[#07142B] transition-transform active:scale-[0.98] dark:text-white"
            >
              <span className="inline-flex items-center gap-2">
                <Split className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
                <span>Partial &amp; Carry Over</span>
              </span>
              <span className="text-xs font-medium text-blue-700 dark:text-cyan-300">
                No penalty · Move rest
              </span>
            </button>
          )}

          {/* Option 3: Missed */}
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              if (isRescue) {
                onDoubleBustLock(current);
              } else {
                setStep('missed-rescue');
              }
            }}
            className="flex min-h-[48px] w-full items-center justify-between rounded-full border border-rose-500/40 bg-rose-500/12 px-5 text-sm font-semibold text-rose-700 transition-transform active:scale-[0.98] dark:text-rose-300"
          >
            <span className="inline-flex items-center gap-2">
              <XCircle className="h-4 w-4" />
              {isRescue ? (
                <span>Lost Retry</span>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <CrystalSwordIcon className="h-3.5 w-3.5" />
                  <span>Lost Battle (Missed)</span>
                </span>
              )}
            </span>
            <span className="tabular-nums text-xs font-bold">
              {isRescue
                ? `-${formatUsdCompact(doubleBustFine)} · Second Miss`
                : `-${formatUsdCompact(firstMissFine)} · Retry?`}
            </span>
          </button>

          <button
            type="button"
            onClick={onDismissForNow}
            className="w-full py-1.5 text-center text-[11px] font-medium text-[#0B234A]/60 dark:text-sky-200/60"
          >
            Remind me later
          </button>
        </div>
      )}

      {step === 'split' && (
        <div className="mt-4 space-y-3">
          <div className="ios-glass-control rounded-[22px] p-3.5">
            <p className="text-xs font-semibold text-[#07142B] dark:text-white">
              How much did you finish cleanly? (Zero penalty)
            </p>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {[25, 50, 75].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setSplitPercent(pct);
                  }}
                  className={`min-h-[40px] rounded-full text-xs font-bold transition-colors ${
                    splitPercent === pct
                      ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                      : 'ios-glass-tile text-[#07142B] dark:text-sky-100'
                  }`}
                >
                  {pct}% Done
                </button>
              ))}
            </div>
            <p className="tabular-nums mt-2.5 text-[11px] font-medium text-blue-700 dark:text-cyan-300">
              Logs {formatDuration(doneMins)} completed (+{formatUsdCompact(splitCash)}) · Schedules {formatDuration(remainingMins)} follow-up
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStep('ask')}
              className="ios-glass-control min-h-[44px] rounded-full text-xs font-semibold text-[#0B234A] dark:text-sky-100"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => {
                haptics.success();
                onSplitAndFinish(current, splitPercent);
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-blue-600 text-xs font-semibold text-white shadow-sm dark:bg-blue-500"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>Schedule Remaining</span>
            </button>
          </div>
        </div>
      )}

      {step === 'missed-rescue' && (
        <div className="mt-4 space-y-3">
          <div className="rounded-[22px] border border-rose-500/35 bg-rose-500/12 p-3.5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-300" />
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-200">
                  <CrystalSwordIcon className="h-3.5 w-3.5" />
                  <span>Lost Battle (-{formatUsdCompact(firstMissFine)} Fine) · Launch Redemption Retry?</span>
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#0B234A]/80 dark:text-sky-100/80">
                  Schedule one Redemption Retry now. Finish it to earn{' '}
                  <strong>+{formatUsdCompact(rescueCash + (doubleOrNothing ? ACADEMIC_PAYOUTS_USD.doubleOrNothingWinBonus : 0))}</strong> + comeback bonus.
                  Miss it again for a{' '}
                  <strong>-{formatUsdCompact(doubleOrNothing ? ACADEMIC_PAYOUTS_USD.doubleOrNothingLossFine : firstMissFine * 2)}</strong> fine.
                </p>
              </div>
            </div>
          </div>

          {/* Double-or-Nothing Opt-In (#14) */}
          <div className="ios-glass-control flex items-center justify-between gap-2 rounded-[20px] border border-amber-500/35 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-300">
                <Zap className="h-3.5 w-3.5" />
                <span>Double-or-Nothing Rescue</span>
              </p>
              <p className="text-[10.5px] text-[#0B234A]/70 dark:text-sky-200/75">
                +{formatUsdCompact(ACADEMIC_PAYOUTS_USD.doubleOrNothingWinBonus)} bonus on win · -{formatUsdCompact(ACADEMIC_PAYOUTS_USD.doubleOrNothingLossFine)} bust fine on second miss
              </p>
            </div>
            <LiquidSwitch
              checked={doubleOrNothing}
              onToggle={() => setDoubleOrNothing((v) => !v)}
              ariaLabel="Toggle Double-or-Nothing"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onMissedChooseRescue(current, doubleOrNothing);
            }}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-blue-600 text-sm font-semibold text-white shadow-md transition-transform active:scale-[0.98] dark:bg-blue-500"
          >
            <Clock className="h-4 w-4" />
            <span>Schedule Redemption Retry</span>
          </button>

          {pardonScrollCharges > 0 && onUsePardonScroll && (
            <button
              type="button"
              onClick={() => {
                haptics.success();
                onUsePardonScroll(current);
              }}
              className="inline-flex min-h-[46px] w-full items-center justify-between rounded-full border border-emerald-400/60 bg-emerald-500/18 px-5 text-xs font-bold text-emerald-800 transition-transform active:scale-[0.98] dark:text-emerald-200"
            >
              <span className="inline-flex items-center gap-2">
                <ScrollText className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
                <span>Use Fine Waiver ({formatUsdCompact(0)} Penalty)</span>
              </span>
              <span className="tabular-nums rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-[10.5px]">
                {pardonScrollCharges} left
              </span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStep('ask')}
              className="ios-glass-control min-h-[42px] rounded-full text-xs font-semibold text-[#0B234A] dark:text-sky-100"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onMissedDrop(current);
              }}
              className="min-h-[42px] rounded-full border border-rose-500/35 bg-rose-500/10 text-xs font-semibold text-rose-700 dark:text-rose-300"
            >
              Take -{formatUsdCompact(firstMissFine)} &amp; Drop
            </button>
          </div>
        </div>
      )}
    </CrystalSheet>
  );
});
