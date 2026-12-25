import pkg from '../../package.json';
import {
  CalendarClock,
  Check,
  Coffee,
  Download,
  Lock,
  Play,
  Share2,
  ShieldAlert,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import { memo, useMemo, useRef } from 'react';
import {
  DEFAULT_KIND_ICONS,
  getSlotVisualMeta,
  isSchoolSlot,
  resolveSlotSessionKind,
  SESSION_KIND_META,
  SUBJECT_META,
} from '../data/previewData';
import {
  AppearanceStudioConfig,
  CheckedItemTreatment,
  SeriesChecklistStyle,
  SeriesRarity,
  SeriesRingStyle,
  SessionDensityMode,
  SessionKind,
  StudyTask,
  SubjectId,
  TimetableSlot,
} from '../types';
import { countChecklistProgress } from '../utils/checklistUtils';
import { formatUsdCompact, useCurrencySync } from '../utils/exchangeRate';
import { formatDuration, formatTime12h, getDurationMinutes, getEffectiveDurationMinutes, getSessionIntervalMinutes } from '../utils/timeUtils';
import {
  CrystalBoltIcon,
  CrystalCommuteIcon,
  CrystalFlameIcon,
  CrystalLockIcon,
  CrystalStarIcon,
  CustomGlyphIcon,
} from './CrystalIcons';
import { CrystalSheet } from './FluidControls';

/* =====================================================================
 * 1. SHARED <StatusPill>
 * ===================================================================== */

export type UnifiedStatusKind =
  | 'completed'
  | 'partial'
  | 'overdue'
  | 'upcoming'
  | 'queued'
  | 'locked'
  | 'rescue';

export const StatusPill = memo(function StatusPill({
  status,
  label,
  compact = false,
}: {
  status: UnifiedStatusKind;
  label?: string;
  compact?: boolean;
}) {
  const styles: Record<UnifiedStatusKind, { cls: string; defaultLabel: string }> = {
    completed: {
      cls: 'bg-emerald-500/18 text-emerald-700 border-emerald-500/35 dark:bg-emerald-400/20 dark:text-emerald-300',
      defaultLabel: 'Done',
    },
    partial: {
      cls: 'bg-amber-500/18 text-amber-700 border-amber-500/35 dark:bg-amber-400/20 dark:text-amber-300',
      defaultLabel: 'Partial',
    },
    overdue: {
      cls: 'bg-rose-500/18 text-rose-700 border-rose-500/35 dark:bg-rose-400/20 dark:text-rose-300',
      defaultLabel: 'Overdue',
    },
    upcoming: {
      cls: 'bg-blue-500/15 text-blue-700 border-blue-500/30 dark:bg-cyan-400/18 dark:text-cyan-300',
      defaultLabel: 'Scheduled',
    },
    queued: {
      cls: 'bg-slate-500/12 text-[#0B234A]/80 border-slate-400/30 dark:bg-sky-300/12 dark:text-sky-200',
      defaultLabel: 'Queued',
    },
    locked: {
      cls: 'bg-amber-500/14 text-amber-800 border-amber-500/35 dark:bg-amber-400/16 dark:text-amber-200',
      defaultLabel: 'Prereq',
    },
    rescue: {
      cls: 'bg-rose-500/18 text-rose-700 border-rose-500/45 dark:bg-rose-500/22 dark:text-rose-200',
      defaultLabel: 'Rescue',
    },
  };

  const cfg = styles[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border font-semibold ${cfg.cls} ${
        compact ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2 py-0.5 text-[10.5px]'
      }`}
    >
      {status === 'completed' && <Check className="h-2.5 w-2.5" strokeWidth={2.75} />}
      {status === 'locked' && <Lock className="h-2.5 w-2.5" />}
      {status === 'rescue' && <Swords className="h-2.5 w-2.5" />}
      <span>{label ?? cfg.defaultLabel}</span>
    </span>
  );
});

/* =====================================================================
 * 2. CUSTOM KIND ICON RESOLVER
 * ===================================================================== */

export function getSessionIconGlyph(
  slot: Pick<TimetableSlot, 'category' | 'sessionKind' | 'title' | 'subtitle' | 'linkedMissedId' | 'iconOverride'>,
  studio?: Partial<AppearanceStudioConfig>,
): string {
  if (slot.iconOverride) return slot.iconOverride;
  const kind: SessionKind = resolveSlotSessionKind(slot);
  return studio?.kindIcons?.[kind] || DEFAULT_KIND_ICONS[kind];
}

/* =====================================================================
 * 3. SPLIT HERO / MULTI-VARIANT <SeriesRing>
 * Supports: 'donut' (dual outer session + inner checklist + milestone pips)
 *           'segmented' (1 wedge per session)
 *           'bar' (liquid capsule progress bar)
 *           'ticks' (radial speedometer ticks)
 * ===================================================================== */

export const SeriesRing = memo(function SeriesRing({
  size = 120,
  ringStyle = 'donut',
  sessionPct,
  checklistPct,
  completedSessions,
  totalSessions,
  centerTitle,
  centerSub,
  statusLine,
  accentHex = '#0EA5E9',
  secondaryHex = '#22D3EE',
  showIdleShimmer = false,
  mini = false,
}: {
  size?: number;
  ringStyle?: SeriesRingStyle;
  sessionPct: number;
  checklistPct?: number;
  completedSessions: number;
  totalSessions: number;
  centerTitle?: string;
  centerSub?: string;
  statusLine?: string;
  accentHex?: string;
  secondaryHex?: string;
  showIdleShimmer?: boolean;
  mini?: boolean;
}) {
  const safeSessPct = Math.max(0, Math.min(100, Math.round(sessionPct)));
  const safeChkPct = Math.max(0, Math.min(100, Math.round(checklistPct ?? sessionPct)));

  if (ringStyle === 'bar') {
    return (
      <div
        className={`flex flex-col justify-center ${mini ? 'w-14' : 'w-full max-w-[230px]'}`}
      >
        {!mini && (
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <span className="tabular-nums text-2xl font-bold text-[#07142B] dark:text-white">
              {centerTitle ?? `${safeSessPct}%`}
            </span>
            {centerSub && (
              <span className="text-xs font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                {centerSub}
              </span>
            )}
          </div>
        )}
        <div
          className={`relative overflow-hidden rounded-full bg-blue-950/10 dark:bg-sky-200/15 ${
            mini ? 'h-2.5' : 'h-4'
          }`}
        >
          <div
            className="h-full rounded-full transition-[width] duration-500 ease-out"
            style={{
              width: `${Math.max(safeSessPct > 0 ? 6 : 0, safeSessPct)}%`,
              background: `linear-gradient(90deg, ${accentHex}, ${secondaryHex})`,
            }}
          />
          {!mini && (
            <div
              className="absolute bottom-0 left-0 top-0 opacity-45 transition-[width] duration-500 ease-out"
              style={{
                width: `${safeChkPct}%`,
                background: 'rgba(255,255,255,0.45)',
                height: '35%',
              }}
            />
          )}
        </div>
        {!mini && statusLine && (
          <p className="mt-1.5 text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
            {statusLine}
          </p>
        )}
      </div>
    );
  }

  const cx = size / 2;
  const cy = size / 2;
  const outerStroke = mini ? Math.max(4, size * 0.11) : Math.max(8, size * 0.085);
  const outerR = cx - outerStroke - 4;
  const innerR = outerR - outerStroke - (mini ? 2 : 5);
  const outerCirc = 2 * Math.PI * outerR;
  const innerCirc = 2 * Math.PI * innerR;
  const outerOffset = outerCirc * (1 - safeSessPct / 100);
  const innerOffset = innerCirc * (1 - safeChkPct / 100);
  const gradId = useMemo(
    () => `sr-grad-${Math.random().toString(36).slice(2, 7)}`,
    [],
  );

  // Hue shift as progress grows
  const hueEnd = safeSessPct >= 75 ? '#10B981' : secondaryHex;

  if (ringStyle === 'segmented') {
    const segCount = Math.max(1, Math.min(21, totalSessions));
    const gapDeg = segCount > 1 ? Math.max(4, Math.min(10, 48 / segCount)) : 0;
    const stepDeg = 360 / segCount;
    const segArcLen = (outerCirc * Math.max(6, stepDeg - gapDeg)) / 360;

    return (
      <div
        className="relative inline-flex shrink-0 items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          {Array.from({ length: segCount }, (_, i) => {
            const done = i < completedSessions;
            return (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={outerR}
                fill="none"
                strokeWidth={outerStroke}
                strokeLinecap="round"
                strokeDasharray={`${segArcLen} ${outerCirc}`}
                transform={`rotate(${i * stepDeg} ${cx} ${cy})`}
                stroke={done ? accentHex : 'currentColor'}
                className={done ? 'transition-all duration-300' : 'text-blue-950/12 dark:text-sky-200/18'}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span
            className={`tabular-nums font-bold text-[#07142B] dark:text-white ${
              mini ? 'text-[10px]' : 'text-xl leading-none'
            }`}
          >
            {centerTitle ?? `${safeSessPct}%`}
          </span>
          {!mini && centerSub && (
            <span className="mt-1 text-[10.5px] font-semibold text-[#0B234A]/70 dark:text-sky-200/80">
              {centerSub}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (ringStyle === 'ticks') {
    const tickCount = mini ? 16 : 28;
    const filledTicks = Math.round((safeSessPct / 100) * tickCount);
    return (
      <div
        className="relative inline-flex shrink-0 items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          {Array.from({ length: tickCount }, (_, i) => {
            const angle = (i / tickCount) * Math.PI * 2;
            const r1 = outerR - outerStroke * 0.65;
            const r2 = outerR + outerStroke * 0.35;
            const x1 = cx + Math.cos(angle) * r1;
            const y1 = cy + Math.sin(angle) * r1;
            const x2 = cx + Math.cos(angle) * r2;
            const y2 = cy + Math.sin(angle) * r2;
            const active = i < filledTicks;
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                strokeWidth={mini ? 2 : 3}
                strokeLinecap="round"
                stroke={active ? (i >= tickCount * 0.75 ? hueEnd : accentHex) : 'currentColor'}
                className={active ? '' : 'text-blue-950/15 dark:text-sky-200/20'}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span
            className={`tabular-nums font-bold text-[#07142B] dark:text-white ${
              mini ? 'text-[10px]' : 'text-xl leading-none'
            }`}
          >
            {centerTitle ?? `${safeSessPct}%`}
          </span>
          {!mini && centerSub && (
            <span className="mt-1 text-[10.5px] font-semibold text-[#0B234A]/70 dark:text-sky-200/80">
              {centerSub}
            </span>
          )}
        </div>
      </div>
    );
  }

  // Default: 'donut' with dual outer session arc + inner checklist arc + milestone pips at 25/50/75/100
  const pips = [25, 50, 75, 100];

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      {showIdleShimmer && !mini && (
        <div
          className="animate-ring-shimmer pointer-events-none absolute inset-1 rounded-full"
          style={{
            background: `conic-gradient(from 0deg, transparent 0deg, ${secondaryHex}55 40deg, transparent 85deg)`,
            WebkitMaskImage: 'radial-gradient(circle, transparent 54%, black 56%)',
            maskImage: 'radial-gradient(circle, transparent 54%, black 56%)',
          }}
        />
      )}
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={accentHex} />
            <stop offset="100%" stopColor={hueEnd} />
          </linearGradient>
        </defs>
        {/* Outer Track (Sessions) */}
        <circle
          cx={cx}
          cy={cy}
          r={outerR}
          fill="none"
          strokeWidth={outerStroke}
          className="text-blue-950/10 dark:text-sky-200/15"
          stroke="currentColor"
        />
        <circle
          cx={cx}
          cy={cy}
          r={outerR}
          fill="none"
          strokeWidth={outerStroke}
          strokeLinecap="round"
          stroke={`url(#${gradId})`}
          strokeDasharray={outerCirc}
          strokeDashoffset={outerOffset}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
        {/* Inner Track (Checklist Items) */}
        {!mini && innerR > 14 && (
          <>
            <circle
              cx={cx}
              cy={cy}
              r={innerR}
              fill="none"
              strokeWidth={Math.max(4, outerStroke * 0.48)}
              className="text-blue-950/8 dark:text-sky-200/12"
              stroke="currentColor"
            />
            <circle
              cx={cx}
              cy={cy}
              r={innerR}
              fill="none"
              strokeWidth={Math.max(4, outerStroke * 0.48)}
              strokeLinecap="round"
              stroke={secondaryHex}
              strokeOpacity={0.85}
              strokeDasharray={innerCirc}
              strokeDashoffset={innerOffset}
              className="transition-[stroke-dashoffset] duration-500 ease-out"
            />
          </>
        )}
        {/* Milestone Pips at 25/50/75/100 */}
        {!mini &&
          pips.map((p) => {
            const rad = (p / 100) * Math.PI * 2;
            const px = cx + Math.cos(rad) * outerR;
            const py = cy + Math.sin(rad) * outerR;
            const crossed = safeSessPct >= p;
            return (
              <circle
                key={p}
                cx={px}
                cy={py}
                r={crossed ? 3.5 : 2.2}
                className={crossed ? 'animate-pip-pop' : ''}
                fill={crossed ? '#FFFFFF' : 'rgba(148,163,184,0.65)'}
                stroke={crossed ? accentHex : 'none'}
                strokeWidth={1.5}
              />
            );
          })}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-2 text-center">
        <span
          className={`tabular-nums font-bold text-[#07142B] dark:text-white ${
            mini ? 'text-[10px]' : 'text-[22px] leading-none'
          }`}
        >
          {centerTitle ?? `${safeSessPct}%`}
        </span>
        {!mini && centerSub && (
          <span className="mt-1 text-[10.5px] font-semibold text-[#0B234A]/75 dark:text-sky-200/85">
            {centerSub}
          </span>
        )}
        {!mini && statusLine && (
          <span className="mt-0.5 max-w-[92px] truncate text-[9.5px] font-semibold text-blue-700 dark:text-cyan-300">
            {statusLine}
          </span>
        )}
      </div>
    </div>
  );
});

/* =====================================================================
 * 4. CUSTOM CHECKLIST GLYPH
 * ===================================================================== */

export const CHECKLIST_STYLE_OPTIONS: ReadonlyArray<{
  id: SeriesChecklistStyle;
  label: string;
}> = [
  { id: 'circle', label: 'Circle' },
  { id: 'square', label: 'Square' },
  { id: 'star', label: 'Star' },
  { id: 'habit-ring', label: 'Ring' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'hexagon', label: 'Hex' },
  { id: 'capsule', label: 'Toggle' },
  { id: 'glow-dot', label: 'Glow' },
];

export const CHECKED_TREATMENT_OPTIONS: ReadonlyArray<{
  id: CheckedItemTreatment;
  label: string;
  shortLabel: string;
}> = [
  { id: 'strike', label: 'Strikethrough', shortLabel: 'Strike' },
  { id: 'dim', label: 'Soft Dim', shortLabel: 'Dim' },
  { id: 'strike-dim', label: 'Strike + Dim', shortLabel: 'Fade Strike' },
  { id: 'tint', label: 'Accent Glow', shortLabel: 'Glow Row' },
  { id: 'move-done', label: 'Move to Bottom', shortLabel: 'Move Down' },
  { id: 'collapse-done', label: 'Collapse Done', shortLabel: 'Collapse' },
];

export function SeriesCheckButton({
  done,
  styleType = 'circle',
  accentHex = '#0EA5E9',
  size = 'md',
  onClick,
  ariaLabel,
}: {
  done: boolean;
  styleType?: SeriesChecklistStyle;
  accentHex?: string;
  size?: 'sm' | 'md';
  onClick: () => void;
  ariaLabel?: string;
}) {
  const iconSizeClass = size === 'sm' ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5';

  if (styleType === 'capsule') {
    const trackClass = size === 'sm' ? 'h-4 w-7 p-0.5' : 'h-5 w-9 p-0.5';
    const knobClass = size === 'sm' ? 'h-3 w-3' : 'h-4 w-4';
    const shiftClass = done ? (size === 'sm' ? 'translate-x-3' : 'translate-x-4') : 'translate-x-0';
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className={`relative inline-flex ${trackClass} shrink-0 items-center rounded-full border transition-all duration-200 active:scale-95`}
        style={
          done
            ? {
                backgroundColor: accentHex,
                borderColor: accentHex,
                boxShadow: `0 0 10px ${accentHex}66`,
              }
            : {
                backgroundColor: 'rgba(148,163,184,0.2)',
                borderColor: 'rgba(100,116,139,0.45)',
              }
        }
      >
        <span
          className={`inline-flex ${knobClass} items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-200 ${shiftClass}`}
        >
          {done && <Check className="h-2.5 w-2.5 stroke-[3.5]" style={{ color: accentHex }} />}
        </span>
      </button>
    );
  }

  if (styleType === 'glow-dot') {
    const outerClass = size === 'sm' ? 'h-4.5 w-4.5' : 'h-6 w-6';
    const dotClass = size === 'sm' ? 'h-2 w-2' : 'h-2.5 w-2.5';
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className={`inline-flex ${outerClass} shrink-0 items-center justify-center rounded-full border transition-all duration-200 active:scale-90`}
        style={
          done
            ? {
                borderColor: accentHex,
                backgroundColor: `${accentHex}24`,
                boxShadow: `0 0 12px ${accentHex}70`,
              }
            : {
                borderColor: 'rgba(100,116,139,0.45)',
                backgroundColor: 'transparent',
              }
        }
      >
        <span
          className={`${dotClass} rounded-full transition-all duration-200`}
          style={{
            backgroundColor: done ? accentHex : 'rgba(100,116,139,0.4)',
            transform: done ? 'scale(1.15)' : 'scale(0.85)',
            boxShadow: done ? `0 0 6px ${accentHex}` : 'none',
          }}
        />
      </button>
    );
  }

  if (styleType === 'hexagon') {
    const boxSizeClass = size === 'sm' ? 'h-5 w-5' : 'h-6.5 w-6.5';
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className={`relative inline-flex ${boxSizeClass} shrink-0 items-center justify-center transition-transform duration-150 active:scale-90`}
        style={{
          filter: done ? `drop-shadow(0 2px 6px ${accentHex}55)` : undefined,
        }}
      >
        <svg viewBox="0 0 24 24" className="h-full w-full" aria-hidden="true">
          <polygon
            points="12,1.5 21.5,6.8 21.5,17.2 12,22.5 2.5,17.2 2.5,6.8"
            fill={done ? accentHex : 'transparent'}
            stroke={done ? accentHex : 'rgba(100,116,139,0.55)'}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
        {done && (
          <Check className={`${iconSizeClass} absolute stroke-[3] text-white`} />
        )}
      </button>
    );
  }

  if (styleType === 'diamond') {
    const boxSizeClass = size === 'sm' ? 'h-4 w-4 mx-0.5' : 'h-5 w-5 mx-0.5';
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className={`inline-flex ${boxSizeClass} shrink-0 rotate-45 items-center justify-center rounded-[5px] border transition-all duration-150 active:scale-90`}
        style={
          done
            ? {
                backgroundColor: accentHex,
                borderColor: accentHex,
                color: '#fff',
                boxShadow: `0 0 10px ${accentHex}55`,
              }
            : {
                borderColor: 'rgba(100,116,139,0.55)',
                borderWidth: 1.5,
                backgroundColor: 'transparent',
              }
        }
      >
        {done && <Check className={`${iconSizeClass} -rotate-45 stroke-[3]`} />}
      </button>
    );
  }

  const shapeClass =
    styleType === 'square'
      ? 'rounded-[6px]'
      : styleType === 'star'
        ? 'rounded-[9px]'
        : 'rounded-full';
  const boxSizeClass = size === 'sm' ? 'h-4.5 w-4.5' : 'h-6 w-6';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`inline-flex ${boxSizeClass} shrink-0 items-center justify-center border transition-all duration-150 active:scale-90 ${shapeClass}`}
      style={
        done
          ? {
              backgroundColor: accentHex,
              borderColor: accentHex,
              color: '#fff',
              boxShadow: styleType === 'habit-ring' ? `0 0 10px ${accentHex}55` : undefined,
            }
          : {
              borderColor:
                styleType === 'habit-ring' ? accentHex : 'rgba(100,116,139,0.55)',
              borderWidth: styleType === 'habit-ring' ? 2 : 1.5,
              backgroundColor: 'transparent',
            }
      }
    >
      {done ? (
        styleType === 'star' ? (
          <CrystalStarIcon filled className={iconSizeClass} />
        ) : (
          <Check className={`${iconSizeClass} stroke-[3]`} />
        )
      ) : styleType === 'star' ? (
        <CrystalStarIcon filled={false} className={`${iconSizeClass} opacity-45`} />
      ) : null}
    </button>
  );
}

