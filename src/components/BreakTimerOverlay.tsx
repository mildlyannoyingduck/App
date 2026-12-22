import { Coffee, X } from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { FridayAnchor, FridayWeekOverrides, TimetableSlot } from '../types';
import {
  addDaysISO,
  getDayOfWeek,
  getTodayISO,
  parseISODateLocal,
} from '../utils/dateUtils';
import {
  getActiveSlotsForExactDate,
  minutesToHHMM,
  resolveFridayModeForWeek,
} from '../utils/schedulerEngine';
import {
  formatTime12h,
  getSessionIntervalWindow,
} from '../utils/timeUtils';

interface BreakTimerOverlayProps {
  slots: TimetableSlot[];
  fridayAnchor: FridayAnchor;
  fridayOverrides: FridayWeekOverrides;
  hidden?: boolean;
}

interface ActiveBreakInfo {
  key: string;
  title: string;
  startMin: number;
  endMin: number;
  remainingSecs: number;
  totalSecs: number;
  relockLabel: string;
}

export const BreakTimerOverlay = memo(function BreakTimerOverlay({
  slots,
  fridayAnchor,
  fridayOverrides,
  hidden = false,
}: BreakTimerOverlayProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  const activeBreak: ActiveBreakInfo | null = useMemo(() => {
    const now = new Date(nowMs);
    const todayISO = getTodayISO(now);
    const ydayISO = addDaysISO(todayISO, -1);
    const curSecOfDay = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

    const checkDay = (dateISO: string, dayOffsetSecs: number): ActiveBreakInfo | null => {
      const dow = getDayOfWeek(parseISODateLocal(dateISO));
      const mode = resolveFridayModeForWeek(dateISO, fridayAnchor, fridayOverrides);
      const daySlots = getActiveSlotsForExactDate(slots, dateISO, mode);
      for (const s of daySlots) {
        if (s.isUnscheduled || s.isCompleted) continue;
        const iv = getSessionIntervalWindow(s);
        if (!iv) continue;
        const ivStartAbsMin = iv.startMin;
        const ivEndAbsMin = iv.endMin;
        const startSec = ivStartAbsMin * 60 - dayOffsetSecs;
        const endSec = ivEndAbsMin * 60 - dayOffsetSecs;
        if (curSecOfDay >= startSec && curSecOfDay < endSec) {
          const totalSecs = Math.max(60, endSec - startSec);
          const remainingSecs = Math.max(0, endSec - curSecOfDay);
          return {
            key: `${dateISO}::${s.id}::${ivStartAbsMin}`,
            title: s.title,
            startMin: ivStartAbsMin,
            endMin: ivEndAbsMin,
            remainingSecs,
            totalSecs,
            relockLabel: formatTime12h(minutesToHHMM(ivEndAbsMin % 1440)),
          };
        }
      }
      // Keep dow referenced cleanly for strict builds
      void dow;
      return null;
    };

    return checkDay(todayISO, 0) ?? checkDay(ydayISO, 86400);
  }, [slots, fridayAnchor, fridayOverrides, nowMs]);

  useEffect(() => {
    if (hidden) return;
    // Tick every 1s only while a break is actively running; otherwise check every 20s
    const intervalMs = activeBreak ? 1000 : 20000;
    const id = window.setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [Boolean(activeBreak), hidden]);

  if (hidden || !activeBreak || dismissedKey === activeBreak.key) return null;

  const mins = Math.floor(activeBreak.remainingSecs / 60);
  const secs = activeBreak.remainingSecs % 60;
  const countdownText = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const pctLeft = Math.max(0, Math.min(100, (activeBreak.remainingSecs / activeBreak.totalSecs) * 100));

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.6rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4">
      <div className="ios-glass-strong pointer-events-auto animate-water-bubble-in w-full max-w-sm overflow-hidden rounded-full border border-sky-400/50 px-4 py-2.5 shadow-xl shadow-sky-900/20 dark:border-cyan-300/45">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sky-700 dark:bg-cyan-400/20 dark:text-cyan-200">
              <Coffee className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold text-[#07142B] dark:text-white">
                Break · {activeBreak.title}
              </p>
              <p className="tabular-nums text-[10px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Re-locks at {activeBreak.relockLabel}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="tabular-nums rounded-full bg-sky-600 px-2.5 py-1 text-xs font-extrabold text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]">
              {countdownText}
            </span>
            <button
              type="button"
              onClick={() => setDismissedKey(activeBreak.key)}
              aria-label="Hide break timer"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/40 text-[#0B234A]/70 hover:bg-white/70 dark:bg-white/10 dark:text-sky-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-2 h-1 overflow-hidden rounded-full bg-blue-950/10 dark:bg-white/12">
          <div
            style={{ width: `${pctLeft}%` }}
            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 transition-[width] duration-700 ease-linear"
          />
        </div>
      </div>
    </div>
  );
});
