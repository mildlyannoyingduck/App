import {
  Activity,
  ArrowLeft,
  Award,
  BookCheck,
  Check,
  ChevronDown,
  Compass,
  Crown,
  Flame,
  Gem,
  History,
  Hourglass,
  Lock,
  RefreshCw,
  ScrollText,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Swords,
  TrendingDown,
  TrendingUp,
  Trophy,
  Volume2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AbilityId,
  AppearanceStudioConfig,
  CrestFrameId,
  DayCompletionLog,
  FridayAnchor,
  FridayWeekOverrides,
  MissedLessonItem,
  PaperEntry,
  ProgressionState,
  RingSkinId,
  StudyTask,
  TimetableSlot,
  VaultArtifactId,
} from '../types';
import { getTodayISO, parseISODateLocal } from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import {
  ABILITIES,
  ArenaBountyItem,
  computeProgressiveSelfStudyXp,
  CREST_FRAMES,
  CRYSTAL_VALUES,
  crystalsFromXp,
  evaluateArenaBounties,
  getDivisionInfo,
  getLeagueSpec,
  hasArtifactTrioBonus,
  isAbilityActive,
  isFocusRushActive,
  isLeagueAtLeast,
  LEAGUES,
  RecalculationSummary,
  RING_SKINS,
  TACTICAL_GEAR,
  VAULT_ARTIFACTS,
  XP_VALUES,
  ZENITH_FLOOR_XP,
} from '../utils/progressionEngine';
import {
  computeDailyGrindDuel,
  computeDatePureMinutes,
  computeWeeklyGrindDuel,
  evaluateDailyStudyGrade,
  evaluateWeeklyStudyGrade,
  GRIND_REWARDS,
} from '../utils/studyGrades';
import { formatDuration } from '../utils/timeUtils';
import { CrystalGemIcon } from './CrystalIcons';
import { CrystalSheet, InfoTip, LiquidAccordion, useBodyScrollLock } from './FluidControls';
import { LEAGUE_AURA_STYLE, LeagueCrest } from './LeagueCrest';
import { VaultObjectArt } from './VaultObjectArt';

type ArenaTab = 'bounties' | 'road' | 'powers' | 'vault';
type VaultSubTab = 'artifacts' | 'rings' | 'frames' | 'gear';
type LogFilter = 'all' | 'gain' | 'penalty' | 'other';

interface XPArenaOverlayProps {
  open: boolean;
  progression: ProgressionState;
  studio?: AppearanceStudioConfig;
  slots: TimetableSlot[];
  tasks: StudyTask[];
  missedItems: MissedLessonItem[];
  papers: PaperEntry[];
  dailyLogs: Record<string, DayCompletionLog>;
  unitCoveredMap: Record<string, boolean>;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  activeMissedCount: number;
  onUnlockAbility: (abilityId: AbilityId) => void;
  onBuyCharge: (abilityId: 'streak_shield' | 'focus_rush') => void;
  onBuyVaultArtifact?: (artifactId: VaultArtifactId) => void;
  onEquipVaultArtifact?: (artifactId: VaultArtifactId | null) => void;
  onBuyRingSkin?: (skinId: RingSkinId) => void;
  onBuyCrestFrame?: (frameId: CrestFrameId) => void;
  onBuyTacticalGear?: (gearId: 'pardon_scroll' | 'scholar_hourglass') => void;
  onUseScholarHourglass?: () => void;
  onOpenFocusRush: () => void;
  onRunSmartGapFiller: () => { addedCount: number; message: string };
  onOpenWeeklyFocusSuggest: () => void;
  onClaimBounty: (bounty: ArenaBountyItem) => void;
  onRecalculateHistoryXp?: () => RecalculationSummary;
  onOpenLeaderboard?: () => void;
  onClose: () => void;
}

const ABILITY_ICONS: Record<AbilityId, typeof Shield> = {
  streak_shield: Shield,
  focus_rush: Zap,
  smart_gap_filler: Wand2,
  subject_balance_radar: Activity,
  focus_soundscapes: Volume2,
  review_chain_radar: Sparkles,
  exam_readiness_index: Award,
};

const ARENA_TABS: { id: ArenaTab; label: string; Icon: typeof Trophy }[] = [
  { id: 'bounties', label: 'Bounties', Icon: BookCheck },
  { id: 'road', label: 'Road', Icon: Trophy },
  { id: 'powers', label: 'Powers', Icon: Swords },
  { id: 'vault', label: 'Vault', Icon: ShoppingBag },
];

const ACTIVE_BOOSTER_IDS = new Set<AbilityId>([
  'streak_shield',
  'focus_rush',
  'smart_gap_filler',
]);

function formatHistoryTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const XPArenaOverlay = memo(function XPArenaOverlay({
  open,
  progression,
  studio,
  slots,
  tasks,
  missedItems,
  papers,
  dailyLogs,
  unitCoveredMap,
  fridayAnchor,
  fridayOverrides,
  activeMissedCount,
  onUnlockAbility,
  onBuyCharge,
  onBuyVaultArtifact,
  onEquipVaultArtifact,
  onBuyRingSkin,
  onBuyCrestFrame,
  onBuyTacticalGear,
  onUseScholarHourglass,
  onOpenFocusRush,
  onRunSmartGapFiller,
  onOpenWeeklyFocusSuggest,
  onClaimBounty,
  onRecalculateHistoryXp,
  onOpenLeaderboard,
  onClose,
}: XPArenaOverlayProps) {
  const [arenaTab, setArenaTab] = useState<ArenaTab>('bounties');
  const [vaultSubTab, setVaultSubTab] = useState<VaultSubTab>('artifacts');
  const [logSheetOpen, setLogSheetOpen] = useState(false);
  const [rulebookOpen, setRulebookOpen] = useState(false);
  const [logFilter, setLogFilter] = useState<LogFilter>('all');
  const [actionToast, setActionToast] = useState<string | null>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const logSheetOpenRef = useRef(logSheetOpen);
  logSheetOpenRef.current = logSheetOpen;

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (logSheetOpenRef.current) setLogSheetOpen(false);
        else onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const todayISO = getTodayISO();

  const bounties = useMemo(
    () =>
      evaluateArenaBounties({
        progression,
        slots,
        tasks,
        missedItems,
        papers,
        dailyLogs,
        unitCoveredMap,
        fridayAnchor,
        fridayOverrides,
      }),
    [progression, slots, tasks, missedItems, papers, dailyLogs, unitCoveredMap, fridayAnchor, fridayOverrides],
  );

  const grindTelemetry = useMemo(() => {
    const resolver = fridayAnchor
      ? { anchor: fridayAnchor, overrides: fridayOverrides }
      : ('bio-week' as const);
    const todayPure = computeDatePureMinutes(todayISO, slots, dailyLogs, papers, resolver);
    const dailyDuel = computeDailyGrindDuel(
      todayISO,
      slots,
      dailyLogs,
      papers,
      fridayAnchor,
      fridayOverrides,
    );
    const weeklyDuel = computeWeeklyGrindDuel(
      todayISO,
      slots,
      dailyLogs,
      papers,
      fridayAnchor,
      fridayOverrides,
    );
    const dailyGrade = evaluateDailyStudyGrade(todayPure.selfMins, todayPure.classMins);
    const weeklyGrade = evaluateWeeklyStudyGrade(
      weeklyDuel.thisWeekSelfMins,
      weeklyDuel.marathonClassDaysCount,
    );
    return { dailyDuel, weeklyDuel, dailyGrade, weeklyGrade, todayPure };
  }, [todayISO, slots, dailyLogs, papers, fridayAnchor, fridayOverrides]);

  const filteredHistory = useMemo(() => {
    return (progression.history ?? []).filter((h) => {
      if (logFilter === 'gain') return h.deltaXp > 0 && h.tone !== 'bounty';
      if (logFilter === 'penalty') return h.deltaXp < 0 || h.tone === 'penalty';
      if (logFilter === 'other') return h.tone === 'shop' || h.tone === 'bounty' || h.tone === 'reversal';
      return true;
    });
  }, [progression.history, logFilter]);

  if (!open || typeof document === 'undefined') return null;

  const nowMs = Date.now();
  const divInfo = getDivisionInfo(progression.xp, progression.currentLeague);
  const aura = LEAGUE_AURA_STYLE[progression.currentLeague] ?? LEAGUE_AURA_STYLE.bronze;
  const activeFrame = studio?.crestFrame ?? 'none';
  const trioActive = hasArtifactTrioBonus(progression);
  const zenithSurplus = Math.max(0, progression.xp - ZENITH_FLOOR_XP);
  const projectedZenithCrystals = Math.max(25, 25 + Math.round((zenithSurplus / 100) * 15));
  const dowToday = parseISODateLocal(todayISO).getDay();
  const daysToMonday = dowToday === 1 ? 7 : (8 - dowToday) % 7 || 7;
  const shieldHoursLeft =
    (progression.promoShieldUntilMs ?? 0) > nowMs
      ? Math.max(1, Math.ceil(((progression.promoShieldUntilMs ?? 0) - nowMs) / 3600000))
      : 0;
  const rushActive = isFocusRushActive(progression, nowMs);
  const rushMinsLeft = rushActive
    ? Math.max(1, Math.ceil(((progression.focusRushUntilMs ?? 0) - nowMs) / 60000))
    : 0;
  const claimableCount = bounties.filter((b) => b.readyToClaim).length;
  const activeTabIdx = Math.max(0, ARENA_TABS.findIndex((t) => t.id === arenaTab));

  const claimedBounties = progression.claimedBounties ?? {};
  const beatDayClaimed = Boolean(claimedBounties[`grind:beat-day::${todayISO}`]);
  const beatWeekClaimed = Boolean(claimedBounties[`grind:beat-week::${grindTelemetry.weeklyDuel.weekMondayISO}`]);
  const dayAClaimed = Boolean(claimedBounties[`grind:day-a::${todayISO}`]);
  const daySClaimed = Boolean(claimedBounties[`grind:day-s::${todayISO}`]);
  const weekAClaimed = Boolean(claimedBounties[`grind:week-a::${grindTelemetry.weeklyDuel.weekMondayISO}`]);
  const weekSClaimed = Boolean(claimedBounties[`grind:week-s::${grindTelemetry.weeklyDuel.weekMondayISO}`]);

  const activeBoosters = ABILITIES.filter((a) => ACTIVE_BOOSTER_IDS.has(a.id));
  const passivePerks = ABILITIES.filter((a) => !ACTIVE_BOOSTER_IDS.has(a.id));

  const pushToast = (msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => {
      setActionToast((cur) => (cur === msg ? null : cur));
    }, 3000);
  };

  const renderAbilityCard = (ab: (typeof ABILITIES)[number]) => {
    const Icon = ABILITY_ICONS[ab.id];
    const reqLeague = getLeagueSpec(ab.requiredLeague);
    const leagueMet = isLeagueAtLeast(progression.currentLeague, ab.requiredLeague);
    const unlocked = Boolean(progression.unlockedAbilities?.[ab.id]);
    const activeNow = isAbilityActive(progression, ab.id);
    const canAffordUnlock = progression.crystals >= ab.unlockCostCrystals;
    const canAffordCharge =
      ab.chargeCostCrystals !== undefined && progression.crystals >= ab.chargeCostCrystals;

    return (
      <div
        key={ab.id}
        className={`ios-glass perf-card rounded-[24px] p-4 ${!leagueMet ? 'opacity-80' : ''}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[15px] ${
                activeNow
                  ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                  : 'bg-blue-500/15 text-blue-700 dark:text-sky-200'
              }`}
            >
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-sm font-bold text-[#07142B] dark:text-white">{ab.name}</p>
                <span className={`text-[11px] font-bold ${reqLeague.textClass}`}>
                  · {reqLeague.shortName}+
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-snug text-[#0B234A]/78 dark:text-sky-200/80">
                {ab.description}
              </p>
            </div>
          </div>

          {!leagueMet ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-950/10 px-3 py-1.5 text-[11px] font-semibold text-[#0B234A]/75 dark:bg-white/10 dark:text-sky-200/75">
              <Lock className="h-3 w-3" />
              {reqLeague.shortName}
            </span>
          ) : !unlocked ? (
            <button
              type="button"
              disabled={!canAffordUnlock}
              onClick={() => {
                haptics.success();
                onUnlockAbility(ab.id);
                pushToast(`Unlocked ${ab.name}!`);
              }}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-blue-600 px-3.5 text-xs font-semibold text-white shadow-sm transition-transform active:scale-95 disabled:opacity-45 dark:bg-blue-500"
            >
              <Gem className="h-3.5 w-3.5" />
              <span>Buy {ab.unlockCostCrystals}</span>
            </button>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/18 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              <Check className="h-3.5 w-3.5" />
              Active
            </span>
          )}
        </div>

        {activeNow && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-blue-950/10 pt-2.5 dark:border-white/10">
            {ab.id === 'streak_shield' && (
              <>
                <span className="tabular-nums text-xs font-semibold text-[#07142B] dark:text-sky-100">
                  Charges stocked: {progression.streakShieldCharges}
                </span>
                <button
                  type="button"
                  disabled={!canAffordCharge}
                  onClick={() => {
                    haptics.success();
                    onBuyCharge('streak_shield');
                    pushToast('Bought +1 Streak Shield charge!');
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-blue-600/15 px-3 text-xs font-semibold text-blue-700 disabled:opacity-45 dark:bg-cyan-400/15 dark:text-cyan-200"
                >
                  <Gem className="h-3.5 w-3.5" />
                  <span>+1 Charge ({ab.chargeCostCrystals})</span>
                </button>
              </>
            )}

            {ab.id === 'focus_rush' && (
              <>
                <span className="tabular-nums text-xs font-semibold text-[#07142B] dark:text-sky-100">
                  {rushActive
                    ? `2× Rush Live (${rushMinsLeft}m left)`
                    : `Charges stocked: ${progression.focusRushCharges}`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!canAffordCharge}
                    onClick={() => {
                      haptics.success();
                      onBuyCharge('focus_rush');
                      pushToast('Bought +1 Focus Rush charge!');
                    }}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-blue-600/15 px-3 text-xs font-semibold text-blue-700 disabled:opacity-45 dark:bg-cyan-400/15 dark:text-cyan-200"
                  >
                    <Gem className="h-3.5 w-3.5" />
                    <span>+1 ({ab.chargeCostCrystals})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onClose();
                      onOpenFocusRush();
                    }}
                    className="min-h-[32px] rounded-full bg-blue-600 px-3.5 text-xs font-semibold text-white dark:bg-blue-500"
                  >
                    Open Focus Rush
                  </button>
                </div>
              </>
            )}

            {ab.id === 'smart_gap_filler' && (
              <>
                <span className="text-xs text-[#0B234A]/75 dark:text-sky-200/80">
                  {activeMissedCount} active missed item(s) waiting
                </span>
                <button
                  type="button"
                  disabled={activeMissedCount === 0}
                  onClick={() => {
                    const res = onRunSmartGapFiller();
                    if (res.addedCount > 0) haptics.success();
                    pushToast(res.message);
                  }}
                  className="min-h-[32px] rounded-full bg-blue-600 px-3.5 text-xs font-semibold text-white disabled:opacity-45 dark:bg-blue-500"
                >
                  Auto-Slot Missed Now
                </button>
              </>
            )}

            {!ACTIVE_BOOSTER_IDS.has(ab.id) && (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                Passive perk active across your workspace
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kithnuka XP Arena"
      className="animate-overlay-in sheet-scroll fixed inset-0 z-[72] overflow-y-auto overscroll-contain bg-[#EAF2FF]/[0.97] text-[#07142B] dark:bg-[#03091B]/[0.97] dark:text-white"
    >
      {/* Ambient Arena Halo */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="arctic-grid-bg absolute inset-0 opacity-75" />
        <div
          className="absolute left-1/2 top-[-120px] h-[420px] w-[520px] -translate-x-1/2 rounded-full opacity-75"
          style={{
            background: `radial-gradient(circle, ${divInfo.league.glowRgba} 0%, rgba(37,99,235,0) 70%)`,
          }}
        />
      </div>

      {/* Slim v4.0 Sticky TopBar */}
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
            <LeagueCrest
              league={progression.currentLeague}
              division={divInfo.division}
              frame={activeFrame}
              size="xs"
            />
            <span className="font-brand truncate text-sm font-bold tracking-tight text-[#07142B] dark:text-white sm:text-base">
              XP Arena
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <div className="ios-glass-control flex items-center gap-1 rounded-full px-2.5 py-1">
              <Gem className="h-3.5 w-3.5 text-cyan-500 dark:text-cyan-300" />
              <span className="tabular-nums text-xs font-bold">{progression.crystals}</span>
            </div>
            <div className="ios-glass-control flex items-center gap-1 rounded-full px-2.5 py-1">
              <Flame className="h-3.5 w-3.5 text-orange-500" />
              <span className="tabular-nums text-xs font-bold">{progression.streakDays ?? 0}d</span>
            </div>
            {onOpenLeaderboard && (
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  onOpenLeaderboard();
                }}
                aria-label="Open Best Day and Week Leaderboard"
                title="Best Day & Week Leaderboard"
                className="ios-glass-control tactile-press inline-flex h-[34px] w-[34px] items-center justify-center rounded-full text-amber-600 dark:text-amber-300"
              >
                <Trophy className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                setLogSheetOpen(true);
              }}
              aria-label="Open Activity Log and Historical Sync"
              title="Activity Log & Sync"
              className="ios-glass-control tactile-press inline-flex h-[34px] w-[34px] items-center justify-center rounded-full text-blue-700 dark:text-cyan-300"
            >
              <History className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="relative z-10 mx-auto max-w-4xl px-3.5 pb-16 pt-4 sm:px-6">
        {/* Streamlined Trophy Stage Hero */}
        <section
          className={`ios-glass-hero relative overflow-hidden rounded-[32px] border p-5 sm:p-6 ${aura.ringBorder} ${aura.glowShadow}`}
        >
          <div className="flex items-center gap-4">
            <LeagueCrest
              league={progression.currentLeague}
              division={divInfo.division}
              frame={activeFrame}
              size="xl"
              showDivision
              withAura
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm ${aura.pillBg}`}
                >
                  {divInfo.league.shortName} · Div {divInfo.roman}
                </span>
                {progression.equippedArtifact && (
                  <span className="ios-glass-control inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-[#07142B] dark:text-sky-100">
                    <VaultObjectArt artifactId={progression.equippedArtifact} size="xs" />
                    <span className="max-w-[110px] truncate">
                      {VAULT_ARTIFACTS.find((a) => a.id === progression.equippedArtifact)?.name}
                    </span>
                  </span>
                )}
                {rushActive && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    <Zap className="h-3 w-3" />
                    2× Rush ({rushMinsLeft}m)
                  </span>
                )}
              </div>

              <h1 className="font-brand heading-balance mt-1 text-xl font-bold tracking-tight text-[#07142B] dark:text-white sm:text-2xl">
                {divInfo.league.name}
              </h1>
              <p className="mt-0.5 text-xs text-[#0B234A]/75 dark:text-sky-100/80">
                {divInfo.league.unlockSummary}
              </p>
            </div>
          </div>

          {/* Division / Zenith Progress Bar */}
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold">
              <span className="tabular-nums text-[#07142B] dark:text-sky-100">
                {divInfo.nextLeague
                  ? `${progression.xp} / ${divInfo.nextLeague.minXp} Trophies to ${divInfo.nextLeague.name}`
                  : `Zenith Crown · ${progression.xp} XP (+${zenithSurplus} Monday Push)`}
              </span>
              <span className="tabular-nums text-blue-700 dark:text-cyan-300">
                {divInfo.progressPercent}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-blue-950/15 p-0.5 dark:bg-white/12">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${divInfo.league.badgeGradient} transition-[width] duration-300`}
                style={{ width: `${Math.max(5, divInfo.progressPercent)}%` }}
              />
            </div>
          </div>

          {/* Unified Inline Stats Bar */}
          <div className="ios-glass-tile mt-3.5 grid grid-cols-3 divide-x divide-blue-950/10 rounded-[20px] py-2.5 text-center dark:divide-white/12">
            <div>
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/70">
                Trophies
              </p>
              <p className="tabular-nums mt-0.5 text-sm font-extrabold text-[#07142B] dark:text-white">
                {progression.xp}
              </p>
            </div>
            <div>
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/70">
                Lifetime
              </p>
              <p className="tabular-nums mt-0.5 text-sm font-extrabold text-blue-700 dark:text-cyan-300">
                {progression.lifetimeXpEarned}
              </p>
            </div>
            <div>
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/70">
                Peak
              </p>
              <p className="mt-0.5 text-xs font-extrabold text-[#07142B] dark:text-white">
                {getLeagueSpec(progression.highestLeagueReached).shortName}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            {shieldHoursLeft > 0 ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>24h Demotion Shield active ({shieldHoursLeft}h left)</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[#0B234A]/75 dark:text-sky-200/80">
                <ShieldAlert className="h-3.5 w-3.5 text-orange-500" />
                <span>Pure Self-Study leads · Misses scale -20 to -140 XP</span>
              </span>
            )}

            {claimableCount > 0 && arenaTab !== 'bounties' && (
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  setArenaTab('bounties');
                }}
                className="rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-emerald-700 transition-transform active:scale-95 dark:text-emerald-300"
              >
                {claimableCount} Bounty Ready →
              </button>
            )}
          </div>
        </section>

        {actionToast && (
          <div className="animate-sheet-in mt-3 rounded-full bg-emerald-500/20 px-4 py-2 text-center text-xs font-bold text-emerald-800 dark:text-emerald-200">
            {actionToast}
          </div>
        )}

        {/* 4-Tab Gliding Segmented Bar */}
        <div className="ios-glass-control relative mt-4 grid grid-cols-4 rounded-full p-1">
          <span
            aria-hidden="true"
            style={{
              width: 'calc((100% - 8px) / 4)',
              transform: `translate3d(calc(${activeTabIdx} * 100%), 0, 0)`,
              transition: 'transform 300ms cubic-bezier(0.22, 1.15, 0.36, 1)',
            }}
            className="pointer-events-none absolute bottom-1 left-1 top-1 rounded-full bg-blue-600 shadow-sm dark:bg-cyan-400"
          />
          {ARENA_TABS.map(({ id, label, Icon }) => {
            const active = arenaTab === id;
            const showDot = id === 'bounties' && claimableCount > 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  haptics.tick();
                  setArenaTab(id);
                }}
                className={`relative z-10 flex min-h-[38px] items-center justify-center gap-1.5 rounded-full px-2 text-xs font-bold transition-colors ${
                  active
                    ? 'text-white dark:text-[#04143B]'
                    : 'text-[#0B234A]/78 dark:text-sky-100/80'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{label}</span>
                {showDot && (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(16,185,129,0.9)]" />
                )}
              </button>
            );
          })}
        </div>

        {/* ACTIVE TAB CONTENT */}
        <div key={arenaTab} className="animate-panel-in">
          {/* TAB 1 (DEFAULT): BOUNTIES, GRIND DUELS & COLLAPSIBLE GUIDE */}
          {arenaTab === 'bounties' && (
            <div className="mt-4 space-y-4">
              {/* Featured Daily & Weekly Grind Duels + Auto-Grade Rewards */}
              <div className="ios-glass-hero rounded-[28px] border border-cyan-400/50 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Swords className="h-4.5 w-4.5 text-cyan-600 dark:text-cyan-300" />
                    <h2 className="text-sm font-bold text-[#07142B] dark:text-white">
                      Daily &amp; Weekly Quests
                    </h2>
                  </div>
                  <span className="rounded-full bg-blue-500/15 px-2.5 py-0.5 text-[10.5px] font-bold text-blue-700 dark:bg-cyan-400/15 dark:text-cyan-300">
                    Auto-Awarded · Self-Study Only
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Daily Duel & Grade */}
                  <div className="ios-glass-tile rounded-[22px] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#07142B] dark:text-white">
                        Beat {grindTelemetry.dailyDuel.baselineLabel}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10.5px] font-extrabold ${grindTelemetry.dailyGrade.badgeClass}`}
                      >
                        Today {grindTelemetry.dailyGrade.letter}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-blue-950/12 dark:bg-white/12">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-400 transition-[width] duration-300"
                        style={{ width: `${grindTelemetry.dailyDuel.progressPct}%` }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                      <span className="tabular-nums font-semibold text-[#0B234A]/78 dark:text-sky-200/80">
                        {grindTelemetry.dailyDuel.currentMins > 0
                          ? formatDuration(grindTelemetry.dailyDuel.currentMins)
                          : '0m'}{' '}
                        / {formatDuration(grindTelemetry.dailyDuel.targetMins)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          beatDayClaimed
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-blue-700 dark:text-cyan-300'
                        }`}
                      >
                        <span>
                          {beatDayClaimed ? 'Credited ' : ''}+{GRIND_REWARDS.beatYesterdayXp} XP · +{GRIND_REWARDS.beatYesterdayCry}
                        </span>
                        <CrystalGemIcon className="h-3 w-3 shrink-0" />
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
                          dayAClaimed
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : 'ios-glass-control text-[#0B234A]/70 dark:text-sky-200/75'
                        }`}
                      >
                        {dayAClaimed && <Check className="h-2.5 w-2.5 stroke-[2.75]" />}
                        <span>Grade A (+{GRIND_REWARDS.dailyGradeAXp} XP · +{GRIND_REWARDS.dailyGradeACry}</span>
                        <CrystalGemIcon className="h-2.5 w-2.5 shrink-0" />
                        <span>)</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
                          daySClaimed
                            ? 'bg-amber-500/25 text-amber-800 dark:text-amber-200'
                            : 'ios-glass-control text-[#0B234A]/70 dark:text-sky-200/75'
                        }`}
                      >
                        {daySClaimed && <Check className="h-2.5 w-2.5 stroke-[2.75]" />}
                        <span>Grade S (+{GRIND_REWARDS.dailyGradeSXp} XP · +{GRIND_REWARDS.dailyGradeSCry}</span>
                        <CrystalGemIcon className="h-2.5 w-2.5 shrink-0" />
                        <span>)</span>
                      </span>
                    </div>
                  </div>

                  {/* Weekly Duel & Grade */}
                  <div className="ios-glass-tile rounded-[22px] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#07142B] dark:text-white">
                        Beat Last Week Grind
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10.5px] font-extrabold ${grindTelemetry.weeklyGrade.badgeClass}`}
                      >
                        Week {grindTelemetry.weeklyGrade.letter}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-blue-950/12 dark:bg-white/12">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-[width] duration-300"
                        style={{ width: `${grindTelemetry.weeklyDuel.progressPct}%` }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                      <span className="tabular-nums font-semibold text-[#0B234A]/78 dark:text-sky-200/80">
                        {grindTelemetry.weeklyDuel.thisWeekSelfMins > 0
                          ? formatDuration(grindTelemetry.weeklyDuel.thisWeekSelfMins)
                          : '0m'}{' '}
                        / {formatDuration(grindTelemetry.weeklyDuel.targetMins)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          beatWeekClaimed
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-blue-700 dark:text-cyan-300'
                        }`}
                      >
                        <span>
                          {beatWeekClaimed ? 'Credited ' : ''}+{GRIND_REWARDS.beatWeekXp} XP · +{GRIND_REWARDS.beatWeekCry}
                        </span>
                        <CrystalGemIcon className="h-3 w-3 shrink-0" />
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
                          weekAClaimed
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : 'ios-glass-control text-[#0B234A]/70 dark:text-sky-200/75'
                        }`}
                      >
                        {weekAClaimed && <Check className="h-2.5 w-2.5 stroke-[2.75]" />}
                        <span>Wk A (+{GRIND_REWARDS.weeklyGradeAXp} XP · +{GRIND_REWARDS.weeklyGradeACry}</span>
                        <CrystalGemIcon className="h-2.5 w-2.5 shrink-0" />
                        <span>)</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
                          weekSClaimed
                            ? 'bg-amber-500/25 text-amber-800 dark:text-amber-200'
                            : 'ios-glass-control text-[#0B234A]/70 dark:text-sky-200/75'
                        }`}
                      >
                        {weekSClaimed && <Check className="h-2.5 w-2.5 stroke-[2.75]" />}
                        <span>Wk S (+{GRIND_REWARDS.weeklyGradeSXp} XP · +{GRIND_REWARDS.weeklyGradeSCry}</span>
                        <CrystalGemIcon className="h-2.5 w-2.5 shrink-0" />
                        <span>)</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Arena Bounties List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-sm font-bold text-[#07142B] dark:text-white">
                    Claimable Arena Bounties
                  </h2>
                  <span className="text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                    Resets daily / Mondays
                  </span>
                </div>

                {bounties.map((b) => {
                  const pct = Math.min(100, Math.round((b.progress / Math.max(1, b.target)) * 100));
                  return (
                    <div
                      key={b.id}
                      className={`ios-glass perf-card rounded-[24px] border p-4 ${
                        b.readyToClaim
                          ? 'border-emerald-400/75 shadow-[0_0_20px_rgba(16,185,129,0.22)]'
                          : 'border-white/50 dark:border-sky-300/20'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                b.cadence === 'daily'
                                  ? 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-200'
                                  : 'bg-sky-500/20 text-sky-800 dark:text-cyan-200'
                              }`}
                            >
                              {b.cadence}
                            </span>
                            <p className="text-sm font-bold text-[#07142B] dark:text-white">
                              {b.title}
                            </p>
                          </div>
                          <p className="mt-0.5 text-xs text-[#0B234A]/78 dark:text-sky-200/80">
                            {b.description}
                          </p>

                          <div className="mt-2.5 flex items-center gap-2.5">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-blue-950/12 dark:bg-white/12">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-blue-600 to-emerald-400 transition-[width] duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="tabular-nums text-[11px] font-bold text-[#07142B] dark:text-sky-100">
                              {b.progress}/{b.target}
                            </span>
                          </div>
                        </div>

                        {b.claimed ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/18 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                            <Check className="h-3.5 w-3.5" />
                            Claimed
                          </span>
                        ) : b.readyToClaim ? (
                          <button
                            type="button"
                            onClick={() => {
                              haptics.success();
                              onClaimBounty(b);
                              pushToast(`Claimed +${b.rewardXp} XP & +${b.rewardCrystals} Crystals!`);
                            }}
                            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-emerald-500 to-cyan-500 px-4 text-xs font-bold text-white shadow-md transition-transform active:scale-95"
                          >
                            <span>Claim +{b.rewardXp} XP · +{b.rewardCrystals}</span>
                            <CrystalGemIcon className="h-3.5 w-3.5 shrink-0" />
                          </button>
                        ) : (
                          <span className="ios-glass-control tabular-nums inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold text-[#0B234A]/75 dark:text-sky-200/80">
                            <span>+{b.rewardXp} XP · +{b.rewardCrystals}</span>
                            <CrystalGemIcon className="h-3 w-3 shrink-0" />
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Collapsible XP & Stakes Guide Accordion */}
              <div className="ios-glass rounded-[26px] p-4">
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setRulebookOpen((v) => !v);
                  }}
                  aria-expanded={rulebookOpen}
                  className="flex w-full items-center justify-between gap-2 text-left"
                >
                  <div>
                    <h2 className="text-sm font-bold text-[#07142B] dark:text-white">
                      XP &amp; Stakes Guide
                    </h2>
                    <p className="mt-0.5 text-xs text-[#0B234A]/75 dark:text-sky-200/75">
                      Study grades (S–E, CM marathon guard), XP curves &amp; COC penalties
                    </p>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-blue-700 transition-transform duration-200 dark:text-cyan-300 ${
                      rulebookOpen ? 'rotate-180' : 'rotate-0'
                    }`}
                  />
                </button>

                <LiquidAccordion open={rulebookOpen}>
                  <div className="mt-3 grid grid-cols-1 gap-2 border-t border-white/30 pt-3 dark:border-sky-300/15 sm:grid-cols-2">
                    {[
                      {
                        label: 'Daily Study Scale (Self-Study)',
                        xp: 'S 9h+ · A 7h+ · B 5h+ · C 3h+ · D 1h+',
                        cry: 'CM on 8h+ Class',
                        good: true,
                      },
                      {
                        label: 'Weekly Study Scale (Option B)',
                        xp: 'S 52h+ · A 42h+ · B 32h+ · C 22h+',
                        cry: 'D 10h+',
                        good: true,
                      },
                      {
                        label: 'Self-Study (30m / 1h / 2h / 3h)',
                        xp: `+${computeProgressiveSelfStudyXp(30)} / +${computeProgressiveSelfStudyXp(60)} / +${computeProgressiveSelfStudyXp(120)} / +${computeProgressiveSelfStudyXp(180)} XP`,
                        cry: '+40%',
                        hasCrystal: true,
                        good: true,
                      },
                      {
                        label: 'Deep Focus 4h+ (Uncapped)',
                        xp: `+${computeProgressiveSelfStudyXp(240)} XP (4h)`,
                        cry: `+${crystalsFromXp(computeProgressiveSelfStudyXp(240))}`,
                        hasCrystal: true,
                        good: true,
                      },
                      {
                        label: 'Missed Recording / Class',
                        xp: '+13 / +11 XP per 30m',
                        cry: '+10 Physical',
                        hasCrystal: false,
                        good: true,
                      },
                      {
                        label: 'Checklist Sub-Step / Syllabus Unit',
                        xp: `+${XP_VALUES.checklistSubItem} / +${XP_VALUES.unitCovered} XP`,
                        cry: `+${CRYSTAL_VALUES.checklistSubItem} / +${CRYSTAL_VALUES.unitCovered}`,
                        hasCrystal: true,
                        good: true,
                      },
                      {
                        label: 'Past Paper / Mistake Review',
                        xp: `+${XP_VALUES.paperLog} / +${XP_VALUES.paperReview} XP`,
                        cry: `+${crystalsFromXp(XP_VALUES.paperLog)}`,
                        hasCrystal: true,
                        good: true,
                      },
                      {
                        label: '1st Miss / Second Miss',
                        xp: '-20..-75 / -45..-140 XP',
                        cry: 'Comeback → Lock',
                        hasCrystal: false,
                        good: false,
                      },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="ios-glass-tile flex items-center justify-between gap-2 rounded-[18px] px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-[#07142B] dark:text-sky-100">
                          {row.label}
                        </span>
                        <span
                          className={`tabular-nums inline-flex shrink-0 items-center gap-1 font-bold ${
                            row.good
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-rose-600 dark:text-rose-300'
                          }`}
                        >
                          <span>{row.xp} · {row.cry}</span>
                          {'hasCrystal' in row && row.hasCrystal && (
                            <CrystalGemIcon className="h-3 w-3 shrink-0" />
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </LiquidAccordion>
              </div>
            </div>
          )}

          {/* TAB 2: TROPHY ROAD LADDER & ZENITH SEASON */}
          {arenaTab === 'road' && (
            <div className="mt-4 space-y-4">
              <div className="ios-glass-hero rounded-[26px] border border-amber-400/55 p-4 shadow-[0_0_24px_rgba(251,191,36,0.16)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Crown className="h-4.5 w-4.5 text-amber-500" />
                    <h2 className="text-sm font-bold text-[#07142B] dark:text-white">
                      Zenith Crown Season (5,000+ XP)
                    </h2>
                    <InfoTip
                      title="Zenith Crown Season"
                      text="Surplus XP above 5,000 converts to bonus Crystals every Monday. Abilities, Vault items, and Lifetime XP stay forever."
                    />
                  </div>
                  <span className="tabular-nums rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-700 dark:text-amber-300">
                    Mon 00:00 · in {daysToMonday}d
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2">
                  <div className="ios-glass-tile rounded-[16px] px-2 py-2 text-center">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/70">
                      Push
                    </p>
                    <p className="tabular-nums mt-0.5 text-xs font-extrabold text-amber-700 dark:text-amber-300">
                      {progression.currentLeague === 'zenith'
                        ? `+${zenithSurplus}`
                        : `${Math.max(0, 5000 - progression.xp)}`}
                    </p>
                  </div>
                  <div className="ios-glass-tile rounded-[16px] px-2 py-2 text-center">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/70">
                      Payout
                    </p>
                    <p className="tabular-nums mt-0.5 inline-flex items-center justify-center gap-1 text-xs font-extrabold text-cyan-600 dark:text-cyan-300">
                      <span>
                        {progression.currentLeague === 'zenith'
                          ? `+${projectedZenithCrystals}`
                          : '25+'}
                      </span>
                      <CrystalGemIcon className="h-3 w-3 shrink-0" />
                    </p>
                  </div>
                  <div className="ios-glass-tile rounded-[16px] px-2 py-2 text-center">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/70">
                      Best
                    </p>
                    <p className="tabular-nums mt-0.5 text-xs font-extrabold text-[#07142B] dark:text-white">
                      {progression.zenithBestXp ? `${progression.zenithBestXp}` : '—'}
                    </p>
                  </div>
                  <div className="ios-glass-tile rounded-[16px] px-2 py-2 text-center">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#0B234A]/65 dark:text-sky-200/70">
                      Wins
                    </p>
                    <p className="tabular-nums mt-0.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                      {progression.zenithSeasonsCompleted ?? 0}
                    </p>
                  </div>
                </div>
              </div>

              {/* Connected Vertical Ladder */}
              <div className="relative space-y-3 pl-5">
                <div
                  aria-hidden="true"
                  className="absolute bottom-6 left-2 top-6 w-0.5 rounded-full bg-gradient-to-b from-amber-400 via-cyan-400 to-blue-500/30"
                />
                {[...LEAGUES].reverse().map((lg) => {
                  const isCurrent = lg.id === progression.currentLeague;
                  const unlocked = isLeagueAtLeast(progression.currentLeague, lg.id);
                  const lgAura = LEAGUE_AURA_STYLE[lg.id] ?? LEAGUE_AURA_STYLE.bronze;
                  const tierAbilities = ABILITIES.filter((a) => a.requiredLeague === lg.id);

                  return (
                    <div key={lg.id} className="relative">
                      <span
                        aria-hidden="true"
                        className={`absolute -left-5 top-6 h-3.5 w-3.5 rounded-full border-2 border-white shadow-sm dark:border-[#05102E] ${
                          isCurrent
                            ? 'scale-125 bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.9)]'
                            : unlocked
                              ? 'bg-emerald-500'
                              : 'bg-blue-400/50'
                        }`}
                      />
                      <div
                        className={`ios-glass perf-card relative overflow-hidden rounded-[26px] border p-4 transition-opacity ${
                          isCurrent
                            ? `${lgAura.ringBorder} ${lgAura.glowShadow}`
                            : unlocked
                              ? 'border-emerald-400/45'
                              : 'opacity-80'
                        }`}
                      >
                        <div className="flex items-start gap-3.5">
                          <LeagueCrest
                            league={lg.id}
                            frame={isCurrent ? activeFrame : 'none'}
                            size="lg"
                            withAura={isCurrent}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className={`text-sm font-extrabold sm:text-base ${lg.textClass}`}>
                                {lg.name}
                              </h3>
                              {isCurrent && (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white ${lgAura.pillBg}`}
                                >
                                  Current Rank
                                </span>
                              )}
                              {!isCurrent && unlocked && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/18 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                  <Check className="h-3 w-3" />
                                  Cleared
                                </span>
                              )}
                              {!unlocked && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-blue-950/10 px-2 py-0.5 text-[10px] font-semibold text-[#0B234A]/70 dark:bg-white/10 dark:text-sky-200/70">
                                  <Lock className="h-3 w-3" />
                                  {lg.minXp} XP
                                </span>
                              )}
                            </div>

                            <p className="tabular-nums mt-0.5 flex flex-wrap items-center gap-1 text-xs font-semibold text-[#07142B] dark:text-sky-100">
                              <span>
                                {lg.maxXp >= 999999
                                  ? `${lg.minXp}+ Trophy XP`
                                  : `${lg.minXp} – ${lg.maxXp - 1} Trophy XP`}
                              </span>
                              {lg.order > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <span>· +{CRYSTAL_VALUES.leaguePromoBonus}</span>
                                  <CrystalGemIcon className="h-3 w-3 shrink-0" />
                                  <span>Bonus</span>
                                </span>
                              )}
                            </p>
                            <p className="mt-1 text-[11.5px] text-[#0B234A]/80 dark:text-sky-200/80">
                              {lg.unlockSummary}
                            </p>

                            {tierAbilities.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {tierAbilities.map((ab) => (
                                  <span
                                    key={ab.id}
                                    className="ios-glass-control rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold text-[#07142B] dark:text-sky-100"
                                  >
                                    Power: {ab.name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: POWERS & WEEKLY AUTO-SUGGEST */}
          {arenaTab === 'powers' && (
            <div className="mt-4 space-y-4">
              <div className="ios-glass-hero rounded-[26px] border border-cyan-400/50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[15px] bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-sm">
                      <Compass className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-bold text-[#07142B] dark:text-white">
                          Weekly Focus Balance
                        </p>
                        <InfoTip
                          title="Weekly Focus Balance"
                          text="Targets your lowest pure self-study subject and recommends the best open slot."
                        />
                        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          All Tiers
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onClose();
                      onOpenWeeklyFocusSuggest();
                    }}
                    className="min-h-[38px] shrink-0 rounded-full bg-blue-600 px-4 text-xs font-semibold text-white shadow-sm transition-transform active:scale-95 dark:bg-blue-500"
                  >
                    Open Focus Balance
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-[#0B234A]/70 dark:text-sky-200/75">
                  Active Boosts
                </h2>
                {activeBoosters.map(renderAbilityCard)}
              </div>

              <div className="space-y-2.5">
                <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-[#0B234A]/70 dark:text-sky-200/75">
                  Unlocked Perks
                </h2>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {passivePerks.map(renderAbilityCard)}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: SCHOLAR VAULT WITH SUB-FILTERS */}
          {arenaTab === 'vault' && (
            <div className="mt-4 space-y-4">
              {/* Display Shelf Trio Bonus */}
              <div className="ios-glass-hero rounded-[26px] border border-cyan-400/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#07142B] dark:text-white">
                      Scholar Vault Display Shelf
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-[#0B234A]/78 dark:text-sky-200/80">
                      <span>Own DNA Helix + Quantum Chronometer + Alchemist&apos;s Flask for a permanent</span>
                      <strong className="inline-flex items-center gap-0.5">
                        <span>+10%</span>
                        <CrystalGemIcon className="h-3 w-3 shrink-0" />
                        <span>bonus</span>
                      </strong>.
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold ${
                      trioActive
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'ios-glass-control text-[#07142B] dark:text-sky-100'
                    }`}
                  >
                    {trioActive ? (
                      <>
                        <span>Trio Bonus Active (+10%</span>
                        <CrystalGemIcon className="h-3 w-3 shrink-0" />
                        <span>)</span>
                      </>
                    ) : (
                      `Trio: ${(['dna_helix', 'quantum_pendulum', 'alchemist_flask'] as VaultArtifactId[]).filter((id) => progression.ownedArtifacts?.[id]).length}/3`
                    )}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {VAULT_ARTIFACTS.map((art) => {
                    const owned = Boolean(progression.ownedArtifacts?.[art.id]);
                    const equipped = progression.equippedArtifact === art.id;
                    return (
                      <button
                        key={`shelf-${art.id}`}
                        type="button"
                        disabled={!owned}
                        onClick={() => {
                          haptics.tick();
                          onEquipVaultArtifact?.(equipped ? null : art.id);
                        }}
                        className={`ios-glass-tile flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition-transform active:scale-95 disabled:opacity-40 ${
                          equipped ? 'ring-2 ring-cyan-400' : ''
                        }`}
                      >
                        <VaultObjectArt artifactId={art.id} size="xs" />
                        <span>{art.category}</span>
                        {equipped && <Check className="h-3 w-3 text-emerald-500" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Vault Sub-Filter Pills */}
              <div className="ios-glass-control grid grid-cols-4 gap-1 rounded-full p-1">
                {(
                  [
                    { id: 'artifacts', label: 'Artifacts' },
                    { id: 'rings', label: 'Rings' },
                    { id: 'frames', label: 'Frames' },
                    { id: 'gear', label: 'Gear' },
                  ] as { id: VaultSubTab; label: string }[]
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setVaultSubTab(st.id);
                    }}
                    className={`min-h-[34px] rounded-full text-xs font-bold transition-colors ${
                      vaultSubTab === st.id
                        ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                        : 'text-[#0B234A]/75 dark:text-sky-200/80'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div key={vaultSubTab} className="animate-panel-in">
                {vaultSubTab === 'artifacts' && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {VAULT_ARTIFACTS.map((art) => {
                      const owned = Boolean(progression.ownedArtifacts?.[art.id]);
                      const equipped = progression.equippedArtifact === art.id;
                      const reqSpec = getLeagueSpec(art.requiredLeague);
                      const leagueMet = isLeagueAtLeast(progression.currentLeague, art.requiredLeague);
                      const canAfford = progression.crystals >= art.costCrystals;
                      return (
                        <div
                          key={art.id}
                          className={`ios-glass perf-card flex items-center justify-between gap-3 rounded-[24px] p-3.5 ${
                            !leagueMet && !owned ? 'opacity-80' : ''
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="ios-glass-tile flex h-14 w-14 shrink-0 items-center justify-center rounded-[18px]">
                              <VaultObjectArt artifactId={art.id} size="md" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate text-xs font-bold text-[#07142B] dark:text-white">
                                  {art.name}
                                </p>
                                <span className={`text-[10px] font-bold ${reqSpec.textClass}`}>
                                  {reqSpec.shortName}+
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] leading-snug text-[#0B234A]/78 dark:text-sky-200/80">
                                {art.description}
                              </p>
                            </div>
                          </div>

                          {owned ? (
                            <button
                              type="button"
                              onClick={() => {
                                haptics.tick();
                                onEquipVaultArtifact?.(equipped ? null : art.id);
                              }}
                              className={`min-h-[34px] shrink-0 rounded-full px-3 text-[11px] font-bold ${
                                equipped
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : 'ios-glass-control text-[#07142B] dark:text-white'
                              }`}
                            >
                              {equipped ? 'Equipped' : 'Equip'}
                            </button>
                          ) : !leagueMet ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-950/10 px-2.5 py-1.5 text-[10.5px] font-semibold text-[#0B234A]/75 dark:bg-white/10 dark:text-sky-200/75">
                              <Lock className="h-3 w-3" />
                              {reqSpec.shortName}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!canAfford}
                              onClick={() => {
                                haptics.success();
                                onBuyVaultArtifact?.(art.id);
                                pushToast(`Acquired & equipped ${art.name}!`);
                              }}
                              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full bg-blue-600 px-3 text-[11px] font-bold text-white shadow-sm disabled:opacity-45 dark:bg-blue-500"
                            >
                              <Gem className="h-3 w-3" />
                              <span>{art.costCrystals}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {vaultSubTab === 'rings' && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {RING_SKINS.filter((r) => r.id !== 'classic').map((ring) => {
                      const owned = Boolean(progression.ownedRingSkins?.[ring.id]);
                      const equipped = (studio?.ringSkin ?? 'classic') === ring.id;
                      const canAfford = progression.crystals >= ring.costCrystals;
                      return (
                        <div
                          key={ring.id}
                          className="ios-glass flex items-center justify-between gap-2.5 rounded-[22px] p-3.5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className="h-9 w-9 shrink-0 rounded-full border-2 border-white/70 shadow-sm"
                              style={{
                                background: `conic-gradient(${ring.stop1}, ${ring.stop2}, ${ring.stop3}, ${ring.stop1})`,
                              }}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-[#07142B] dark:text-white">
                                {ring.name}
                              </p>
                              <p className="truncate text-[10.5px] text-[#0B234A]/75 dark:text-sky-200/75">
                                {ring.description}
                              </p>
                            </div>
                          </div>
                          {owned ? (
                            <button
                              type="button"
                              onClick={() => {
                                haptics.tick();
                                onBuyRingSkin?.(equipped ? 'classic' : ring.id);
                              }}
                              className={`min-h-[32px] shrink-0 rounded-full px-3 text-[11px] font-bold ${
                                equipped
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : 'ios-glass-control text-[#07142B] dark:text-white'
                              }`}
                            >
                              {equipped ? 'Equipped' : 'Equip'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!canAfford}
                              onClick={() => {
                                haptics.success();
                                onBuyRingSkin?.(ring.id);
                                pushToast(`Equipped ${ring.name}!`);
                              }}
                              className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full bg-blue-600 px-3 text-[11px] font-bold text-white disabled:opacity-45 dark:bg-blue-500"
                            >
                              <Gem className="h-3 w-3" />
                              <span>{ring.costCrystals}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {vaultSubTab === 'frames' && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {CREST_FRAMES.filter((f) => f.id !== 'none').map((frame) => {
                      const owned = Boolean(progression.ownedCrestFrames?.[frame.id]);
                      const equipped = activeFrame === frame.id;
                      const reqSpec = getLeagueSpec(frame.requiredLeague);
                      const leagueMet = isLeagueAtLeast(progression.currentLeague, frame.requiredLeague);
                      const canAfford = progression.crystals >= frame.costCrystals;
                      return (
                        <div
                          key={frame.id}
                          className="ios-glass flex items-center justify-between gap-2.5 rounded-[22px] p-3.5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <LeagueCrest
                              league={progression.currentLeague}
                              frame={frame.id}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-xs font-bold text-[#07142B] dark:text-white">
                                  {frame.name}
                                </p>
                                <span className={`text-[10px] font-bold ${reqSpec.textClass}`}>
                                  {reqSpec.shortName}+
                                </span>
                              </div>
                              <p className="truncate text-[10.5px] text-[#0B234A]/75 dark:text-sky-200/75">
                                {frame.description}
                              </p>
                            </div>
                          </div>
                          {owned ? (
                            <button
                              type="button"
                              onClick={() => {
                                haptics.tick();
                                onBuyCrestFrame?.(equipped ? 'none' : frame.id);
                              }}
                              className={`min-h-[32px] shrink-0 rounded-full px-3 text-[11px] font-bold ${
                                equipped
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : 'ios-glass-control text-[#07142B] dark:text-white'
                              }`}
                            >
                              {equipped ? 'Equipped' : 'Equip'}
                            </button>
                          ) : !leagueMet ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-950/10 px-2.5 py-1 text-[10px] font-semibold text-[#0B234A]/75 dark:bg-white/10 dark:text-sky-200/75">
                              <Lock className="h-3 w-3" />
                              {reqSpec.shortName}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!canAfford}
                              onClick={() => {
                                haptics.success();
                                onBuyCrestFrame?.(frame.id);
                                pushToast(`Equipped ${frame.name}!`);
                              }}
                              className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full bg-blue-600 px-3 text-[11px] font-bold text-white disabled:opacity-45 dark:bg-blue-500"
                            >
                              <Gem className="h-3 w-3" />
                              <span>{frame.costCrystals}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {vaultSubTab === 'gear' && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {TACTICAL_GEAR.map((gear) => {
                      const isPardon = gear.id === 'pardon_scroll';
                      const charges = isPardon
                        ? progression.pardonScrollCharges ?? 0
                        : progression.hourglassCharges ?? 0;
                      const canAfford = progression.crystals >= gear.costCrystals;
                      const atMax = charges >= gear.maxCharges;
                      return (
                        <div key={gear.id} className="ios-glass rounded-[24px] p-4">
                          <div className="flex items-start gap-2.5">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-blue-500/15 text-blue-700 dark:text-cyan-300">
                              {isPardon ? (
                                <ScrollText className="h-5 w-5" />
                              ) : (
                                <Hourglass className="h-5 w-5" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#07142B] dark:text-white">
                                {gear.name}
                              </p>
                              <p className="text-[11px] font-semibold text-blue-700 dark:text-cyan-300">
                                {gear.tagline} · Stocked {charges}/{gear.maxCharges}
                              </p>
                              <p className="mt-1 text-xs leading-snug text-[#0B234A]/78 dark:text-sky-200/80">
                                {gear.description}
                              </p>
                            </div>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-blue-950/10 pt-2.5 dark:border-white/10">
                            <button
                              type="button"
                              disabled={atMax || !canAfford}
                              onClick={() => {
                                haptics.success();
                                onBuyTacticalGear?.(gear.id);
                                pushToast(`Stocked +1 ${gear.name}!`);
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-blue-600 px-3.5 text-xs font-bold text-white disabled:opacity-45 dark:bg-blue-500"
                            >
                              <Gem className="h-3.5 w-3.5" />
                              <span>{atMax ? 'Max Stock' : `Buy (${gear.costCrystals})`}</span>
                            </button>

                            {!isPardon && charges > 0 && onUseScholarHourglass && (
                              <button
                                type="button"
                                onClick={() => {
                                  haptics.success();
                                  onUseScholarHourglass();
                                  pushToast('Scholar Hourglass Activated: +25 XP & 90m 2× Rush!');
                                }}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-sm"
                              >
                                <Zap className="h-3.5 w-3.5" />
                                <span>Ignite Now</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Activity Log & Historical Sync Slide-Up Sheet */}
      <CrystalSheet
        open={logSheetOpen}
        onClose={() => setLogSheetOpen(false)}
        zIndexClass="z-[76]"
        maxWidthClass="max-w-lg"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-blue-700 dark:text-cyan-300">
              XP Audit &amp; History
            </p>
            <h2 className="text-lg font-semibold text-[#07142B] dark:text-white">
              Activity Log &amp; Sync
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            {onRecalculateHistoryXp && (
              <button
                type="button"
                onClick={() => {
                  haptics.success();
                  const res = onRecalculateHistoryXp();
                  pushToast(
                    `Synced ${res.totalXp} XP (${res.league.shortName} · ${res.totalCrystals} Crystals) from history!`,
                  );
                }}
                className="ios-glass-control tactile-press inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-xs font-bold text-blue-700 dark:text-cyan-300"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Sync History</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setLogSheetOpen(false)}
              aria-label="Close Activity Log"
              className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full text-[#07142B] dark:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="ios-glass-control mt-3.5 grid grid-cols-4 gap-1 rounded-full p-1">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'gain', label: 'Gains' },
              { id: 'penalty', label: 'Penalties' },
              { id: 'other', label: 'Bounty/Shop' },
            ] as { id: LogFilter; label: string }[]
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                haptics.tick();
                setLogFilter(f.id);
              }}
              className={`tactile-press min-h-[32px] rounded-full px-2 text-[11px] font-bold transition-colors ${
                logFilter === f.id
                  ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                  : 'text-[#0B234A]/75 dark:text-sky-200/75'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="mt-3 max-h-[55vh] overflow-y-auto overscroll-contain">
          {filteredHistory.length === 0 ? (
            <div className="ios-glass-control rounded-[24px] px-5 py-8 text-center text-xs text-[#0B234A]/72 dark:text-sky-200/75">
              No XP entries in this filter yet.
            </div>
          ) : (
            <div className="ios-glass-control divide-y divide-blue-950/8 rounded-[24px] p-1.5 dark:divide-white/8">
              {filteredHistory.map((item) => (
                <div
                  key={item.id}
                  className="perf-card flex items-center justify-between gap-3 px-3 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {item.deltaXp < 0 ? (
                      <TrendingDown className="h-4 w-4 shrink-0 text-rose-500" />
                    ) : (
                      <TrendingUp className="h-4 w-4 shrink-0 text-emerald-500" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#07142B] dark:text-white">
                        {item.label}
                      </p>
                      <p className="text-[10px] text-[#0B234A]/60 dark:text-sky-200/65">
                        {formatHistoryTime(item.timestampMs)}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`tabular-nums inline-flex shrink-0 items-center gap-1 font-bold ${
                      item.deltaXp < 0
                        ? 'text-rose-600 dark:text-rose-300'
                        : 'text-emerald-600 dark:text-emerald-300'
                    }`}
                  >
                    <span>{item.deltaXp >= 0 ? `+${item.deltaXp}` : item.deltaXp} XP</span>
                    {item.deltaCrystals !== 0 && (
                      <span className="inline-flex items-center gap-0.5">
                        <span>· {item.deltaCrystals > 0 ? `+${item.deltaCrystals}` : item.deltaCrystals}</span>
                        <CrystalGemIcon className="h-3 w-3 shrink-0" />
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </CrystalSheet>
    </div>,
    document.body,
  );
});