/* =====================================================================
 * 5. UNIFIED <SessionBlock> CONTENT RENDERER
 * Supports: 'timetable' | 'today' | 'picker' | 'series-card'
 * Respects Density Mode + visibility toggles + max 2 badges + overflow +N
 * + Hatched ☕ Break Interval display & Booked/Effective time display
 * ===================================================================== */

export const SessionBlockContent = memo(function SessionBlockContent({
  slot,
  variant = 'today',
  studio,
  isCompleted = false,
  isPartial = false,
  partialRatio = 0,
  totalSeriesSessions,
  density = 'comfortable',
  onFocusClick,
  onSeriesJump,
}: {
  slot: TimetableSlot;
  variant?: 'timetable' | 'today' | 'picker' | 'series-card';
  studio?: Partial<AppearanceStudioConfig>;
  isCompleted?: boolean;
  isPartial?: boolean;
  partialRatio?: number;
  totalSeriesSessions?: number;
  density?: SessionDensityMode;
  onFocusClick?: () => void;
  onSeriesJump?: () => void;
}) {
  const visualMeta = getSlotVisualMeta(slot);
  const school = isSchoolSlot(slot);
  const kind = resolveSlotSessionKind(slot);
  const kindMeta = SESSION_KIND_META[kind];
  const iconGlyph = getSessionIconGlyph(slot, studio);

  const showBreaks = studio?.showBreakIntervals ?? true;
  const showSeriesRail = studio?.showSeriesRailOnBlocks ?? true;
  const showAutoLock = studio?.showAutoLockBadge ?? true;
  const showChecklistBar = studio?.showChecklistBarOnBlocks ?? true;

  const spanMins = getDurationMinutes(slot.startTime, slot.endTime);
  const effectiveMins = getEffectiveDurationMinutes(slot);
  const breakMins = getSessionIntervalMinutes(slot);
  const accentHex = slot.accentColorOverride || visualMeta.accentHex;

  const { total: checklistTotal, done: checklistDone } = countChecklistProgress(slot.checklist);
  const checklistRatio = checklistTotal > 0 ? checklistDone / checklistTotal : 0;

  // Build ordered badge pool, cap to max 2 visible + "+N" overflow
  const badges: Array<{ id: string; label: string; icon?: 'lock' | 'commute' | 'bolt'; isSeries?: boolean }> = [];
  if (kind === 'recording' && slot.playbackSpeed && slot.playbackSpeed !== 1) {
    badges.push({ id: 'speed', label: `${slot.playbackSpeed}×` });
  }
  if (showAutoLock && slot.autoBlock && !school) {
    badges.push({ id: 'lock', label: 'Lock', icon: 'lock' });
  }
  if (showSeriesRail && slot.seriesOrder && totalSeriesSessions) {
    badges.push({ id: 'series', label: `S${slot.seriesOrder}/${totalSeriesSessions}`, isSeries: true });
  } else if (showSeriesRail && slot.seriesDayIndex) {
    badges.push({ id: 'series', label: `S${slot.seriesDayIndex}`, isSeries: true });
  }
  if (slot.mode === 'physical' && !school) {
    badges.push({ id: 'commute', label: 'Physical', icon: 'commute' });
  }
  if (slot.doubleOrNothing) {
    badges.push({ id: 'risk', label: '2× Risk', icon: 'bolt' });
  }

  const visibleBadges = badges.slice(0, 2);
  const overflowCount = Math.max(0, badges.length - 2);
  const isCompact = density === 'compact' || variant === 'timetable';

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-between transition-opacity ${
        isCompleted ? 'opacity-70' : ''
      }`}
    >
      {/* Top Row: Subject border indicator + Kind icon + Title + Right status/badge */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <div
            className="mt-0.5 h-4 w-1 shrink-0 rounded-full"
            style={{ backgroundColor: accentHex }}
          />
          <span className="mt-0.5 inline-flex shrink-0 items-center" aria-hidden="true">
            <CustomGlyphIcon
              glyph={school ? 'school' : iconGlyph}
              fallbackKind={school ? 'school' : kind}
              className="h-4 w-4"
            />
          </span>
          <div className="min-w-0 flex-1">
            <p
              className={`truncate font-semibold text-[#07142B] dark:text-white ${
                isCompact ? 'text-xs' : 'text-[13px]'
              } ${isCompleted ? 'line-through decoration-1.5 opacity-85' : ''}`}
            >
              {slot.title}
            </p>
            {density !== 'compact' && (
              <p className="mt-0.5 truncate text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                {school
                  ? 'School Day · Fixed'
                  : `${visualMeta.short} · ${kindMeta.label}`}
                {!slot.isUnscheduled && (
                  <>
                    {' · '}
                    <span className="tabular-nums">
                      {formatTime12h(slot.startTime)}–{formatTime12h(slot.endTime)}
                    </span>
                  </>
                )}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {slot.isRescueSlot && !isCompleted && (
            <StatusPill status="rescue" compact />
          )}
          {isCompleted && <StatusPill status="completed" compact />}
          {!isCompleted && isPartial && <StatusPill status="partial" compact />}
          {school && !isCompleted && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#0B234A]/75 dark:text-amber-200/80">
              <Lock className="h-2.5 w-2.5" />
              Fixed
            </span>
          )}
        </div>
      </div>

      {/* Break Interval Visual Segment (#29) */}
      {showBreaks && breakMins > 0 && density !== 'compact' && (
        <div className="break-interval-hatch mt-1.5 flex items-center justify-between rounded-lg border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
          <span className="inline-flex items-center gap-1">
            <Coffee className="h-3 w-3" />
            Break {formatDuration(breakMins)}
          </span>
          <span className="tabular-nums opacity-85">
            Booked {formatDuration(spanMins)} · Effective {formatDuration(effectiveMins)}
          </span>
        </div>
      )}

      {/* Checklist Progress Bar (#24, #35) */}
      {showChecklistBar && checklistTotal > 0 && density !== 'compact' && (
        <div className="mt-1.5 flex items-center gap-2">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-blue-950/10 dark:bg-sky-200/15">
            <div
              className="h-full rounded-full transition-[width] duration-300"
              style={{
                width: `${Math.round(checklistRatio * 100)}%`,
                backgroundColor: accentHex,
              }}
            />
          </div>
          <span className="tabular-nums text-[10px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
            {checklistDone}/{checklistTotal}
          </span>
        </div>
      )}

      {/* Bottom Metadata Strip */}
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {visibleBadges.map((b) => (
            <button
              key={b.id}
              type="button"
              disabled={!(b.isSeries && onSeriesJump)}
              onClick={(e) => {
                if (b.isSeries && onSeriesJump) {
                  e.stopPropagation();
                  onSeriesJump();
                }
              }}
              className={`inline-flex items-center gap-1 rounded-full border border-blue-950/10 bg-white/55 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#07142B]/85 dark:border-sky-300/20 dark:bg-sky-950/50 dark:text-sky-100 ${
                b.isSeries && onSeriesJump ? 'hover:bg-blue-500/20' : ''
              }`}
            >
              {b.icon === 'lock' && <CrystalLockIcon className="h-2.5 w-2.5" />}
              {b.icon === 'commute' && <CrystalCommuteIcon className="h-2.5 w-2.5" />}
              {b.icon === 'bolt' && <CrystalBoltIcon className="h-2.5 w-2.5" />}
              <span>{b.label}</span>
            </button>
          ))}
          {overflowCount > 0 && (
            <span className="rounded-full bg-slate-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#0B234A]/70 dark:text-sky-200/80">
              +{overflowCount}
            </span>
          )}
        </div>

        {onFocusClick && !isCompleted && !school && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onFocusClick();
            }}
            className="inline-flex min-h-[26px] shrink-0 items-center gap-1 rounded-full bg-blue-600 px-2.5 py-0.5 text-[10px] font-semibold text-white shadow-sm transition-transform active:scale-95 dark:bg-cyan-400 dark:text-[#04143B]"
          >
            <Play className="h-2.5 w-2.5 fill-current" />
            Focus
          </button>
        )}
      </div>

      {/* Partial Bottom Progress Bar (#24) */}
      {isPartial && !isCompleted && (
        <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-amber-500/20">
          <div
            className="h-full rounded-full bg-amber-500"
            style={{ width: `${Math.max(12, Math.min(95, Math.round(partialRatio * 100)))}%` }}
          />
        </div>
      )}
    </div>
  );
});

/* =====================================================================
 * 6. SHAREABLE SERIES COMPLETION CARD MODAL (#13)
 * ===================================================================== */

export function SeriesShareCardModal({
  open,
  task,
  sessionsCompleted,
  totalSessions,
  totalMinutes,
  cashEarnedUsd,
  rarity,
  streakCount,
  onClose,
}: {
  open: boolean;
  task: StudyTask | null;
  sessionsCompleted: number;
  totalSessions: number;
  totalMinutes: number;
  cashEarnedUsd: number;
  rarity: SeriesRarity;
  streakCount: number;
  onClose: () => void;
}) {
  useCurrencySync();
  const cardRef = useRef<HTMLDivElement | null>(null);
  if (!open || !task) return null;

  const subjMeta = SUBJECT_META[task.subject];
  const handleExportPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 960, 540);
    grad.addColorStop(0, '#041236');
    grad.addColorStop(0.55, '#07225A');
    grad.addColorStop(1, subjMeta.accentHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 960, 540);

    // Subtle specular frame
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, 912, 492);

    ctx.fillStyle = '#93C5FD';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`THIS WEEK · ${rarity.toUpperCase()} SERIES VICTORY`, 56, 78);

    // Draw crisp vector diamond crest instead of emoji
    ctx.save();
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(74, 118);
    ctx.lineTo(90, 136);
    ctx.lineTo(74, 154);
    ctx.lineTo(58, 136);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(task.title.slice(0, 34), 104, 150);

    ctx.fillStyle = '#E0F2FE';
    ctx.font = '24px sans-serif';
    ctx.fillText(
      task.tagline || `${subjMeta.name} Mastery Series · ${sessionsCompleted}/${totalSessions} Sessions Complete`,
      56,
      198,
    );

    const boxes = [
      { label: 'SESSIONS', val: `${sessionsCompleted}/${totalSessions}` },
      { label: 'FOCUSED TIME', val: formatDuration(totalMinutes) },
      { label: 'STUDY PAYOUT', val: formatUsdCompact(cashEarnedUsd, true) },
      { label: 'SERIES STREAK', val: `${Math.max(1, streakCount)} Streak` },
    ];
    boxes.forEach((b, idx) => {
      const bx = 56 + idx * 214;
      const by = 270;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(bx, by, 198, 128);
      ctx.fillStyle = '#93C5FD';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(b.label, bx + 18, by + 38);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText(b.val, bx + 18, by + 90);
    });

    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '18px sans-serif';
    ctx.fillText(`Completed ${new Date().toLocaleDateString()} · This Week v${pkg.version}`, 56, 470);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${task.title.replace(/[^a-z0-9]+/gi, '-')}-victory-card.png`;
    a.click();
  };

  return (
    <CrystalSheet open={open} onClose={onClose} zIndexClass="z-[96]" maxWidthClass="max-w-md">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-300">
          <Sparkles className="h-4 w-4" />
          Series Completion Card
        </span>
        <button
          type="button"
          onClick={onClose}
          className="ios-glass-control inline-flex h-8 w-8 items-center justify-center rounded-full"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        ref={cardRef}
        className="mt-3 rounded-[24px] border border-white/40 bg-gradient-to-br from-[#061844] via-[#0B2D76] to-[#0284C7] p-5 text-white shadow-xl"
      >
        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-sky-200">
          <span>{subjMeta.name}</span>
          <span>{rarity} Boss Series</span>
        </div>
        <h3 className="mt-2 flex items-center gap-2 text-lg font-bold leading-snug">
          <CustomGlyphIcon glyph={task.iconEmoji ?? 'glyph:trophy'} fallbackKind="study" className="h-5 w-5" />
          <span>{task.title}</span>
        </h3>
        {task.tagline && <p className="mt-1 text-xs text-sky-100/80">{task.tagline}</p>}

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-white/12 p-3">
            <p className="text-[10px] font-semibold uppercase text-sky-200">Sessions</p>
            <p className="mt-0.5 tabular-nums text-base font-bold">
              {sessionsCompleted}/{totalSessions} Done
            </p>
          </div>
          <div className="rounded-2xl bg-white/12 p-3">
            <p className="text-[10px] font-semibold uppercase text-sky-200">Study Effort</p>
            <p className="mt-0.5 tabular-nums text-base font-bold">
              {formatDuration(totalMinutes)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/12 p-3">
            <p className="text-[10px] font-semibold uppercase text-sky-200">Study Payout</p>
            <p className="mt-0.5 tabular-nums text-base font-bold text-emerald-300">
              {formatUsdCompact(cashEarnedUsd, true)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/12 p-3">
            <p className="text-[10px] font-semibold uppercase text-sky-200">Series Streak</p>
            <p className="mt-0.5 inline-flex items-center gap-1.5 tabular-nums text-base font-bold">
              <CrystalFlameIcon className="h-4 w-4" />
              <span>{Math.max(1, streakCount)} in a row</span>
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex gap-2.5">
        <button
          type="button"
          onClick={handleExportPng}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 active:scale-95"
        >
          <Download className="h-4 w-4" />
          Download PNG Card
        </button>
        {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
          <button
            type="button"
            onClick={() => {
              void navigator.share({
                title: `${task.title} Completed!`,
                text: `Finished ${sessionsCompleted}/${totalSessions} sessions (${formatDuration(totalMinutes)}) in ${subjMeta.name} on This Week!`,
              });
            }}
            className="ios-glass-control inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold text-[#07142B] dark:text-white"
          >
            <Share2 className="h-4 w-4" />
            Share
          </button>
        )}
      </div>
    </CrystalSheet>
  );
}

