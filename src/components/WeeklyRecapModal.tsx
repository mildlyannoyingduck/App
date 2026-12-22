import { Award, Check, Copy, Download, Flame, TrendingDown, TrendingUp, X } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { DayCompletionLog, SubjectId, TimetableSlot } from '../types';
import {
  addDaysISO,
  addWeeksISO,
  formatShortDateISO,
  formatWeekRange,
  getMondayISOForDate,
  getTodayISO,
} from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import { getEffectiveDurationMinutes, formatDuration } from '../utils/timeUtils';
import { CrystalSheet } from './FluidControls';

interface WeeklyRecapModalProps {
  open: boolean;
  onClose: () => void;
  slots: TimetableSlot[];
  dailyLogs: Record<string, DayCompletionLog>;
  streakDays: number;
}

const SUBJECT_LABELS: Record<SubjectId, { name: string; color: string; bar: string }> = {
  biology: { name: 'Biology', color: '#10B981', bar: 'bg-emerald-500' },
  physics: { name: 'Physics', color: '#F59E0B', bar: 'bg-amber-500' },
  chemistry: { name: 'Chemistry', color: '#0EA5E9', bar: 'bg-sky-500' },
  other: { name: 'Other', color: '#8B5CF6', bar: 'bg-violet-500' },
};

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const WeeklyRecapModal = memo(function WeeklyRecapModal({
  open,
  onClose,
  slots,
  dailyLogs,
  streakDays,
}: WeeklyRecapModalProps) {
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const recap = useMemo(() => {
    const todayISO = getTodayISO();
    const thisMonday = getMondayISOForDate(todayISO);
    const lastMonday = addWeeksISO(thisMonday, -1);

    const slotById = new Map<string, TimetableSlot>();
    for (const s of slots) slotById.set(s.id, s);

    const computeWeek = (mondayISO: string) => {
      let totalMins = 0;
      const bySubj: Record<SubjectId, number> = {
        biology: 0,
        physics: 0,
        chemistry: 0,
        other: 0,
      };
      let bestDay = { label: '—', mins: 0 };

      for (let i = 0; i < 7; i++) {
        const dISO = addDaysISO(mondayISO, i);
        const log = dailyLogs[dISO];
        if (!log) continue;
        let dayMins = 0;
        const doneIds = new Set(log.completedSlotIds ?? []);
        for (const id of doneIds) {
          const slot = slotById.get(id);
          const mins =
            log.loggedMinutesBySlot?.[id] ??
            (slot ? getEffectiveDurationMinutes(slot) : 0);
          dayMins += mins;
          const subj: SubjectId = slot?.subject ?? 'other';
          bySubj[subj] += mins;
        }
        // Include partial logged mins not in completedSlotIds
        if (log.loggedMinutesBySlot) {
          for (const [id, mins] of Object.entries(log.loggedMinutesBySlot)) {
            if (doneIds.has(id) || mins <= 0) continue;
            const slot = slotById.get(id);
            dayMins += mins;
            bySubj[slot?.subject ?? 'other'] += mins;
          }
        }
        totalMins += dayMins;
        if (dayMins > bestDay.mins) {
          bestDay = { label: `${DAY_NAMES[i]} ${formatShortDateISO(dISO)}`, mins: dayMins };
        }
      }

      return { totalMins, bySubj, bestDay };
    };

    const curr = computeWeek(thisMonday);
    const prev = computeWeek(lastMonday);
    const deltaMins = curr.totalMins - prev.totalMins;

    const topEntry = (Object.entries(curr.bySubj) as Array<[SubjectId, number]>).sort(
      (a, b) => b[1] - a[1],
    )[0];
    const topSubject: SubjectId = topEntry && topEntry[1] > 0 ? topEntry[0] : 'biology';
    const topShare =
      curr.totalMins > 0 ? Math.round((curr.bySubj[topSubject] / curr.totalMins) * 100) : 0;

    return {
      rangeLabel: formatWeekRange(thisMonday),
      totalMins: curr.totalMins,
      prevMins: prev.totalMins,
      deltaMins,
      bySubj: curr.bySubj,
      bestDay: curr.bestDay,
      topSubject,
      topShare,
      streakDays,
    };
  }, [slots, dailyLogs, streakDays]);

  const handleCopyText = async () => {
    haptics.tick();
    const deltaStr =
      recap.deltaMins > 0
        ? `+${formatDuration(recap.deltaMins)} vs last week`
        : recap.deltaMins < 0
          ? `-${formatDuration(Math.abs(recap.deltaMins))} vs last week`
          : 'Same as last week';
    const text = [
      `This Week Recap (${recap.rangeLabel})`,
      `Total Studied: ${recap.totalMins > 0 ? formatDuration(recap.totalMins) : '0m'} (${deltaStr})`,
      `Top Subject: ${SUBJECT_LABELS[recap.topSubject].name} (${recap.topShare}%)`,
      `Best Day: ${recap.bestDay.mins > 0 ? `${recap.bestDay.label} · ${formatDuration(recap.bestDay.mins)}` : '—'}`,
      `Streak: ${recap.streakDays} days`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setSavedNotice('Clipboard unavailable');
      window.setTimeout(() => setSavedNotice(''), 2000);
    }
  };

  const handleSaveCardImage = () => {
    haptics.success();
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 560;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const grad = ctx.createLinearGradient(0, 0, 900, 560);
      grad.addColorStop(0, '#071A40');
      grad.addColorStop(0.55, '#0C3B7A');
      grad.addColorStop(1, '#0A7490');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 900, 560);

      // Soft glow orbs
      const orb1 = ctx.createRadialGradient(140, 110, 10, 140, 110, 260);
      orb1.addColorStop(0, 'rgba(56, 189, 248, 0.35)');
      orb1.addColorStop(1, 'transparent');
      ctx.fillStyle = orb1;
      ctx.fillRect(0, 0, 900, 560);

      const orb2 = ctx.createRadialGradient(780, 440, 10, 780, 440, 260);
      orb2.addColorStop(0, 'rgba(16, 185, 129, 0.3)');
      orb2.addColorStop(1, 'transparent');
      ctx.fillStyle = orb2;
      ctx.fillRect(0, 0, 900, 560);

      // Card border
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(28, 28, 844, 504);

      ctx.fillStyle = '#7DD3FC';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`THIS WEEK RECAP · ${recap.rangeLabel.toUpperCase()}`, 64, 92);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 74px sans-serif';
      ctx.fillText(
        recap.totalMins > 0 ? formatDuration(recap.totalMins) : '0m',
        64,
        184,
      );

      const deltaTxt =
        recap.deltaMins > 0
          ? `↑ +${formatDuration(recap.deltaMins)} vs last week`
          : recap.deltaMins < 0
            ? `↓ -${formatDuration(Math.abs(recap.deltaMins))} vs last week`
            : 'Matched last week';
      ctx.fillStyle = recap.deltaMins >= 0 ? '#6EE7B7' : '#FCD34D';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(deltaTxt, 64, 228);

      const drawStat = (x: number, y: number, label: string, value: string) => {
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(x, y, 240, 124);
        ctx.fillStyle = 'rgba(224,242,254,0.8)';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(label, x + 22, y + 40);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 30px sans-serif';
        ctx.fillText(value, x + 22, y + 88);
      };

      drawStat(64, 276, 'TOP SUBJECT', `${SUBJECT_LABELS[recap.topSubject].name} ${recap.topShare}%`);
      drawStat(
        330,
        276,
        'BEST DAY',
        recap.bestDay.mins > 0 ? formatDuration(recap.bestDay.mins) : '—',
      );
      drawStat(596, 276, 'STREAK', `${recap.streakDays} days`);

      // Subject bar
      let barX = 64;
      const barW = 772;
      const barY = 446;
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(barX, barY, barW, 20);
      if (recap.totalMins > 0) {
        (['biology', 'physics', 'chemistry', 'other'] as SubjectId[]).forEach((s) => {
          const w = (recap.bySubj[s] / recap.totalMins) * barW;
          if (w <= 0) return;
          ctx.fillStyle = SUBJECT_LABELS[s].color;
          ctx.fillRect(barX, barY, w, 20);
          barX += w;
        });
      }

      ctx.fillStyle = 'rgba(224,242,254,0.7)';
      ctx.font = '600 18px sans-serif';
      ctx.fillText('Bio · Phy · Chem · Other', 64, 498);

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `ThisWeek-Recap-${getTodayISO()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setSavedNotice('Saved recap PNG');
      window.setTimeout(() => setSavedNotice(''), 2000);
    } catch {
      setSavedNotice('Save unavailable here');
      window.setTimeout(() => setSavedNotice(''), 2000);
    }
  };

  return (
    <CrystalSheet open={open} onClose={onClose} zIndexClass="z-[76]" maxWidthClass="max-w-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-cyan-300">
            Weekly Recap
          </p>
          <h2 className="mt-0.5 text-lg font-bold tracking-tight text-[#07142B] dark:text-white">
            {recap.rangeLabel}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close weekly recap"
          className="ios-glass-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#07142B] dark:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Shareable Glass Summary Card */}
      <div className="relative mt-4 overflow-hidden rounded-[28px] border border-white/40 bg-gradient-to-br from-[#071D49] via-[#0B4188] to-[#087E9C] p-5 text-white shadow-xl">
        <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-cyan-300/25 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-10 -left-10 h-36 w-36 rounded-full bg-emerald-400/20 blur-2xl" />

        <div className="relative">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-widest text-sky-200/85">
              Total Studied
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold tabular-nums ${
                recap.deltaMins >= 0
                  ? 'bg-emerald-400/22 text-emerald-200'
                  : 'bg-amber-400/22 text-amber-200'
              }`}
            >
              {recap.deltaMins >= 0 ? (
                <TrendingUp className="h-3 w-3" />
              ) : (
                <TrendingDown className="h-3 w-3" />
              )}
              <span>
                {recap.deltaMins > 0
                  ? `+${formatDuration(recap.deltaMins)}`
                  : recap.deltaMins < 0
                    ? `-${formatDuration(Math.abs(recap.deltaMins))}`
                    : 'Matched'}
              </span>
            </span>
          </div>

          <p className="tabular-nums mt-1 text-4xl font-extrabold tracking-tight">
            {recap.totalMins > 0 ? formatDuration(recap.totalMins) : '0m'}
          </p>
          <p className="tabular-nums text-[11px] text-sky-100/75">
            Last week: {recap.prevMins > 0 ? formatDuration(recap.prevMins) : '0m'}
          </p>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-[18px] bg-white/12 p-2.5 backdrop-blur-sm">
              <div className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wide text-sky-200/80">
                <Award className="h-3 w-3" />
                <span>Top</span>
              </div>
              <p className="mt-1 truncate text-xs font-extrabold">
                {SUBJECT_LABELS[recap.topSubject].name}
              </p>
              <p className="tabular-nums text-[10px] text-sky-100/75">{recap.topShare}%</p>
            </div>

            <div className="rounded-[18px] bg-white/12 p-2.5 backdrop-blur-sm">
              <p className="text-[9.5px] font-bold uppercase tracking-wide text-sky-200/80">
                Best Day
              </p>
              <p className="tabular-nums mt-1 text-xs font-extrabold">
                {recap.bestDay.mins > 0 ? formatDuration(recap.bestDay.mins) : '—'}
              </p>
              <p className="truncate text-[10px] text-sky-100/75">{recap.bestDay.label}</p>
            </div>

            <div className="rounded-[18px] bg-white/12 p-2.5 backdrop-blur-sm">
              <div className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wide text-sky-200/80">
                <Flame className="h-3 w-3 text-amber-300" />
                <span>Streak</span>
              </div>
              <p className="tabular-nums mt-1 text-xs font-extrabold">{recap.streakDays}d</p>
              <p className="text-[10px] text-sky-100/75">Active</p>
            </div>
          </div>

          <div className="mt-4">
            <div className="flex h-2 overflow-hidden rounded-full bg-white/18">
              {recap.totalMins > 0 &&
                (['biology', 'physics', 'chemistry', 'other'] as SubjectId[]).map((s) => {
                  const pct = (recap.bySubj[s] / recap.totalMins) * 100;
                  if (pct <= 0) return null;
                  return (
                    <div
                      key={s}
                      style={{ width: `${pct}%` }}
                      className={SUBJECT_LABELS[s].bar}
                    />
                  );
                })}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-sky-100/85">
              {(['biology', 'physics', 'chemistry', 'other'] as SubjectId[]).map((s) =>
                recap.bySubj[s] > 0 ? (
                  <span key={s} className="inline-flex items-center gap-1 tabular-nums">
                    <span className={`h-2 w-2 rounded-full ${SUBJECT_LABELS[s].bar}`} />
                    {SUBJECT_LABELS[s].name} {formatDuration(recap.bySubj[s])}
                  </span>
                ) : null,
              )}
            </div>
          </div>
        </div>
      </div>

      {savedNotice && (
        <p className="mt-2.5 text-center text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          {savedNotice}
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={handleSaveCardImage}
          className="tactile-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 text-xs font-semibold text-white shadow-md dark:bg-blue-500"
        >
          <Download className="h-4 w-4" />
          <span>Save PNG</span>
        </button>
        <button
          type="button"
          onClick={() => void handleCopyText()}
          className="ios-glass-control tactile-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold text-[#07142B] dark:text-white"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
          <span>{copied ? 'Copied' : 'Copy Text'}</span>
        </button>
      </div>
    </CrystalSheet>
  );
});