/* =====================================================================
 * 7. COMPACT SCHEDULE PRE-FLIGHT CHECK BANNER (#11)
 * ===================================================================== */

export function PreflightBanner({
  hasConflict,
  conflictDetail,
  loadWarning,
  deadlineSummary,
  prereqWarning,
}: {
  hasConflict: boolean;
  conflictDetail?: string;
  loadWarning?: string;
  deadlineSummary?: string;
  prereqWarning?: string;
}) {
  if (!hasConflict && !loadWarning && !deadlineSummary && !prereqWarning) return null;

  return (
    <div
      className={`mt-2.5 rounded-[18px] border px-3 py-2 text-[11px] font-medium ${
        hasConflict
          ? 'animate-conflict-shake border-rose-500/45 bg-rose-500/12 text-rose-700 dark:text-rose-200'
          : 'border-blue-500/25 bg-blue-500/10 text-[#07142B] dark:border-cyan-400/25 dark:text-sky-100'
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {hasConflict && conflictDetail && (
          <span className="inline-flex items-center gap-1 font-bold text-rose-700 dark:text-rose-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            {conflictDetail}
          </span>
        )}
        {deadlineSummary && (
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="h-3 w-3 opacity-80" />
            {deadlineSummary}
          </span>
        )}
        {loadWarning && (
          <span className="inline-flex items-center gap-1">
            <span>·</span>
            <CrystalBoltIcon className="h-3 w-3" />
            <span>{loadWarning}</span>
          </span>
        )}
        {prereqWarning && (
          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
            <span>·</span>
            <CrystalLockIcon className="h-3 w-3" />
            <span>{prereqWarning}</span>
          </span>
        )}
      </div>
    </div>
  );
}
