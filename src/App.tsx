import { ArrowLeft, Bell, Check, Sparkles, TrendingDown, TrendingUp, Undo2, X } from 'lucide-react';
import {
  Component,
  ErrorInfo,
  ReactNode,
  TouchEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { AppearanceSheet } from './components/AppearanceSheet';
import { AriaAssistantSheet } from './components/AriaAssistantSheet';
import { AutoPlanDaySheet } from './components/AutoPlanDaySheet';
import { BottomNav } from './components/BottomNav';
import { BounceBackSheet } from './components/BounceBackSheet';
import { BreakTimerOverlay } from './components/BreakTimerOverlay';
import { ClassesSectionPanel } from './components/ClassesSectionPanel';
import { CountdownView } from './components/CountdownView';
import { CutSessionSheet } from './components/CutSessionSheet';
import { DayView } from './components/DayView';
import { CrystalSheet, useBodyScrollLock } from './components/FluidControls';
import { FocusRushSheet } from './components/FocusRushSheet';
import { GoalsOverlay } from './components/GoalsOverlay';
import { LeagueCrest } from './components/LeagueCrest';
import { LiveFocusSessionModal } from './components/LiveFocusSessionModal';
import { MissedView } from './components/MissedView';
import { PapersView } from './components/PapersView';
import { PermissionsSheet } from './components/PermissionsSheet';
import { PlannerView } from './components/PlannerView';
import { RecordsLeaderboardOverlay } from './components/RecordsLeaderboardOverlay';
import { ReviseLoopSheet } from './components/ReviseLoopSheet';
import { SlotCheckInModal } from './components/SlotCheckInModal';
import { SmartSlotPickerSheet } from './components/SmartSlotPickerSheet';
import { TimetableView } from './components/TimetableView';
import type { BounceBackApplyPayload } from './components/BounceBackSheet';
import type { PendingCheckInItem } from './components/SlotCheckInModal';
import type { SmartSlotPickerPayload } from './components/SmartSlotPickerSheet';
import { TimeExclusionPicker } from './components/TimeExclusionPicker';
import { TopBar } from './components/TopBar';
import { WealthCentreOverlay } from './components/WealthCentre/WealthCentreOverlay';
import { WeeklyFocusSuggestSheet } from './components/WeeklyFocusSuggestSheet';
import { DEALERSHIP_VEHICLES } from './data/dealershipCatalog';
import { LUXURY_MARKETPLACE_ITEMS } from './data/luxuryCatalog';
import {
  buildCleanDefaultClassSlots,
  findSyllabusUnit,
  isSchoolSlot,
  SUBJECT_META,
} from './data/previewData';
import { useScheduleEngine } from './hooks/useScheduleEngine';
import {
  fetchNativePermissions,
  fetchNativeVaultSnapshot,
  syncNativeBlockerAndAlarms,
  syncNativeVaultSnapshot,
} from './native/thisWeekBridge';
import {
  AbilityId,
  AppearanceStudioConfig,
  CrestFrameId,
  CurrencyDisplayMode,
  DayCompletionLog,
  DayOfWeek,
  ExchangeRateState,
  FridayAnchor,
  FridayWeekMode,
  FridayWeekOverrides,
  KavindiProfileState,
  LuxuryMarketplaceItem,
  ManagedClassEntry,
  MissedLessonItem,
  NativePermissionStatus,
  PaperEntry,
  ProgressionState,
  ProgressLogEntry,
  RevisionStage,
  RingSkinId,
  SeriesTemplate,
  SlotCheckInEntry,
  SlotSuggestion,
  StudyChecklistItem,
  StudyGoal,
  StudyTask,
  SubjectId,
  TabId,
  TimeExclusionWindow,
  TimetableSlot,
  UndoEntry,
  VaultArtifactId,
  VehicleCatalogItem,
  WealthSectionId,
  WealthState,
} from './types';
import { AriaAction, AriaAppSnapshot } from './utils/ariaAssistantEngine';
import { AutoPlanDraftBlock } from './utils/autoPlanDay';
import {
  collectChecklistLeafStates,
  toggleParentChecklistItem,
  toggleSubtaskItem,
} from './utils/checklistUtils';
import {
  addDaysISO,
  diffDaysISO,
  formatShortDateISO,
  getCurrentWeekDays,
  getDayOfWeek,
  getMondayISOForDate,
  getTodayISO,
  getWeekDaysForOffset,
  parseISODateLocal,
} from './utils/dateUtils';
import {
  evaluateStudyGoals,
  loadStudyGoals,
  saveStudyGoals,
  summarizeGoals,
} from './utils/goalsEngine';
import { haptics } from './utils/haptics';
import { installGlobalWaterRipples } from './utils/liquidMotion';
import {
  applyProgressDelta,
  AURORA_THEMES,
  computeMissedItemReward,
  computePaperLogReward,
  computePaperReviewReward,
  computeSlotPenalty,
  computeSlotReward,
  computeTaskReward,
  CREST_FRAMES,
  CRYSTAL_VALUES,
  crystalsFromXp,
  createDefaultProgressionState,
  DEFAULT_STUDIO_CONFIG,
  getLeagueSpec,
  isAbilityActive,
  isFocusRushActive,
  processZenithWeeklyReset,
  RecalculationSummary,
  recalculateProgressionFromHistory,
  resolveEffectiveStudio,
  RING_SKINS,
  TACTICAL_GEAR,
  VAULT_ARTIFACTS,
  XP_RULES_VERSION,
  XP_VALUES,
} from './utils/progressionEngine';
import {
  getActiveSlotsForExactDate,
  getActiveSlotsForSchedule,
  getActiveSlotsForWeek,
  isSlotActiveOnDate,
  minutesToHHMM,
  resolveClassCycleStartISO,
  resolveFridayModeForWeek,
  SuggestedWeeklyTaskPlan,
  suggestRecallCadence,
  suggestSlotsForTask,
} from './utils/schedulerEngine';
import { buildCutSessionPlan, CutSessionPayload } from './utils/sessionCutUtils';
import { evaluateSeriesMomentum, isSessionDoneForSeries } from './utils/seriesAnalytics';
import { createUndoEntry, popUndoEntry, pushUndoEntry } from './utils/undoStore';
import {
  applyVaultBundle,
  CANONICAL_FRIDAY_ANCHOR,
  exportVaultJson,
  hasAnySavedLocalData,
  loadCalmBackdrop,
  loadDailyLogs,
  loadFridayAnchor,
  loadFridayOverrides,
  loadGlassTransparency,
  loadKavindiProfile,
  loadManagedClasses,
  loadManualLockUntil,
  loadMissedLessons,
  loadPapers,
  loadProgressionState,
  loadSavedTutors,
  loadSeriesTemplates,
  loadSlots,
  loadStudioConfig,
  loadTasks,
  loadThemeDark,
  loadUnitCoveredMap,
  loadVaultFromIndexedDB,
  loadWealthState,
  parseVaultBundle,
  parseVaultBundleWithReport,
  saveCalmBackdrop,
  saveDailyLogs,
  saveFridayAnchor,
  saveFridayOverrides,
  saveGlassTransparency,
  saveKavindiProfile,
  saveManagedClasses,
  saveManualLockUntil,
  saveMissedLessons,
  savePapers,
  saveProgressionState,
  saveSavedTutors,
  saveSeriesTemplates,
  saveSlots,
  saveStudioConfig,
  saveTasks,
  saveThemeDark,
  saveUnitCoveredMap,
  saveVaultToIndexedDB,
  saveWealthState,
  ThisWeekBackupBundle,
} from './utils/storage';
import {
  fetchLatestUsdLkrRate,
  formatCurrency,
  formatUsdCompact,
  formatUsdFull,
  loadCachedExchangeRate,
  setGlobalCurrencyConfig,
} from './utils/exchangeRate';
import {
  ACADEMIC_PAYOUTS_USD,
  applyKavindiPayrollTransaction,
  applyScheduledAssetValuations,
  computeMissedSlotFineUsd,
  computeNetWorthUsd,
  computeSlotCashPreview,
  createDefaultKavindiProfileState,
  createInitialWealthState,
  evaluateCareerAndPayroll,
  evaluateWealthAchievements,
  getCosmeticPriceUsd,
  getWealthTierById,
  getWealthTierForNetWorth,
  migrateProgressionToWealth,
  purchaseLuxuryAsset,
  purchaseVehicleAsset,
  recordWealthEvent,
  reverseWealthSource,
  sellOwnedAsset,
  WEALTH_ABILITY_COSTS_USD,
  WEALTH_ABILITY_LABELS,
  WEALTH_GEAR_COSTS_USD,
} from './utils/wealthEngine';
import {
  allocateSlotChronologicalMinutes,
  formatDuration,
  formatTime12h,
  getDurationMinutes,
  getEffectiveDurationMinutes,
  getSlotMidnightSplitMinutes,
  toExtendedEndMinutes,
  toMinutes,
} from './utils/timeUtils';
import {
  computeDailyGrindDuel,
  computeDatePureMinutes,
  computeWeeklyGrindDuel,
  evaluateDailyStudyGrade,
  evaluateWeeklyStudyGrade,
  GRIND_REWARDS,
} from './utils/studyGrades';
import {
  applyA07PerfClass,
  applyGlassTransparencyVars,
  applyStudioAppearanceVars,
} from './utils/transparency';

const TAB_ORDER: TabId[] = ['day', 'timetable', 'planner', 'classes', 'missed', 'papers'];

const PARTICLE_SEEDS = [
  { left: '6%', top: '76%', delay: '0s', dur: '9.5s', size: 7 },
  { left: '15%', top: '84%', delay: '1.4s', dur: '11s', size: 6 },
  { left: '24%', top: '68%', delay: '2.6s', dur: '8.5s', size: 8 },
  { left: '34%', top: '88%', delay: '0.7s', dur: '12s', size: 5 },
  { left: '43%', top: '72%', delay: '2.1s', dur: '10s', size: 7 },
  { left: '52%', top: '82%', delay: '3.6s', dur: '9s', size: 6 },
  { left: '61%', top: '65%', delay: '1.1s', dur: '11.5s', size: 8 },
  { left: '70%', top: '79%', delay: '3.0s', dur: '9.5s', size: 6 },
  { left: '79%', top: '87%', delay: '0.5s', dur: '10.5s', size: 7 },
  { left: '88%', top: '71%', delay: '2.4s', dur: '9s', size: 6 },
  { left: '12%', top: '48%', delay: '1.9s', dur: '11s', size: 5 },
  { left: '39%', top: '52%', delay: '0.4s', dur: '10s', size: 6 },
  { left: '67%', top: '46%', delay: '3.3s', dur: '11.5s', size: 7 },
  { left: '91%', top: '56%', delay: '1.5s', dur: '10.5s', size: 5 },
  { left: '27%', top: '34%', delay: '2.8s', dur: '12s', size: 6 },
];

class ViewErrorBoundary extends Component<
  {
    children: ReactNode;
    resetKey?: string;
    silentFallback?: boolean;
    modalMode?: boolean;
    onRecover?: () => void;
  },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('View boundary caught error:', error, info);
  }

  componentDidUpdate(prevProps: { resetKey?: string }): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    if (this.props.silentFallback) return null;
    if (this.props.modalMode) {
      const handleCloseRecovered = () => {
        this.setState({ hasError: false });
        this.props.onRecover?.();
      };
      return (
        <CrystalSheet open onClose={handleCloseRecovered} zIndexClass="z-[85]" maxWidthClass="max-w-sm">
          <div className="py-2 text-center">
            <p className="text-sm font-bold text-[#07142B] dark:text-white">
              Could not display this panel
            </p>
            <p className="mt-1 text-xs text-[#0B234A]/70 dark:text-sky-200/75">
              Tap retry to reload safely or close to return.
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleCloseRecovered}
                className="ios-glass-control min-h-[38px] rounded-full px-4 text-xs font-semibold text-[#07142B] dark:text-white"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false })}
                className="min-h-[38px] rounded-full bg-blue-600 px-4 text-xs font-semibold text-white"
              >
                Retry Panel
              </button>
            </div>
          </div>
        </CrystalSheet>
      );
    }
    return (
      <div className="mx-auto my-8 max-w-md px-4">
        <div className="ios-glass rounded-[28px] p-5 text-center">
          <p className="text-sm font-bold text-[#07142B] dark:text-white">
            Could not display this view
          </p>
          <p className="mt-1 text-xs text-[#0B234A]/70 dark:text-sky-200/75">
            Tap retry to reload this panel without losing your data.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="mt-3 inline-flex min-h-[38px] items-center justify-center rounded-full bg-blue-600 px-4 text-xs font-semibold text-white"
          >
            Retry View
          </button>
        </div>
      </div>
    );
  }
}

export default function App() {
  const hadLocalDataAtBootRef = useRef<boolean | null>(null);
  if (hadLocalDataAtBootRef.current === null) {
    hadLocalDataAtBootRef.current = hasAnySavedLocalData();
  }
  const [vaultBootReady, setVaultBootReady] = useState<boolean>(() =>
    Boolean(hadLocalDataAtBootRef.current),
  );
  const [recurrenceTrigger, setRecurrenceTrigger] = useState<number>(0);

  const [activeTab, setActiveTab] = useState<TabId>('day');
  const [tabDirection, setTabDirection] = useState<'right' | 'left' | 'none'>('none');
  const [isDark, setIsDark] = useState<boolean>(() => loadThemeDark());
  const [glassTransparency, setGlassTransparency] = useState<number>(() =>
    loadGlassTransparency(),
  );
  const [calmBackdrop, setCalmBackdrop] = useState<boolean>(() => loadCalmBackdrop());
  const [blockerModalOpen, setBlockerModalOpen] = useState<boolean>(false);
  const [appearanceOpen, setAppearanceOpen] = useState<boolean>(false);
  const [abilitiesOpen, setAbilitiesOpen] = useState<boolean>(false);
  const [wealthInitialSection, setWealthInitialSection] = useState<WealthSectionId>('overview');
  const [examCountdownOpen, setExamCountdownOpen] = useState<boolean>(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState<boolean>(false);
  const [goalsOpen, setGoalsOpen] = useState<boolean>(false);
  const [goals, setGoals] = useState<StudyGoal[]>(() => loadStudyGoals());
  const [inspectDayRequest, setInspectDayRequest] = useState<{
    dateISO: string;
    nonce: number;
  } | null>(null);
  const [weeklyFocusSuggestOpen, setWeeklyFocusSuggestOpen] = useState<boolean>(false);
  const [autoPlanOpen, setAutoPlanOpen] = useState<boolean>(false);
  const [bounceBackOpen, setBounceBackOpen] = useState<boolean>(false);
  const [permissionsOpen, setPermissionsOpen] = useState<boolean>(false);
  const [nativePerms, setNativePerms] = useState<NativePermissionStatus | null>(null);
  const [isTimetableDragging, setIsTimetableDragging] = useState<boolean>(false);

  const [slots, setSlots] = useState<TimetableSlot[]>(() => loadSlots());
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [fridayAnchor, setFridayAnchor] = useState<FridayAnchor>(() => loadFridayAnchor());
  const [fridayOverrides, setFridayOverrides] = useState<FridayWeekOverrides>(() =>
    loadFridayOverrides(),
  );
  const [papers, setPapers] = useState<PaperEntry[]>(() => loadPapers());
  const [tasks, setTasks] = useState<StudyTask[]>(() => loadTasks());
  const [missedItems, setMissedItems] = useState<MissedLessonItem[]>(() =>
    loadMissedLessons(),
  );
  const [unitCoveredMap, setUnitCoveredMap] = useState<Record<string, boolean>>(() =>
    loadUnitCoveredMap(),
  );
  const [dailyLogs, setDailyLogs] = useState<Record<string, DayCompletionLog>>(() =>
    loadDailyLogs(),
  );
  const [manualLockUntil, setManualLockUntil] = useState<number>(() =>
    loadManualLockUntil(),
  );
  const [progression, setProgression] = useState<ProgressionState>(() =>
    loadProgressionState(),
  );
  const [wealth, setWealth] = useState<WealthState>(
    () => loadWealthState() ?? createInitialWealthState(),
  );
  const [kavindiProfile, setKavindiProfile] = useState<KavindiProfileState>(
    () => loadKavindiProfile(),
  );
  const [fxRate, setFxRate] = useState<ExchangeRateState>(() => loadCachedExchangeRate());
  const [fxRefreshing, setFxRefreshing] = useState<boolean>(false);
  const [studio, setStudio] = useState<AppearanceStudioConfig>(() => loadStudioConfig());

  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);
  const [reviseLoopClassSlot, setReviseLoopClassSlot] = useState<TimetableSlot | null>(null);
  const [dismissedCheckInKeys, setDismissedCheckInKeys] = useState<Set<string>>(() => new Set());
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [undoToastLabel, setUndoToastLabel] = useState<string | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [userTemplates, setUserTemplates] = useState<SeriesTemplate[]>(() => loadSeriesTemplates());
  const [managedClasses, setManagedClasses] = useState<ManagedClassEntry[]>(() =>
    loadManagedClasses(),
  );
  const [savedTutors, setSavedTutors] = useState<string[]>(() => loadSavedTutors());
  const [ariaOpen, setAriaOpen] = useState<boolean>(false);
  const [liveFocusSlotId, setLiveFocusSlotId] = useState<string | null>(null);
  const [slotPickerState, setSlotPickerState] = useState<{
    payload: SmartSlotPickerPayload;
    onConfirm: (sug: SlotSuggestion) => void;
    onConfirmBatch?: (sugs: SlotSuggestion[]) => void;
  } | null>(null);
  const [cutSessionState, setCutSessionState] = useState<{
    slot: TimetableSlot;
    originDateISO: string;
    initialCutTimeHHMM?: string;
  } | null>(null);
  const [leagueBanner, setLeagueBanner] = useState<{
    text: string;
    subtext?: string;
    tone: 'win' | 'loss' | 'promo';
  } | null>(null);

  setGlobalCurrencyConfig(wealth.currencyMode, fxRate.usdToLkr, false);

  useEffect(() => {
    setGlobalCurrencyConfig(wealth.currencyMode, fxRate.usdToLkr, true);
  }, [wealth.currencyMode, fxRate.usdToLkr]);

  useEffect(() => {
    return installGlobalWaterRipples();
  }, []);

  const leagueBannerTimerRef = useRef<number | null>(null);
  const pendingBannerRef = useRef<{
    text: string;
    tone: 'win' | 'loss' | 'promo';
    subtext?: string;
    haptic?: 'success' | 'tap';
  } | null>(null);

  const showLeagueBanner = useCallback(
    (text: string, tone: 'win' | 'loss' | 'promo', subtext?: string) => {
      setLeagueBanner({ text, tone, subtext });
      if (leagueBannerTimerRef.current) {
        window.clearTimeout(leagueBannerTimerRef.current);
      }
      leagueBannerTimerRef.current = window.setTimeout(() => {
        setLeagueBanner(null);
      }, 4200);
    },
    [],
  );

  useEffect(() => {
    const pending = pendingBannerRef.current;
    if (!pending) return;
    pendingBannerRef.current = null;
    if (pending.haptic === 'success') haptics.success();
    else if (pending.haptic === 'tap') haptics.tap();
    showLeagueBanner(pending.text, pending.tone, pending.subtext);
  }, [progression, showLeagueBanner]);

  const awardProgress = useCallback(
    (
      deltaXp: number,
      deltaCrystals: number,
      label: string,
      tone: ProgressLogEntry['tone'],
      silentToast = false,
      cashOverrideUsd?: number,
    ) => {
      setProgression((prev) => {
        const res = applyProgressDelta(prev, deltaXp, deltaCrystals, label, tone);
        return res.next;
      });
      const usdAmount =
        typeof cashOverrideUsd === 'number'
          ? cashOverrideUsd
          : Math.round(deltaXp * 120 + deltaCrystals * 400);
      if (usdAmount !== 0) {
        setWealth((prev) => {
          const res = recordWealthEvent(prev, {
            category: usdAmount >= 0 ? 'study_earning' : 'fine_penalty',
            title: label,
            amountUsd: usdAmount,
            exchangeRateSnapshot: fxRateRef.current.usdToLkr,
            eligibleForStreakMultiplier: usdAmount > 0 && tone === 'gain',
            streakDays: progressionRef.current.streakDays,
            overtime2x: usdAmount > 0 && isFocusRushActive(progressionRef.current),
          });
          if (!silentToast && res.appliedAmountUsd !== 0) {
            const formatted = formatUsdFull(Math.abs(res.appliedAmountUsd));
            pendingBannerRef.current = {
              text: `${label} (${res.appliedAmountUsd >= 0 ? `+${formatted}` : `-${formatted}`})`,
              tone: res.appliedAmountUsd >= 0 ? 'win' : 'loss',
            };
          }
          return res.nextState;
        });
      }
    },
    [],
  );

  const syncEntityReward = useCallback(
    (
      entityKey: string,
      shouldAward: boolean,
      baseXp: number,
      baseCry: number,
      label: string,
      tone: ProgressLogEntry['tone'] = 'gain',
      silentToast = false,
      cashOverrideUsd?: number,
    ) => {
      setProgression((prev) => {
        const entities = prev.rewardedEntities ?? {};
        const already = entities[entityKey];

        if (shouldAward) {
          if (already) return prev;
          const res = applyProgressDelta(prev, baseXp, baseCry, label, tone);
          const actualXp = res.next.xp - prev.xp;
          const actualCry = res.next.crystals - prev.crystals;
          const storedXp = actualXp > 0 ? actualXp : baseXp;
          const storedCry = actualCry > 0 ? actualCry : baseCry;

          return {
            ...res.next,
            rewardedEntities: {
              ...(res.next.rewardedEntities ?? entities),
              [entityKey]: { xp: storedXp, cry: storedCry },
            },
          };
        }

        if (!already) return prev;
        const res = applyProgressDelta(
          prev,
          -already.xp,
          -already.cry,
          `Undid: ${label}`,
          'reversal',
        );
        const nextEntities = { ...(res.next.rewardedEntities ?? entities) };
        delete nextEntities[entityKey];

        return {
          ...res.next,
          rewardedEntities: nextEntities,
        };
      });

      const baseUsd =
        typeof cashOverrideUsd === 'number'
          ? cashOverrideUsd
          : Math.max(ACADEMIC_PAYOUTS_USD.subtaskItem, Math.round(baseXp * 120 + baseCry * 400));

      setWealth((prev) => {
        if (shouldAward) {
          if (prev.rewardedSources[entityKey]) return prev;
          const res = recordWealthEvent(prev, {
            sourceKey: entityKey,
            category: 'study_earning',
            title: label,
            amountUsd: baseUsd,
            exchangeRateSnapshot: fxRateRef.current.usdToLkr,
            eligibleForStreakMultiplier: true,
            streakDays: progressionRef.current.streakDays,
            overtime2x: isFocusRushActive(progressionRef.current),
          });
          if (!silentToast && res.appliedAmountUsd > 0) {
            pendingBannerRef.current = {
              text: `${label} (+${formatUsdFull(res.appliedAmountUsd)})`,
              tone: 'win',
            };
          }
          return res.nextState;
        }

        const existing = prev.rewardedSources[entityKey];
        if (!existing) return prev;
        const next = reverseWealthSource(
          prev,
          entityKey,
          label,
          fxRateRef.current.usdToLkr,
        );
        if (!silentToast) {
          pendingBannerRef.current = {
            text: `Reversed: ${label} (-${formatUsdFull(existing.amountUsd)})`,
            tone: 'loss',
          };
        }
        return next;
      });
    },
    [],
  );

  const effStudio = useMemo(
    () => resolveEffectiveStudio(studio, progression.currentLeague, progression),
    [studio, progression],
  );

  const todayISO = getTodayISO();
  const fridayWeekMode = useMemo(
    () =>
      resolveFridayModeForWeek(
        getMondayISOForDate(todayISO),
        fridayAnchor,
        fridayOverrides,
      ),
    [todayISO, fridayAnchor, fridayOverrides],
  );

  const activeSlots = useMemo(
    () =>
      getActiveSlotsForSchedule(
        slots,
        { anchor: fridayAnchor, overrides: fridayOverrides },
        todayISO,
      ),
    [slots, fridayAnchor, fridayOverrides, todayISO],
  );

  const nativeWeekSlots = useMemo(
    () =>
      getActiveSlotsForWeek(
        slots,
        getWeekDaysForOffset(0, new Date()),
        { anchor: fridayAnchor, overrides: fridayOverrides },
      ).allWeekSlots.map((s) => (isSchoolSlot(s) ? { ...s, autoBlock: false } : s)),
    [slots, fridayAnchor, fridayOverrides],
  );

  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  const fridayAnchorRef = useRef(fridayAnchor);
  fridayAnchorRef.current = fridayAnchor;
  const fridayOverridesRef = useRef(fridayOverrides);
  fridayOverridesRef.current = fridayOverrides;
  const nativeWeekSlotsRef = useRef(nativeWeekSlots);
  nativeWeekSlotsRef.current = nativeWeekSlots;
  const progressionRef = useRef(progression);
  progressionRef.current = progression;
  const wealthRef = useRef(wealth);
  wealthRef.current = wealth;
  const kavindiProfileRef = useRef(kavindiProfile);
  kavindiProfileRef.current = kavindiProfile;
  const kavindiAutoPaidDateRef = useRef<string | null>(null);
  const fxRateRef = useRef(fxRate);
  fxRateRef.current = fxRate;
  const dailyLogsRef = useRef(dailyLogs);
  dailyLogsRef.current = dailyLogs;
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const missedItemsRef = useRef(missedItems);
  missedItemsRef.current = missedItems;
  const papersRef = useRef(papers);
  papersRef.current = papers;
  const unitCoveredMapRef = useRef(unitCoveredMap);
  unitCoveredMapRef.current = unitCoveredMap;

  const hasCompletedSlotForTask = useCallback((taskId: string) => {
    const linkedIds = new Set(
      slotsRef.current.filter((s) => s.linkedTaskId === taskId).map((s) => s.id),
    );
    if (linkedIds.size === 0) return false;
    return Object.values(dailyLogsRef.current).some((log) =>
      (log?.completedSlotIds ?? []).some((sid) => linkedIds.has(sid)),
    );
  }, []);

  const hasCompletedSlotForMissed = useCallback((missedId: string) => {
    const linkedIds = new Set(
      slotsRef.current.filter((s) => s.linkedMissedId === missedId).map((s) => s.id),
    );
    if (linkedIds.size === 0) return false;
    return Object.values(dailyLogsRef.current).some((log) =>
      (log?.completedSlotIds ?? []).some((sid) => linkedIds.has(sid)),
    );
  }, []);

  const handleSelectTab = useCallback((nextTab: TabId) => {
    if (nextTab === 'countdown') {
      setExamCountdownOpen(true);
      return;
    }
    const normalized: TabId = TAB_ORDER.includes(nextTab) ? nextTab : 'day';
    setActiveTab((prev) => {
      if (prev === normalized) return prev;
      const prevIdx = TAB_ORDER.indexOf(prev);
      const nextIdx = TAB_ORDER.indexOf(normalized);
      setTabDirection(nextIdx > prevIdx ? 'right' : 'left');
      return normalized;
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  // Direct-DOM Finger-Tracking Swipe (supports upper area & grid boundary swipes on Timetable)
  const mainRef = useRef<HTMLElement>(null);
  const swipeStartRef = useRef<{
    x: number;
    y: number;
    lockedAxis: 'x' | 'y' | null;
    gridEl: HTMLElement | null;
    gridStartLeft: number;
    canSwipeRightFromEdge: boolean;
    canSwipeLeftFromEdge: boolean;
  } | null>(null);
  const swipeCleanupTimerRef = useRef<number | null>(null);

  useEffect(() => {
    swipeStartRef.current = null;
    if (mainRef.current) {
      mainRef.current.style.transition = '';
      mainRef.current.style.transform = '';
    }
  }, [activeTab]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      if (leagueBannerTimerRef.current) window.clearTimeout(leagueBannerTimerRef.current);
      if (swipeCleanupTimerRef.current) window.clearTimeout(swipeCleanupTimerRef.current);
    };
  }, []);

  const resetMainTransform = () => {
    const el = mainRef.current;
    if (!el || !el.style.transform) return;
    if (swipeCleanupTimerRef.current) {
      window.clearTimeout(swipeCleanupTimerRef.current);
    }
    el.style.transition = 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)';
    el.style.transform = '';
    swipeCleanupTimerRef.current = window.setTimeout(() => {
      if (mainRef.current) mainRef.current.style.transition = '';
    }, 270);
  };

  const handleTouchStart = (e: TouchEvent<HTMLElement>) => {
    if (isTimetableDragging || e.touches.length !== 1) return;
    if (typeof document !== 'undefined' && document.querySelector('[data-horizontal-timetable]')) {
      swipeStartRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'input[type="range"], [data-no-tab-swipe], [data-horizontal-timetable], [role="dialog"]',
      )
    ) {
      swipeStartRef.current = null;
      return;
    }
    const gridEl = target?.closest('[data-grid-swipe-area]') as HTMLElement | null;
    let gridStartLeft = 0;
    let canSwipeRightFromEdge = true;
    let canSwipeLeftFromEdge = true;
    if (gridEl) {
      const maxScroll = Math.max(0, gridEl.scrollWidth - gridEl.clientWidth);
      gridStartLeft = gridEl.scrollLeft;
      if (maxScroll > 6) {
        canSwipeRightFromEdge = gridStartLeft <= 28;
        canSwipeLeftFromEdge = gridStartLeft >= maxScroll - 28;
      }
    }
    swipeStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      lockedAxis: null,
      gridEl,
      gridStartLeft,
      canSwipeRightFromEdge,
      canSwipeLeftFromEdge,
    };
  };

  const handleTouchMove = (e: TouchEvent<HTMLElement>) => {
    if (isTimetableDragging || !swipeStartRef.current || e.touches.length !== 1) {
      return;
    }
    if (typeof document !== 'undefined' && document.querySelector('[data-horizontal-timetable]')) {
      swipeStartRef.current = null;
      resetMainTransform();
      return;
    }
    const st = swipeStartRef.current;
    if (st.lockedAxis === 'y') return;

    const dx = e.touches[0].clientX - st.x;
    const dy = e.touches[0].clientY - st.y;

    if (!st.lockedAxis) {
      if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        if (st.gridEl) {
          const gridScrolled = Math.abs(st.gridEl.scrollLeft - st.gridStartLeft) > 10;
          const allowedBoundary =
            (dx > 0 && st.canSwipeRightFromEdge) ||
            (dx < 0 && st.canSwipeLeftFromEdge);
          if (gridScrolled || !allowedBoundary) {
            swipeStartRef.current = null;
            return;
          }
        }
        st.lockedAxis = 'x';
        if (mainRef.current) {
          if (swipeCleanupTimerRef.current) {
            window.clearTimeout(swipeCleanupTimerRef.current);
            swipeCleanupTimerRef.current = null;
          }
          mainRef.current.style.transition = 'none';
        }
      } else if (Math.abs(dy) > 14) {
        st.lockedAxis = 'y';
        return;
      } else {
        return;
      }
    }

    if (st.lockedAxis === 'x' && mainRef.current) {
      if (st.gridEl && Math.abs(st.gridEl.scrollLeft - st.gridStartLeft) > 12) {
        swipeStartRef.current = null;
        resetMainTransform();
        return;
      }
      const currIdx = TAB_ORDER.indexOf(activeTab);
      const atLeftEdge = currIdx === 0 && dx > 0;
      const atRightEdge = currIdx === TAB_ORDER.length - 1 && dx < 0;
      const damped = atLeftEdge || atRightEdge ? dx * 0.22 : dx * 0.55;
      const clamped = Math.max(-110, Math.min(110, damped));
      mainRef.current.style.transform = `translate3d(${clamped}px, 0, 0)`;
    }
  };

  const handleTouchEnd = (e: TouchEvent<HTMLElement>) => {
    if (isTimetableDragging || !swipeStartRef.current || e.changedTouches.length !== 1) {
      swipeStartRef.current = null;
      resetMainTransform();
      return;
    }

    const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
    const wasHorizontal = swipeStartRef.current.lockedAxis === 'x';
    swipeStartRef.current = null;
    if (wasHorizontal) {
      resetMainTransform();
    }

    if (wasHorizontal && Math.abs(dx) > 52) {
      const currIdx = TAB_ORDER.indexOf(activeTab);
      if (dx < 0 && currIdx < TAB_ORDER.length - 1) {
        haptics.tick();
        handleSelectTab(TAB_ORDER[currIdx + 1]);
      } else if (dx > 0 && currIdx > 0) {
        haptics.tick();
        handleSelectTab(TAB_ORDER[currIdx - 1]);
      }
    }
  };

  const clearExpiredManualLock = useCallback(() => {
    setManualLockUntil(0);
    saveManualLockUntil(0);
  }, []);

  const engineSlots = useMemo(() => {
    const yesterdayISO = addDaysISO(todayISO, -1);
    const yesterdayDow = getDayOfWeek(parseISODateLocal(yesterdayISO));
    const resolver = { anchor: fridayAnchor, overrides: fridayOverrides };
    const existingIds = new Set(activeSlots.map((s) => s.id));
    const carryover = slots.filter((s) => {
      if (s.isUnscheduled || existingIds.has(s.id)) return false;
      if (toExtendedEndMinutes(s.startTime, s.endTime) <= 1440) return false;
      if (s.specificDateISO) return s.specificDateISO === yesterdayISO;
      return s.day === yesterdayDow && isSlotActiveOnDate(s, resolver, yesterdayISO);
    });
    return carryover.length > 0 ? [...activeSlots, ...carryover] : activeSlots;
  }, [activeSlots, slots, todayISO, fridayAnchor, fridayOverrides]);

  const { now, activeLock, reminderToast, dismissReminderToast } = useScheduleEngine(
    engineSlots,
    manualLockUntil,
    clearExpiredManualLock,
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    document.body?.classList.toggle('dark', isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';
    saveThemeDark(isDark);
  }, [isDark]);

  useEffect(() => {
    applyGlassTransparencyVars(glassTransparency);
    const id = window.setTimeout(() => {
      saveGlassTransparency(glassTransparency);
    }, 120);
    return () => window.clearTimeout(id);
  }, [glassTransparency]);

  const handleChangeTransparency = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(val)));
    applyGlassTransparencyVars(clamped);
    setGlassTransparency(clamped);
  }, []);

  useEffect(() => {
    applyA07PerfClass(calmBackdrop);
    saveCalmBackdrop(calmBackdrop);
  }, [calmBackdrop]);

  useEffect(() => {
    applyStudioAppearanceVars(studio, progression.currentLeague);
  }, [studio, progression.currentLeague]);

  useEffect(() => {
    saveProgressionState(progression);
  }, [progression]);

  useEffect(() => {
    saveWealthState(wealth);
  }, [wealth]);

  useEffect(() => {
    saveKavindiProfile(kavindiProfile);
  }, [kavindiProfile]);

  // Keep Appearance Studio League synced seamlessly with Net Worth Wealth Tier
  useEffect(() => {
    const tierSpec = getWealthTierById(wealth.currentTierId);
    const targetLeague = tierSpec.leagueEquivalent;
    setProgression((prev) => {
      if (prev.currentLeague === targetLeague) return prev;
      const highestSpec = getLeagueSpec(prev.highestLeagueReached);
      const targetSpec = getLeagueSpec(targetLeague);
      return {
        ...prev,
        currentLeague: targetLeague,
        highestLeagueReached:
          targetSpec.order > highestSpec.order ? targetLeague : prev.highestLeagueReached,
      };
    });
  }, [wealth.currentTierId]);

  const handleRefreshFx = useCallback(async () => {
    setFxRefreshing(true);
    try {
      const next = await fetchLatestUsdLkrRate();
      setFxRate(next);
    } finally {
      setFxRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void handleRefreshFx();
  }, [handleRefreshFx]);

  useEffect(() => {
    saveStudioConfig(studio);
  }, [studio]);

  useEffect(() => {
    let active = true;
    fetchNativePermissions()
      .then((status) => {
        if (!active) return;
        setNativePerms(status);
        if (
          status.isNativeAndroid &&
          (!status.notifications ||
            !status.usageAccess ||
            !status.overlayAccess ||
            !status.batteryUnrestricted)
        ) {
          setPermissionsOpen(true);
        }
      })
      .catch(() => {
        // Ignore bridge errors at startup
      });

    const handleResume = () => {
      fetchNativePermissions()
        .then((status) => {
          if (active) setNativePerms(status);
        })
        .catch(() => {
          // Ignore bridge errors on focus resume
        });
    };
    window.addEventListener('focus', handleResume);
    return () => {
      active = false;
      window.removeEventListener('focus', handleResume);
    };
  }, []);

  useEffect(() => {
    saveSlots(slots);
    syncNativeBlockerAndAlarms(nativeWeekSlots, manualLockUntil);
  }, [slots, nativeWeekSlots, manualLockUntil]);

  useEffect(() => {
    saveFridayAnchor(fridayAnchor);
  }, [fridayAnchor]);

  useEffect(() => {
    saveFridayOverrides(fridayOverrides);
  }, [fridayOverrides]);

  useEffect(() => {
    savePapers(papers);
  }, [papers]);

  useEffect(() => {
    saveTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    saveStudyGoals(goals);
  }, [goals]);

  useEffect(() => {
    saveMissedLessons(missedItems);
  }, [missedItems]);

  useEffect(() => {
    saveUnitCoveredMap(unitCoveredMap);
  }, [unitCoveredMap]);

  useEffect(() => {
    saveDailyLogs(dailyLogs);
  }, [dailyLogs]);

  useEffect(() => {
    saveSeriesTemplates(userTemplates);
  }, [userTemplates]);

  useEffect(() => {
    saveManagedClasses(managedClasses);
  }, [managedClasses]);

  useEffect(() => {
    saveSavedTutors(savedTutors);
  }, [savedTutors]);

  const pushUndo = useCallback((label: string) => {
    const entry = createUndoEntry(label, {
      slots: slotsRef.current,
      tasks: tasksRef.current,
      missedItems: missedItemsRef.current,
      unitCoveredMap: unitCoveredMapRef.current,
    });
    setUndoStack((prev) => pushUndoEntry(prev, entry));
    setUndoToastLabel(label);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToastLabel(null);
    }, 5500);
  }, []);

  const handleUndo = useCallback(() => {
    const { entry, remaining } = popUndoEntry(undoStack);
    if (!entry) return;
    setUndoStack(remaining);
    setSlots(entry.slots);
    setTasks(entry.tasks);
    setMissedItems(entry.missedItems);
    setUnitCoveredMap(entry.unitCoveredMap);
    setUndoToastLabel(null);
    haptics.tick();
    showLeagueBanner(`Undid: ${entry.label}`, 'win');
  }, [showLeagueBanner, undoStack]);

  const handleSaveUserTemplate = useCallback(
    (tpl: SeriesTemplate) => {
      setUserTemplates((prev) => [tpl, ...prev.filter((x) => x.id !== tpl.id)]);
      showLeagueBanner(`Saved Template: ${tpl.name}`, 'win');
    },
    [showLeagueBanner],
  );

  const handleDeleteUserTemplate = useCallback((templateId: string) => {
    setUserTemplates((prev) => prev.filter((t) => t.id !== templateId));
  }, []);

  const applyBundleToReactState = useCallback(
    (bundle: ThisWeekBackupBundle): RecalculationSummary | null => {
      const d = bundle.data;
      const hasHistoricalActivity =
        Object.values(d.dailyLogs ?? {}).some(
          (l) => (l?.completedSlotIds?.length ?? 0) > 0 || (l?.completedMinutes ?? 0) > 0,
        ) ||
        (d.tasks ?? []).some((t) => t.status === 'completed' || (t.checklist ?? []).some((c) => c.done)) ||
        (d.missedItems ?? []).some((m) => m.status === 'covered') ||
        (d.papers ?? []).length > 0 ||
        Object.values(d.unitCoveredMap ?? {}).some(Boolean);

      const needsRecalc =
        (d.progression?.xpRulesVersion ?? 1) < XP_RULES_VERSION ||
        ((d.progression?.xp ?? 0) === 0 && hasHistoricalActivity);

      let resolvedProgression = d.progression;
      let summary: RecalculationSummary | null = null;

      if (needsRecalc || hasHistoricalActivity) {
        const res = recalculateProgressionFromHistory({
          slots: d.slots,
          tasks: d.tasks,
          missedItems: d.missedItems,
          papers: d.papers,
          dailyLogs: d.dailyLogs,
          unitCoveredMap: d.unitCoveredMap,
          previous: d.progression,
        });
        resolvedProgression = res.next;
        summary = res.summary;
      }

      const freshLegacyAutoMigrated =
        Boolean(d.wealth?.migrationSummary?.migratedAtMs) &&
        Date.now() - (d.wealth?.migrationSummary?.migratedAtMs ?? 0) < 4000;

      const resolvedWealth =
        d.wealth && (!needsRecalc || !freshLegacyAutoMigrated)
          ? d.wealth
          : migrateProgressionToWealth({
              progression: resolvedProgression!,
              slots: d.slots,
              dailyLogs: d.dailyLogs,
              papers: d.papers,
              unitCoveredMap: d.unitCoveredMap,
              fridayAnchor: CANONICAL_FRIDAY_ANCHOR,
              fridayOverrides: d.fridayOverrides,
              exchangeRateSnapshot: fxRateRef.current.usdToLkr,
            });

      const normalizedBundle: ThisWeekBackupBundle = {
        ...bundle,
        data: {
          ...d,
          progression: resolvedProgression,
          wealth: resolvedWealth,
        },
      };

      applyVaultBundle(normalizedBundle);
      setSlots(d.slots);
      setFridayAnchor(CANONICAL_FRIDAY_ANCHOR);
      setFridayOverrides(d.fridayOverrides);
      setPapers(d.papers);
      setDailyLogs(d.dailyLogs);
      setTasks(d.tasks);
      setMissedItems(d.missedItems);
      setUnitCoveredMap(d.unitCoveredMap);
      setIsDark(d.isDark);
      applyGlassTransparencyVars(d.glassTransparency);
      setGlassTransparency(d.glassTransparency);
      setCalmBackdrop(d.calmBackdrop);
      if (resolvedProgression) setProgression(resolvedProgression);
      setWealth(resolvedWealth);
      if (d.studio) setStudio(d.studio);
      if (d.kavindiProfile) setKavindiProfile(d.kavindiProfile);
      if (Array.isArray(d.managedClasses)) setManagedClasses(d.managedClasses);
      if (Array.isArray(d.savedTutors)) setSavedTutors(d.savedTutors);
      recurringCheckedDateRef.current = '';
      setRecurrenceTrigger((v) => v + 1);
      return summary;
    },
    [],
  );

  // Auto-recovery if WebView localStorage was cleared between APK installs/updates
  useEffect(() => {
    if (hadLocalDataAtBootRef.current) {
      setVaultBootReady(true);
      return;
    }
    let cancelled = false;
    const timeoutId = window.setTimeout(() => {
      if (!cancelled) setVaultBootReady(true);
    }, 1800);
    Promise.all([fetchNativeVaultSnapshot(), loadVaultFromIndexedDB()])
      .then(([nativeRaw, idbRaw]) => {
        if (cancelled) return;
        const nativeBundle = nativeRaw ? parseVaultBundle(nativeRaw) : null;
        const idbBundle = idbRaw ? parseVaultBundle(idbRaw) : null;
        let chosen: ThisWeekBackupBundle | null = nativeBundle ?? idbBundle;
        if (nativeBundle && idbBundle) {
          chosen =
            nativeBundle.exportedAtISO >= idbBundle.exportedAtISO ? nativeBundle : idbBundle;
        }
        if (chosen) {
          const summary = applyBundleToReactState(chosen);
          const netWorth = chosen.data.wealth
            ? computeNetWorthUsd(chosen.data.wealth)
            : (summary?.totalXp ?? 0) * 120 + (summary?.totalCrystals ?? 0) * 400;
          if (netWorth > 0) {
            showLeagueBanner(
              `Restored Net Worth ${formatUsdCompact(netWorth)}`,
              'promo',
              `${getWealthTierForNetWorth(netWorth).name} · Vault synced from local backup`,
            );
          }
        }
      })
      .catch(() => {
        // Ignore bridge/IDB read failures
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (!cancelled) setVaultBootReady(true);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [applyBundleToReactState, showLeagueBanner]);

  // Automatic one-time XP rules v2 upgrade when migrating existing legacy data
  const upgradedRulesRef = useRef(false);
  useEffect(() => {
    if (!vaultBootReady || upgradedRulesRef.current) return;
    if ((progression.xpRulesVersion ?? 1) >= XP_RULES_VERSION) {
      upgradedRulesRef.current = true;
      return;
    }
    upgradedRulesRef.current = true;
    const { next } = recalculateProgressionFromHistory({
      slots,
      tasks,
      missedItems,
      papers,
      dailyLogs,
      unitCoveredMap,
      previous: progression,
    });
    setProgression(next);
  }, [
    vaultBootReady,
    progression,
    slots,
    tasks,
    missedItems,
    papers,
    dailyLogs,
    unitCoveredMap,
  ]);

  // Automatic one-time V8 XP & Crystals -> USD Wealth Account migration
  const migratedToWealthRef = useRef(false);
  useEffect(() => {
    if (!vaultBootReady || migratedToWealthRef.current) return;
    if ((progression.xpRulesVersion ?? 1) < XP_RULES_VERSION) return;
    if (wealth.migrationCompleted) {
      migratedToWealthRef.current = true;
      return;
    }
    migratedToWealthRef.current = true;
    const migrated = migrateProgressionToWealth({
      existingWealth: wealth,
      progression,
      slots,
      dailyLogs,
      papers,
      unitCoveredMap,
      fridayAnchor,
      fridayOverrides,
      exchangeRateSnapshot: fxRateRef.current.usdToLkr,
    });
    setWealth(migrated);
    const nw = computeNetWorthUsd(migrated);
    if (nw > 0) {
      showLeagueBanner(
        `Wealth Account Activated · ${formatUsdCompact(nw)}`,
        'promo',
        'Legacy progress converted into USD Capital & Endowment',
      );
    }
  }, [
    vaultBootReady,
    wealth,
    progression,
    slots,
    dailyLogs,
    papers,
    unitCoveredMap,
    fridayAnchor,
    fridayOverrides,
    showLeagueBanner,
  ]);

  // Daily Valuation, Career Payroll, Sovereign Dividend & Milestone Achievements sync
  const liveTodayISO = getTodayISO(now);
  const evaluatedGoals = useMemo(
    () =>
      evaluateStudyGoals({
        goals,
        todayISO: liveTodayISO,
        slots,
        dailyLogs,
        papers,
        tasks,
        streakDays: progression.streakDays,
        fridayAnchor,
        fridayOverrides,
      }),
    [goals, liveTodayISO, slots, dailyLogs, papers, tasks, progression.streakDays, fridayAnchor, fridayOverrides],
  );
  const goalsSummary = useMemo(() => summarizeGoals(evaluatedGoals), [evaluatedGoals]);
  const lastWealthSyncSigRef = useRef<string>('');
  useEffect(() => {
    if (!vaultBootReady || !wealth.migrationCompleted) return;
    const studySig = `${liveTodayISO}|${wealth.lastValuationDateISO}|${Object.keys(dailyLogs).length}|${papers.length}|${Object.values(unitCoveredMap).filter(Boolean).length}|${progression.streakDays}|${wealth.ownedAssets.length}|${wealth.reservedEndowmentUsd}|${wealth.lifetimeEarningsUsd}`;
    if (lastWealthSyncSigRef.current === studySig) return;
    lastWealthSyncSigRef.current = studySig;

    const valRes = applyScheduledAssetValuations(wealth, liveTodayISO);
    const careerRes = evaluateCareerAndPayroll({
      prev: valRes,
      slots,
      dailyLogs,
      papers,
      unitCoveredMap,
      fridayAnchor,
      fridayOverrides,
      streakDays: progression.streakDays,
      todayISO: liveTodayISO,
      exchangeRateSnapshot: fxRateRef.current.usdToLkr,
    });
    const achvRes = evaluateWealthAchievements(
      careerRes.nextState,
      progression.streakDays,
      fxRateRef.current.usdToLkr,
      liveTodayISO,
    );

    if (
      achvRes.nextState !== wealth &&
      (valRes !== wealth ||
        careerRes.nextState !== valRes ||
        achvRes.newlyUnlocked.length > 0 ||
        careerRes.payrollCreditedUsd > 0 ||
        careerRes.promotedRank !== null)
    ) {
      setWealth(achvRes.nextState);
      if (careerRes.promotedRank) {
        showLeagueBanner(
          `Career Promotion: ${careerRes.promotedRank.title}`,
          'promo',
          `Weekly salary upgraded to ${formatUsdCompact(careerRes.promotedRank.weeklySalaryUsd)}`,
        );
      } else if (achvRes.newlyUnlocked.length > 0) {
        const first = achvRes.newlyUnlocked[0];
        showLeagueBanner(
          `Milestone Unlocked: ${first.title}`,
          'promo',
          `+${formatUsdFull(first.rewardUsd)} bonus credited`,
        );
      } else if (careerRes.payrollCreditedUsd > 0) {
        showLeagueBanner(
          `Payroll Deposited: +${formatUsdFull(careerRes.payrollCreditedUsd)}`,
          'win',
          'Weekly salary & performance yield credited',
        );
      }
    }
  }, [
    vaultBootReady,
    liveTodayISO,
    wealth,
    slots,
    dailyLogs,
    papers,
    unitCoveredMap,
    fridayAnchor,
    fridayOverrides,
    progression.streakDays,
    showLeagueBanner,
  ]);

  // Automatic daily salary payout for Kavindi (strictly guarded once per date)
  useEffect(() => {
    if (!vaultBootReady) return;
    if (!kavindiProfile.autoPayDaily) return;
    if (kavindiProfile.lastPaidDateISO === liveTodayISO) return;
    if (kavindiAutoPaidDateRef.current === liveTodayISO) return;
    const curWealth = wealthRef.current;
    const curKavindi = kavindiProfileRef.current;
    if (curWealth.liquidCashUsd < curKavindi.dailySalaryUsd || curKavindi.dailySalaryUsd <= 0) {
      return;
    }
    kavindiAutoPaidDateRef.current = liveTodayISO;
    const res = applyKavindiPayrollTransaction({
      wealth: curWealth,
      kavindi: curKavindi,
      amountUsd: curKavindi.dailySalaryUsd,
      kind: 'daily_salary',
      dateISO: liveTodayISO,
      exchangeRateSnapshot: fxRateRef.current.usdToLkr,
    });
    if (res.ok) {
      setWealth(res.nextWealth);
      setKavindiProfile(res.nextKavindi);
    }
  }, [
    vaultBootReady,
    liveTodayISO,
    kavindiProfile.autoPayDaily,
    kavindiProfile.lastPaidDateISO,
    kavindiProfile.dailySalaryUsd,
  ]);

  // Zenith Monday 00:00 Weekly Reserve Reset check
  const zenithCheckedMondayRef = useRef<string>('');
  useEffect(() => {
    if (!vaultBootReady) return;
    if ((progression.xpRulesVersion ?? 1) < XP_RULES_VERSION) return;
    const mondayISO = getMondayISOForDate(liveTodayISO);
    if (zenithCheckedMondayRef.current === mondayISO) return;
    zenithCheckedMondayRef.current = mondayISO;

    const res = processZenithWeeklyReset(progression, Date.now());
    if (res.resetOccurred || res.next !== progression) {
      setProgression(res.next);
      if (res.resetOccurred && res.surplusXp > 0) {
        const surplusBonusUsd = res.surplusXp * 100;
        setWealth((prev) => ({
          ...prev,
          reservedEndowmentUsd: prev.reservedEndowmentUsd + surplusBonusUsd,
        }));
        showLeagueBanner(
          `Monday Sovereign Reserve! +${formatUsdFull(surplusBonusUsd)}`,
          'promo',
          'Excess weekly study capital allocated to Endowment Vault',
        );
      }
    }
  }, [vaultBootReady, liveTodayISO, progression, showLeagueBanner]);

  // Idempotent Daily & Weekly Grind Duel + Grade Auto-Rewards (Self-Study only)
  useEffect(() => {
    if (!vaultBootReady) return;
    const resolver = fridayAnchor
      ? { anchor: fridayAnchor, overrides: fridayOverrides }
      : ('bio-week' as const);

    const todayPure = computeDatePureMinutes(liveTodayISO, slots, dailyLogs, papers, resolver);
    const dailyGrade = evaluateDailyStudyGrade(todayPure.selfMins, todayPure.classMins);
    const dailyDuel = computeDailyGrindDuel(
      liveTodayISO,
      slots,
      dailyLogs,
      papers,
      fridayAnchor,
      fridayOverrides,
    );
    const weeklyDuel = computeWeeklyGrindDuel(
      liveTodayISO,
      slots,
      dailyLogs,
      papers,
      fridayAnchor,
      fridayOverrides,
    );
    const weeklyGrade = evaluateWeeklyStudyGrade(
      weeklyDuel.thisWeekSelfMins,
      weeklyDuel.marathonClassDaysCount,
    );

    const unlocks: {
      key: string;
      period: string;
      xp: number;
      cry: number;
      usd: number;
      label: string;
    }[] = [];

    if (dailyDuel.beaten) {
      unlocks.push({
        key: `grind:beat-day::${liveTodayISO}`,
        period: liveTodayISO,
        xp: GRIND_REWARDS.beatYesterdayXp,
        cry: GRIND_REWARDS.beatYesterdayCry,
        usd: ACADEMIC_PAYOUTS_USD.beatYesterday,
        label: `Grind Duel: Beat Yesterday (${liveTodayISO})`,
      });
    }
    if (dailyGrade.letter === 'A' || dailyGrade.letter === 'S') {
      unlocks.push({
        key: `grind:day-a::${liveTodayISO}`,
        period: liveTodayISO,
        xp: GRIND_REWARDS.dailyGradeAXp,
        cry: GRIND_REWARDS.dailyGradeACry,
        usd: ACADEMIC_PAYOUTS_USD.dailyGradeA,
        label: `Daily Grade A Hit (${liveTodayISO})`,
      });
    }
    if (dailyGrade.letter === 'S') {
      unlocks.push({
        key: `grind:day-s::${liveTodayISO}`,
        period: liveTodayISO,
        xp: GRIND_REWARDS.dailyGradeSXp,
        cry: GRIND_REWARDS.dailyGradeSCry,
        usd: ACADEMIC_PAYOUTS_USD.dailyGradeS,
        label: `Daily Grade S Apex (${liveTodayISO})`,
      });
    }
    if (weeklyDuel.beaten) {
      unlocks.push({
        key: `grind:beat-week::${weeklyDuel.weekMondayISO}`,
        period: weeklyDuel.weekMondayISO,
        xp: GRIND_REWARDS.beatWeekXp,
        cry: GRIND_REWARDS.beatWeekCry,
        usd: ACADEMIC_PAYOUTS_USD.beatLastWeek,
        label: `Grind Duel: Beat Last Week (${weeklyDuel.weekMondayISO})`,
      });
    }
    if (weeklyGrade.letter === 'A' || weeklyGrade.letter === 'S') {
      unlocks.push({
        key: `grind:week-a::${weeklyDuel.weekMondayISO}`,
        period: weeklyDuel.weekMondayISO,
        xp: GRIND_REWARDS.weeklyGradeAXp,
        cry: GRIND_REWARDS.weeklyGradeACry,
        usd: ACADEMIC_PAYOUTS_USD.weeklyGradeA,
        label: `Weekly Grade A Hit (${weeklyDuel.weekMondayISO})`,
      });
    }
    if (weeklyGrade.letter === 'S') {
      unlocks.push({
        key: `grind:week-s::${weeklyDuel.weekMondayISO}`,
        period: weeklyDuel.weekMondayISO,
        xp: GRIND_REWARDS.weeklyGradeSXp,
        cry: GRIND_REWARDS.weeklyGradeSCry,
        usd: ACADEMIC_PAYOUTS_USD.weeklyGradeS,
        label: `Weekly Grade S Elite (${weeklyDuel.weekMondayISO})`,
      });
    }

    if (unlocks.length === 0) return;

    const existingClaimed = progressionRef.current.claimedBounties ?? {};
    const pending = unlocks.filter((u) => existingClaimed[u.key] !== u.period);
    if (pending.length === 0) return;

    setProgression((prev) => {
      if ((prev.xpRulesVersion ?? 1) < XP_RULES_VERSION) return prev;
      const curClaimed = prev.claimedBounties ?? {};
      const todo = unlocks.filter((u) => curClaimed[u.key] !== u.period);
      if (todo.length === 0) return prev;
      let state = prev;
      for (const item of todo) {
        const res = applyProgressDelta(state, item.xp, item.cry, item.label, 'bounty');
        state = {
          ...res.next,
          claimedBounties: {
            ...(res.next.claimedBounties ?? curClaimed),
            [item.key]: item.period,
          },
        };
      }
      return state;
    });

    setWealth((prev) => {
      let cur = prev;
      let totalUsd = 0;
      for (const item of pending) {
        const res = recordWealthEvent(cur, {
          sourceKey: item.key,
          category: 'academic_bonus',
          title: item.label,
          amountUsd: item.usd,
          dateISO: liveTodayISO,
          exchangeRateSnapshot: fxRateRef.current.usdToLkr,
        });
        cur = res.nextState;
        totalUsd += res.appliedAmountUsd;
      }
      if (totalUsd > 0) {
        pendingBannerRef.current = {
          text: pending.length === 1 ? pending[0].label : `${pending.length} Grind Milestones Cleared!`,
          tone: 'promo',
          subtext: `+${formatUsdFull(totalUsd)} credited`,
          haptic: 'success',
        };
      }
      return cur;
    });
  }, [vaultBootReady, liveTodayISO, slots, dailyLogs, papers, fridayAnchor, fridayOverrides]);

  // Recurring Series Auto-Cloner & Weekly Recall Cycle Closure/Revival
  const recurringCheckedDateRef = useRef<string>('');
  useEffect(() => {
    if (!vaultBootReady || recurringCheckedDateRef.current === liveTodayISO) return;
    recurringCheckedDateRef.current = liveTodayISO;

    const resolver = fridayAnchorRef.current
      ? { anchor: fridayAnchorRef.current, overrides: fridayOverridesRef.current }
      : ('bio-week' as const);

    const getLoopCycleBounds = (t: StudyTask) => {
      const linkedDates = slotsRef.current
        .filter((s) => s.linkedTaskId === t.id && s.specificDateISO)
        .map((s) => s.specificDateISO as string)
        .sort();
      const cycleStartISO = t.cycleWeekISO ?? linkedDates[0] ?? t.createdAtISO;
      const cycleEndISO = t.deadlineISO ?? addDaysISO(cycleStartISO, 6);
      return { cycleStartISO, cycleEndISO };
    };

    // Phase A: End any active week-scoped 4-pass recall series whose 7-day window has finished
    const expiredLoopIds = new Set<string>();
    for (const t of tasksRef.current) {
      if (t.kind === 'revision-loop' && t.status === 'active') {
        const { cycleEndISO } = getLoopCycleBounds(t);
        if (cycleEndISO < liveTodayISO) {
          expiredLoopIds.add(t.id);
        }
      }
    }

    // Phase B: Revive / Clone recurring series
    const candidates = tasksRef.current.filter(
      (t) =>
        t.recurrencePattern &&
        t.recurrencePattern !== 'none' &&
        !t.lastClonedISO,
    );

    const newTasks: StudyTask[] = [];
    const newSlots: TimetableSlot[] = [];
    const workingSlotsPool: TimetableSlot[] = [...slotsRef.current];
    const updatedSourceIds = new Set<string>();
    const stamp = Date.now();

    for (const src of candidates) {
      const rootId = src.parentSeriesId ?? src.id;
      const family = tasksRef.current.filter((t) => t.id === rootId || t.parentSeriesId === rootId);
      const maxOcc = Math.max(1, ...family.map((f) => f.occurrenceIndex ?? 1));
      if ((src.occurrenceIndex ?? 1) < maxOcc) continue;
      const nextOcc = maxOcc + 1;
      const alreadyExists = family.some((f) => f.occurrenceIndex === nextOcc);
      if (alreadyExists) continue;

      const stepDays =
        src.recurrencePattern === 'biweekly' ||
        src.recurrencePattern === 'week-a' ||
        src.recurrencePattern === 'week-b'
          ? 14
          : 7;

      if (src.kind === 'revision-loop') {
        const sourceClass = src.sourceClassSlotId
          ? slotsRef.current.find((s) => s.id === src.sourceClassSlotId)
          : undefined;
        if (src.sourceClassSlotId && !sourceClass) continue;

        const { cycleStartISO } = getLoopCycleBounds(src);
        let targetCycleStart = addDaysISO(cycleStartISO, stepDays);
        for (let hop = 0; hop < 26; hop++) {
          const targetCycleEnd = addDaysISO(targetCycleStart, 6);
          const isSkipped = Boolean(sourceClass?.skippedDates?.includes(targetCycleStart));
          if (targetCycleEnd >= liveTodayISO && !isSkipped) break;
          targetCycleStart = addDaysISO(targetCycleStart, stepDays);
        }

        if (liveTodayISO < targetCycleStart) continue;
        if (sourceClass?.expiresAtISO && targetCycleStart >= sourceClass.expiresAtISO) continue;

        const revivedDeadlineISO = addDaysISO(targetCycleStart, 6);
        const childId = `${rootId}-occ${nextOcc}-${stamp}`;
        const prevSessions = slotsRef.current
          .filter((s) => s.linkedTaskId === src.id)
          .sort(
            (a, b) =>
              (a.seriesOrder ?? a.seriesDayIndex ?? 999) -
              (b.seriesOrder ?? b.seriesDayIndex ?? 999),
          );

        const stageOrder: RevisionStage[] = ['r1', 'r2', 'r3', 'r4'];
        const stageDurs: Record<RevisionStage, number> = {
          r1: src.defaultSessionMins || 40,
          r2: src.defaultSessionMins || 40,
          r3: src.defaultSessionMins || 40,
          r4: src.defaultSessionMins || 40,
        };
        prevSessions.forEach((ps, idx) => {
          const st = ps.revisionStage ?? stageOrder[idx];
          if (st) {
            stageDurs[st] = Math.max(
              15,
              ps.plannedDurationMins ?? getEffectiveDurationMinutes(ps),
            );
          }
        });

        const shiftDays = diffDaysISO(cycleStartISO, targetCycleStart);
        let canReuseShiftedSlots = prevSessions.length >= 1;
        const shiftedTargets: Array<{
          prev: TimetableSlot;
          dateISO: string;
          day: DayOfWeek;
        }> = [];

        if (canReuseShiftedSlots) {
          const tentativeByDate: Record<string, Array<{ startMin: number; endMin: number }>> = {};
          for (let idx = 0; idx < prevSessions.length; idx++) {
            const ps = prevSessions[idx];
            const fallbackOffset = idx === 0 ? 0 : idx === 1 ? 1 : idx === 2 ? 4 : 6;
            const targetDateISO = ps.specificDateISO
              ? addDaysISO(ps.specificDateISO, shiftDays)
              : addDaysISO(targetCycleStart, fallbackOffset);
            if (targetDateISO < targetCycleStart || targetDateISO > revivedDeadlineISO) {
              canReuseShiftedSlots = false;
              break;
            }
            const sMin = toMinutes(ps.startTime);
            const eMin = toExtendedEndMinutes(ps.startTime, ps.endTime);
            const existingDaySlots = getActiveSlotsForExactDate(
              workingSlotsPool,
              targetDateISO,
              resolver,
            );
            const overlapsExisting = existingDaySlots.some((ex) => {
              const exStart = toMinutes(ex.startTime);
              const exEnd = toExtendedEndMinutes(ex.startTime, ex.endTime);
              return sMin < exEnd && eMin > exStart;
            });
            const overlapsTentative = (tentativeByDate[targetDateISO] ?? []).some(
              (iv) => sMin < iv.endMin && eMin > iv.startMin,
            );
            if (overlapsExisting || overlapsTentative) {
              canReuseShiftedSlots = false;
              break;
            }
            tentativeByDate[targetDateISO] = [
              ...(tentativeByDate[targetDateISO] ?? []),
              { startMin: sMin, endMin: eMin },
            ];
            shiftedTargets.push({
              prev: ps,
              dateISO: targetDateISO,
              day: getDayOfWeek(parseISODateLocal(targetDateISO)),
            });
          }
        }

        let revivedSlots: TimetableSlot[] = [];
        if (canReuseShiftedSlots) {
          revivedSlots = shiftedTargets.map(({ prev, dateISO, day }, idx) => ({
            ...prev,
            id: `slot-rev-${childId}-${prev.revisionStage ?? `r${idx + 1}`}`,
            day,
            specificDateISO: dateISO,
            deadlineISO: revivedDeadlineISO,
            linkedTaskId: childId,
            isUnscheduled: false,
            isCompleted: false,
            skippedDates: undefined,
            checklist: prev.checklist?.map((c, cIdx) => ({
              ...c,
              id: `chk-${childId}-${idx}-${cIdx}`,
              done: false,
            })),
          }));
        } else if (sourceClass) {
          const generated = suggestRecallCadence({
            classSlot: sourceClass,
            allSlots: workingSlotsPool,
            r1Mins: stageDurs.r1,
            r2Mins: stageDurs.r2,
            r3Mins: stageDurs.r3,
            r4Mins: stageDurs.r4,
            autoBlockDefault: src.autoBlockDefault,
            fridayAnchor: fridayAnchorRef.current,
            fridayOverrides: fridayOverridesRef.current,
            cycleStartISO: targetCycleStart,
            referenceDateISO: liveTodayISO,
          });
          const stageNames: Record<RevisionStage, string> = {
            r1: 'Fresh Spark',
            r2: '24h Recall',
            r3: 'Fade Guard',
            r4: 'Pre-Class Lock',
          };
          const stageSubtitles: Record<RevisionStage, string> = {
            r1: 'Fresh Spark (+0d)',
            r2: '24h Recall (+1d)',
            r3: 'Fade Guard (+4d)',
            r4: 'Pre-Class Lock (+6d)',
          };
          const stageAction: Record<RevisionStage, string> = {
            r1: 'Same Day · Fresh Spark quick recall',
            r2: 'Next Day · 24h Recall active review',
            r3: 'Day +4 · Fade Guard problem recall',
            r4: 'Day +6 · Pre-Class Lock synthesis',
          };
          revivedSlots = stageOrder.map((st, idx) => {
            const sug = generated[st];
            const dur = getDurationMinutes(sug.startTime, sug.endTime);
            const fallbackDateISO = addDaysISO(
              targetCycleStart,
              idx === 0 ? 0 : idx === 1 ? 1 : idx === 2 ? 4 : 6,
            );
            return {
              id: `slot-rev-${childId}-${st}`,
              day: sug.day,
              specificDateISO: sug.dateISO ?? fallbackDateISO,
              startTime: sug.startTime,
              endTime: sug.endTime,
              category: 'self-study',
              sessionKind: 'revision',
              subject: src.subject,
              unitId: src.unitId,
              title: `${stageNames[st]} · ${sourceClass.title}`,
              subtitle: stageSubtitles[st],
              autoBlock: sug.autoBlock,
              mode: 'online',
              travelBeforeMins: 0,
              travelAfterMins: 0,
              plannedDurationMins: dur,
              deadlineISO: revivedDeadlineISO,
              linkedTaskId: childId,
              revisionStage: st,
              seriesDayIndex: idx + 1,
              seriesOrder: idx + 1,
              sourceClassSlotId: sourceClass.id,
              isUnscheduled: false,
              isCompleted: false,
              checklist: [
                {
                  id: `chk-${childId}-${st}-0`,
                  text: `${stageAction[st]} (${dur}m)`,
                  done: false,
                },
              ],
            };
          });
        }

        if (revivedSlots.length === 0) continue;

        const totalMins = revivedSlots.reduce(
          (sum, s) => sum + (s.plannedDurationMins ?? getEffectiveDurationMinutes(s)),
          0,
        );
        const cleanBaseTitle = src.title.replace(/\s+#\d+$/, '');
        const childTask: StudyTask = {
          ...src,
          id: childId,
          title: `${cleanBaseTitle} #${nextOcc}`,
          parentSeriesId: rootId,
          occurrenceIndex: nextOcc,
          cycleWeekISO: targetCycleStart,
          deadlineISO: revivedDeadlineISO,
          targetMinutes: totalMins,
          status: 'active',
          createdAtISO: liveTodayISO,
          lastClonedISO: undefined,
          seriesStreakCount: 0,
          postMortemHandled: false,
          checklist: [],
        };

        updatedSourceIds.add(src.id);
        expiredLoopIds.add(src.id);
        newTasks.push(childTask);
        newSlots.push(...revivedSlots);
        workingSlotsPool.push(...revivedSlots);
        continue;
      }

      const baseAnchorISO = src.deadlineISO ?? addDaysISO(src.createdAtISO, stepDays);
      if (liveTodayISO < baseAnchorISO) continue;

      const childId = `${rootId}-occ${nextOcc}-${stamp}`;
      const nextDeadlineISO = addDaysISO(baseAnchorISO, stepDays);
      const sourceSessions = slotsRef.current
        .filter((s) => s.linkedTaskId === src.id)
        .sort(
          (a, b) =>
            (a.seriesOrder ?? a.seriesDayIndex ?? 999) -
            (b.seriesOrder ?? b.seriesDayIndex ?? 999),
        );

      const idMap = new Map<string, string>();
      sourceSessions.forEach((ss, idx) => {
        idMap.set(ss.id, `session-${childId}-${idx + 1}`);
      });

      const clonedSessions: TimetableSlot[] = sourceSessions.map((ss, idx) => ({
        ...ss,
        id: idMap.get(ss.id) ?? `session-${childId}-${idx + 1}`,
        linkedTaskId: childId,
        isUnscheduled: true,
        isCompleted: false,
        specificDateISO: undefined,
        deadlineISO: nextDeadlineISO,
        dependsOn: ss.dependsOn?.map((depId) => idMap.get(depId) ?? depId).filter(Boolean),
        checklist: ss.checklist?.map((c, cIdx) => ({
          ...c,
          id: `chk-${childId}-${idx}-${cIdx}`,
          done: false,
        })),
      }));

      const cleanBaseTitle = src.title.replace(/\s+#\d+$/, '');
      const childTask: StudyTask = {
        ...src,
        id: childId,
        title: `${cleanBaseTitle} #${nextOcc}`,
        parentSeriesId: rootId,
        occurrenceIndex: nextOcc,
        deadlineISO: nextDeadlineISO,
        status: 'active',
        createdAtISO: liveTodayISO,
        lastClonedISO: undefined,
        seriesStreakCount: 0,
        postMortemHandled: false,
        checklist: (src.checklist ?? []).map((c, idx) => ({
          ...c,
          id: `chk-b-${childId}-${idx}`,
          done: false,
        })),
      };

      updatedSourceIds.add(src.id);
      newTasks.push(childTask);
      newSlots.push(...clonedSessions);
    }

    if (expiredLoopIds.size > 0 || newTasks.length > 0) {
      setTasks((prev) => [
        ...prev.map((t) => {
          const shouldCloneMark = updatedSourceIds.has(t.id);
          const shouldClose = expiredLoopIds.has(t.id) && t.status === 'active';
          if (!shouldCloneMark && !shouldClose) return t;
          return {
            ...t,
            ...(shouldCloneMark ? { lastClonedISO: liveTodayISO } : {}),
            ...(shouldClose ? { status: 'completed' as const } : {}),
          };
        }),
        ...newTasks,
      ]);
      if (newSlots.length > 0) {
        setSlots((prev) => [...prev, ...newSlots]);
      }
      if (newTasks.length > 0) {
        const revivedCount = newTasks.filter((t) => t.kind === 'revision-loop').length;
        const otherCount = newTasks.length - revivedCount;
        const headline =
          revivedCount > 0 && otherCount === 0
            ? `Revived ${revivedCount} Weekly Recall Series`
            : `Started ${newTasks.length} Recurring Series`;
        showLeagueBanner(
          headline,
          'win',
          newTasks.map((t) => t.title).slice(0, 2).join(' · '),
        );
      }
    }
  }, [liveTodayISO, recurrenceTrigger, showLeagueBanner, vaultBootReady]);

  // Auto-mirror full user vault (slots, tasks, papers, progression, wealth, studio)
  useEffect(() => {
    if (!vaultBootReady) return;
    const id = window.setTimeout(() => {
      const json = exportVaultJson({
        slots,
        fridayAnchor,
        fridayOverrides,
        papers,
        dailyLogs,
        tasks,
        missedItems,
        unitCoveredMap,
        isDark,
        glassTransparency,
        calmBackdrop,
        progression,
        wealth,
        studio,
      });
      void saveVaultToIndexedDB(json);
      void syncNativeVaultSnapshot(json);
    }, 320);
    return () => window.clearTimeout(id);
  }, [
    vaultBootReady,
    slots,
    fridayAnchor,
    fridayOverrides,
    papers,
    dailyLogs,
    tasks,
    missedItems,
    unitCoveredMap,
    isDark,
    glassTransparency,
    calmBackdrop,
    progression,
    wealth,
    studio,
  ]);

  const handleExportBackupJson = useCallback(
    () =>
      exportVaultJson({
        slots,
        fridayAnchor,
        fridayOverrides,
        papers,
        dailyLogs,
        tasks,
        missedItems,
        unitCoveredMap,
        isDark,
        glassTransparency,
        calmBackdrop,
        progression,
        wealth,
        studio,
        managedClasses,
        savedTutors,
      }),
    [
      slots,
      fridayAnchor,
      fridayOverrides,
      papers,
      dailyLogs,
      tasks,
      missedItems,
      unitCoveredMap,
      isDark,
      glassTransparency,
      calmBackdrop,
      progression,
      wealth,
      studio,
      managedClasses,
      savedTutors,
    ],
  );

  const handleImportBackupJson = useCallback(
    (rawJson: string): { ok: boolean; message: string } => {
      const report = parseVaultBundleWithReport(rawJson);
      if (!report) {
        return {
          ok: false,
          message: 'Invalid backup JSON. Please choose a valid This Week backup file or code.',
        };
      }
      const parsed = report.bundle;
      const legacyNote =
        report.removedLegacyRevisionSlots > 0
          ? ` Removed ${report.removedLegacyRevisionSlots} old 3-day revision slot${report.removedLegacyRevisionSlots === 1 ? '' : 's'}.`
          : '';
      const summary = applyBundleToReactState(parsed);
      const nextProg = summary
        ? recalculateProgressionFromHistory({
            slots: parsed.data.slots,
            tasks: parsed.data.tasks,
            missedItems: parsed.data.missedItems,
            papers: parsed.data.papers,
            dailyLogs: parsed.data.dailyLogs,
            unitCoveredMap: parsed.data.unitCoveredMap,
            previous: parsed.data.progression,
          }).next
        : parsed.data.progression;
      const freshLegacyAutoMigrated =
        Boolean(parsed.data.wealth?.migrationSummary?.migratedAtMs) &&
        Date.now() - (parsed.data.wealth?.migrationSummary?.migratedAtMs ?? 0) < 4000;
      const resolvedWealth =
        parsed.data.wealth && (!summary || !freshLegacyAutoMigrated)
          ? parsed.data.wealth
          : migrateProgressionToWealth({
              progression: nextProg!,
              slots: parsed.data.slots,
              dailyLogs: parsed.data.dailyLogs,
              papers: parsed.data.papers,
              unitCoveredMap: parsed.data.unitCoveredMap,
              fridayAnchor: CANONICAL_FRIDAY_ANCHOR,
              fridayOverrides: parsed.data.fridayOverrides,
              exchangeRateSnapshot: fxRateRef.current.usdToLkr,
            });
      const serialized = exportVaultJson({
        ...parsed.data,
        progression: nextProg,
        wealth: resolvedWealth,
      });
      void saveVaultToIndexedDB(serialized);
      void syncNativeVaultSnapshot(serialized);
      const importedNetWorth = computeNetWorthUsd(resolvedWealth);
      const tierSpec = getWealthTierById(resolvedWealth.currentTierId);
      const convertedLegacy = Boolean(resolvedWealth.migrationSummary);
      showLeagueBanner(
        `Restored Net Worth · ${formatUsdCompact(importedNetWorth)}`,
        'promo',
        convertedLegacy
          ? `${tierSpec.name} · Legacy XP & Crystals converted to Currency`
          : `${tierSpec.name} · ${resolvedWealth.ownedAssets.length} owned assets restored`,
      );
      return {
        ok: true,
        message: `Restored ${parsed.data.slots.length} slots, ${parsed.data.tasks.length} tasks & ${formatUsdFull(importedNetWorth)} Net Worth (${tierSpec.name})${convertedLegacy ? ' · Converted legacy XP balance' : ''}.${legacyNote}`,
      };
    },
    [applyBundleToReactState, showLeagueBanner],
  );

  const liveBanner = useMemo((): { text: string; subject: SubjectId } | null => {
    const todayStr = getTodayISO(now);
    const yesterdayStr = addDaysISO(todayStr, -1);
    const todayDow = getDayOfWeek(now);
    const yesterdayDow = getDayOfWeek(parseISODateLocal(yesterdayStr));
    const currMin = now.getHours() * 60 + now.getMinutes();

    const runningYesterdayTail = engineSlots.find((s) => {
      if (s.isUnscheduled) return false;
      const matchesYesterday = s.specificDateISO
        ? s.specificDateISO === yesterdayStr
        : s.day === yesterdayDow;
      if (!matchesYesterday) return false;
      const extEnd = toExtendedEndMinutes(s.startTime, s.endTime);
      return extEnd > 1440 && currMin < extEnd - 1440;
    });
    if (runningYesterdayTail) {
      const extEnd = toExtendedEndMinutes(
        runningYesterdayTail.startTime,
        runningYesterdayTail.endTime,
      );
      return {
        text: `${runningYesterdayTail.title} · ${formatDuration(extEnd - 1440 - currMin)} left`,
        subject: runningYesterdayTail.subject,
      };
    }

    const todaySlots = activeSlots
      .filter((s) => (s.specificDateISO ? s.specificDateISO === todayStr : s.day === todayDow))
      .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));

    const running = todaySlots.find((s) => {
      const start = toMinutes(s.startTime);
      const end = toExtendedEndMinutes(s.startTime, s.endTime);
      return currMin >= start && currMin < end;
    });

    if (running) {
      const end = toExtendedEndMinutes(running.startTime, running.endTime);
      return {
        text: `${running.title} · ${formatDuration(end - currMin)} left`,
        subject: running.subject,
      };
    }

    const upcoming = todaySlots.find((s) => toMinutes(s.startTime) > currMin);
    if (upcoming) {
      const diff = toMinutes(upcoming.startTime) - currMin;
      return {
        text: `Next: ${upcoming.title} in ${formatDuration(diff)}`,
        subject: upcoming.subject,
      };
    }
    return null;
  }, [activeSlots, engineSlots, now]);

  const recalcDayLog = useCallback(
    (
      prev: Record<string, DayCompletionLog>,
      dateISO: string,
      nextCompletedIds: string[],
      nextIncompleteIds: string[],
      nextLoggedMap: Record<string, number>,
    ): Record<string, DayCompletionLog> => {
      const dow = getDayOfWeek(parseISODateLocal(dateISO));
      const resolver = {
        anchor: fridayAnchorRef.current,
        overrides: fridayOverridesRef.current,
      };
      const daySlots = slotsRef.current.filter((s) => {
        if (s.isUnscheduled) return false;
        if (s.specificDateISO) return s.specificDateISO === dateISO;
        return s.day === dow && isSlotActiveOnDate(s, resolver, dateISO);
      });

      const prevDateISO = addDaysISO(dateISO, -1);
      const prevDow = getDayOfWeek(parseISODateLocal(prevDateISO));
      const prevLog = prev[prevDateISO];
      const prevCompletedIds = prevLog?.completedSlotIds ?? [];
      const prevIncompleteIds = prevLog?.incompleteSlotIds ?? [];
      const prevLoggedMap = prevLog?.loggedMinutesBySlot ?? {};
      const carryoverSlots = slotsRef.current.filter((s) => {
        if (s.isUnscheduled) return false;
        const matchesPrev = s.specificDateISO
          ? s.specificDateISO === prevDateISO
          : s.day === prevDow && isSlotActiveOnDate(s, resolver, prevDateISO);
        return matchesPrev && getSlotMidnightSplitMinutes(s).spansMidnight;
      });

      let plannedMinutes = 0;
      let selfMinutes = 0;
      let classMinutes = 0;
      let schoolMinutes = 0;
      let completedMinutes = 0;

      for (const s of daySlots) {
        const { day1Mins } = getSlotMidnightSplitMinutes(s);
        plannedMinutes += day1Mins;

        let credited = 0;
        if (nextCompletedIds.includes(s.id)) {
          credited = day1Mins;
        } else if (nextIncompleteIds.includes(s.id) && nextLoggedMap[s.id]) {
          credited = allocateSlotChronologicalMinutes(s, nextLoggedMap[s.id]).day1Credited;
        }
        if (credited > 0) {
          completedMinutes += credited;
          if (isSchoolSlot(s)) schoolMinutes += credited;
          else if (s.category === 'class') classMinutes += credited;
          else selfMinutes += credited;
        }
      }

      for (const s of carryoverSlots) {
        const { day2Mins } = getSlotMidnightSplitMinutes(s);
        plannedMinutes += day2Mins;

        let credited = 0;
        if (prevCompletedIds.includes(s.id)) {
          credited = day2Mins;
        } else if (prevIncompleteIds.includes(s.id) && prevLoggedMap[s.id]) {
          credited = allocateSlotChronologicalMinutes(s, prevLoggedMap[s.id]).day2Credited;
        }
        if (credited > 0) {
          completedMinutes += credited;
          if (isSchoolSlot(s)) schoolMinutes += credited;
          else if (s.category === 'class') classMinutes += credited;
          else selfMinutes += credited;
        }
      }

      return {
        ...prev,
        [dateISO]: {
          dateISO,
          completedSlotIds: nextCompletedIds,
          incompleteSlotIds: nextIncompleteIds,
          loggedMinutesBySlot: nextLoggedMap,
          plannedMinutes,
          completedMinutes,
          tasksTotal: daySlots.length,
          tasksDone: daySlots.filter((s) => nextCompletedIds.includes(s.id)).length,
          selfMinutes,
          classMinutes,
          schoolMinutes,
        },
      };
    },
    [],
  );

  const handleToggleSlotComplete = useCallback(
    (dateISO: string, slotId: string) => {
      const wasCompleted = (dailyLogsRef.current[dateISO]?.completedSlotIds ?? []).includes(slotId);
      const becameCompleted = !wasCompleted;

      setDailyLogs((prev) => {
        const cur = prev[dateISO];
        const existingCompleted = cur?.completedSlotIds ?? [];
        const existingIncomplete = cur?.incompleteSlotIds ?? [];
        const existingLoggedMap = { ...(cur?.loggedMinutesBySlot ?? {}) };

        const isRemoving = existingCompleted.includes(slotId);
        const nextCompleted = isRemoving
          ? existingCompleted.filter((id) => id !== slotId)
          : [...existingCompleted, slotId];
        const nextIncomplete = existingIncomplete.filter((id) => id !== slotId);
        if (!isRemoving) {
          delete existingLoggedMap[slotId];
        }

        const step1 = recalcDayLog(prev, dateISO, nextCompleted, nextIncomplete, existingLoggedMap);
        const toggledSlot = slotsRef.current.find((s) => s.id === slotId);
        if (toggledSlot && getSlotMidnightSplitMinutes(toggledSlot).spansMidnight) {
          const nextDateISO = addDaysISO(dateISO, 1);
          const nextDayCur = step1[nextDateISO];
          return recalcDayLog(
            step1,
            nextDateISO,
            nextDayCur?.completedSlotIds ?? [],
            nextDayCur?.incompleteSlotIds ?? [],
            nextDayCur?.loggedMinutesBySlot ?? {},
          );
        }
        return step1;
      });

      const completedSlot = slotsRef.current.find((s) => s.id === slotId);
      const checkInKey = `${dateISO}::${slotId}`;
      const entityKey = `slot:${checkInKey}`;

      if (completedSlot) {
        const isRescue = Boolean(completedSlot.isRescueSlot);
        const computedSlotReward = computeSlotReward(completedSlot, missedItemsRef.current);
        const fullXp = computedSlotReward.xp;
        const fullCry = computedSlotReward.cry;

        if (becameCompleted) {
          const resolver = fridayAnchorRef.current
            ? { anchor: fridayAnchorRef.current, overrides: fridayOverridesRef.current }
            : ('bio-week' as const);
          const existingSelfMinsBefore = computeDatePureMinutes(
            dateISO,
            slotsRef.current,
            dailyLogsRef.current,
            papersRef.current,
            resolver,
          ).selfMins;
          const baseCashUsd = computeSlotCashPreview(
            completedSlot,
            missedItemsRef.current,
            existingSelfMinsBefore,
          );
          const prevTier = wealthRef.current.currentTierId;
          let actualCashCredited = baseCashUsd;

          setWealth((prev) => {
            if (prev.rewardedSources[entityKey]) return prev;
            const res = recordWealthEvent(prev, {
              sourceKey: entityKey,
              category: 'study_earning',
              title: isRescue
                ? completedSlot.doubleOrNothing
                  ? `2× Rescue Victory: ${completedSlot.title}`
                  : `Rescue Comeback: ${completedSlot.title}`
                : `Completed: ${completedSlot.title}`,
              amountUsd: baseCashUsd,
              dateISO,
              exchangeRateSnapshot: fxRateRef.current.usdToLkr,
              eligibleForStreakMultiplier: true,
              streakDays: progressionRef.current.streakDays,
              overtime2x: isFocusRushActive(progressionRef.current),
            });
            actualCashCredited = res.appliedAmountUsd > 0 ? res.appliedAmountUsd : baseCashUsd;
            const nextTier = res.nextState.currentTierId;
            if (nextTier !== prevTier) {
              const tierSpec = getWealthTierById(nextTier);
              pendingBannerRef.current = {
                text: `Tier Upgraded: ${tierSpec.name}!`,
                tone: 'promo',
                subtext: `+${formatUsdFull(actualCashCredited)} earned · Net Worth ${formatUsdCompact(computeNetWorthUsd(res.nextState))}`,
                haptic: 'success',
              };
            } else {
              pendingBannerRef.current = {
                text: `${completedSlot.title} (+${formatUsdFull(actualCashCredited)})`,
                tone: 'win',
              };
            }
            return res.nextState;
          });

          setProgression((prev) => {
            const existingCheckIn = prev.checkIns[checkInKey];
            const entities = prev.rewardedEntities ?? {};
            const alreadyRewarded = entities[entityKey];

            if (alreadyRewarded || (existingCheckIn && existingCheckIn.outcome !== 'split')) {
              return prev;
            }

            const doubleBonusXp = isRescue && completedSlot.doubleOrNothing ? 40 : 0;
            const xpToAdd =
              (existingCheckIn?.outcome === 'split'
                ? Math.max(5, fullXp - existingCheckIn.xpDelta)
                : fullXp) + doubleBonusXp;
            const prevPartialCry =
              existingCheckIn?.outcome === 'split'
                ? crystalsFromXp(existingCheckIn.xpDelta)
                : 0;
            const cryToAdd =
              existingCheckIn?.outcome === 'split'
                ? Math.max(2, fullCry - prevPartialCry)
                : fullCry;

            const label = isRescue
              ? completedSlot.doubleOrNothing
                ? `2× Rescue Victory: ${completedSlot.title}`
                : `Rescue Comeback: ${completedSlot.title}`
              : existingCheckIn?.outcome === 'split'
                ? `Finished Split: ${completedSlot.title}`
                : `Done: ${completedSlot.title}`;
            const tone: ProgressLogEntry['tone'] = isRescue ? 'comeback' : 'gain';

            const res = applyProgressDelta(prev, xpToAdd, cryToAdd, label, tone);
            const actualXp = res.next.xp - prev.xp;
            const actualCry = res.next.crystals - prev.crystals;
            const gainedXp = actualXp > 0 ? actualXp : xpToAdd;
            const gainedCry = actualCry > 0 ? actualCry : cryToAdd;

            const prevPartialXp =
              existingCheckIn?.outcome === 'split' ? existingCheckIn.xpDelta : 0;
            const checkInRecord: SlotCheckInEntry = {
              key: checkInKey,
              dateISO,
              slotId,
              outcome: 'completed',
              xpDelta: prevPartialXp + gainedXp,
              resolvedAtMs: Date.now(),
            };

            return {
              ...res.next,
              redemptionWins: isRescue ? (res.next.redemptionWins ?? 0) + 1 : res.next.redemptionWins,
              checkIns: { ...res.next.checkIns, [checkInKey]: checkInRecord },
              rewardedEntities: {
                ...(res.next.rewardedEntities ?? entities),
                [entityKey]: { xp: gainedXp, cry: gainedCry },
              },
            };
          });

          // Build completed slot set reflecting this toggle for linked task/missed sync
          const completedIdsAcrossLogs = new Set<string>();
          for (const [dIso, log] of Object.entries(dailyLogsRef.current)) {
            for (const sid of log?.completedSlotIds ?? []) {
              if (!(dIso === dateISO && !becameCompleted && sid === slotId)) {
                completedIdsAcrossLogs.add(sid);
              }
            }
          }
          if (becameCompleted) {
            completedIdsAcrossLogs.add(slotId);
          }

          if (completedSlot.linkedTaskId) {
            const linkedTask = tasksRef.current.find((t) => t.id === completedSlot.linkedTaskId);
            if (linkedTask) {
              const linkedTaskSlots = slotsRef.current.filter(
                (s) => s.linkedTaskId === linkedTask.id,
              );
              const doneAfter = linkedTaskSlots.filter((s) =>
                completedIdsAcrossLogs.has(s.id),
              ).length;
              const prevPct =
                linkedTaskSlots.length > 0
                  ? Math.round(((doneAfter - 1) / linkedTaskSlots.length) * 100)
                  : 0;
              const nextPct =
                linkedTaskSlots.length > 0
                  ? Math.round((doneAfter / linkedTaskSlots.length) * 100)
                  : 0;
              const crossedMilestone = [25, 50, 75, 100].find(
                (m) => prevPct < m && nextPct >= m,
              );
              if (crossedMilestone && linkedTaskSlots.length >= 2) {
                showLeagueBanner(
                  `${crossedMilestone}% Series Milestone · ${linkedTask.title}`,
                  'promo',
                  crossedMilestone === 100
                    ? 'Every session conquered — Series Boss defeated!'
                    : `${doneAfter}/${linkedTaskSlots.length} sessions locked in`,
                );
              }

              const allTaskSlotsDone =
                linkedTaskSlots.length > 0 &&
                linkedTaskSlots.every((s) => completedIdsAcrossLogs.has(s.id));
              const taskChecklist = linkedTask.checklist ?? [];
              const checklistReady =
                taskChecklist.length === 0 || taskChecklist.every((c) => c.done);

              if (linkedTask.status === 'active' && allTaskSlotsDone && checklistReady) {
                const taskReward = computeTaskReward(linkedTask, { alreadySlotRewarded: true });
                syncEntityReward(
                  `task:${linkedTask.id}`,
                  true,
                  taskReward.xp,
                  taskReward.cry,
                  `Task Wrap-Up: ${linkedTask.title}`,
                  'gain',
                  true,
                );
                setTasks((prev) =>
                  prev.map((t) => (t.id === linkedTask.id ? { ...t, status: 'completed' } : t)),
                );
                if (linkedTask.kind === 'paper-review' && linkedTask.linkedPaperId) {
                  setPapers((prev) =>
                    prev.map((p) =>
                      p.id === linkedTask.linkedPaperId ? { ...p, reviewStatus: 'reviewed' } : p,
                    ),
                  );
                }
              }
            }
          }

          if (completedSlot.linkedMissedId) {
            const linkedMissed = missedItemsRef.current.find(
              (m) => m.id === completedSlot.linkedMissedId,
            );
            if (linkedMissed && linkedMissed.status === 'active') {
              const linkedMissedSlots = slotsRef.current.filter(
                (s) => s.linkedMissedId === linkedMissed.id,
              );
              const allMissedSlotsDone =
                linkedMissedSlots.length > 0 &&
                linkedMissedSlots.every((s) => completedIdsAcrossLogs.has(s.id));
              const speed =
                linkedMissed.category === 'recording' ? linkedMissed.playbackSpeed ?? 1 : 1;
              const effectiveTotalMins = Math.max(
                15,
                Math.round(linkedMissed.estimatedMins / speed),
              );
              const completedMins = linkedMissedSlots.reduce((acc, s) => {
                if (completedIdsAcrossLogs.has(s.id)) {
                  return acc + getEffectiveDurationMinutes(s);
                }
                return acc;
              }, 0);

              if (allMissedSlotsDone || completedMins >= effectiveTotalMins) {
                const mReward = computeMissedItemReward(linkedMissed, {
                  alreadySlotRewarded: true,
                });
                syncEntityReward(
                  `missed:${linkedMissed.id}`,
                  true,
                  mReward.xp,
                  mReward.cry,
                  `Cleared Backlog: ${linkedMissed.title}`,
                  'gain',
                  true,
                );
                setMissedItems((prev) =>
                  prev.map((m) => (m.id === linkedMissed.id ? { ...m, status: 'covered' } : m)),
                );
              }
            }
          }
        } else {
          // Unticking a slot: reverse slot cash & XP cleanly so user can re-tick accurately
          setWealth((prev) => {
            const existing = prev.rewardedSources[entityKey];
            if (!existing) return prev;
            pendingBannerRef.current = {
              text: `Undid: ${completedSlot.title} (-${formatUsdFull(existing.amountUsd)})`,
              tone: 'loss',
            };
            return reverseWealthSource(
              prev,
              entityKey,
              completedSlot.title,
              fxRateRef.current.usdToLkr,
              dateISO,
            );
          });

          setProgression((prev) => {
            const entities = prev.rewardedEntities ?? {};
            const recorded = entities[entityKey];
            if (!recorded) return prev;

            const res = applyProgressDelta(
              prev,
              -recorded.xp,
              -recorded.cry,
              `Undid Slot: ${completedSlot.title}`,
              'reversal',
            );
            const nextEntities = { ...(res.next.rewardedEntities ?? entities) };
            delete nextEntities[entityKey];

            const nextCheckIns = { ...res.next.checkIns };
            if (nextCheckIns[checkInKey]?.outcome === 'completed') {
              delete nextCheckIns[checkInKey];
            }

            return {
              ...res.next,
              checkIns: nextCheckIns,
              rewardedEntities: nextEntities,
            };
          });

          if (completedSlot.linkedTaskId) {
            const linkedTask = tasksRef.current.find((t) => t.id === completedSlot.linkedTaskId);
            if (linkedTask && linkedTask.status === 'completed') {
              const taskReward = computeTaskReward(linkedTask, { alreadySlotRewarded: true });
              syncEntityReward(
                `task:${linkedTask.id}`,
                false,
                taskReward.xp,
                taskReward.cry,
                `Task Wrap-Up: ${linkedTask.title}`,
                'reversal',
                true,
              );
              setTasks((prev) =>
                prev.map((t) => (t.id === linkedTask.id ? { ...t, status: 'active' } : t)),
              );
              if (linkedTask.kind === 'paper-review' && linkedTask.linkedPaperId) {
                setPapers((prev) =>
                  prev.map((p) =>
                    p.id === linkedTask.linkedPaperId ? { ...p, reviewStatus: 'needs-review' } : p,
                  ),
                );
              }
            }
          }

          if (completedSlot.linkedMissedId) {
            const linkedMissed = missedItemsRef.current.find(
              (m) => m.id === completedSlot.linkedMissedId,
            );
            if (linkedMissed && linkedMissed.status === 'covered') {
              const mReward = computeMissedItemReward(linkedMissed, {
                alreadySlotRewarded: true,
              });
              syncEntityReward(
                `missed:${linkedMissed.id}`,
                false,
                mReward.xp,
                mReward.cry,
                `Cleared Backlog: ${linkedMissed.title}`,
                'reversal',
                true,
              );
              setMissedItems((prev) =>
                prev.map((m) => (m.id === linkedMissed.id ? { ...m, status: 'active' } : m)),
              );
            }
          }
        }
      }
    },
    [recalcDayLog, showLeagueBanner, syncEntityReward],
  );

  const handleMarkSlotIncomplete = useCallback(
    (dateISO: string, slotId: string, partialMinutes: number) => {
      setDailyLogs((prev) => {
        const cur = prev[dateISO];
        const nextCompleted = (cur?.completedSlotIds ?? []).filter((id) => id !== slotId);
        const existingIncomplete = cur?.incompleteSlotIds ?? [];
        const nextIncomplete = existingIncomplete.includes(slotId)
          ? existingIncomplete
          : [...existingIncomplete, slotId];
        const nextLoggedMap = {
          ...(cur?.loggedMinutesBySlot ?? {}),
          [slotId]: Math.max(0, partialMinutes),
        };

        const step1 = recalcDayLog(prev, dateISO, nextCompleted, nextIncomplete, nextLoggedMap);
        const targetSlot = slotsRef.current.find((s) => s.id === slotId);
        if (targetSlot && getSlotMidnightSplitMinutes(targetSlot).spansMidnight) {
          const nextDateISO = addDaysISO(dateISO, 1);
          const nextDayCur = step1[nextDateISO];
          return recalcDayLog(
            step1,
            nextDateISO,
            nextDayCur?.completedSlotIds ?? [],
            nextDayCur?.incompleteSlotIds ?? [],
            nextDayCur?.loggedMinutesBySlot ?? {},
          );
        }
        return step1;
      });
    },
    [recalcDayLog],
  );

  const resolveDateISOForSlotDay = useCallback((day: TimetableSlot['day']): string => {
    const week = getCurrentWeekDays(new Date());
    return week.find((w) => w.day === day)?.dateISO ?? getTodayISO();
  }, []);

  const handleAddSlot = useCallback((newSlot: TimetableSlot, triggerReviseLoop?: boolean) => {
    const normalized = isSchoolSlot(newSlot)
      ? { ...newSlot, autoBlock: false, isSchool: true }
      : newSlot;
    setSlots((prev) => [...prev, normalized]);
    if (triggerReviseLoop && normalized.category === 'class' && !isSchoolSlot(normalized)) {
      setReviseLoopClassSlot(normalized);
    }
  }, []);

  const handleUpdateSlot = useCallback(
    (updatedSlot: TimetableSlot) => {
      const normalized = isSchoolSlot(updatedSlot)
        ? { ...updatedSlot, autoBlock: false, isSchool: true }
        : updatedSlot;
      const prevSlot = slotsRef.current.find((s) => s.id === normalized.id);
      if (prevSlot) {
        const prevMap = new Map(
          collectChecklistLeafStates(prevSlot.checklist).map((entry) => [entry.key, entry.done]),
        );
        for (const entry of collectChecklistLeafStates(normalized.checklist)) {
          const wasDone = prevMap.get(entry.key);
          if (wasDone !== undefined && wasDone !== entry.done) {
            syncEntityReward(
              `chk-slot:${normalized.id}:${entry.key}`,
              entry.done,
              XP_VALUES.checklistSubItem,
              CRYSTAL_VALUES.checklistSubItem,
              `Step: ${entry.label}`,
              'gain',
              false,
              ACADEMIC_PAYOUTS_USD.subtaskItem,
            );
          }
        }
      }
      setSlots((prev) =>
        prev.map((slot) => (slot.id === normalized.id ? normalized : slot)),
      );
    },
    [syncEntityReward],
  );

  const handleDeleteSlot = useCallback((slotId: string) => {
    const deletedSlot = slotsRef.current.find((s) => s.id === slotId);
    const remaining = slotsRef.current.filter((s) => s.id !== slotId);
    setSlots(remaining);

    if (deletedSlot?.linkedTaskId) {
      const stillHasSlots = remaining.some((s) => s.linkedTaskId === deletedSlot.linkedTaskId);
      if (!stillHasSlots) {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === deletedSlot.linkedTaskId && t.deadlineISO
              ? { ...t, deadlineISO: undefined }
              : t,
          ),
        );
      }
    }

    if (deletedSlot?.linkedMissedId) {
      const stillHasSlots = remaining.some((s) => s.linkedMissedId === deletedSlot.linkedMissedId);
      if (!stillHasSlots) {
        setMissedItems((prev) =>
          prev.map((m) =>
            m.id === deletedSlot.linkedMissedId && m.deadlineISO
              ? { ...m, deadlineISO: undefined }
              : m,
          ),
        );
      }
    }

    if (deletedSlot?.category === 'class') {
      setTasks((prev) =>
        prev.map((t) =>
          t.kind === 'revision-loop' &&
          t.sourceClassSlotId === deletedSlot.id &&
          t.recurrencePattern &&
          t.recurrencePattern !== 'none'
            ? { ...t, recurrencePattern: 'none' }
            : t,
        ),
      );
    }
  }, []);

  const handleResetCleanSchedule = useCallback(() => {
    const baseline = buildCleanDefaultClassSlots(getTodayISO());
    setSlots(baseline);
  }, []);

  const handleChangeFridayModeForWeek = useCallback(
    (weekMondayISO: string, mode: FridayWeekMode) => {
      const autoMode = resolveFridayModeForWeek(weekMondayISO, CANONICAL_FRIDAY_ANCHOR, {});
      setFridayAnchor(CANONICAL_FRIDAY_ANCHOR);
      setFridayOverrides((prev) => {
        const next = { ...prev };
        if (mode === autoMode) {
          delete next[weekMondayISO];
        } else {
          next[weekMondayISO] = mode;
        }
        return next;
      });
    },
    [],
  );

  const handleResetFridayOverrideForWeek = useCallback((weekMondayISO: string) => {
    setFridayOverrides((prev) => {
      const next = { ...prev };
      delete next[weekMondayISO];
      return next;
    });
  }, []);

  const handleSkipSlotForDate = useCallback((slotId: string, dateISO: string) => {
    setSlots((prev) =>
      prev.map((slot) => {
        if (slot.id !== slotId) return slot;
        const existing = slot.skippedDates ?? [];
        if (existing.includes(dateISO)) return slot;
        return { ...slot, skippedDates: [...existing, dateISO] };
      }),
    );
  }, []);

  const handleRestoreSkippedSlotForDate = useCallback((slotId: string, dateISO: string) => {
    setSlots((prev) =>
      prev.map((slot) => {
        if (slot.id !== slotId || !slot.skippedDates) return slot;
        return {
          ...slot,
          skippedDates: slot.skippedDates.filter((d) => d !== dateISO),
        };
      }),
    );
  }, []);

  const handleMoveRecurringSlotOneWeekOnly = useCallback(
    (
      sourceSlot: TimetableSlot,
      fromDateISO: string,
      newDay: DayOfWeek,
      newDateISO: string,
      newStartTime: string,
      newEndTime: string,
    ) => {
      setSlots((prev) => {
        const updated = prev.map((s) => {
          if (s.id !== sourceSlot.id) return s;
          const skipped = s.skippedDates ?? [];
          return skipped.includes(fromDateISO)
            ? s
            : { ...s, skippedDates: [...skipped, fromDateISO] };
        });
        const movedOvernight = toExtendedEndMinutes(newStartTime, newEndTime) > 1440;
        const movedCopy: TimetableSlot = {
          ...sourceSlot,
          id: `slot-move-${Date.now()}`,
          day: newDay,
          specificDateISO: newDateISO,
          startTime: newStartTime,
          endTime: newEndTime,
          allowOvernight: movedOvernight ? true : sourceSlot.allowOvernight,
          skippedDates: undefined,
          weekPattern: undefined,
          expiresAtISO: undefined,
        };
        return [...updated, movedCopy];
      });
    },
    [],
  );

  const handleApproveReviseLoop = useCallback(
    (
      classSlot: TimetableSlot,
      stages: Partial<Record<RevisionStage, SlotSuggestion>>,
    ) => {
      const resolver = fridayAnchorRef.current
        ? { anchor: fridayAnchorRef.current, overrides: fridayOverridesRef.current }
        : ('bio-week' as const);
      const cycleStartISO = resolveClassCycleStartISO(classSlot, resolver, liveTodayISO);
      const cycleEndISO = addDaysISO(cycleStartISO, 6);
      const cycleDatesByDay = new Map<DayOfWeek, string>();
      for (let offset = 0; offset < 7; offset++) {
        const dISO = addDaysISO(cycleStartISO, offset);
        cycleDatesByDay.set(getDayOfWeek(parseISODateLocal(dISO)), dISO);
      }

      const loopFamily = tasksRef.current.filter(
        (t) => t.kind === 'revision-loop' && t.sourceClassSlotId === classSlot.id,
      );
      const existingLoop = loopFamily.find((t) => t.status === 'active') ?? null;
      const rootLoop =
        loopFamily.find((t) => !t.parentSeriesId) ?? loopFamily[0] ?? null;
      const rootSeriesId = rootLoop?.parentSeriesId ?? rootLoop?.id;
      const maxOcc =
        loopFamily.length > 0
          ? Math.max(1, ...loopFamily.map((f) => f.occurrenceIndex ?? 1))
          : 0;
      const nextOcc = existingLoop ? existingLoop.occurrenceIndex ?? Math.max(1, maxOcc) : maxOcc + 1;
      const baseTs = Date.now();
      const loopTaskId = existingLoop?.id ?? `task-loop-${baseTs}`;

      const loopRecurrence = classSlot.specificDateISO
        ? ('none' as const)
        : classSlot.weekPattern === 'biweekly'
          ? ('biweekly' as const)
          : classSlot.weekPattern === 'week-a'
            ? ('week-a' as const)
            : classSlot.weekPattern === 'week-b'
              ? ('week-b' as const)
              : ('weekly' as const);

      const stageNames: Record<RevisionStage, string> = {
        r1: 'Fresh Spark',
        r2: '24h Recall',
        r3: 'Fade Guard',
        r4: 'Pre-Class Lock',
      };
      const stageLabels: Record<RevisionStage, string> = {
        r1: 'Fresh Spark (+0d)',
        r2: '24h Recall (+1d)',
        r3: 'Fade Guard (+4d)',
        r4: 'Pre-Class Lock (+6d)',
      };
      const stageAction: Record<RevisionStage, string> = {
        r1: 'Same Day · Fresh Spark quick recall',
        r2: 'Next Day · 24h Recall active review',
        r3: 'Day +4 · Fade Guard problem recall',
        r4: 'Day +6 · Pre-Class Lock synthesis',
      };

      const stageOrder: RevisionStage[] = (['r1', 'r2', 'r3', 'r4'] as RevisionStage[]).filter(
        (st) => Boolean(stages[st]),
      );
      if (stageOrder.length === 0) {
        setReviseLoopClassSlot(null);
        return;
      }

      const newReviseSlots: TimetableSlot[] = stageOrder.map((stage, idx) => {
        const sug = stages[stage]!;
        const sugDateValid =
          Boolean(sug.dateISO) &&
          getDayOfWeek(parseISODateLocal(sug.dateISO!)) === sug.day &&
          sug.dateISO! >= cycleStartISO &&
          sug.dateISO! <= cycleEndISO;
        const concreteDateISO = sugDateValid
          ? sug.dateISO!
          : (cycleDatesByDay.get(sug.day) ?? sug.dateISO ?? cycleStartISO);
        const dur = Math.max(15, getDurationMinutes(sug.startTime, sug.endTime));
        return {
          id: `slot-rev-${classSlot.id}-${stage}-${baseTs + idx}`,
          day: sug.day,
          specificDateISO: concreteDateISO,
          startTime: sug.startTime,
          endTime: sug.endTime,
          category: 'self-study',
          sessionKind: 'revision',
          subject: classSlot.subject,
          unitId: classSlot.unitId,
          title: `${stageNames[stage]} · ${classSlot.title}`,
          subtitle: stageLabels[stage],
          autoBlock: sug.autoBlock,
          mode: 'online',
          travelBeforeMins: 0,
          travelAfterMins: 0,
          plannedDurationMins: dur,
          deadlineISO: cycleEndISO,
          linkedTaskId: loopTaskId,
          revisionStage: stage,
          seriesDayIndex: idx + 1,
          seriesOrder: idx + 1,
          sourceClassSlotId: classSlot.id,
          isUnscheduled: false,
          isCompleted: false,
          checklist: [
            {
              id: `chk-${stage}-${baseTs + idx}`,
              text: `${stageAction[stage]} (${dur}m)`,
              done: false,
            },
          ],
        };
      });

      const passCount = newReviseSlots.length;
      const totalMins = newReviseSlots.reduce(
        (sum, s) => sum + (s.plannedDurationMins ?? 40),
        0,
      );
      const avgSessionMins = Math.max(15, Math.round(totalMins / Math.max(1, passCount)));

      setSlots((prev) => [
        ...prev.filter((s) => {
          if (!(s.sourceClassSlotId === classSlot.id && s.revisionStage)) return true;
          if (s.isCompleted) return true;
          if (existingLoop && s.linkedTaskId === existingLoop.id) return false;
          if (
            !existingLoop &&
            (!s.specificDateISO ||
              (s.specificDateISO >= cycleStartISO && s.specificDateISO <= cycleEndISO))
          ) {
            return false;
          }
          return true;
        }),
        ...newReviseSlots,
      ]);

      if (!existingLoop) {
        const titleSuffix = nextOcc > 1 ? ` #${nextOcc}` : '';
        const loopTask: StudyTask = {
          id: loopTaskId,
          title: `${classSlot.title} · Recall Cadence${titleSuffix}`,
          subject: classSlot.subject,
          unitId: classSlot.unitId,
          kind: 'revision-loop',
          plannedDays: passCount,
          sourceClassSlotId: classSlot.id,
          sourceClassTitle: classSlot.title,
          defaultSessionMins: avgSessionMins,
          targetMinutes: totalMins,
          cycleWeekISO: cycleStartISO,
          deadlineISO: cycleEndISO,
          recurrencePattern: loopRecurrence,
          parentSeriesId: rootSeriesId,
          occurrenceIndex: nextOcc,
          importance: 'medium',
          checklist: [],
          notes: `1-Week ${passCount}-Pass Recall (${formatShortDateISO(cycleStartISO)}–${formatShortDateISO(cycleEndISO)}) linked to ${classSlot.day} ${classSlot.title}`,
          status: 'active',
          order: tasksRef.current.length,
          createdAtISO: liveTodayISO,
          autoBlockDefault: classSlot.autoBlock,
        };
        setTasks((prev) => [...prev, loopTask]);
      } else {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === existingLoop.id
              ? {
                  ...t,
                  title: `${classSlot.title} · Recall Cadence${(existingLoop.occurrenceIndex ?? 1) > 1 ? ` #${existingLoop.occurrenceIndex}` : ''}`,
                  plannedDays: passCount,
                  defaultSessionMins: avgSessionMins,
                  targetMinutes: totalMins,
                  cycleWeekISO: cycleStartISO,
                  deadlineISO: cycleEndISO,
                  recurrencePattern: existingLoop.recurrencePattern ?? loopRecurrence,
                  notes: `1-Week ${passCount}-Pass Recall (${formatShortDateISO(cycleStartISO)}–${formatShortDateISO(cycleEndISO)}) linked to ${classSlot.day} ${classSlot.title}`,
                }
              : t,
          ),
        );
      }

      setReviseLoopClassSlot(null);
    },
    [liveTodayISO],
  );

  const handleAddTask = useCallback((task: StudyTask) => {
    setTasks((prev) => [...prev, task]);
  }, []);

  const handleUpdateTask = useCallback(
    (updated: StudyTask) => {
      const prevTask = tasksRef.current.find((t) => t.id === updated.id);
      if (prevTask) {
        if (prevTask.status !== updated.status) {
          const alreadySlotRewarded = hasCompletedSlotForTask(updated.id);
          const taskReward = computeTaskReward(updated, { alreadySlotRewarded });
          syncEntityReward(
            `task:${updated.id}`,
            updated.status === 'completed',
            taskReward.xp,
            taskReward.cry,
            taskReward.isWrapUp ? `Task Wrap-Up: ${updated.title}` : `Task Done: ${updated.title}`,
          );
        }

        // Universal XP for Planner checklist tasks & nested sub-tasks
        const prevMap = new Map(
          collectChecklistLeafStates(prevTask.checklist).map((entry) => [entry.key, entry.done]),
        );
        for (const entry of collectChecklistLeafStates(updated.checklist)) {
          const wasDone = prevMap.get(entry.key);
          if (wasDone !== undefined && wasDone !== entry.done) {
            syncEntityReward(
              `chk:${updated.id}:${entry.key}`,
              entry.done,
              XP_VALUES.checklistSubItem,
              CRYSTAL_VALUES.checklistSubItem,
              `Step: ${entry.label}`,
              'gain',
              false,
              ACADEMIC_PAYOUTS_USD.subtaskItem,
            );
          }
        }
      }

      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      if (updated.kind === 'paper-review' && updated.linkedPaperId) {
        setPapers((prev) =>
          prev.map((p) =>
            p.id === updated.linkedPaperId
              ? {
                  ...p,
                  reviewStatus: updated.status === 'completed' ? 'reviewed' : 'needs-review',
                  mistakesChecklist: updated.checklist,
                }
              : p,
          ),
        );
      }
    },
    [hasCompletedSlotForTask, syncEntityReward],
  );

  const handleDeleteTask = useCallback((taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    setSlots((prev) => prev.filter((s) => s.linkedTaskId !== taskId));
    setPapers((prev) =>
      prev.map((p) =>
        p.linkedReviewTaskId === taskId ? { ...p, linkedReviewTaskId: undefined } : p,
      ),
    );
  }, []);

  const handleReorderTasks = useCallback((orderedIds: string[]) => {
    setTasks((prev) =>
      prev.map((t) => {
        const nextOrder = orderedIds.indexOf(t.id);
        return nextOrder >= 0 ? { ...t, order: nextOrder } : t;
      }),
    );
  }, []);

  const handleApproveSuggestedSlot = useCallback(
    (task: StudyTask, sug: SlotSuggestion) => {
      const targetDate = sug.dateISO ?? resolveDateISOForSlotDay(sug.day);
      const durMins = Math.max(15, getDurationMinutes(sug.startTime, sug.endTime));
      const existingQueued = slotsRef.current.find(
        (s) =>
          (sug.targetSessionId && s.id === sug.targetSessionId) ||
          (s.linkedTaskId === task.id &&
            s.isUnscheduled &&
            sug.seriesDayIndex !== undefined &&
            (s.seriesOrder === sug.seriesDayIndex || s.seriesDayIndex === sug.seriesDayIndex)),
      );

      if (existingQueued) {
        setSlots((prev) =>
          prev.map((s) =>
            s.id === existingQueued.id
              ? {
                  ...s,
                  isUnscheduled: false,
                  day: sug.day,
                  specificDateISO: targetDate,
                  startTime: sug.startTime,
                  endTime: sug.endTime,
                  autoBlock: sug.autoBlock,
                  plannedDurationMins: durMins,
                }
              : s,
          ),
        );
        return;
      }

      const linkedCount = slotsRef.current.filter((s) => s.linkedTaskId === task.id).length;
      const nextOrder = sug.seriesDayIndex ?? linkedCount + 1;
      const totalDays = Math.max(1, task.plannedDays ?? 1, nextOrder);
      const dayTag = `Session ${nextOrder}/${totalDays}`;
      const kindFallback =
        task.kind === 'homework'
          ? task.sourceClassTitle
            ? `Homework · ${task.sourceClassTitle}`
            : 'Class Homework'
          : task.kind === 'missed'
            ? task.sourceClassTitle
              ? `Missed · ${task.sourceClassTitle}`
              : 'Missed Catch-Up'
            : sug.reason;
      const newSlot: TimetableSlot = {
        id: `slot-task-${Date.now()}`,
        day: sug.day,
        specificDateISO: targetDate,
        startTime: sug.startTime,
        endTime: sug.endTime,
        category: task.kind === 'missed' ? 'class' : 'self-study',
        sessionKind: task.kind === 'missed' ? 'recording' : 'study',
        subject: task.subject,
        unitId: task.unitId,
        title: totalDays === 1 ? task.title : `${task.title} · Session ${nextOrder}`,
        subtitle: `${dayTag} · ${kindFallback || 'Series'}`,
        autoBlock: sug.autoBlock,
        mode: 'online',
        travelBeforeMins: 0,
        travelAfterMins: 0,
        plannedDurationMins: durMins,
        linkedTaskId: task.id,
        revisionStage: sug.revisionStage,
        seriesDayIndex: nextOrder,
        seriesOrder: nextOrder,
      };
      setSlots((prev) => [...prev, newSlot]);
    },
    [resolveDateISOForSlotDay],
  );

  const handleApproveSuggestedSlotsBatch = useCallback(
    (task: StudyTask, suggestions: SlotSuggestion[]) => {
      if (suggestions.length === 0) return;
      const baseTs = Date.now();
      const totalDays = Math.max(
        1,
        task.plannedDays ?? 1,
        ...suggestions.map((s, i) => s.seriesDayIndex ?? i + 1),
      );
      setSlots((prev) => {
        const next = [...prev];
        suggestions.forEach((sug, idx) => {
          const targetDate = sug.dateISO ?? resolveDateISOForSlotDay(sug.day);
          const dayNum = sug.seriesDayIndex ?? idx + 1;
          const durMins = Math.max(15, getDurationMinutes(sug.startTime, sug.endTime));
          const existingIdx = next.findIndex(
            (s) =>
              (sug.targetSessionId && s.id === sug.targetSessionId) ||
              (s.linkedTaskId === task.id &&
                !s.isCompleted &&
                (s.seriesOrder === dayNum || s.seriesDayIndex === dayNum)),
          );
          if (existingIdx >= 0) {
            next[existingIdx] = {
              ...next[existingIdx],
              isUnscheduled: false,
              day: sug.day,
              specificDateISO: targetDate,
              startTime: sug.startTime,
              endTime: sug.endTime,
              autoBlock: sug.autoBlock,
              plannedDurationMins: durMins,
            };
          } else {
            const kindLabel =
              task.kind === 'homework'
                ? task.sourceClassTitle
                  ? `Homework · ${task.sourceClassTitle}`
                  : 'Class Homework'
                : task.kind === 'missed'
                  ? task.sourceClassTitle
                    ? `Missed · ${task.sourceClassTitle}`
                    : 'Missed Catch-Up'
                  : 'Series';
            next.push({
              id: `slot-task-${baseTs}-${idx}`,
              day: sug.day,
              specificDateISO: targetDate,
              startTime: sug.startTime,
              endTime: sug.endTime,
              category: task.kind === 'missed' ? 'class' : 'self-study',
              sessionKind: task.kind === 'missed' ? 'recording' : 'study',
              subject: task.subject,
              unitId: task.unitId,
              title: totalDays === 1 ? task.title : `${task.title} · Session ${dayNum}`,
              subtitle: `Session ${dayNum}/${totalDays} · ${kindLabel}`,
              autoBlock: sug.autoBlock,
              mode: 'online',
              travelBeforeMins: 0,
              travelAfterMins: 0,
              plannedDurationMins: durMins,
              linkedTaskId: task.id,
              revisionStage: sug.revisionStage,
              seriesDayIndex: dayNum,
              seriesOrder: dayNum,
            });
          }
        });
        return next;
      });
    },
    [resolveDateISOForSlotDay],
  );

  const handleUnscheduleSlot = useCallback((slotId: string) => {
    setSlots((prev) =>
      prev.map((s) => {
        if (s.id !== slotId) return s;
        const dur = Math.max(
          15,
          s.plannedDurationMins ?? getEffectiveDurationMinutes(s),
        );
        return {
          ...s,
          isUnscheduled: true,
          specificDateISO: undefined,
          plannedDurationMins: dur,
        };
      }),
    );
  }, []);

  const handleUnscheduleSlots = useCallback(
    (slotIds: string[]) => {
      if (slotIds.length === 0) return;
      const idSet = new Set(slotIds);
      pushUndo(`Unscheduled ${slotIds.length} session${slotIds.length === 1 ? '' : 's'}`);
      setSlots((prev) =>
        prev.map((s) => {
          if (!idSet.has(s.id)) return s;
          const dur = Math.max(
            15,
            s.plannedDurationMins ?? getEffectiveDurationMinutes(s),
          );
          return {
            ...s,
            isUnscheduled: true,
            specificDateISO: undefined,
            plannedDurationMins: dur,
          };
        }),
      );
      showLeagueBanner(
        `Moved ${slotIds.length} session${slotIds.length === 1 ? '' : 's'} to queue`,
        'promo',
      );
    },
    [pushUndo, showLeagueBanner],
  );

  const handleToggleQueuedSessionComplete = useCallback(
    (slotId: string) => {
      const target = slotsRef.current.find((s) => s.id === slotId);
      if (!target) return;
      const nextDone = !target.isCompleted;
      const reward = computeSlotReward(target, missedItemsRef.current);
      const cashUsd = computeSlotCashPreview(target, missedItemsRef.current, 0);
      syncEntityReward(
        `queued:${target.id}`,
        nextDone,
        reward.xp,
        reward.cry,
        `${target.title}`,
        'gain',
        false,
        cashUsd,
      );
      setSlots((prev) =>
        prev.map((s) => (s.id === slotId ? { ...s, isCompleted: nextDone } : s)),
      );
    },
    [syncEntityReward],
  );

  const handleLinkSlotToSeries = useCallback(
    (slotId: string, seriesId: string | null) => {
      const targetSlot = slotsRef.current.find((s) => s.id === slotId);
      if (!targetSlot) return;
      const prevSeriesId = targetSlot.linkedTaskId;

      if (!seriesId) {
        // Detach to standalone
        setSlots((prev) => {
          const updated = prev.map((s) =>
            s.id === slotId
              ? {
                  ...s,
                  linkedTaskId: undefined,
                  seriesDayIndex: undefined,
                  seriesOrder: undefined,
                }
              : s,
          );
          if (!prevSeriesId) return updated;
          const remaining = updated
            .filter((s) => s.linkedTaskId === prevSeriesId)
            .sort((a, b) => (a.seriesOrder ?? a.seriesDayIndex ?? 999) - (b.seriesOrder ?? b.seriesDayIndex ?? 999));
          const orderMap = new Map(remaining.map((s, idx) => [s.id, idx + 1]));
          return updated.map((s) => {
            const nextOrd = orderMap.get(s.id);
            return nextOrd ? { ...s, seriesOrder: nextOrd, seriesDayIndex: nextOrd } : s;
          });
        });
        if (prevSeriesId) {
          const remainingCount = Math.max(
            1,
            slotsRef.current.filter((s) => s.linkedTaskId === prevSeriesId && s.id !== slotId).length,
          );
          setTasks((prev) =>
            prev.map((t) =>
              t.id === prevSeriesId ? { ...t, plannedDays: remainingCount } : t,
            ),
          );
        }
        return;
      }

      const targetSeries = tasksRef.current.find((t) => t.id === seriesId);
      if (!targetSeries) return;
      const existingCount = slotsRef.current.filter(
        (s) => s.linkedTaskId === seriesId && s.id !== slotId,
      ).length;
      const nextOrd = existingCount + 1;

      setSlots((prev) =>
        prev.map((s) =>
          s.id === slotId
            ? {
                ...s,
                linkedTaskId: seriesId,
                seriesOrder: nextOrd,
                seriesDayIndex: nextOrd,
                unitId: s.unitId ?? targetSeries.unitId,
              }
            : s,
        ),
      );
      setTasks((prev) =>
        prev.map((t) =>
          t.id === seriesId
            ? { ...t, plannedDays: Math.max(t.plannedDays ?? 1, nextOrd) }
            : t,
        ),
      );
    },
    [],
  );

  const handleAddMissed = useCallback((item: MissedLessonItem) => {
    setMissedItems((prev) => [...prev, item]);
  }, []);

  const handleUpdateMissed = useCallback(
    (updated: MissedLessonItem) => {
      const prevItem = missedItemsRef.current.find((m) => m.id === updated.id);
      if (prevItem && prevItem.status !== updated.status) {
        const alreadySlotRewarded = hasCompletedSlotForMissed(updated.id);
        const mReward = computeMissedItemReward(updated, { alreadySlotRewarded });
        syncEntityReward(
          `missed:${updated.id}`,
          updated.status === 'covered',
          mReward.xp,
          mReward.cry,
          mReward.isWrapUp ? `Cleared Backlog: ${updated.title}` : `Caught Up: ${updated.title}`,
        );
      }
      setMissedItems((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    },
    [hasCompletedSlotForMissed, syncEntityReward],
  );

  const handleDeleteMissed = useCallback((id: string) => {
    setMissedItems((prev) => prev.filter((m) => m.id !== id));
    setSlots((prev) => prev.filter((s) => s.linkedMissedId !== id));
  }, []);

  const handleApproveMissedSlots = useCallback(
    (item: MissedLessonItem, sugs: SlotSuggestion[]) => {
      const catLabel = item.category === 'recording' ? 'Missed Rec' : 'Missed HW';
      const newSlots: TimetableSlot[] = sugs.map((sug, i) => ({
        id: `slot-missed-${Date.now() + i}`,
        day: sug.day,
        specificDateISO: sug.dateISO ?? resolveDateISOForSlotDay(sug.day),
        startTime: sug.startTime,
        endTime: sug.endTime,
        category: 'self-study',
        subject: item.subject,
        unitId: item.unitId,
        title: `${catLabel} · ${item.title}`,
        subtitle: sug.reason,
        autoBlock: sug.autoBlock,
        mode: 'online',
        travelBeforeMins: 0,
        travelAfterMins: 0,
        linkedMissedId: item.id,
      }));
      setSlots((prev) => [...prev, ...newSlots]);
    },
    [resolveDateISOForSlotDay],
  );

  const handleToggleUnitCovered = useCallback(
    (unitId: string) => {
      const becameCovered = !unitCoveredMapRef.current[unitId];
      const unit = findSyllabusUnit(unitId);
      setUnitCoveredMap((prev) => ({ ...prev, [unitId]: !prev[unitId] }));
      syncEntityReward(
        `unit:${unitId}`,
        becameCovered,
        XP_VALUES.unitCovered,
        CRYSTAL_VALUES.unitCovered,
        unit ? `Mastered ${unit.code}` : 'Syllabus Unit Covered',
        'gain',
        false,
        ACADEMIC_PAYOUTS_USD.syllabusUnit,
      );
    },
    [syncEntityReward],
  );

  const handleAddPaper = useCallback(
    (entry: PaperEntry) => {
      setPapers((prev) => [...prev, entry]);
      const pReward = computePaperLogReward(entry);
      const cashUsd =
        ACADEMIC_PAYOUTS_USD.paperBase +
        (entry.combinedPercent >= 75 ? ACADEMIC_PAYOUTS_USD.paperDistinctionBonus : 0);
      syncEntityReward(
        `paperlog:${entry.id}`,
        true,
        pReward.xp,
        pReward.cry,
        pReward.highScoreBonus
          ? `Distinction Paper (${entry.combinedPercent}%): ${entry.paperName}`
          : `Logged Paper: ${entry.paperName}`,
        'gain',
        false,
        cashUsd,
      );
    },
    [syncEntityReward],
  );

  const handleUpdatePaper = useCallback((updated: PaperEntry) => {
    setPapers((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  }, []);

  const handleDeletePaper = useCallback((paperId: string) => {
    setPapers((prev) => prev.filter((p) => p.id !== paperId));
    setTasks((prev) =>
      prev.map((t) =>
        t.linkedPaperId === paperId ? { ...t, linkedPaperId: undefined } : t,
      ),
    );
  }, []);

  const handleStartManualLock = useCallback((durationMinutes: number) => {
    const untilMs = Date.now() + durationMinutes * 60 * 1000;
    setManualLockUntil(untilMs);
    saveManualLockUntil(untilMs);
    syncNativeBlockerAndAlarms(nativeWeekSlotsRef.current, untilMs);
  }, []);

  const openPlannerTask = useCallback(
    (taskId: string) => {
      setFocusedTaskId(taskId);
      handleSelectTab('planner');
    },
    [handleSelectTab],
  );

  const handleConvertSlotToSeries = useCallback(
    (slot: TimetableSlot) => {
      if (slot.linkedTaskId) {
        openPlannerTask(slot.linkedTaskId);
        return;
      }
      const dur = Math.max(
        30,
        slot.plannedDurationMins ?? getEffectiveDurationMinutes(slot),
      );
      const baseTs = Date.now();
      const newTaskId = `series-from-slot-${baseTs}`;
      const mappedKind: StudyTask['kind'] =
        slot.taskKind === 'homework'
          ? 'homework'
          : slot.taskKind === 'missed' || slot.sessionKind === 'recording'
            ? 'missed'
            : 'task';
      const createdTask: StudyTask = {
        id: newTaskId,
        title: slot.title,
        subject: slot.subject,
        unitId: slot.unitId,
        kind: mappedKind,
        plannedDays: 2,
        sourceClassSlotId: slot.sourceClassSlotId,
        defaultSessionMins: dur,
        deadlineISO: slot.deadlineISO,
        importance: slot.importance ?? 'medium',
        checklist: [],
        notes:
          slot.notes ??
          (slot.subtitle && slot.subtitle !== 'Focused revision block' ? slot.subtitle : ''),
        status: 'active',
        order: tasksRef.current.length,
        createdAtISO: getTodayISO(),
        autoBlockDefault: slot.autoBlock,
      };
      const followUpSession: TimetableSlot = {
        id: `session-${newTaskId}-d2`,
        day: slot.day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        category: slot.category,
        sessionKind: slot.sessionKind ?? (slot.category === 'class' ? 'live' : 'study'),
        subject: slot.subject,
        unitId: slot.unitId,
        title: `${slot.title} · Part 2`,
        subtitle: 'Session 2/2',
        autoBlock: slot.autoBlock,
        mode: 'online',
        travelBeforeMins: 0,
        travelAfterMins: 0,
        linkedTaskId: newTaskId,
        seriesDayIndex: 2,
        seriesOrder: 2,
        isUnscheduled: true,
        plannedDurationMins: dur,
        importance: slot.importance,
        deadlineISO: slot.deadlineISO,
      };
      setTasks((prev) => [...prev, createdTask]);
      setSlots((prev) => [
        ...prev.map((s) =>
          s.id === slot.id
            ? {
                ...s,
                linkedTaskId: newTaskId,
                seriesDayIndex: 1,
                seriesOrder: 1,
                plannedDurationMins: dur,
              }
            : s,
        ),
        followUpSession,
      ]);
      openPlannerTask(newTaskId);
    },
    [openPlannerTask],
  );

  const handleCreateOrOpenReviewTask = useCallback(
    (entry: PaperEntry, openPlanner = true) => {
      const existing = tasks.find(
        (t) => t.id === entry.linkedReviewTaskId || t.linkedPaperId === entry.id,
      );
      const weakNames = (entry.weakUnitIds ?? [])
        .map((id) => findSyllabusUnit(id))
        .filter(Boolean)
        .map((u) => `${u!.code}: ${u!.title}`)
        .join(', ');

      const defaultChecklist: StudyChecklistItem[] =
        (entry.mistakesChecklist && entry.mistakesChecklist.length > 0
          ? entry.mistakesChecklist
          : [
              {
                id: `rev-c1-${Date.now()}`,
                text: `Re-solve wrong MCQs & Part II questions (${entry.paperName})`,
                done: false,
              },
              {
                id: `rev-c2-${Date.now() + 1}`,
                text: weakNames ? `Review weak units: ${weakNames}` : 'Write mistake notes & key formulas',
                done: false,
              },
            ]);

      if (existing) {
        const nextTask: StudyTask = {
          ...existing,
          title: `Review: ${entry.paperName}`,
          subject: entry.subject,
          unitId: entry.weakUnitIds?.[0] ?? existing.unitId,
          checklist:
            entry.mistakesChecklist && entry.mistakesChecklist.length > 0
              ? entry.mistakesChecklist
              : existing.checklist,
          notes: weakNames
            ? `Weak units: ${weakNames}${entry.note ? ` · ${entry.note}` : ''}`
            : existing.notes,
          status: entry.reviewStatus === 'reviewed' ? 'completed' : 'active',
        };
        setTasks((prev) => prev.map((t) => (t.id === existing.id ? nextTask : t)));
        setPapers((prev) =>
          prev.map((p) =>
            p.id === entry.id
              ? {
                  ...p,
                  linkedReviewTaskId: existing.id,
                  reviewStatus: p.reviewStatus === 'reviewed' ? 'reviewed' : 'needs-review',
                }
              : p,
          ),
        );
        if (openPlanner) openPlannerTask(existing.id);
        return;
      }

      const taskId = `task-rev-${Date.now()}`;
      const newTask: StudyTask = {
        id: taskId,
        title: `Review: ${entry.paperName}`,
        subject: entry.subject,
        kind: 'paper-review',
        linkedPaperId: entry.id,
        unitId: entry.weakUnitIds?.[0],
        defaultSessionMins: 60,
        importance: entry.combinedPercent < 65 ? 'urgent' : 'high',
        checklist: defaultChecklist,
        notes: [
          `Score: ${entry.combinedPercent}% (${entry.date})`,
          weakNames ? `Weak units: ${weakNames}` : '',
          entry.note ?? '',
        ]
          .filter(Boolean)
          .join(' · '),
        status: entry.reviewStatus === 'reviewed' ? 'completed' : 'active',
        order: tasks.length,
        createdAtISO: getTodayISO(),
        autoBlockDefault: true,
      };
      setTasks((prev) => [...prev, newTask]);
      setPapers((prev) =>
        prev.map((p) =>
          p.id === entry.id
            ? {
                ...p,
                linkedReviewTaskId: taskId,
                reviewStatus: p.reviewStatus === 'reviewed' ? 'reviewed' : 'needs-review',
              }
            : p,
        ),
      );
      if (openPlanner) openPlannerTask(taskId);
    },
    [tasks, openPlannerTask],
  );

  const handleToggleReviewStatus = useCallback(
    (entry: PaperEntry) => {
      const nextStatus = entry.reviewStatus === 'reviewed' ? 'needs-review' : 'reviewed';
      haptics.tick();

      const chainUnlocked = isAbilityActive(progressionRef.current, 'review_chain_radar');
      const fastDays = diffDaysISO(getTodayISO(), entry.date);
      const isFast = chainUnlocked && Math.abs(fastDays) <= 2;
      const revReward = computePaperReviewReward(isFast);

      const revCash = isFast
        ? Math.round(ACADEMIC_PAYOUTS_USD.paperReviewBase * 1.5)
        : ACADEMIC_PAYOUTS_USD.paperReviewBase;

      syncEntityReward(
        `review:${entry.id}`,
        nextStatus === 'reviewed',
        revReward.xp,
        revReward.cry,
        isFast ? `1.5× Fast Review: ${entry.paperName}` : `Reviewed: ${entry.paperName}`,
        'gain',
        false,
        revCash,
      );

      setPapers((prev) =>
        prev.map((p) => (p.id === entry.id ? { ...p, reviewStatus: nextStatus } : p)),
      );
      setTasks((prev) =>
        prev.map((t) =>
          t.id === entry.linkedReviewTaskId || t.linkedPaperId === entry.id
            ? { ...t, status: nextStatus === 'reviewed' ? 'completed' : 'active' }
            : t,
        ),
      );
    },
    [syncEntityReward],
  );

  const handleToggleTaskComplete = useCallback(
    (taskId: string) => {
      const target = tasksRef.current.find((t) => t.id === taskId);
      if (!target) return;
      const nextStatus = target.status === 'completed' ? 'active' : 'completed';
      const alreadySlotRewarded = hasCompletedSlotForTask(target.id);
      const taskReward = computeTaskReward(target, { alreadySlotRewarded });

      syncEntityReward(
        `task:${target.id}`,
        nextStatus === 'completed',
        taskReward.xp,
        taskReward.cry,
        taskReward.isWrapUp ? `Task Wrap-Up: ${target.title}` : `Task Done: ${target.title}`,
      );

      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t)),
      );
      if (target.kind === 'paper-review' && target.linkedPaperId) {
        setPapers((prev) =>
          prev.map((p) =>
            p.id === target.linkedPaperId
              ? { ...p, reviewStatus: nextStatus === 'completed' ? 'reviewed' : 'needs-review' }
              : p,
          ),
        );
      }
    },
    [hasCompletedSlotForTask, syncEntityReward],
  );

  const handleToggleMissedCovered = useCallback(
    (missedId: string) => {
      const target = missedItemsRef.current.find((m) => m.id === missedId);
      if (!target) return;
      const nextStatus = target.status === 'covered' ? 'active' : 'covered';
      const alreadySlotRewarded = hasCompletedSlotForMissed(target.id);
      const mReward = computeMissedItemReward(target, { alreadySlotRewarded });
      syncEntityReward(
        `missed:${target.id}`,
        nextStatus === 'covered',
        mReward.xp,
        mReward.cry,
        mReward.isWrapUp ? `Cleared Backlog: ${target.title}` : `Caught Up: ${target.title}`,
      );
      setMissedItems((prev) =>
        prev.map((m) => (m.id === missedId ? { ...m, status: nextStatus } : m)),
      );
    },
    [hasCompletedSlotForMissed, syncEntityReward],
  );

  // Wealth Centre Currency, Assets, Upgrades & Active Powers
  const handleChangeCurrencyMode = useCallback(
    (mode: CurrencyDisplayMode) => {
      setGlobalCurrencyConfig(mode, fxRateRef.current.usdToLkr, true);
      setWealth((prev) => ({ ...prev, currencyMode: mode }));
      if ((mode === 'lkr' || mode === 'dual') && fxRateRef.current.usdToLkr === null) {
        void handleRefreshFx();
      }
    },
    [handleRefreshFx],
  );

  const handleUpdateKavindiSalary = useCallback((usd: number) => {
    const clean = Math.max(25, Math.min(25_000, Math.round(usd || 25)));
    setKavindiProfile((prev) => {
      const next = { ...prev, dailySalaryUsd: clean };
      kavindiProfileRef.current = next;
      return next;
    });
  }, []);

  const handleToggleKavindiAutoPay = useCallback(() => {
    setKavindiProfile((prev) => {
      const next = { ...prev, autoPayDaily: !prev.autoPayDaily };
      kavindiProfileRef.current = next;
      return next;
    });
  }, []);

  const handlePayKavindiSalary = useCallback((): { ok: boolean; message: string } => {
    const curWealth = wealthRef.current;
    const curKavindi = kavindiProfileRef.current;
    const res = applyKavindiPayrollTransaction({
      wealth: curWealth,
      kavindi: curKavindi,
      amountUsd: curKavindi.dailySalaryUsd,
      kind: 'daily_salary',
      dateISO: liveTodayISO,
      exchangeRateSnapshot: fxRateRef.current.usdToLkr,
    });
    if (!res.ok) {
      const msg = res.reason ?? 'Unable to process daily salary';
      showLeagueBanner('Salary Payout Skipped', 'loss', msg);
      return { ok: false, message: msg };
    }
    wealthRef.current = res.nextWealth;
    kavindiProfileRef.current = res.nextKavindi;
    setWealth(res.nextWealth);
    setKavindiProfile(res.nextKavindi);
    const msg = `Paid ${curKavindi.fullName} ${formatUsdFull(curKavindi.dailySalaryUsd)} daily salary.`;
    showLeagueBanner(
      `Paid ${curKavindi.fullName} ${formatUsdCompact(curKavindi.dailySalaryUsd)}`,
      'win',
      `Kavindi Net Worth: ${formatUsdCompact(res.nextKavindi.netWorthUsd)}`,
    );
    return { ok: true, message: msg };
  }, [liveTodayISO, showLeagueBanner]);

  const handleGiveKavindiBonus = useCallback(
    (amountUsd: number): { ok: boolean; message: string } => {
      const clean = Math.max(0, Math.round(amountUsd));
      const curWealth = wealthRef.current;
      const curKavindi = kavindiProfileRef.current;
      const res = applyKavindiPayrollTransaction({
        wealth: curWealth,
        kavindi: curKavindi,
        amountUsd: clean,
        kind: 'bonus',
        dateISO: liveTodayISO,
        exchangeRateSnapshot: fxRateRef.current.usdToLkr,
        note: 'Appreciation bonus from executive dashboard',
      });
      if (!res.ok) {
        const msg = res.reason ?? 'Unable to send bonus';
        showLeagueBanner('Bonus Declined', 'loss', msg);
        return { ok: false, message: msg };
      }
      wealthRef.current = res.nextWealth;
      kavindiProfileRef.current = res.nextKavindi;
      setWealth(res.nextWealth);
      setKavindiProfile(res.nextKavindi);
      const msg = `Sent ${formatUsdFull(clean)} bonus to ${curKavindi.fullName}!`;
      showLeagueBanner(
        `Sent ${formatUsdCompact(clean)} Bonus to ${curKavindi.fullName}`,
        'promo',
        `Kavindi Net Worth: ${formatUsdCompact(res.nextKavindi.netWorthUsd)}`,
      );
      return { ok: true, message: msg };
    },
    [liveTodayISO, showLeagueBanner],
  );

  const handlePurchaseVehicle = useCallback(
    (vehicle: VehicleCatalogItem) => {
      const res = purchaseVehicleAsset(wealthRef.current, vehicle, fxRateRef.current.usdToLkr);
      if (!res.ok) {
        showLeagueBanner('Insufficient Liquid Cash', 'loss', `Need ${formatUsdFull(vehicle.priceUsd)}`);
        return;
      }
      setWealth(res.nextState);
      haptics.success();
      showLeagueBanner(
        `Purchased ${vehicle.year} ${vehicle.brand} ${vehicle.model}!`,
        'promo',
        `Added to your Portfolio Garage · -${formatUsdCompact(vehicle.priceUsd)}`,
      );
    },
    [showLeagueBanner],
  );

  const handlePurchaseLuxury = useCallback(
    (item: LuxuryMarketplaceItem) => {
      const res = purchaseLuxuryAsset(wealthRef.current, item, fxRateRef.current.usdToLkr);
      if (!res.ok) {
        showLeagueBanner('Insufficient Liquid Cash', 'loss', `Need ${formatUsdFull(item.priceUsd)}`);
        return;
      }
      setWealth(res.nextState);
      haptics.success();
      showLeagueBanner(
        `Acquired ${item.name}!`,
        'promo',
        `${item.category} added to Portfolio · -${formatUsdCompact(item.priceUsd)}`,
      );
    },
    [showLeagueBanner],
  );

  const handleSellAsset = useCallback(
    (instanceId: string) => {
      const target = wealthRef.current.ownedAssets.find((a) => a.instanceId === instanceId);
      const res = sellOwnedAsset(wealthRef.current, instanceId, fxRateRef.current.usdToLkr);
      if (!res.ok || !target) return;
      setWealth(res.nextState);
      haptics.tick();
      showLeagueBanner(
        `Sold ${target.name} (+${formatUsdCompact(res.proceedsUsd)})`,
        'win',
        'Proceeds deposited into Liquid Cash',
      );
    },
    [showLeagueBanner],
  );

  const handleSetFeaturedAsset = useCallback((instanceId: string) => {
    setWealth((prev) => ({ ...prev, featuredAssetInstanceId: instanceId }));
  }, []);

  const handleToggleWishlist = useCallback((catalogId: string) => {
    setWealth((prev) => {
      const exists = prev.wishlistIds.includes(catalogId);
      return {
        ...prev,
        wishlistIds: exists
          ? prev.wishlistIds.filter((id) => id !== catalogId)
          : [...prev.wishlistIds, catalogId],
      };
    });
  }, []);

  const handleTransferToReserve = useCallback(
    (amountUsd: number) => {
      const safe = Math.max(0, Math.round(amountUsd));
      if (safe <= 0 || wealthRef.current.liquidCashUsd < safe) return;
      const res = recordWealthEvent(wealthRef.current, {
        category: 'sovereign_reserve',
        title: 'Allocated Capital to Sovereign Reserve',
        subtitle: 'Generates Monday Dividend yields at $25M+ Zenith tier',
        amountUsd: -safe,
        exchangeRateSnapshot: fxRateRef.current.usdToLkr,
      });
      setWealth({
        ...res.nextState,
        reservedEndowmentUsd: res.nextState.reservedEndowmentUsd + safe,
      });
      haptics.success();
      showLeagueBanner(`Reserved ${formatUsdCompact(safe)}`, 'promo', 'Protected in Sovereign Reserve');
    },
    [showLeagueBanner],
  );

  const handleUnlockAbility = useCallback(
    (abilityId: AbilityId) => {
      const costUsd = WEALTH_ABILITY_COSTS_USD[abilityId];
      const label = WEALTH_ABILITY_LABELS[abilityId];
      if (progressionRef.current.unlockedAbilities[abilityId]) return;
      if (wealthRef.current.liquidCashUsd < costUsd) {
        showLeagueBanner('Insufficient Liquid Cash', 'loss', `Need ${formatUsdFull(costUsd)}`);
        return;
      }

      const res = recordWealthEvent(wealthRef.current, {
        category: 'ability_purchase',
        title: `Unlocked Study Upgrade · ${label.name}`,
        amountUsd: -costUsd,
        exchangeRateSnapshot: fxRateRef.current.usdToLkr,
      });
      setWealth(res.nextState);
      setProgression((prev) => ({
        ...prev,
        unlockedAbilities: { ...prev.unlockedAbilities, [abilityId]: true },
        streakShieldCharges:
          abilityId === 'streak_shield' ? prev.streakShieldCharges + 1 : prev.streakShieldCharges,
        focusRushCharges:
          abilityId === 'focus_rush' ? prev.focusRushCharges + 2 : prev.focusRushCharges,
      }));
      haptics.success();
      showLeagueBanner(`Unlocked ${label.name}!`, 'promo', `-${formatUsdFull(costUsd)}`);
    },
    [showLeagueBanner],
  );

  const handleBuyCharge = useCallback(
    (abilityId: 'streak_shield' | 'focus_rush') => {
      if (!isAbilityActive(progressionRef.current, abilityId)) return;
      const costUsd = abilityId === 'streak_shield' ? 12_000 : 10_000;
      if (wealthRef.current.liquidCashUsd < costUsd) return;

      const label = abilityId === 'streak_shield' ? 'Streak Insurance Charge' : '2× Overtime Charge';
      const res = recordWealthEvent(wealthRef.current, {
        category: 'ability_purchase',
        title: `Purchased ${label}`,
        amountUsd: -costUsd,
        exchangeRateSnapshot: fxRateRef.current.usdToLkr,
      });
      setWealth(res.nextState);
      setProgression((prev) => ({
        ...prev,
        streakShieldCharges:
          abilityId === 'streak_shield' ? prev.streakShieldCharges + 1 : prev.streakShieldCharges,
        focusRushCharges:
          abilityId === 'focus_rush' ? prev.focusRushCharges + 1 : prev.focusRushCharges,
      }));
      haptics.tick();
      showLeagueBanner(`Added +1 ${label}`, 'win', `-${formatUsdFull(costUsd)}`);
    },
    [showLeagueBanner],
  );

  const handleActivateFocusRush = useCallback(
    (durationMinutes: 60 | 90) => {
      const nowMs = Date.now();
      const canActivate =
        isAbilityActive(progressionRef.current, 'focus_rush') &&
        (progressionRef.current.focusRushCharges > 0 ||
          progressionRef.current.focusRushUntilMs > nowMs);
      if (!canActivate) return;

      const baseStart = Math.max(nowMs, progressionRef.current.focusRushUntilMs);
      const nextUntil = baseStart + durationMinutes * 60 * 1000;
      const alreadyLive = progressionRef.current.focusRushUntilMs > nowMs;

      setProgression((prev) => ({
        ...prev,
        focusRushCharges: alreadyLive ? prev.focusRushCharges : Math.max(0, prev.focusRushCharges - 1),
        focusRushUntilMs: nextUntil,
      }));

      handleStartManualLock(durationMinutes);
      showLeagueBanner(
        `2× Overtime Mode Active (${durationMinutes}m)`,
        'promo',
        'All study completions earn Double Cash Payouts',
      );
    },
    [handleStartManualLock, showLeagueBanner],
  );

  const handleBuyVaultArtifact = useCallback(
    (artifactId: VaultArtifactId) => {
      const spec = VAULT_ARTIFACTS.find((a) => a.id === artifactId);
      if (!spec) return;
      if (progressionRef.current.ownedArtifacts?.[artifactId]) {
        setProgression((prev) => ({ ...prev, equippedArtifact: artifactId }));
        return;
      }
      const costUsd = getCosmeticPriceUsd(spec.costCrystals);
      if (wealthRef.current.liquidCashUsd < costUsd) return;

      const res = recordWealthEvent(wealthRef.current, {
        category: 'cosmetic_purchase',
        title: `Desk Relic · ${spec.name}`,
        amountUsd: -costUsd,
        exchangeRateSnapshot: fxRateRef.current.usdToLkr,
      });
      setWealth(res.nextState);
      setProgression((prev) => ({
        ...prev,
        ownedArtifacts: { ...(prev.ownedArtifacts ?? {}), [artifactId]: true },
        equippedArtifact: artifactId,
      }));
      haptics.success();
      showLeagueBanner(`Acquired ${spec.name}!`, 'promo', 'Equipped on your Home desk & Crest');
    },
    [showLeagueBanner],
  );

  const handleEquipVaultArtifact = useCallback((artifactId: VaultArtifactId | null) => {
    setProgression((prev) => ({
      ...prev,
      equippedArtifact:
        artifactId && prev.ownedArtifacts?.[artifactId] ? artifactId : null,
    }));
  }, []);

  const handleBuyRingSkin = useCallback(
    (skinId: RingSkinId) => {
      const spec = RING_SKINS.find((r) => r.id === skinId);
      if (!spec) return;
      if (skinId === 'classic' || progressionRef.current.ownedRingSkins?.[skinId]) {
        setStudio((prev) => ({ ...prev, ringSkin: skinId }));
        return;
      }
      const costUsd = getCosmeticPriceUsd(spec.costCrystals);
      if (wealthRef.current.liquidCashUsd < costUsd) return;

      const res = recordWealthEvent(wealthRef.current, {
        category: 'cosmetic_purchase',
        title: `Progress Ring · ${spec.name}`,
        amountUsd: -costUsd,
        exchangeRateSnapshot: fxRateRef.current.usdToLkr,
      });
      setWealth(res.nextState);
      setProgression((prev) => ({
        ...prev,
        ownedRingSkins: { ...(prev.ownedRingSkins ?? { classic: true }), [skinId]: true },
      }));
      setStudio((prev) => ({ ...prev, ringSkin: skinId }));
      haptics.success();
      showLeagueBanner(`Unlocked & Equipped ${spec.name}!`, 'promo', `-${formatUsdFull(costUsd)}`);
    },
    [showLeagueBanner],
  );

  const handleEquipRingSkin = useCallback((skinId: RingSkinId) => {
    setStudio((prev) => ({ ...prev, ringSkin: skinId }));
  }, []);

  const handleBuyCrestFrame = useCallback(
    (frameId: CrestFrameId) => {
      const spec = CREST_FRAMES.find((f) => f.id === frameId);
      if (!spec) return;
      if (frameId === 'none' || progressionRef.current.ownedCrestFrames?.[frameId]) {
        setStudio((prev) => ({ ...prev, crestFrame: frameId }));
        return;
      }
      const costUsd = getCosmeticPriceUsd(spec.costCrystals);
      if (wealthRef.current.liquidCashUsd < costUsd) return;

      const res = recordWealthEvent(wealthRef.current, {
        category: 'cosmetic_purchase',
        title: `Crest Frame · ${spec.name}`,
        amountUsd: -costUsd,
        exchangeRateSnapshot: fxRateRef.current.usdToLkr,
      });
      setWealth(res.nextState);
      setProgression((prev) => ({
        ...prev,
        ownedCrestFrames: { ...(prev.ownedCrestFrames ?? { none: true }), [frameId]: true },
      }));
      setStudio((prev) => ({ ...prev, crestFrame: frameId }));
      haptics.success();
      showLeagueBanner(`Unlocked & Equipped ${spec.name}!`, 'promo', `-${formatUsdFull(costUsd)}`);
    },
    [showLeagueBanner],
  );

  const handleEquipCrestFrame = useCallback((frameId: CrestFrameId) => {
    setStudio((prev) => ({ ...prev, crestFrame: frameId }));
  }, []);

  const handleBuyTacticalGear = useCallback(
    (gearId: 'pardon_scroll' | 'scholar_hourglass') => {
      const spec = TACTICAL_GEAR.find((g) => g.id === gearId);
      if (!spec) return;
      const curCharges =
        gearId === 'pardon_scroll'
          ? progressionRef.current.pardonScrollCharges ?? 0
          : progressionRef.current.hourglassCharges ?? 0;
      const costUsd = WEALTH_GEAR_COSTS_USD[gearId];
      if (curCharges >= spec.maxCharges || wealthRef.current.liquidCashUsd < costUsd) return;

      const gearName = gearId === 'pardon_scroll' ? 'Fine Waiver Certificate' : 'Executive Overtime Pass';
      const res = recordWealthEvent(wealthRef.current, {
        category: 'ability_purchase',
        title: `Stocked ${gearName}`,
        amountUsd: -costUsd,
        exchangeRateSnapshot: fxRateRef.current.usdToLkr,
      });
      setWealth(res.nextState);
      setProgression((prev) => ({
        ...prev,
        pardonScrollCharges:
          gearId === 'pardon_scroll' ? curCharges + 1 : prev.pardonScrollCharges ?? 0,
        hourglassCharges:
          gearId === 'scholar_hourglass' ? curCharges + 1 : prev.hourglassCharges ?? 0,
      }));
      haptics.success();
      showLeagueBanner(`Stocked +1 ${gearName}`, 'win', `-${formatUsdFull(costUsd)}`);
    },
    [showLeagueBanner],
  );

  const handleUseScholarHourglass = useCallback(() => {
    const nowMs = Date.now();
    if ((progressionRef.current.hourglassCharges ?? 0) <= 0) return;

    setProgression((prev) => {
      if ((prev.hourglassCharges ?? 0) <= 0) return prev;
      const baseStart = Math.max(nowMs, prev.focusRushUntilMs);
      const nextUntil = baseStart + 90 * 60 * 1000;
      return {
        ...prev,
        hourglassCharges: Math.max(0, (prev.hourglassCharges ?? 0) - 1),
        focusRushUntilMs: nextUntil,
      };
    });

    const bonusUsd = ACADEMIC_PAYOUTS_USD.overtimeIgniteBonus;
    const res = recordWealthEvent(wealthRef.current, {
      category: 'academic_bonus',
      title: 'Overtime Pass Ignited (90m 2× Income)',
      amountUsd: bonusUsd,
      exchangeRateSnapshot: fxRateRef.current.usdToLkr,
    });
    setWealth(res.nextState);
    handleStartManualLock(90);
    showLeagueBanner(
      `Overtime Pass Ignited! (+${formatUsdFull(bonusUsd)} · 90m 2×)`,
      'promo',
      'Double study cash active & Focus Shield locked',
    );
  }, [handleStartManualLock, showLeagueBanner]);

  const handleRunSmartGapFiller = useCallback((): { addedCount: number; message: string } => {
    if (!isAbilityActive(progressionRef.current, 'smart_gap_filler')) {
      return {
        addedCount: 0,
        message: 'Unlock Smart Gap Filler at Gold Strategist first.',
      };
    }
    const candidates = missedItems.filter(
      (m) =>
        m.status === 'active' &&
        !m.rescheduleLocked &&
        !slots.some((s) => s.linkedMissedId === m.id),
    );
    if (candidates.length === 0) {
      return {
        addedCount: 0,
        message: 'Every unscheduled missed lesson already has a Timetable slot.',
      };
    }

    let workingSlots = [...slots];
    const addedSlots: TimetableSlot[] = [];

    for (const item of candidates.slice(0, 4)) {
      const sugs = suggestSlotsForTask({
        slots: workingSlots,
        subject: item.subject,
        durationMins: Math.max(30, item.estimatedMins),
        timePreference: 'any',
        autoBlockDefault: item.autoBlockDefault,
        fridayWeekMode,
        fridayAnchor,
        fridayOverrides,
        scanWeekOffset: 0,
        deadlineISO: item.deadlineISO,
        importance: item.importance,
      });
      const best = sugs[0];
      if (!best) continue;
      const newSlot: TimetableSlot = {
        id: `slot-gap-${Date.now()}-${addedSlots.length}`,
        day: best.day,
        specificDateISO: best.dateISO ?? resolveDateISOForSlotDay(best.day),
        startTime: best.startTime,
        endTime: best.endTime,
        category: 'self-study',
        subject: item.subject,
        unitId: item.unitId,
        title: `${item.category === 'recording' ? 'Missed Rec' : 'Missed HW'} · ${item.title}`,
        subtitle: `Auto-Gap · ${best.reason}`,
        autoBlock: best.autoBlock,
        mode: 'online',
        travelBeforeMins: 0,
        travelAfterMins: 0,
        linkedMissedId: item.id,
      };
      workingSlots = [...workingSlots, newSlot];
      addedSlots.push(newSlot);
    }

    if (addedSlots.length === 0) {
      return {
        addedCount: 0,
        message: 'No open 45–90m gaps free this week — try Next Week manually.',
      };
    }

    setSlots(workingSlots);
    const msg = `Auto-slotted ${addedSlots.length} catch-up session${addedSlots.length > 1 ? 's' : ''} cleanly.`;
    showLeagueBanner(msg, 'win');
    return { addedCount: addedSlots.length, message: msg };
  }, [
    fridayAnchor,
    fridayOverrides,
    fridayWeekMode,
    missedItems,
    resolveDateISOForSlotDay,
    showLeagueBanner,
    slots,
  ]);

  // End-of-Slot Check-In Queue (scans today after endTime & yesterday evening if within anchor)
  const pendingCheckInQueue = useMemo<PendingCheckInItem[]>(() => {
    const todayStr = getTodayISO(now);
    const yesterdayStr = addDaysISO(todayStr, -1);
    const currMin = now.getHours() * 60 + now.getMinutes();
    const excusedSet = new Set(progression.excusedDateISOs ?? []);
    const queue: PendingCheckInItem[] = [];

    const checkDates: Array<{ dateISO: string; checkEndPassed: boolean }> = [];
    if (yesterdayStr >= progression.checkInAnchorISO && !excusedSet.has(yesterdayStr)) {
      checkDates.push({ dateISO: yesterdayStr, checkEndPassed: false });
    }
    if (todayStr >= progression.checkInAnchorISO && !excusedSet.has(todayStr)) {
      checkDates.push({ dateISO: todayStr, checkEndPassed: true });
    }

    for (const { dateISO, checkEndPassed } of checkDates) {
      const dow = getDayOfWeek(parseISODateLocal(dateISO));
      const daySlots = getActiveSlotsForSchedule(
        slots,
        { anchor: fridayAnchor, overrides: fridayOverrides },
        dateISO,
      ).filter((s) => (s.specificDateISO ? s.specificDateISO === dateISO : s.day === dow));
      const completedSet = new Set(dailyLogs[dateISO]?.completedSlotIds ?? []);

      for (const slot of daySlots) {
        if (slot.rescheduleLocked) continue;
        const key = `${dateISO}::${slot.id}`;
        if (progression.checkIns[key] || completedSet.has(slot.id) || dismissedCheckInKeys.has(key)) {
          continue;
        }
        const endMin = toExtendedEndMinutes(slot.startTime, slot.endTime);
        if (checkEndPassed) {
          // Today's slot: wait until the true extended end (overnight slots have endMin > 1440)
          if (currMin >= endMin) {
            queue.push({ key, dateISO, slot });
          }
        } else {
          // Yesterday's slot: if it spilled past midnight, wait until today passes its overnight end
          if (endMin <= 1440 || currMin >= endMin - 1440) {
            queue.push({ key, dateISO, slot });
          }
        }
      }
    }

    return queue;
  }, [
    dailyLogs,
    dismissedCheckInKeys,
    fridayAnchor,
    fridayOverrides,
    now,
    progression.checkInAnchorISO,
    progression.checkIns,
    progression.excusedDateISOs,
    slots,
  ]);

  const handleApplyBounceBack = useCallback(
    (payload: BounceBackApplyPayload) => {
      const excusedSet = new Set(payload.excusedDateISOs);
      const todayStr = getTodayISO(now);
      const nowMs = Date.now();

      // 1. Excuse all unlogged slots in those downtime days & protect streak
      setProgression((prev) => {
        const mergedExcused = Array.from(
          new Set([...(prev.excusedDateISOs ?? []), ...payload.excusedDateISOs]),
        ).sort();
        const nextCheckIns = { ...prev.checkIns };
        for (const dateISO of payload.excusedDateISOs) {
          const dow = getDayOfWeek(parseISODateLocal(dateISO));
          const daySlots = getActiveSlotsForSchedule(
            slotsRef.current,
            { anchor: fridayAnchor, overrides: fridayOverrides },
            dateISO,
          ).filter((s) => s.day === dow);
          const completedSet = new Set(dailyLogsRef.current[dateISO]?.completedSlotIds ?? []);
          for (const slot of daySlots) {
            const key = `${dateISO}::${slot.id}`;
            if (!nextCheckIns[key] && !completedSet.has(slot.id)) {
              nextCheckIns[key] = {
                key,
                dateISO,
                slotId: slot.id,
                outcome: 'excused',
                xpDelta: 0,
                resolvedAtMs: nowMs,
              };
            }
          }
        }

        const logEntry = {
          id: `bounce-${nowMs}`,
          timestampMs: nowMs,
          deltaXp: 0,
          deltaCrystals: 0,
          label: `Bounce-Back Reset: ${payload.excusedDateISOs.length}d excused (0 XP penalty)`,
          tone: 'comeback' as const,
        };

        return {
          ...prev,
          excusedDateISOs: mergedExcused,
          checkIns: nextCheckIns,
          history: [logEntry, ...prev.history].slice(0, 40),
        };
      });

      // 2. Skip recurring slots on excused dates & drop uncompleted one-off self-study blocks in that window
      setSlots((prev) =>
        prev
          .filter((s) => {
            if (!s.specificDateISO || !excusedSet.has(s.specificDateISO)) return true;
            const completed = dailyLogsRef.current[s.specificDateISO]?.completedSlotIds ?? [];
            return completed.includes(s.id);
          })
          .map((s) => {
            if (s.specificDateISO) return s;
            const addSkips = payload.excusedDateISOs.filter((d) => {
              const dow = getDayOfWeek(parseISODateLocal(d));
              return s.day === dow;
            });
            if (addSkips.length === 0) return s;
            return {
              ...s,
              skippedDates: Array.from(new Set([...(s.skippedDates ?? []), ...addSkips])),
            };
          }),
      );

      // 3. Add selected missed classes to Missed Work queue
      if (payload.classSlotsToCatchUp.length > 0) {
        setMissedItems((prev) => {
          const existingKeys = new Set(prev.map((m) => `${m.subject}::${m.title}`));
          const additions: MissedLessonItem[] = [];
          payload.classSlotsToCatchUp.forEach(({ slot, dateISO }, idx) => {
            const title = `${slot.title} (${formatShortDateISO(dateISO)})`;
            const dupKey = `${slot.subject}::${title}`;
            if (existingKeys.has(dupKey)) return;
            existingKeys.add(dupKey);
            const dur = getEffectiveDurationMinutes(slot);
            additions.push({
              id: `missed-bb-${nowMs}-${idx}`,
              category: 'recording',
              subject: slot.subject,
              unitId: slot.unitId,
              title,
              notes: `Added from Bounce-Back (${formatShortDateISO(dateISO)})`,
              estimatedMins: Math.max(30, dur),
              playbackSpeed: 1.5,
              deadlineISO: addDaysISO(todayStr, 5),
              importance: 'high',
              status: 'active',
              autoBlockDefault: true,
              createdAtISO: todayStr,
            });
          });
          return [...prev, ...additions];
        });
      }

      // 4. Shift overdue Series deadlines forward cleanly from Today
      if (payload.shiftOverdueTasks) {
        const shiftedDeadline = addDaysISO(todayStr, 4);
        setTasks((prev) =>
          prev.map((t) =>
            t.status === 'active' && t.deadlineISO && t.deadlineISO < todayStr
              ? { ...t, deadlineISO: shiftedDeadline }
              : t,
          ),
        );
      }

      setBounceBackOpen(false);
      showLeagueBanner(
        'Bounce-Back Applied · Slate Cleared',
        'win',
        `${payload.excusedDateISOs.length}d protected with 0 XP penalty${
          payload.classSlotsToCatchUp.length > 0
            ? ` · ${payload.classSlotsToCatchUp.length} class${payload.classSlotsToCatchUp.length > 1 ? 'es' : ''} queued`
            : ''
        }`,
      );
    },
    [fridayAnchor, fridayOverrides, now, showLeagueBanner],
  );

  const handleCheckInComplete = useCallback(
    (item: PendingCheckInItem) => {
      handleToggleSlotComplete(item.dateISO, item.slot.id);
    },
    [handleToggleSlotComplete],
  );

  const handleCheckInSplit = useCallback(
    (item: PendingCheckInItem, percentDone: number) => {
      const dur = getEffectiveDurationMinutes(item.slot);
      const doneMins = Math.max(5, Math.round((dur * percentDone) / 100));
      const remainingMins = Math.max(15, dur - doneMins);

      const fullReward = computeSlotReward(item.slot, missedItemsRef.current);
      const partXp = Math.max(6, Math.round((fullReward.xp * percentDone) / 100));
      const partCry = crystalsFromXp(partXp);
      const fullCash = computeSlotCashPreview(item.slot, missedItemsRef.current, 0);
      const partCash = Math.max(500, Math.round((fullCash * percentDone) / 100));

      handleMarkSlotIncomplete(item.dateISO, item.slot.id, doneMins);
      const splitRecord: SlotCheckInEntry = {
        key: item.key,
        dateISO: item.dateISO,
        slotId: item.slot.id,
        outcome: 'split',
        xpDelta: partXp,
        resolvedAtMs: Date.now(),
      };
      setProgression((prev) => ({
        ...prev,
        checkIns: { ...prev.checkIns, [item.key]: splitRecord },
      }));

      awardProgress(partXp, partCry, `Split (${percentDone}%): ${item.slot.title}`, 'gain', false, partCash);

      setSlotPickerState({
        payload: {
          title: `Finish: ${item.slot.title}`,
          subject: item.slot.subject,
          durationMins: remainingMins,
          autoBlockDefault: item.slot.autoBlock,
          badgeLabel: `${(SUBJECT_META[item.slot.subject] ?? SUBJECT_META.other).name} · Split Remainder (No Fine)`,
          subtitleNote: `Remaining ${percentDone}% split finish`,
        },
        onConfirm: (sug) => {
          const targetDate = sug.dateISO ?? resolveDateISOForSlotDay(sug.day);
          const followSlot: TimetableSlot = {
            id: `slot-split-${Date.now()}`,
            day: sug.day,
            specificDateISO: targetDate,
            startTime: sug.startTime,
            endTime: sug.endTime,
            category: 'self-study',
            subject: item.slot.subject,
            unitId: item.slot.unitId,
            title: `${item.slot.title} (Part 2)`,
            subtitle: `Split finish · ${sug.reason}`,
            autoBlock: sug.autoBlock,
            mode: 'online',
            travelBeforeMins: 0,
            travelAfterMins: 0,
            linkedTaskId: item.slot.linkedTaskId,
            linkedMissedId: item.slot.linkedMissedId,
          };
          setSlots((prev) => [...prev, followSlot]);
          setSlotPickerState(null);
        },
      });
    },
    [awardProgress, handleMarkSlotIncomplete, resolveDateISOForSlotDay],
  );

  const handleCheckInMissedRescue = useCallback(
    (item: PendingCheckInItem, doubleOrNothing = false) => {
      const dur = getEffectiveDurationMinutes(item.slot);
      const pen = computeSlotPenalty(item.slot, missedItemsRef.current);
      const missFine = computeMissedSlotFineUsd(item.slot, missedItemsRef.current);
      const rescueWinUsd = computeSlotCashPreview(
        { ...item.slot, isRescueSlot: true, doubleOrNothing },
        missedItemsRef.current,
        0,
      );
      const rescueRecord: SlotCheckInEntry = {
        key: item.key,
        dateISO: item.dateISO,
        slotId: item.slot.id,
        outcome: 'missed-rescued',
        xpDelta: pen.firstMissXp,
        resolvedAtMs: Date.now(),
      };
      setProgression((prev) => ({
        ...prev,
        redemptionAttempts: (prev.redemptionAttempts ?? 0) + 1,
        checkIns: { ...prev.checkIns, [item.key]: rescueRecord },
      }));
      awardProgress(pen.firstMissXp, 0, `Missed: ${item.slot.title}`, 'penalty', false, -missFine);

      setSlotPickerState({
        payload: {
          title: `Rescue: ${item.slot.title}`,
          subject: item.slot.subject,
          durationMins: Math.max(30, dur),
          autoBlockDefault: item.slot.autoBlock,
          badgeLabel: doubleOrNothing
            ? `2× Risk Rescue · +${formatUsdCompact(rescueWinUsd)} / -${formatUsdCompact(ACADEMIC_PAYOUTS_USD.doubleOrNothingLossFine)}`
            : `1-Time Rescue Slot · Final Chance (+${formatUsdCompact(rescueWinUsd)} Comeback)`,
          subtitleNote: doubleOrNothing
            ? `Double-or-Nothing wager active (+${formatUsdCompact(ACADEMIC_PAYOUTS_USD.doubleOrNothingWinBonus)} bonus / -${formatUsdCompact(ACADEMIC_PAYOUTS_USD.doubleOrNothingLossFine)} bust)`
            : 'Final Rescue chance — do not miss',
        },
        onConfirm: (sug) => {
          const targetDate = sug.dateISO ?? resolveDateISOForSlotDay(sug.day);
          const rescueSlotId = `slot-rescue-${Date.now()}`;
          const rescueSlot: TimetableSlot = {
            id: rescueSlotId,
            day: sug.day,
            specificDateISO: targetDate,
            startTime: sug.startTime,
            endTime: sug.endTime,
            category: 'self-study',
            sessionKind: item.slot.sessionKind ?? 'study',
            subject: item.slot.subject,
            unitId: item.slot.unitId,
            title: `${item.slot.title}`,
            subtitle: doubleOrNothing ? `2× Rescue · ${sug.reason}` : `1× Rescue · ${sug.reason}`,
            autoBlock: sug.autoBlock,
            mode: 'online',
            travelBeforeMins: 0,
            travelAfterMins: 0,
            linkedTaskId: item.slot.linkedTaskId,
            linkedMissedId: item.slot.linkedMissedId,
            isRescueSlot: true,
            rescueSourceKey: item.key,
            doubleOrNothing,
          };
          setSlots((prev) => [...prev, rescueSlot]);
          setProgression((prev) => {
            const existing = prev.checkIns[item.key];
            if (!existing) return prev;
            return {
              ...prev,
              checkIns: {
                ...prev.checkIns,
                [item.key]: { ...existing, rescueSlotId },
              },
            };
          });
          setSlotPickerState(null);
          showLeagueBanner(
            doubleOrNothing ? '2× Risk Rescue Armed!' : '1-Time Rescue Slot Booked!',
            'win',
            `Complete it to earn +${formatUsdCompact(rescueWinUsd)} Comeback`,
          );
        },
      });
    },
    [awardProgress, resolveDateISOForSlotDay, showLeagueBanner],
  );

  const handleCheckInMissedDrop = useCallback(
    (item: PendingCheckInItem) => {
      const pen = computeSlotPenalty(item.slot, missedItemsRef.current);
      const missFine = computeMissedSlotFineUsd(item.slot, missedItemsRef.current);
      const droppedRecord: SlotCheckInEntry = {
        key: item.key,
        dateISO: item.dateISO,
        slotId: item.slot.id,
        outcome: 'missed-dropped',
        xpDelta: pen.firstMissXp,
        resolvedAtMs: Date.now(),
      };
      setProgression((prev) => ({
        ...prev,
        checkIns: { ...prev.checkIns, [item.key]: droppedRecord },
      }));
      awardProgress(pen.firstMissXp, 0, `Dropped: ${item.slot.title}`, 'penalty', false, -missFine);
    },
    [awardProgress],
  );

  const handleCheckInDoubleBustLock = useCallback(
    (item: PendingCheckInItem) => {
      const pen = computeSlotPenalty(item.slot, missedItemsRef.current);
      const bustXp = item.slot.doubleOrNothing ? -100 : pen.doubleBustXp;
      const bustFine = item.slot.doubleOrNothing
        ? -ACADEMIC_PAYOUTS_USD.doubleOrNothingLossFine
        : -computeMissedSlotFineUsd(item.slot, missedItemsRef.current) * 2;
      const failedRecord: SlotCheckInEntry = {
        key: item.key,
        dateISO: item.dateISO,
        slotId: item.slot.id,
        outcome: 'failed-locked',
        xpDelta: bustXp,
        resolvedAtMs: Date.now(),
      };
      setProgression((prev) => ({
        ...prev,
        checkIns: { ...prev.checkIns, [item.key]: failedRecord },
      }));
      awardProgress(
        bustXp,
        0,
        item.slot.doubleOrNothing
          ? `2× Rescue Bust (-${formatUsdCompact(ACADEMIC_PAYOUTS_USD.doubleOrNothingLossFine)}): ${item.slot.title}`
          : `Rescue Failed (Locked): ${item.slot.title}`,
        'penalty',
        false,
        bustFine,
      );
      setSlots((prev) =>
        prev.map((s) => (s.id === item.slot.id ? { ...s, rescheduleLocked: true } : s)),
      );
      if (item.slot.linkedMissedId) {
        setMissedItems((prev) =>
          prev.map((m) =>
            m.id === item.slot.linkedMissedId ? { ...m, rescheduleLocked: true } : m,
          ),
        );
      }
    },
    [awardProgress],
  );

  const handleCheckInUsePardonScroll = useCallback((item: PendingCheckInItem) => {
    setProgression((prev) => {
      if ((prev.pardonScrollCharges ?? 0) <= 0) return prev;
      const excusedRecord: SlotCheckInEntry = {
        key: item.key,
        dateISO: item.dateISO,
        slotId: item.slot.id,
        outcome: 'missed-dropped',
        xpDelta: 0,
        resolvedAtMs: Date.now(),
      };
      const entry: ProgressLogEntry = {
        id: `pardon-${Date.now()}`,
        timestampMs: Date.now(),
        deltaXp: 0,
        deltaCrystals: 0,
        label: `Fine Waiver: Excused ${item.slot.title} ($0 penalty)`,
        tone: 'shop',
      };
      pendingBannerRef.current = {
        text: 'Fine Waiver Used — $0 Penalty!',
        tone: 'win',
        subtext: `${item.slot.title} cleared cleanly`,
        haptic: 'success',
      };
      return {
        ...prev,
        pardonScrollCharges: Math.max(0, (prev.pardonScrollCharges ?? 0) - 1),
        checkIns: { ...prev.checkIns, [item.key]: excusedRecord },
        history: [entry, ...prev.history].slice(0, 40),
      };
    });
  }, []);

  const handleDismissCheckInsForNow = useCallback(() => {
    setDismissedCheckInKeys((prev) => {
      const next = new Set(prev);
      pendingCheckInQueue.forEach((it) => next.add(it.key));
      return next;
    });
  }, [pendingCheckInQueue]);

  const handleRequestSlotPicker = useCallback(
    (
      payload: SmartSlotPickerPayload,
      onConfirm: (sug: SlotSuggestion) => void,
      onConfirmBatch?: (sugs: SlotSuggestion[]) => void,
    ) => {
      setSlotPickerState({
        payload,
        onConfirm: (sug) => {
          onConfirm(sug);
          setSlotPickerState(null);
        },
        onConfirmBatch: onConfirmBatch
          ? (sugs) => {
              onConfirmBatch(sugs);
              setSlotPickerState(null);
            }
          : undefined,
      });
    },
    [],
  );

  const createTaskFromWeeklyPlan = useCallback(
    (plan: SuggestedWeeklyTaskPlan, chosenDurationMins: number): StudyTask | null => {
      if (plan.existingTaskId) {
        return tasksRef.current.find((t) => t.id === plan.existingTaskId) ?? null;
      }
      if (plan.linkedMissedId) {
        return null;
      }
      const newTask: StudyTask = {
        id: `task-auto-${Date.now()}`,
        title: plan.title,
        subject: plan.subject,
        unitId: plan.unitId,
        kind: plan.source === 'paper-review' ? 'paper-review' : 'task',
        linkedPaperId: plan.linkedPaperId,
        defaultSessionMins: chosenDurationMins,
        deadlineISO: plan.deadlineISO,
        importance: plan.importance,
        checklist: (plan.checklistTexts ?? []).map((txt, idx) => ({
          id: `chk-auto-${Date.now()}-${idx}`,
          text: txt,
          done: false,
        })),
        notes: plan.subtitle,
        status: 'active',
        order: tasksRef.current.length,
        createdAtISO: getTodayISO(),
        autoBlockDefault: true,
      };
      setTasks((prev) => [...prev, newTask]);
      if (plan.source === 'paper-review' && plan.linkedPaperId) {
        setPapers((prev) =>
          prev.map((p) =>
            p.id === plan.linkedPaperId ? { ...p, linkedReviewTaskId: newTask.id } : p,
          ),
        );
      }
      return newTask;
    },
    [],
  );

  const handleSaveWeeklyFocusTaskOnly = useCallback(
    (plan: SuggestedWeeklyTaskPlan, chosenDurationMins: number) => {
      const created = createTaskFromWeeklyPlan(plan, chosenDurationMins);
      if (created) {
        showLeagueBanner(`Added "${created.title}" to Planner Queue`, 'win');
      }
    },
    [createTaskFromWeeklyPlan, showLeagueBanner],
  );

  const handleAcceptAndScheduleWeeklyFocus = useCallback(
    (plan: SuggestedWeeklyTaskPlan, chosenDurationMins: number) => {
      const existingTask =
        plan.existingTaskId
          ? tasksRef.current.find((t) => t.id === plan.existingTaskId) ?? null
          : null;
      const existingMissed =
        plan.linkedMissedId
          ? missedItemsRef.current.find((m) => m.id === plan.linkedMissedId) ?? null
          : null;

      let taskIdForSlot = existingTask?.id;
      if (!existingTask && !existingMissed) {
        const created = createTaskFromWeeklyPlan(plan, chosenDurationMins);
        taskIdForSlot = created?.id;
      }

      handleRequestSlotPicker(
        {
          title: plan.title,
          subject: plan.subject,
          durationMins: chosenDurationMins,
          deadlineISO: plan.deadlineISO,
          importance: plan.importance,
          autoBlockDefault: true,
          badgeLabel: `${(SUBJECT_META[plan.subject] ?? SUBJECT_META.other).name} · Weekly Auto-Suggest`,
          subtitleNote: plan.subtitle,
        },
        (sug) => {
          const targetDate = sug.dateISO ?? resolveDateISOForSlotDay(sug.day);
          const newSlot: TimetableSlot = {
            id: `slot-wsug-${Date.now()}`,
            day: sug.day,
            specificDateISO: targetDate,
            startTime: sug.startTime,
            endTime: sug.endTime,
            category: 'self-study',
            subject: plan.subject,
            unitId: plan.unitId,
            title: plan.title,
            subtitle: sug.reason,
            autoBlock: sug.autoBlock,
            mode: 'online',
            travelBeforeMins: 0,
            travelAfterMins: 0,
            linkedTaskId: taskIdForSlot,
            linkedMissedId: existingMissed?.id,
          };
          setSlots((prev) => [...prev, newSlot]);
        },
      );
    },
    [createTaskFromWeeklyPlan, handleRequestSlotPicker, resolveDateISOForSlotDay],
  );

  const handleToggleTheme = useCallback(() => setIsDark((prev) => !prev), []);
  const handleToggleCalmBackdrop = useCallback(() => setCalmBackdrop((prev) => !prev), []);
  const closeCompetingTopSheets = useCallback(() => {
    setBlockerModalOpen(false);
    setAppearanceOpen(false);
    setAbilitiesOpen(false);
    setPermissionsOpen(false);
    setExamCountdownOpen(false);
    setLeaderboardOpen(false);
    setGoalsOpen(false);
    setWeeklyFocusSuggestOpen(false);
    setAutoPlanOpen(false);
    setBounceBackOpen(false);
    setCutSessionState(null);
  }, []);
  const handleOpenBlocker = useCallback(() => {
    closeCompetingTopSheets();
    setBlockerModalOpen(true);
  }, [closeCompetingTopSheets]);
  const handleCloseBlocker = useCallback(() => setBlockerModalOpen(false), []);
  const handleOpenAppearance = useCallback(() => {
    closeCompetingTopSheets();
    setAppearanceOpen(true);
  }, [closeCompetingTopSheets]);
  const handleCloseAppearance = useCallback(() => setAppearanceOpen(false), []);
  const handleOpenAbilities = useCallback(() => {
    closeCompetingTopSheets();
    setWealthInitialSection('overview');
    setAbilitiesOpen(true);
  }, [closeCompetingTopSheets]);
  const handleOpenWealthSection = useCallback(
    (section: WealthSectionId) => {
      closeCompetingTopSheets();
      setWealthInitialSection(section);
      setAbilitiesOpen(true);
    },
    [closeCompetingTopSheets],
  );
  const handleCloseAbilities = useCallback(() => setAbilitiesOpen(false), []);
  const handleOpenExamCountdown = useCallback(() => {
    closeCompetingTopSheets();
    setExamCountdownOpen(true);
  }, [closeCompetingTopSheets]);
  const handleCloseExamCountdown = useCallback(() => setExamCountdownOpen(false), []);
  const handleOpenLeaderboard = useCallback(() => {
    closeCompetingTopSheets();
    setLeaderboardOpen(true);
  }, [closeCompetingTopSheets]);
  const handleCloseLeaderboard = useCallback(() => setLeaderboardOpen(false), []);
  const handleOpenGoals = useCallback(() => {
    closeCompetingTopSheets();
    setGoalsOpen(true);
  }, [closeCompetingTopSheets]);
  const handleCloseGoals = useCallback(() => setGoalsOpen(false), []);
  const handleAddGoal = useCallback(
    (draft: Omit<StudyGoal, 'id' | 'createdAtISO'>) => {
      const next: StudyGoal = {
        ...draft,
        id: `goal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        createdAtISO: liveTodayISO,
        claimedPeriodKeys: draft.claimedPeriodKeys ?? [],
      };
      setGoals((prev) => [next, ...prev]);
    },
    [liveTodayISO],
  );
  const handleUpdateGoal = useCallback((updated: StudyGoal) => {
    setGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
  }, []);
  const handleDeleteGoal = useCallback((goalId: string) => {
    setGoals((prev) => prev.filter((g) => g.id !== goalId));
  }, []);
  const handleAdjustManualGoal = useCallback((goalId: string, delta: number) => {
    setGoals((prev) =>
      prev.map((g) =>
        g.id === goalId
          ? { ...g, currentManualValue: Math.max(0, (g.currentManualValue ?? 0) + delta) }
          : g,
      ),
    );
  }, []);
  const handleClaimGoalReward = useCallback(
    (goalId: string, periodKey: string, rewardUsd: number, goalTitle: string) => {
      if (rewardUsd <= 0) return;
      const sourceKey = `goal:${goalId}:${periodKey}`;
      setGoals((prev) =>
        prev.map((g) => {
          if (g.id !== goalId) return g;
          const existing = g.claimedPeriodKeys ?? [];
          if (existing.includes(periodKey)) return g;
          return { ...g, claimedPeriodKeys: [...existing, periodKey] };
        }),
      );
      setWealth((prev) => {
        if (prev.rewardedSources[sourceKey]) return prev;
        const res = recordWealthEvent(prev, {
          sourceKey,
          category: 'study_earning',
          title: `Goal Bonus: ${goalTitle}`,
          amountUsd: rewardUsd,
          exchangeRateSnapshot: fxRateRef.current.usdToLkr,
          eligibleForStreakMultiplier: false,
          streakDays: progressionRef.current.streakDays,
          overtime2x: false,
        });
        if (res.appliedAmountUsd > 0) {
          showLeagueBanner(`Goal Bonus: ${goalTitle} (+${formatUsdFull(res.appliedAmountUsd)})`, 'win');
        }
        return res.nextState;
      });
    },
    [showLeagueBanner],
  );
  const handleInspectDateFromLeaderboard = useCallback(
    (dateISO: string) => {
      setLeaderboardOpen(false);
      setActiveTab('day');
      setInspectDayRequest({ dateISO, nonce: Date.now() });
    },
    [],
  );
  const handleOpenWeeklyFocusSuggest = useCallback(() => {
    closeCompetingTopSheets();
    setWeeklyFocusSuggestOpen(true);
  }, [closeCompetingTopSheets]);
  const handleCloseWeeklyFocusSuggest = useCallback(() => setWeeklyFocusSuggestOpen(false), []);
  const handleOpenAutoPlanDay = useCallback(() => {
    closeCompetingTopSheets();
    setAutoPlanOpen(true);
  }, [closeCompetingTopSheets]);
  const handleCloseAutoPlanDay = useCallback(() => setAutoPlanOpen(false), []);
  const handleApplyAutoPlanBlocks = useCallback(
    (blocksToAdd: AutoPlanDraftBlock[]) => {
      if (blocksToAdd.length === 0) return;
      const nowStamp = Date.now();
      const newSlots: TimetableSlot[] = blocksToAdd.map((b, idx) => ({
        id: `slot-auto-${nowStamp}-${idx}`,
        day: b.day,
        specificDateISO: b.dateISO,
        startTime: b.startTime,
        endTime: b.endTime,
        category: 'self-study',
        subject: b.subject,
        unitId: b.unitId,
        title: b.title,
        subtitle: `${b.subtitle} · Auto-Planned`,
        autoBlock: b.autoBlock,
        mode: 'online',
        travelBeforeMins: 0,
        travelAfterMins: 0,
        linkedTaskId: b.linkedTaskId,
        linkedMissedId: b.linkedMissedId,
      }));
      setSlots((prev) => [...prev, ...newSlots]);
      setAutoPlanOpen(false);
      showLeagueBanner(
        `Locked ${newSlots.length} study ${newSlots.length === 1 ? 'block' : 'blocks'} into Today!`,
        'win',
        'Auto-Focus Guard armed on scheduled slots',
      );
    },
    [showLeagueBanner],
  );
  const handleOpenPermissions = useCallback(() => {
    closeCompetingTopSheets();
    setPermissionsOpen(true);
  }, [closeCompetingTopSheets]);
  const handleClosePermissions = useCallback(() => setPermissionsOpen(false), []);
  const handleOpenLiveBanner = useCallback(() => handleSelectTab('day'), [handleSelectTab]);

  useBodyScrollLock(examCountdownOpen);

  useEffect(() => {
    if (!examCountdownOpen || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExamCountdownOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [examCountdownOpen]);
  const handleGoToTimetable = useCallback(() => handleSelectTab('timetable'), [handleSelectTab]);
  const handleGoToPlanner = useCallback(() => handleSelectTab('planner'), [handleSelectTab]);
  const handleGoToMissed = useCallback(() => handleSelectTab('missed'), [handleSelectTab]);
  const handleGoToPapers = useCallback(() => handleSelectTab('papers'), [handleSelectTab]);
  const handleClearFocusedTask = useCallback(() => setFocusedTaskId(null), []);
  const handleToggleLinkedSlotComplete = useCallback(
    (slot: TimetableSlot) => {
      if (slot.isUnscheduled) {
        handleToggleQueuedSessionComplete(slot.id);
        return;
      }
      handleToggleSlotComplete(
        slot.specificDateISO ?? resolveDateISOForSlotDay(slot.day),
        slot.id,
      );
    },
    [handleToggleQueuedSessionComplete, handleToggleSlotComplete, resolveDateISOForSlotDay],
  );
  const handleMarkLinkedSlotIncomplete = useCallback(
    (slot: TimetableSlot, partialMins: number) =>
      handleMarkSlotIncomplete(
        slot.specificDateISO ?? resolveDateISOForSlotDay(slot.day),
        slot.id,
        partialMins,
      ),
    [handleMarkSlotIncomplete, resolveDateISOForSlotDay],
  );

  const handleStartFocusSession = useCallback((slot: TimetableSlot) => {
    setLiveFocusSlotId(slot.id);
    if (slot.autoBlock) {
      const mins = Math.max(15, getEffectiveDurationMinutes(slot) || 60);
      handleStartManualLock(mins);
    }
  }, [handleStartManualLock]);

  const handleLiveFocusToggleChecklistItem = useCallback(
    (slotId: string, itemId: string, subId?: string) => {
      const slot = slotsRef.current.find((s) => s.id === slotId);
      if (!slot) return;
      const currentList = slot.checklist ?? [];
      handleUpdateSlot({
        ...slot,
        checklist: subId
          ? toggleSubtaskItem(currentList, itemId, subId)
          : toggleParentChecklistItem(currentList, itemId),
      });
    },
    [handleUpdateSlot],
  );

  const handleLiveFocusCompleteSession = useCallback(
    (slotId: string) => {
      const slot = slotsRef.current.find((s) => s.id === slotId);
      if (!slot) return;
      if (!isSessionDoneForSeries(slot, dailyLogsRef.current)) {
        handleToggleLinkedSlotComplete(slot);
      }
      clearExpiredManualLock();
    },
    [clearExpiredManualLock, handleToggleLinkedSlotComplete],
  );

  const handleRequestCutSlot = useCallback(
    (slot: TimetableSlot, originDateISO: string, initialCutTimeHHMM?: string) => {
      closeCompetingTopSheets();
      setCutSessionState({ slot, originDateISO, initialCutTimeHHMM });
    },
    [closeCompetingTopSheets],
  );

  const handleConfirmCutSession = useCallback(
    (payload: CutSessionPayload) => {
      pushUndo(`Cut ${payload.sourceSlot.title}`);
      const plan = buildCutSessionPlan(payload);
      const prevSlots = slotsRef.current;
      const nextSlots = [
        ...prevSlots.map((s) =>
          s.id === plan.updatedSourceSlot.id ? plan.updatedSourceSlot : s,
        ),
        ...plan.newSlotsToAdd,
      ];
      slotsRef.current = nextSlots;
      setSlots(nextSlots);
      setCutSessionState(null);

      if (plan.markPart1DoneDateISO && plan.markPart1DoneSlotId) {
        const alreadyDone = (
          dailyLogsRef.current[plan.markPart1DoneDateISO]?.completedSlotIds ?? []
        ).includes(plan.markPart1DoneSlotId);
        if (!alreadyDone) {
          handleToggleSlotComplete(plan.markPart1DoneDateISO, plan.markPart1DoneSlotId);
        }
      }

      haptics.success();
      showLeagueBanner(plan.summaryHeadline, 'win', plan.summaryDetail);
    },
    [handleToggleSlotComplete, pushUndo, showLeagueBanner],
  );

  const handleConvertMissedToCoverSeries = useCallback(
    (item: MissedLessonItem) => {
      pushUndo(`Convert "${item.title}" to Cover Series`);
      const baseTs = Date.now();
      const seriesId = `series-cover-${baseTs}`;
      const recMins = Math.max(
        30,
        Math.round((item.estimatedMins || 60) / (item.playbackSpeed ?? 1) / 5) * 5,
      );
      const revMins = 45;
      const qMins = 45;

      const s1Id = `session-${seriesId}-1`;
      const s2Id = `session-${seriesId}-2`;
      const s3Id = `session-${seriesId}-3`;

      const sessions: TimetableSlot[] = [
        {
          id: s1Id,
          day: 'Mon',
          startTime: '18:00',
          endTime: '19:00',
          category: 'self-study',
          sessionKind: item.category === 'recording' ? 'recording' : 'study',
          subject: item.subject,
          unitId: item.unitId,
          title: `Watch · ${item.title}`,
          subtitle: 'Session 1/3 · Cover Pipeline',
          autoBlock: item.autoBlockDefault,
          mode: 'online',
          travelBeforeMins: 0,
          travelAfterMins: 0,
          linkedTaskId: seriesId,
          linkedMissedId: item.id,
          seriesDayIndex: 1,
          seriesOrder: 1,
          isUnscheduled: true,
          plannedDurationMins: recMins,
          playbackSpeed: item.playbackSpeed ?? 1.5,
          deadlineISO: item.deadlineISO,
          importance: item.importance,
        },
        {
          id: s2Id,
          day: 'Tue',
          startTime: '18:00',
          endTime: '18:45',
          category: 'self-study',
          sessionKind: 'revision',
          subject: item.subject,
          unitId: item.unitId,
          title: `Revise · ${item.title}`,
          subtitle: 'Session 2/3 · Notes & Recall',
          autoBlock: item.autoBlockDefault,
          mode: 'online',
          travelBeforeMins: 0,
          travelAfterMins: 0,
          linkedTaskId: seriesId,
          seriesDayIndex: 2,
          seriesOrder: 2,
          isUnscheduled: true,
          plannedDurationMins: revMins,
          dependsOn: [s1Id],
          deadlineISO: item.deadlineISO,
          importance: item.importance,
          checklist: [
            {
              id: `chk-${seriesId}-r1`,
              text: 'Condense lecture mechanisms & formulas into key notes',
              done: false,
            },
            {
              id: `chk-${seriesId}-r2`,
              text: '10-minute closed-book blurt & weak spot check',
              done: false,
            },
          ],
        },
        {
          id: s3Id,
          day: 'Wed',
          startTime: '18:00',
          endTime: '18:45',
          category: 'self-study',
          sessionKind: 'questions',
          subject: item.subject,
          unitId: item.unitId,
          title: `Questions · ${item.title}`,
          subtitle: 'Session 3/3 · Timed Practice',
          autoBlock: item.autoBlockDefault,
          mode: 'online',
          travelBeforeMins: 0,
          travelAfterMins: 0,
          linkedTaskId: seriesId,
          seriesDayIndex: 3,
          seriesOrder: 3,
          isUnscheduled: true,
          plannedDurationMins: qMins,
          dependsOn: [s2Id],
          deadlineISO: item.deadlineISO,
          importance: item.importance,
          checklist: [
            {
              id: `chk-${seriesId}-q1`,
              text: 'Solve topic past paper MCQs & structured problems',
              done: false,
            },
          ],
        },
      ];

      const coverTask: StudyTask = {
        id: seriesId,
        title: `Cover · ${item.title}`,
        subject: item.subject,
        unitId: item.unitId,
        kind: 'missed',
        plannedDays: 3,
        defaultSessionMins: recMins,
        targetMinutes: recMins + revMins + qMins,
        deadlineISO: item.deadlineISO,
        importance: item.importance,
        checklist: [],
        notes:
          item.notes ||
          `Mixed Cover Pipeline (Recording → Revision → Past Questions) converted from Missed Work`,
        status: 'active',
        order: tasksRef.current.length,
        createdAtISO: getTodayISO(),
        autoBlockDefault: item.autoBlockDefault,
        iconEmoji: 'glyph:flask',
        tagline: 'Recording → Revision → Questions',
        coverMixPreset: 'full-cover',
      };

      setTasks((prev) => [...prev, coverTask]);
      setSlots((prev) => [...prev, ...sessions]);
      setMissedItems((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, status: 'covered' } : m)),
      );
      openPlannerTask(seriesId);
      showLeagueBanner(
        `Created Mixed Cover Series`,
        'win',
        'Includes Recording + Revision + Questions sessions',
      );
    },
    [openPlannerTask, pushUndo, showLeagueBanner],
  );

  const handleCreateWrapUpRescueSeries = useCallback(
    (task: StudyTask, unfinishedChecklist: StudyChecklistItem[]) => {
      pushUndo(`Create Wrap-Up · ${task.title}`);
      const baseTs = Date.now();
      const wrapId = `series-wrapup-${baseTs}`;
      const deadlineISO = addDaysISO(liveTodayISO, 3);
      const copiedChecklist = unfinishedChecklist.map((c, idx) => ({
        id: `chk-wrap-${baseTs}-${idx}`,
        text: c.text,
        done: false,
      }));
      const wrapTask: StudyTask = {
        id: wrapId,
        title: `Wrap-Up · ${task.title}`,
        subject: task.subject,
        unitId: task.unitId,
        kind: 'task',
        plannedDays: 1,
        defaultSessionMins: Math.max(30, task.defaultSessionMins || 45),
        targetMinutes: Math.max(30, task.defaultSessionMins || 45),
        deadlineISO,
        importance: 'high',
        checklist: [],
        notes: `Wrap-up rescue for ${copiedChecklist.length} remaining topic(s) from ${task.title}`,
        status: 'active',
        order: tasksRef.current.length,
        createdAtISO: liveTodayISO,
        autoBlockDefault: task.autoBlockDefault,
        iconEmoji: 'glyph:swords',
        tagline: 'Finish remaining backlog items',
      };
      const wrapSession: TimetableSlot = {
        id: `session-${wrapId}-1`,
        day: getDayOfWeek(parseISODateLocal(deadlineISO)),
        startTime: '18:00',
        endTime: '18:45',
        category: 'self-study',
        sessionKind: 'revision',
        subject: task.subject,
        unitId: task.unitId,
        title: `Finish Remaining · ${task.title}`,
        subtitle: 'Session 1/1 · Wrap-Up Rescue',
        autoBlock: task.autoBlockDefault,
        mode: 'online',
        travelBeforeMins: 0,
        travelAfterMins: 0,
        linkedTaskId: wrapId,
        seriesDayIndex: 1,
        seriesOrder: 1,
        isUnscheduled: true,
        plannedDurationMins: Math.max(30, task.defaultSessionMins || 45),
        isRescueSlot: true,
        deadlineISO,
        checklist: copiedChecklist,
      };
      setTasks((prev) => [...prev, wrapTask]);
      setSlots((prev) => [...prev, wrapSession]);
      openPlannerTask(wrapId);
      showLeagueBanner('Wrap-Up Rescue Series Created', 'win', `${copiedChecklist.length} items moved cleanly`);
    },
    [liveTodayISO, openPlannerTask, pushUndo, showLeagueBanner],
  );

  // Managed Classes & Saved Tutors handlers (Classes tab)
  const syncClassFixturesToSlots = useCallback(
    (entry: ManagedClassEntry): { entry: ManagedClassEntry; createdSlots: TimetableSlot[] } => {
      const oldLinkedSet = new Set(entry.linkedSlotIds ?? []);
      const newLinkedIds: string[] = [];
      const fallbackMonISO = getMondayISOForDate(liveTodayISO);
      const newSlots: TimetableSlot[] = entry.fixtures.map((fix, idx) => {
        const sid = `cls-managed-${entry.id}-${fix.id}`;
        newLinkedIds.push(sid);
        const dur = Math.max(15, getDurationMinutes(fix.startTime, fix.endTime));
        const pat = fix.repeatPattern ?? 'every';
        const isOneOff = pat === 'one-off';
        const resolvedDateISO = isOneOff ? (fix.specificDateISO ?? liveTodayISO) : undefined;
        const resolvedDay = resolvedDateISO
          ? getDayOfWeek(parseISODateLocal(resolvedDateISO))
          : fix.day;
        const cadenceTag =
          pat === 'biweekly'
            ? ' · Biweekly'
            : pat === 'week-a'
              ? ' · Week A'
              : pat === 'week-b'
                ? ' · Week B'
                : isOneOff && resolvedDateISO
                  ? ` · ${formatShortDateISO(resolvedDateISO)}`
                  : '';
        return {
          id: sid,
          day: resolvedDay,
          startTime: fix.startTime,
          endTime: fix.endTime,
          category: 'class',
          sessionKind: 'live',
          subject: entry.subject,
          classPresetId: entry.classPresetId,
          title: entry.title,
          subtitle: `${entry.tutorName} · ${fix.mode === 'physical' ? 'Physical' : 'Online'}${cadenceTag} (${idx + 1}/${entry.fixtures.length})`,
          autoBlock: entry.autoBlock ?? true,
          mode: fix.mode,
          travelBeforeMins: fix.mode === 'physical' ? (fix.travelBeforeMins ?? 60) : 0,
          travelAfterMins: fix.mode === 'physical' ? (fix.travelAfterMins ?? 60) : 0,
          plannedDurationMins: dur,
          weekPattern: isOneOff ? undefined : pat,
          biweeklyAnchorISO:
            !isOneOff && pat === 'biweekly'
              ? (fix.biweeklyAnchorISO ?? fallbackMonISO)
              : undefined,
          specificDateISO: resolvedDateISO,
        };
      });
      setSlots((prev) => [
        ...prev.filter((s) => !oldLinkedSet.has(s.id) && !newLinkedIds.includes(s.id)),
        ...newSlots,
      ]);
      return {
        entry: { ...entry, linkedSlotIds: newLinkedIds },
        createdSlots: newSlots,
      };
    },
    [liveTodayISO],
  );

  const handleAddSavedTutor = useCallback((name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setSavedTutors((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
  }, []);

  const handleDeleteSavedTutor = useCallback((name: string) => {
    setSavedTutors((prev) => prev.filter((t) => t !== name));
  }, []);

  const handleAddManagedClass = useCallback(
    (entry: ManagedClassEntry, syncToTimetable: boolean, openReviseAfterSave = false) => {
      pushUndo(`Added class ${entry.title}`);
      const shouldSync = syncToTimetable || openReviseAfterSave;
      const res = shouldSync
        ? syncClassFixturesToSlots(entry)
        : { entry, createdSlots: [] as TimetableSlot[] };
      setManagedClasses((prev) => [res.entry, ...prev]);
      showLeagueBanner(
        shouldSync ? `${entry.title} added & synced` : `${entry.title} saved`,
        'win',
        `${entry.fixtures.length} fixture${entry.fixtures.length === 1 ? '' : 's'} · ${entry.tutorName}`,
      );
      if (openReviseAfterSave && res.createdSlots.length > 0) {
        setReviseLoopClassSlot(res.createdSlots[0]);
      }
    },
    [pushUndo, showLeagueBanner, syncClassFixturesToSlots],
  );

  const handleUpdateManagedClass = useCallback(
    (entry: ManagedClassEntry, syncToTimetable: boolean, openReviseAfterSave = false) => {
      pushUndo(`Updated class ${entry.title}`);
      const shouldSync = syncToTimetable || openReviseAfterSave;
      const res = shouldSync
        ? syncClassFixturesToSlots(entry)
        : { entry, createdSlots: [] as TimetableSlot[] };
      setManagedClasses((prev) => prev.map((c) => (c.id === res.entry.id ? res.entry : c)));
      showLeagueBanner(`Updated ${entry.title}`, 'promo', entry.tutorName);
      if (openReviseAfterSave && res.createdSlots.length > 0) {
        setReviseLoopClassSlot(res.createdSlots[0]);
      }
    },
    [pushUndo, showLeagueBanner, syncClassFixturesToSlots],
  );

  const handleDeleteManagedClass = useCallback(
    (entryId: string, removeLinkedSlots: boolean) => {
      const target = managedClasses.find((c) => c.id === entryId);
      pushUndo(`Removed class ${target?.title ?? ''}`);
      if (removeLinkedSlots && target?.linkedSlotIds?.length) {
        const linkedSet = new Set(target.linkedSlotIds);
        setSlots((prev) =>
          prev.filter(
            (s) =>
              !linkedSet.has(s.id) &&
              !(s.sourceClassSlotId && linkedSet.has(s.sourceClassSlotId)),
          ),
        );
        setTasks((prev) =>
          prev.filter(
            (t) =>
              !(t.kind === 'revision-loop' && t.sourceClassSlotId && linkedSet.has(t.sourceClassSlotId)),
          ),
        );
      }
      setManagedClasses((prev) => prev.filter((c) => c.id !== entryId));
    },
    [managedClasses, pushUndo],
  );

  const handleSyncClassFixtures = useCallback(
    (entry: ManagedClassEntry) => {
      pushUndo(`Synced ${entry.title} fixtures`);
      const res = syncClassFixturesToSlots(entry);
      setManagedClasses((prev) => prev.map((c) => (c.id === res.entry.id ? res.entry : c)));
      showLeagueBanner(
        `Synced ${entry.title}`,
        'win',
        `${entry.fixtures.length} weekly block${entry.fixtures.length === 1 ? '' : 's'} updated`,
      );
    },
    [pushUndo, showLeagueBanner, syncClassFixturesToSlots],
  );

  const handlePlanClassReviseLoop = useCallback(
    (entry: ManagedClassEntry, fixtureId?: string) => {
      const desiredId = fixtureId
        ? `cls-managed-${entry.id}-${fixtureId}`
        : entry.linkedSlotIds?.[0] ??
          (entry.fixtures[0] ? `cls-managed-${entry.id}-${entry.fixtures[0].id}` : undefined);
      const existing = desiredId
        ? slotsRef.current.find((s) => s.id === desiredId)
        : undefined;
      if (existing) {
        setReviseLoopClassSlot(existing);
        return;
      }
      // Auto-sync the class onto Timetable first so the weekly 4-pass revise loop has its host class slot
      pushUndo(`Synced ${entry.title} for 4-day revise`);
      const res = syncClassFixturesToSlots(entry);
      setManagedClasses((prev) => prev.map((c) => (c.id === res.entry.id ? res.entry : c)));
      const targetSlot =
        (desiredId ? res.createdSlots.find((s) => s.id === desiredId) : undefined) ??
        res.createdSlots[0];
      if (targetSlot) {
        setReviseLoopClassSlot(targetSlot);
      }
    },
    [pushUndo, syncClassFixturesToSlots],
  );

  const ariaSnapshot = useMemo<AriaAppSnapshot>(
    () => ({
      slots,
      tasks,
      missedItems,
      papers,
      goals,
      dailyLogs,
      unitCoveredMap,
      managedClasses,
      savedTutors,
      fridayAnchor,
      fridayOverrides,
      progression,
      isDark,
      manualLockUntil,
      wealth,
      kavindiProfile,
      fxRate,
      userTemplates,
      glassTransparency,
      calmBackdrop,
    }),
    [
      slots,
      tasks,
      missedItems,
      papers,
      goals,
      dailyLogs,
      unitCoveredMap,
      managedClasses,
      savedTutors,
      fridayAnchor,
      fridayOverrides,
      progression,
      isDark,
      manualLockUntil,
      wealth,
      kavindiProfile,
      fxRate,
      userTemplates,
      glassTransparency,
      calmBackdrop,
    ],
  );

  const handleAriaExecuteAction = useCallback(
    (incomingAction: AriaAction): string | null => {
      const runSingle = (action: AriaAction): string | null => {
        switch (action.type) {
        case 'add-slot': {
          pushUndo(`Aria added ${action.slot.title}`);
          handleAddSlot(action.slot);
          showLeagueBanner(`Added ${action.slot.title}`, 'win', action.slot.specificDateISO);
          return `Added "${action.slot.title}" on ${formatShortDateISO(action.slot.specificDateISO ?? liveTodayISO)} (${formatTime12h(action.slot.startTime)}–${formatTime12h(action.slot.endTime)}).`;
        }
        case 'move-slot': {
          const existing = slotsRef.current.find((s) => s.id === action.slotId);
          if (!existing) return `Could not locate "${action.title}" to move.`;
          pushUndo(`Moved ${existing.title}`);
          handleUpdateSlot({
            ...existing,
            day: action.targetDay,
            specificDateISO: action.targetDateISO,
            startTime: action.startTime,
            endTime: action.endTime,
            plannedDurationMins: Math.max(15, getDurationMinutes(action.startTime, action.endTime)),
            isUnscheduled: false,
          });
          showLeagueBanner(`Moved ${existing.title}`, 'win', formatShortDateISO(action.targetDateISO));
          return `Moved "${existing.title}" to ${formatShortDateISO(action.targetDateISO)} (${formatTime12h(action.startTime)}–${formatTime12h(action.endTime)}).`;
        }
        case 'delete-single-slot': {
          pushUndo(`Deleted ${action.label}`);
          for (const id of action.slotIds) {
            handleDeleteSlot(id);
          }
          showLeagueBanner(`Removed ${action.label}`, 'promo');
          return `Removed "${action.label}" (tap Undo anytime if needed).`;
        }
        case 'remove-slots-range': {
          pushUndo(`Cleared ${action.rangeLabel}`);
          const resolver = { anchor: fridayAnchor, overrides: fridayOverrides };
          const rangeDates: string[] = [];
          let cur = action.startDateISO;
          let guard = 0;
          while (cur <= action.endDateISO && guard < 14) {
            guard++;
            rangeDates.push(cur);
            cur = addDaysISO(cur, 1);
          }

          let affected = 0;
          setSlots((prev) => {
            const next: TimetableSlot[] = [];
            for (const s of prev) {
              if (s.isUnscheduled) {
                next.push(s);
                continue;
              }
              if (action.subjectFilter && s.subject !== action.subjectFilter) {
                next.push(s);
                continue;
              }
              const isRecurringClass = s.category === 'class' && !s.specificDateISO;
              const matchedDates = rangeDates.filter((d) => {
                const dow = getDayOfWeek(parseISODateLocal(d));
                return s.specificDateISO
                  ? s.specificDateISO === d
                  : s.day === dow && isSlotActiveOnDate(s, resolver, d);
              });
              if (matchedDates.length === 0) {
                next.push(s);
                continue;
              }
              if (isRecurringClass) {
                if (action.mode === 'skip-classes-too') {
                  affected += matchedDates.length;
                  const mergedSkip = Array.from(
                    new Set([...(s.skippedDates ?? []), ...matchedDates]),
                  );
                  next.push({ ...s, skippedDates: mergedSkip });
                } else {
                  next.push(s);
                }
              } else if (action.mode === 'unschedule-study') {
                affected += 1;
                const dur = Math.max(15, s.plannedDurationMins ?? getEffectiveDurationMinutes(s));
                next.push({
                  ...s,
                  isUnscheduled: true,
                  specificDateISO: undefined,
                  plannedDurationMins: dur,
                });
              } else {
                // delete-study or skip-classes-too deletes study slots in range
                affected += 1;
              }
            }
            return next;
          });
          showLeagueBanner(`Updated ${action.rangeLabel}`, 'promo');
          if (action.mode === 'unschedule-study') {
            return `Moved scheduled study sessions in ${action.rangeLabel} into your Unscheduled Queue (tap Undo anytime to restore).`;
          }
          if (action.mode === 'skip-classes-too') {
            return `Cleared study sessions and skipped weekly classes across ${action.rangeLabel}${affected > 0 ? ` (${affected} entries updated)` : ''}.`;
          }
          return `Deleted study sessions in ${action.rangeLabel} (tap Undo anytime to restore).`;
        }
        case 'create-series': {
          pushUndo(`Aria created ${action.task.title}`);
          handleAddTask(action.task);
          const total = Math.max(1, action.task.plannedDays ?? 1);
          const seasons = action.task.seasons ?? [];
          const pickSeasonId = (dayIdx: number): string | undefined => {
            if (seasons.length === 0) return undefined;
            const sIdx = Math.min(seasons.length - 1, Math.floor(((dayIdx - 1) * seasons.length) / total));
            return seasons[sIdx]?.id;
          };

          if (action.autoSchedule && action.suggestions.length > 0) {
            const baseTs = Date.now();
            const createdSlots: TimetableSlot[] = action.suggestions.map((sug, idx) => {
              const dayNum = sug.seriesDayIndex ?? idx + 1;
              const durMins = Math.max(15, getDurationMinutes(sug.startTime, sug.endTime));
              const seasonId = pickSeasonId(dayNum);
              return {
                id: `slot-aria-ser-${baseTs}-${idx}`,
                day: sug.day,
                specificDateISO: sug.dateISO ?? liveTodayISO,
                startTime: sug.startTime,
                endTime: sug.endTime,
                category: 'self-study',
                sessionKind: 'study',
                subject: action.task.subject,
                title: `${action.task.title} · Session ${dayNum}`,
                subtitle: `Session ${dayNum}/${total} · Series`,
                autoBlock: sug.autoBlock,
                mode: 'online',
                travelBeforeMins: 0,
                travelAfterMins: 0,
                plannedDurationMins: durMins,
                linkedTaskId: action.task.id,
                seasonId,
                seriesDayIndex: dayNum,
                seriesOrder: dayNum,
              };
            });
            setSlots((prev) => [...prev, ...createdSlots]);
            showLeagueBanner(
              `Created & scheduled ${action.task.title}`,
              'win',
              `${createdSlots.length} sessions balanced`,
            );
            return `Created "${action.task.title}" and auto-scheduled ${createdSlots.length} balanced sessions${seasons.length > 0 ? ` across ${seasons.length} seasons` : ''}.`;
          }

          const baseTs = Date.now();
          const queuedSlots: TimetableSlot[] = Array.from({ length: total }, (_, idx) => {
            const dayNum = idx + 1;
            const seasonId = pickSeasonId(dayNum);
            return {
              id: `slot-aria-q-${baseTs}-${idx}`,
              day: 'Mon',
              startTime: '08:00',
              endTime: '09:00',
              category: 'self-study',
              sessionKind: 'study',
              subject: action.task.subject,
              title: `${action.task.title} · Session ${dayNum}`,
              subtitle: `Session ${dayNum}/${total} · Series`,
              autoBlock: true,
              mode: 'online',
              travelBeforeMins: 0,
              travelAfterMins: 0,
              plannedDurationMins: action.task.defaultSessionMins || 60,
              linkedTaskId: action.task.id,
              seasonId,
              seriesDayIndex: dayNum,
              seriesOrder: dayNum,
              isUnscheduled: true,
            };
          });
          setSlots((prev) => [...prev, ...queuedSlots]);
          showLeagueBanner(`Created ${action.task.title}`, 'win', `${total} queued sessions`);
          return `Created "${action.task.title}" with ${total} unscheduled sessions${seasons.length > 0 ? ` split into ${seasons.length} seasons` : ''}.`;
        }
        case 'unschedule-series': {
          handleUnscheduleSlots(action.slotIds);
          return `Unscheduled ${action.slotIds.length} remaining sessions in "${action.title}".`;
        }
        case 'reschedule-series': {
          pushUndo(`Rescheduled ${action.task.title}`);
          handleApproveSuggestedSlotsBatch(action.task, action.suggestions);
          showLeagueBanner(`Rescheduled ${action.task.title}`, 'win');
          return `Rescheduled ${action.suggestions.length} sessions for "${action.task.title}" across open gaps.`;
        }
        case 'add-missed': {
          pushUndo(`Logged ${action.item.title}`);
          handleAddMissed(action.item);
          return `Logged "${action.item.title}" (${formatDuration(action.item.estimatedMins)}) into Missed Lessons.`;
        }
        case 'add-paper': {
          handleAddPaper(action.paper);
          return `Saved ${action.paper.paperName} score!`;
        }
        case 'toggle-unit': {
          handleToggleUnitCovered(action.unitId);
          return `${action.label} marked ${action.covered ? 'Covered' : 'Not Covered'}.`;
        }
        case 'add-goal': {
          handleAddGoal(action.goal);
          return `Created goal "${action.goal.title}".`;
        }
        case 'start-lock': {
          handleStartManualLock(action.durationMins);
          return `Focus Lock active for ${formatDuration(action.durationMins)}.`;
        }
        case 'unlock-phone': {
          clearExpiredManualLock();
          return 'Focus Lock released — your phone apps are unlocked now.';
        }
        case 'pay-kavindi-salary': {
          const res = handlePayKavindiSalary();
          return res.message;
        }
        case 'give-kavindi-bonus': {
          const res = handleGiveKavindiBonus(action.amountUsd);
          return res.message;
        }
        case 'set-kavindi-salary': {
          handleUpdateKavindiSalary(action.amountUsd);
          return `Updated ${kavindiProfileRef.current.fullName}'s daily salary to ${formatCurrency(action.amountUsd, { mode: wealthRef.current.currencyMode, rate: fxRateRef.current.usdToLkr })}/day.`;
        }
        case 'add-tutor': {
          handleAddSavedTutor(action.tutorName);
          return `Saved "${action.tutorName}" to your Saved Tutors list.`;
        }
        case 'delete-tutor': {
          pushUndo(`Removed tutor ${action.tutorName}`);
          handleDeleteSavedTutor(action.tutorName);
          showLeagueBanner(`Removed ${action.tutorName}`, 'promo');
          return `Removed "${action.tutorName}" from Saved Tutors (tap Undo anytime to restore).`;
        }
        case 'delete-all-tutors': {
          const count = savedTutors.length;
          if (count === 0) return 'Your Saved Tutors list is already empty.';
          pushUndo('Cleared all saved tutors');
          setSavedTutors([]);
          showLeagueBanner('Cleared Saved Tutors', 'promo', `${count} removed`);
          return `Removed all ${count} saved tutors (tap Undo anytime to restore).`;
        }
        case 'delete-managed-class': {
          handleDeleteManagedClass(action.entryId, action.removeLinkedSlots);
          showLeagueBanner(`Removed ${action.title}`, 'promo');
          return `Deleted "${action.title}"${action.removeLinkedSlots ? ' and its timetable slots' : ' (kept timetable slots)'}. Tap Undo anytime to restore.`;
        }
        case 'delete-all-classes': {
          const clsCount = managedClasses.length;
          const allClassSlotIds = new Set(
            slotsRef.current
              .filter((s) =>
                action.includeStandaloneClassSlots
                  ? s.category === 'class'
                  : managedClasses.some((mc) => mc.linkedSlotIds?.includes(s.id)),
              )
              .map((s) => s.id),
          );
          if (clsCount === 0 && allClassSlotIds.size === 0) {
            return 'There are no classes left to delete.';
          }
          pushUndo('Deleted all classes');
          setManagedClasses([]);
          setSlots((prev) =>
            prev.filter(
              (s) =>
                !allClassSlotIds.has(s.id) &&
                !(s.sourceClassSlotId && allClassSlotIds.has(s.sourceClassSlotId)),
            ),
          );
          setTasks((prev) =>
            prev.filter(
              (t) =>
                !(
                  t.kind === 'revision-loop' &&
                  t.sourceClassSlotId &&
                  allClassSlotIds.has(t.sourceClassSlotId)
                ),
            ),
          );
          showLeagueBanner('Deleted all classes', 'promo', `${allClassSlotIds.size} slots cleared`);
          return `Deleted ${clsCount} saved class${clsCount === 1 ? '' : 'es'} and ${allClassSlotIds.size} timetable class slot${allClassSlotIds.size === 1 ? '' : 's'} (tap Undo anytime to restore).`;
        }
        case 'delete-class-fixture': {
          const entry = managedClasses.find((c) => c.id === action.entryId);
          if (!entry) return `Could not find "${action.label}" to remove.`;
          const remaining = entry.fixtures.filter((f) => f.id !== action.fixtureId);
          const orphanedSlotId = `cls-managed-${entry.id}-${action.fixtureId}`;
          if (remaining.length === 0) {
            handleDeleteManagedClass(entry.id, true);
            showLeagueBanner(`Removed ${entry.title}`, 'promo');
            return `Removed the last day fixture, so "${entry.title}" was deleted completely (tap Undo to restore).`;
          }
          handleUpdateManagedClass({ ...entry, fixtures: remaining }, true, false);
          setSlots((prev) =>
            prev.filter(
              (s) => s.id !== orphanedSlotId && s.sourceClassSlotId !== orphanedSlotId,
            ),
          );
          setTasks((prev) =>
            prev.filter(
              (t) => !(t.kind === 'revision-loop' && t.sourceClassSlotId === orphanedSlotId),
            ),
          );
          showLeagueBanner(`Removed ${action.label}`, 'promo');
          return `Removed ${action.label} from "${entry.title}" and updated the timetable (tap Undo anytime to restore).`;
        }
        case 'update-class-fixture-cadence': {
          const entry = managedClasses.find((c) => c.id === action.entryId);
          if (!entry) return `Could not find "${action.label}" to update.`;
          const nextFixtures = entry.fixtures.map((f) => {
            if (f.id !== action.fixtureId) return f;
            const isOneOff = action.repeatPattern === 'one-off';
            const nextDate = isOneOff ? (action.specificDateISO ?? liveTodayISO) : undefined;
            const nextDay = nextDate ? getDayOfWeek(parseISODateLocal(nextDate)) : f.day;
            return {
              ...f,
              day: nextDay,
              repeatPattern: action.repeatPattern,
              biweeklyAnchorISO:
                action.repeatPattern === 'biweekly'
                  ? (action.biweeklyAnchorISO ?? getMondayISOForDate(liveTodayISO))
                  : undefined,
              specificDateISO: nextDate,
            };
          });
          handleUpdateManagedClass({ ...entry, fixtures: nextFixtures }, true, false);
          return `Updated ${action.label} and synced it to your timetable.`;
        }
        case 'delete-all-class-slots': {
          const classSlotIds = new Set(
            slotsRef.current.filter((s) => s.category === 'class').map((s) => s.id),
          );
          if (classSlotIds.size === 0) return 'No class slots exist on your timetable right now.';
          pushUndo('Cleared all timetable class slots');
          setSlots((prev) =>
            prev.filter(
              (s) =>
                !classSlotIds.has(s.id) &&
                !(s.sourceClassSlotId && classSlotIds.has(s.sourceClassSlotId)),
            ),
          );
          setTasks((prev) =>
            prev.filter(
              (t) =>
                !(
                  t.kind === 'revision-loop' &&
                  t.sourceClassSlotId &&
                  classSlotIds.has(t.sourceClassSlotId)
                ),
            ),
          );
          showLeagueBanner('Cleared timetable classes', 'promo', `${classSlotIds.size} slots`);
          return `Removed ${classSlotIds.size} timetable class slot${classSlotIds.size === 1 ? '' : 's'} (tap Undo anytime to restore).`;
        }
        case 'skip-slot-date': {
          pushUndo(`Skipped ${action.label}`);
          handleSkipSlotForDate(action.slotId, action.dateISO);
          showLeagueBanner(`Skipped ${formatShortDateISO(action.dateISO)}`, 'promo', action.label);
          return `Skipped "${action.label}" on ${formatShortDateISO(action.dateISO)} only — other weeks stay intact.`;
        }
        case 'delete-task': {
          pushUndo(`Deleted ${action.title}`);
          handleDeleteTask(action.taskId);
          showLeagueBanner(`Deleted ${action.title}`, 'promo');
          return `Deleted study series "${action.title}" and its linked slots (tap Undo anytime to restore).`;
        }
        case 'complete-task': {
          const target = tasksRef.current.find((t) => t.id === action.taskId);
          if (!target) return `Could not find "${action.title}".`;
          if (target.status === 'completed') return `"${action.title}" is already marked complete.`;
          pushUndo(`Completed ${action.title}`);
          handleToggleTaskComplete(action.taskId);
          showLeagueBanner(`Completed ${action.title}`, 'win');
          return `Marked "${action.title}" as completed!`;
        }
        case 'delete-all-tasks': {
          const count = tasksRef.current.length;
          if (count === 0) return 'You have no study series or tasks to delete.';
          pushUndo('Deleted all study tasks');
          setTasks([]);
          setSlots((prev) => prev.filter((s) => !s.linkedTaskId));
          setPapers((prev) =>
            prev.map((p) => (p.linkedReviewTaskId ? { ...p, linkedReviewTaskId: undefined } : p)),
          );
          showLeagueBanner('Cleared all study series', 'promo', `${count} removed`);
          return `Deleted all ${count} study series/tasks and their linked slots (tap Undo anytime to restore).`;
        }
        case 'delete-missed': {
          pushUndo(`Removed ${action.title}`);
          handleDeleteMissed(action.itemId);
          showLeagueBanner(`Removed ${action.title}`, 'promo');
          return `Removed "${action.title}" from Missed Lessons (tap Undo anytime to restore).`;
        }
        case 'toggle-missed-covered': {
          const target = missedItemsRef.current.find((m) => m.id === action.itemId);
          if (!target) return `Could not find "${action.title}" in Missed Lessons.`;
          const wantStatus = action.covered ? 'covered' : 'active';
          if (target.status !== wantStatus) {
            pushUndo(`${action.covered ? 'Covered' : 'Reopened'} ${action.title}`);
            handleToggleMissedCovered(action.itemId);
          }
          return `"${action.title}" marked ${action.covered ? 'Caught Up' : 'Active'}.`;
        }
        case 'clear-all-missed': {
          const count = missedItemsRef.current.length;
          if (count === 0) return 'Your Missed Lessons list is already empty.';
          pushUndo('Cleared all missed lessons');
          setMissedItems([]);
          setSlots((prev) => prev.filter((s) => !s.linkedMissedId));
          showLeagueBanner('Cleared Missed Lessons', 'promo', `${count} removed`);
          return `Cleared all ${count} missed lesson${count === 1 ? '' : 's'} (tap Undo anytime to restore).`;
        }
        case 'delete-paper': {
          pushUndo(`Deleted ${action.title}`);
          handleDeletePaper(action.paperId);
          showLeagueBanner(`Deleted ${action.title}`, 'promo');
          return `Deleted past paper "${action.title}" (tap Undo anytime to restore).`;
        }
        case 'clear-all-papers': {
          const count = papers.length;
          if (count === 0) return 'You have no logged past papers to delete.';
          pushUndo('Cleared all past papers');
          setPapers([]);
          setTasks((prev) =>
            prev.map((t) => (t.linkedPaperId ? { ...t, linkedPaperId: undefined } : t)),
          );
          showLeagueBanner('Cleared past papers', 'promo', `${count} removed`);
          return `Cleared all ${count} logged past paper${count === 1 ? '' : 's'} (tap Undo anytime to restore).`;
        }
        case 'delete-goal': {
          pushUndo(`Deleted goal ${action.title}`);
          handleDeleteGoal(action.goalId);
          showLeagueBanner(`Deleted ${action.title}`, 'promo');
          return `Deleted goal "${action.title}" (tap Undo anytime to restore).`;
        }
        case 'clear-all-goals': {
          const count = goals.length;
          if (count === 0) return 'You have no study goals to clear.';
          pushUndo('Cleared all study goals');
          setGoals([]);
          showLeagueBanner('Cleared study goals', 'promo', `${count} removed`);
          return `Cleared all ${count} study goal${count === 1 ? '' : 's'} (tap Undo anytime to restore).`;
        }
        case 'toggle-slot-complete': {
          const wasCompleted = (dailyLogsRef.current[action.dateISO]?.completedSlotIds ?? []).includes(
            action.slotId,
          );
          handleToggleSlotComplete(action.dateISO, action.slotId);
          return `${wasCompleted ? 'Unmarked' : 'Marked'} "${action.title}" on ${formatShortDateISO(action.dateISO)} as ${wasCompleted ? 'not done' : 'done'}.`;
        }
        case 'set-currency-mode': {
          handleChangeCurrencyMode(action.mode);
          const label =
            action.mode === 'dual' ? 'USD + LKR (Dual)' : action.mode.toUpperCase();
          showLeagueBanner(`Currency: ${label}`, 'win');
          return `Switched global currency display to ${label}.`;
        }
        case 'set-kavindi-autopay': {
          setKavindiProfile((prev) => {
            const next = { ...prev, autoPayDaily: action.enabled };
            kavindiProfileRef.current = next;
            return next;
          });
          showLeagueBanner(
            `Auto-Pay ${action.enabled ? 'Enabled' : 'Paused'}`,
            action.enabled ? 'win' : 'promo',
            kavindiProfileRef.current.fullName,
          );
          return `${action.enabled ? 'Enabled' : 'Paused'} daily auto-pay for ${kavindiProfileRef.current.fullName}.`;
        }
        case 'set-friday-mode': {
          pushUndo(`Set ${action.label}`);
          handleChangeFridayModeForWeek(action.weekMondayISO, action.mode);
          showLeagueBanner(action.label, 'win');
          return `Updated ${action.label}.`;
        }
        case 'adjust-liquid-cash': {
          pushUndo(action.note);
          const nextCash = Math.max(
            0,
            Math.round(wealthRef.current.liquidCashUsd + action.deltaUsd),
          );
          const nextWealth = { ...wealthRef.current, liquidCashUsd: nextCash };
          wealthRef.current = nextWealth;
          setWealth(nextWealth);
          const formattedDelta = formatCurrency(Math.abs(action.deltaUsd), {
            mode: nextWealth.currencyMode,
            rate: fxRateRef.current.usdToLkr,
          });
          const formattedTotal = formatCurrency(nextCash, {
            mode: nextWealth.currencyMode,
            rate: fxRateRef.current.usdToLkr,
          });
          showLeagueBanner(
            `${action.deltaUsd >= 0 ? '+' : '-'}${formattedDelta} Liquid Cash`,
            action.deltaUsd >= 0 ? 'win' : 'promo',
          );
          return `${action.deltaUsd >= 0 ? 'Added' : 'Subtracted'} ${formattedDelta}. Liquid cash is now ${formattedTotal}.`;
        }
        case 'clear-all-study-data': {
          pushUndo('Clean-slate study wipe');
          setManagedClasses([]);
          setSlots([]);
          setTasks([]);
          setMissedItems([]);
          showLeagueBanner('Clean slate ready', 'promo', 'Classes, slots & tasks cleared');
          return 'Wiped all classes, timetable slots, study series, and missed lessons. Your Wealth Hub, Saved Tutors, and Undo history are safe.';
        }
        case 'batch-actions': {
          const results: string[] = [];
          for (const sub of action.actions) {
            const msg = runSingle(sub);
            if (msg) results.push(msg);
          }
          showLeagueBanner(`Executed ${action.actions.length} actions`, 'win');
          return results.length > 0
            ? `Completed ${action.actions.length} actions:\n${results.map((r, i) => `${i + 1}. ${r}`).join('\n')}`
            : `Executed ${action.actions.length} actions.`;
        }
        case 'create-managed-class': {
          handleAddManagedClass(action.entry, action.syncToTimetable, false);
          if (action.autoReviseLoop) {
            const firstFix = action.entry.fixtures[0];
            if (firstFix) {
              const targetSlot: TimetableSlot = {
                id: `cls-managed-${action.entry.id}-${firstFix.id}`,
                day: firstFix.day,
                startTime: firstFix.startTime,
                endTime: firstFix.endTime,
                category: 'class',
                sessionKind: 'live',
                subject: action.entry.subject,
                classPresetId: action.entry.classPresetId,
                title: action.entry.title,
                subtitle: `${action.entry.tutorName} · ${firstFix.mode === 'physical' ? 'Physical' : 'Online'}`,
                autoBlock: true,
                mode: firstFix.mode,
                travelBeforeMins: firstFix.mode === 'physical' ? (firstFix.travelBeforeMins ?? 60) : 0,
                travelAfterMins: firstFix.mode === 'physical' ? (firstFix.travelAfterMins ?? 60) : 0,
                plannedDurationMins: Math.max(
                  15,
                  getDurationMinutes(firstFix.startTime, firstFix.endTime),
                ),
                weekPattern: firstFix.repeatPattern === 'one-off' ? undefined : firstFix.repeatPattern,
                biweeklyAnchorISO: firstFix.biweeklyAnchorISO,
                specificDateISO: firstFix.specificDateISO,
              };
              const sugs = suggestRecallCadence({
                classSlot: targetSlot,
                allSlots: [...slotsRef.current, targetSlot],
                autoBlockDefault: true,
                fridayAnchor,
                fridayOverrides,
                referenceDateISO: liveTodayISO,
              });
              handleApproveReviseLoop(targetSlot, sugs);
            }
          }
          return `Created class "${action.entry.title}"${action.syncToTimetable ? ' and synced it to your timetable' : ''}${action.autoReviseLoop ? ' with a 4-day weekly revise loop' : ''}.`;
        }
        case 'update-managed-class': {
          handleUpdateManagedClass(action.entry, action.syncToTimetable, false);
          return `Updated class "${action.entry.title}" and synced changes to your timetable.`;
        }
        case 'generate-revise-loop': {
          const classSlot = slotsRef.current.find((s) => s.id === action.classSlotId);
          if (!classSlot) return `Could not locate class "${action.title}" on your timetable.`;
          pushUndo(`Planned revise loop for ${classSlot.title}`);
          const sugs = suggestRecallCadence({
            classSlot,
            allSlots: slotsRef.current,
            autoBlockDefault: true,
            fridayAnchor,
            fridayOverrides,
            referenceDateISO: liveTodayISO,
          });
          const keys = (['r1', 'r2', 'r3', 'r4'] as const).slice(
            0,
            Math.max(1, Math.min(4, action.days ?? 4)),
          );
          const subset: Partial<Record<'r1' | 'r2' | 'r3' | 'r4', SlotSuggestion>> = {};
          for (const k of keys) subset[k] = sugs[k];
          handleApproveReviseLoop(classSlot, subset);
          showLeagueBanner(`Planned ${keys.length}-day revise loop`, 'win', classSlot.title);
          return `Scheduled ${keys.length} weekly revise sessions for "${classSlot.title}" in your best open gaps.`;
        }
        case 'edit-slot': {
          const existing = slotsRef.current.find((s) => s.id === action.slotId);
          if (!existing) return `Could not locate "${action.label}" to edit.`;
          pushUndo(`Edited ${existing.title}`);
          handleUpdateSlot({ ...existing, ...action.patch });
          showLeagueBanner(`Updated ${existing.title}`, 'win');
          return `Updated "${existing.title}" (tap Undo anytime to restore).`;
        }
        case 'move-slot-one-week': {
          const existing = slotsRef.current.find((s) => s.id === action.slotId);
          if (!existing) return `Could not locate "${action.label}".`;
          pushUndo(`Moved ${existing.title} (this week)`);
          handleMoveRecurringSlotOneWeekOnly(
            existing,
            action.sourceDateISO,
            getDayOfWeek(parseISODateLocal(action.targetDateISO)),
            action.targetDateISO,
            action.startTime,
            action.endTime,
          );
          showLeagueBanner(`Moved ${existing.title}`, 'win', 'This week only');
          return `Moved "${existing.title}" for this week only to ${formatShortDateISO(action.targetDateISO)} (${formatTime12h(action.startTime)}–${formatTime12h(action.endTime)}).`;
        }
        case 'restore-skipped-date': {
          pushUndo(`Restored ${action.label}`);
          handleRestoreSkippedSlotForDate(action.slotId, action.dateISO);
          showLeagueBanner(`Restored ${formatShortDateISO(action.dateISO)}`, 'win', action.label);
          return `Restored "${action.label}" on ${formatShortDateISO(action.dateISO)}.`;
        }
        case 'start-focus-session': {
          const slot = slotsRef.current.find((s) => s.id === action.slotId);
          if (!slot) return `Could not find "${action.label}" to start focus.`;
          setAriaOpen(false);
          handleStartFocusSession(slot);
          return null;
        }
        case 'restore-default-classes': {
          pushUndo('Restored default classes');
          handleResetCleanSchedule();
          showLeagueBanner('Default classes restored', 'win');
          return 'Restored the original default class schedule (tap Undo anytime to revert).';
        }
        case 'run-auto-plan-day': {
          setAriaOpen(false);
          handleOpenAutoPlanDay();
          return null;
        }
        case 'delete-template': {
          pushUndo(`Deleted template ${action.title}`);
          handleDeleteUserTemplate(action.templateId);
          showLeagueBanner(`Deleted ${action.title}`, 'promo');
          return `Deleted series template "${action.title}".`;
        }
        case 'edit-paper': {
          const existing = papers.find((p) => p.id === action.paperId);
          if (!existing) return `Could not find paper "${action.label}".`;
          pushUndo(`Updated ${existing.paperName}`);
          handleUpdatePaper({ ...existing, ...action.patch });
          showLeagueBanner(`Updated ${existing.paperName}`, 'win');
          return `Updated "${existing.paperName}" score to ${action.patch.combinedPercent ?? existing.combinedPercent}%.`;
        }
        case 'adjust-goal-manual': {
          pushUndo(`Adjusted goal ${action.title}`);
          handleAdjustManualGoal(action.goalId, action.delta);
          return `Adjusted "${action.title}" progress by ${action.delta >= 0 ? '+' : ''}${action.delta}.`;
        }
        case 'clear-daily-logs': {
          pushUndo(`Cleared ${action.scope} logs`);
          if (action.scope === 'all') {
            setDailyLogs({});
          } else if (action.scope === 'today') {
            const target = action.dateISO ?? liveTodayISO;
            setDailyLogs((prev) => {
              const next = { ...prev };
              delete next[target];
              return next;
            });
          } else {
            const monISO = getMondayISOForDate(action.dateISO ?? liveTodayISO);
            setDailyLogs((prev) => {
              const next = { ...prev };
              for (let i = 0; i < 7; i++) {
                delete next[addDaysISO(monISO, i)];
              }
              return next;
            });
          }
          showLeagueBanner(`Cleared ${action.scope} logs`, 'promo');
          return `Cleared ${action.scope === 'all' ? 'all daily completion logs' : action.scope === 'week' ? "this week's completion logs" : "today's completion log"} (tap Undo anytime).`;
        }
        case 'transfer-to-reserve': {
          pushUndo(`Transferred to Reserve`);
          handleTransferToReserve(action.amountUsd);
          return `Transferred ${formatCurrency(action.amountUsd, { mode: wealthRef.current.currencyMode, rate: fxRateRef.current.usdToLkr })} into your Sovereign Reserve.`;
        }
        case 'refresh-fx': {
          void handleRefreshFx();
          return 'Refreshing the live USD / LKR exchange rate now — all prices will update automatically.';
        }
        case 'buy-asset': {
          if (action.kind === 'vehicle') {
            const v = DEALERSHIP_VEHICLES.find((x) => x.id === action.catalogId);
            if (!v) return `Could not find vehicle "${action.label}".`;
            handlePurchaseVehicle(v);
            return `Processed purchase for ${v.year} ${v.brand} ${v.model}.`;
          }
          const l = LUXURY_MARKETPLACE_ITEMS.find((x) => x.id === action.catalogId);
          if (!l) return `Could not find item "${action.label}".`;
          handlePurchaseLuxury(l);
          return `Processed purchase for ${l.name}.`;
        }
        case 'sell-asset': {
          handleSellAsset(action.instanceId);
          return `Sold "${action.label}" and deposited proceeds into Liquid Cash.`;
        }
        case 'toggle-wishlist': {
          handleToggleWishlist(action.catalogId);
          return `Updated wishlist for "${action.label}".`;
        }
        case 'set-featured-asset': {
          handleSetFeaturedAsset(action.instanceId);
          return `Set "${action.label}" as your featured portfolio asset.`;
        }
        case 'unlock-ability': {
          handleUnlockAbility(action.abilityId);
          return `Processed unlock for "${action.label}".`;
        }
        case 'buy-ability-charge': {
          handleBuyCharge(action.abilityId);
          return `Processed +1 charge for "${action.label}".`;
        }
        case 'activate-focus-rush': {
          handleActivateFocusRush(60);
          return 'Activated 2× Overtime Mode (60m Focus Rush & Lock).';
        }
        case 'use-scholar-hourglass': {
          handleUseScholarHourglass();
          return 'Activated Executive Overtime Pass (90m 2× income & Lock).';
        }
        case 'buy-cosmetic': {
          if (action.kind === 'artifact') handleBuyVaultArtifact(action.id as VaultArtifactId);
          if (action.kind === 'ring') handleBuyRingSkin(action.id as RingSkinId);
          if (action.kind === 'crest') handleBuyCrestFrame(action.id as CrestFrameId);
          if (action.kind === 'gear')
            handleBuyTacticalGear(action.id as 'pardon_scroll' | 'scholar_hourglass');
          return `Processed "${action.label}".`;
        }
        case 'equip-cosmetic': {
          if (action.kind === 'artifact')
            handleEquipVaultArtifact(action.id as VaultArtifactId | null);
          if (action.kind === 'ring' && action.id) handleEquipRingSkin(action.id as RingSkinId);
          if (action.kind === 'crest' && action.id)
            handleEquipCrestFrame(action.id as CrestFrameId);
          return `Equipped "${action.label}".`;
        }
        case 'adjust-xp-crystals': {
          pushUndo(action.note);
          setProgression((prev) => ({
            ...prev,
            xp: Math.max(0, prev.xp + action.xpDelta),
            crystals: Math.max(0, prev.crystals + action.crystalsDelta),
          }));
          showLeagueBanner(action.note, 'win');
          return `Updated ${action.xpDelta !== 0 ? `XP (${action.xpDelta >= 0 ? '+' : ''}${action.xpDelta})` : ''}${action.crystalsDelta !== 0 ? `Crystals (${action.crystalsDelta >= 0 ? '+' : ''}${action.crystalsDelta})` : ''}.`;
        }
        case 'set-calm-backdrop': {
          setCalmBackdrop(action.enabled);
          return `Turned Calm Backdrop ${action.enabled ? 'ON' : 'OFF'}.`;
        }
        case 'set-glass-transparency': {
          handleChangeTransparency(action.value);
          return `Set glass transparency to ${action.value}%.`;
        }
        case 'factory-reset-all': {
          pushUndo('Full Factory Reset');
          setManagedClasses([]);
          setSlots([]);
          setTasks([]);
          setMissedItems([]);
          setPapers([]);
          setGoals([]);
          setDailyLogs({});
          setSavedTutors([]);
          setUnitCoveredMap({});
          setUserTemplates([]);
          const freshWealth = createInitialWealthState(liveTodayISO);
          wealthRef.current = freshWealth;
          setWealth(freshWealth);
          const freshKavindi = createDefaultKavindiProfileState(liveTodayISO);
          kavindiProfileRef.current = freshKavindi;
          setKavindiProfile(freshKavindi);
          setProgression(createDefaultProgressionState());
          showLeagueBanner('Factory Reset Complete', 'promo', 'Tap Undo to restore');
          return 'Performed a full factory reset across study data, classes, papers, goals, logs, tutors, wealth, and Kavindi payroll. Tap Undo anytime to revert.';
        }
        case 'navigate': {
          setAriaOpen(false);
          if (action.tab) handleSelectTab(action.tab);
          if (action.overlay === 'goals') handleOpenGoals();
          if (action.overlay === 'blocker') handleOpenBlocker();
          if (action.overlay === 'auto-plan') handleOpenAutoPlanDay();
          if (action.overlay === 'bounce-back') setBounceBackOpen(true);
          if (action.overlay === 'countdown') handleOpenExamCountdown();
          if (action.overlay === 'leaderboard') handleOpenLeaderboard();
          if (action.overlay === 'appearance') handleOpenAppearance();
          if (action.overlay === 'weekly-focus') handleOpenWeeklyFocusSuggest();
          if (action.overlay === 'wealth') handleOpenWealthSection('overview');
          if (action.overlay === 'forbes') handleOpenWealthSection('forbes');
          if (action.overlay === 'abilities') handleOpenAbilities();
          if (action.overlay === 'permissions') handleOpenPermissions();
          return null;
        }
        case 'set-theme': {
          setIsDark(action.dark);
          return `Switched to ${action.dark ? 'Dark' : 'Light'} Mode.`;
        }
        case 'undo': {
          if (undoStack.length === 0) return 'Nothing left to undo right now.';
          handleUndo();
          return 'Reverted your last change.';
        }
        case 'export-backup': {
          const json = handleExportBackupJson();
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `this-week-backup-${liveTodayISO}.json`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          return 'Downloaded your full offline backup JSON.';
        }
        case 'smart-gap-filler': {
          const res = handleRunSmartGapFiller();
          return res.message;
        }
        case 'focus-series': {
          setAriaOpen(false);
          openPlannerTask(action.taskId);
          return null;
        }
        default:
          return null;
        }
      };
      return runSingle(incomingAction);
    },
    [
      clearExpiredManualLock,
      fridayAnchor,
      fridayOverrides,
      goals.length,
      handleActivateFocusRush,
      handleAddGoal,
      handleAddManagedClass,
      handleAddMissed,
      handleAddPaper,
      handleAddSavedTutor,
      handleAddSlot,
      handleAddTask,
      handleAdjustManualGoal,
      handleApproveReviseLoop,
      handleApproveSuggestedSlotsBatch,
      handleBuyCharge,
      handleBuyCrestFrame,
      handleBuyRingSkin,
      handleBuyTacticalGear,
      handleBuyVaultArtifact,
      handleChangeCurrencyMode,
      handleChangeFridayModeForWeek,
      handleChangeTransparency,
      handleDeleteGoal,
      handleDeleteManagedClass,
      handleDeleteMissed,
      handleDeletePaper,
      handleDeleteSavedTutor,
      handleDeleteSlot,
      handleDeleteTask,
      handleDeleteUserTemplate,
      handleEquipCrestFrame,
      handleEquipRingSkin,
      handleEquipVaultArtifact,
      handleExportBackupJson,
      handleGiveKavindiBonus,
      handleMoveRecurringSlotOneWeekOnly,
      handleOpenAbilities,
      handleOpenAppearance,
      handleOpenAutoPlanDay,
      handleOpenBlocker,
      handleOpenExamCountdown,
      handleOpenGoals,
      handleOpenLeaderboard,
      handleOpenPermissions,
      handleOpenWealthSection,
      handleOpenWeeklyFocusSuggest,
      handlePayKavindiSalary,
      handlePurchaseLuxury,
      handlePurchaseVehicle,
      handleRefreshFx,
      handleResetCleanSchedule,
      handleRestoreSkippedSlotForDate,
      handleRunSmartGapFiller,
      handleSelectTab,
      handleSellAsset,
      handleSetFeaturedAsset,
      handleSkipSlotForDate,
      handleStartFocusSession,
      handleStartManualLock,
      handleToggleMissedCovered,
      handleToggleSlotComplete,
      handleToggleTaskComplete,
      handleToggleUnitCovered,
      handleToggleWishlist,
      handleTransferToReserve,
      handleUndo,
      handleUnlockAbility,
      handleUnscheduleSlots,
      handleUpdateKavindiSalary,
      handleUpdateManagedClass,
      handleUpdatePaper,
      handleUpdateSlot,
      handleUseScholarHourglass,
      liveTodayISO,
      managedClasses,
      openPlannerTask,
      papers,
      pushUndo,
      savedTutors.length,
      showLeagueBanner,
      undoStack.length,
    ],
  );

  const liveFocusSession = useMemo(
    () => (liveFocusSlotId ? slots.find((s) => s.id === liveFocusSlotId) ?? null : null),
    [liveFocusSlotId, slots],
  );

  const liveFocusSeriesTask = useMemo(
    () =>
      liveFocusSession?.linkedTaskId
        ? tasks.find((t) => t.id === liveFocusSession.linkedTaskId) ?? null
        : null,
    [liveFocusSession, tasks],
  );

  const liveFocusMeta = useMemo(() => {
    if (!liveFocusSession?.linkedTaskId || !liveFocusSeriesTask) {
      return { nextQueued: null as TimetableSlot | null, streak: 0 };
    }
    const seriesSessions = slots
      .filter((s) => s.linkedTaskId === liveFocusSeriesTask.id)
      .sort(
        (a, b) =>
          (a.seriesOrder ?? a.seriesDayIndex ?? 999) -
          (b.seriesOrder ?? b.seriesDayIndex ?? 999),
      );
    const nextQueued =
      seriesSessions.find(
        (s) => s.id !== liveFocusSession.id && !isSessionDoneForSeries(s, dailyLogs),
      ) ?? null;
    const momentum = evaluateSeriesMomentum({
      task: liveFocusSeriesTask,
      sessions: seriesSessions,
      dailyLogs,
      todayISO: liveTodayISO,
    });
    return { nextQueued, streak: momentum.streakCount };
  }, [dailyLogs, liveFocusSeriesTask, liveFocusSession, liveTodayISO, slots]);

  const redemptionStats = useMemo(() => {
    const checkInVals = Object.values(progression?.checkIns ?? {});
    const fallbackAttempts = checkInVals.filter(
      (c) => c.outcome === 'missed-rescued' || c.outcome === 'failed-locked',
    ).length;
    const fallbackWins = checkInVals.filter(
      (c) =>
        c.outcome === 'completed' &&
        slots.some((s) => s.id === c.slotId && s.isRescueSlot),
    ).length;
    const attempts = Math.max(progression.redemptionAttempts ?? 0, fallbackAttempts);
    const wins = Math.min(attempts, Math.max(progression.redemptionWins ?? 0, fallbackWins));
    return { attempts, wins };
  }, [progression.checkIns, progression.redemptionAttempts, progression.redemptionWins, slots]);

  const pendingMissedCount = useMemo(
    () => missedItems.filter((m) => m.status === 'active').length,
    [missedItems],
  );

  const unreviewedPapersCount = useMemo(
    () => papers.filter((p) => p.reviewStatus === 'needs-review').length,
    [papers],
  );

  const activeTasksCount = useMemo(
    () => tasks.filter((t) => t.status === 'active').length,
    [tasks],
  );

  const navBadges = useMemo<Partial<Record<TabId, number>>>(
    () => ({
      planner: activeTasksCount,
      missed: pendingMissedCount,
      papers: unreviewedPapersCount,
    }),
    [activeTasksCount, pendingMissedCount, unreviewedPapersCount],
  );

  const missingPermCount = useMemo(() => {
    if (!nativePerms) return 0;
    if (!nativePerms.isNativeAndroid) {
      return nativePerms.notifications ? 0 : 1;
    }
    return [
      nativePerms.notifications,
      nativePerms.usageAccess,
      nativePerms.overlayAccess,
      nativePerms.batteryUnrestricted,
    ].filter((granted) => !granted).length;
  }, [nativePerms]);

  const activeAurora = useMemo(
    () => AURORA_THEMES.find((a) => a.id === effStudio.auroraTheme) ?? AURORA_THEMES[0],
    [effStudio.auroraTheme],
  );

  const bgHex =
    effStudio.auroraTheme === 'custom'
      ? isDark
        ? effStudio.customBgHex
        : activeAurora.lightBg
      : isDark
        ? activeAurora.darkBg
        : activeAurora.lightBg;

  const orb1Color =
    effStudio.auroraTheme === 'custom' ? effStudio.customOrb1Hex : activeAurora.orb1;
  const orb2Color =
    effStudio.auroraTheme === 'custom' ? effStudio.customOrb2Hex : activeAurora.orb2;
  const isCustomOrAurora = effStudio.auroraTheme !== 'sapphire';

  return (
    <div
      className="relative min-h-screen overflow-x-hidden bg-[#DCEBFF] text-[#07142B] transition-colors duration-300 dark:bg-[#02081A] dark:text-white"
      style={isCustomOrAurora ? { backgroundColor: bgHex } : undefined}
    >
      {/* GPU-Isolated Liquid Crystal Chromatic Silk Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden [transform:translateZ(0)]"
      >
        <div className="arctic-grid-bg absolute inset-0 opacity-60 dark:opacity-55" />
        <div
          className="absolute inset-0 opacity-100"
          style={{
            background: isCustomOrAurora
              ? `radial-gradient(ellipse 90% 65% at 50% 24%, ${orb1Color} 0%, ${orb2Color} 46%, rgba(0,0,0,0) 80%)`
              : 'radial-gradient(ellipse 90% 62% at 14% 12%, rgba(14,165,233,0.60) 0%, rgba(16,185,129,0.38) 40%, rgba(56,189,248,0) 76%), radial-gradient(ellipse 80% 56% at 88% 28%, rgba(139,92,246,0.44) 0%, rgba(59,130,246,0.32) 44%, rgba(129,140,248,0) 78%), radial-gradient(ellipse 82% 58% at 72% 84%, rgba(244,114,182,0.30) 0%, rgba(245,158,11,0.34) 44%, rgba(34,211,238,0) 76%)',
          }}
        />
        <div
          className={`${calmBackdrop ? '' : 'animate-orb-a'} absolute -left-28 -top-24 h-[580px] w-[580px] rounded-full opacity-95`}
          style={{
            background: `radial-gradient(circle, ${isCustomOrAurora ? orb1Color : 'rgba(6,182,212,0.58)'} 0%, ${isCustomOrAurora ? orb2Color : 'rgba(16,185,129,0.40)'} 44%, rgba(37,99,235,0) 74%)`,
          }}
        />
        <div
          className={`${calmBackdrop ? '' : 'animate-orb-b'} absolute right-[-110px] top-[14%] h-[540px] w-[540px] rounded-full opacity-95`}
          style={{
            background: `radial-gradient(circle, ${isCustomOrAurora ? orb2Color : 'rgba(99,102,241,0.50)'} 0%, ${isCustomOrAurora ? orb1Color : 'rgba(192,132,252,0.34)'} 46%, rgba(16,185,129,0) 74%)`,
          }}
        />
        <div
          className={`${calmBackdrop ? '' : 'animate-orb-a'} absolute bottom-[-110px] left-[10%] h-[540px] w-[540px] rounded-full opacity-92`}
          style={{
            background: `radial-gradient(circle, ${isCustomOrAurora ? orb1Color : 'rgba(245,158,11,0.42)'} 0%, ${isCustomOrAurora ? orb2Color : 'rgba(34,211,238,0.38)'} 46%, rgba(59,130,246,0) 74%)`,
          }}
        />
        {/* Diamond/Apex Live Particles Layer (lightweight GPU transform, zero shadow blur passes) */}
        {effStudio.liveParticles !== 'off' && (
          <div className="absolute inset-0 overflow-hidden">
            {PARTICLE_SEEDS.map((p, idx) => {
              const pColor =
                effStudio.liveParticles === 'sparks'
                  ? 'rgba(52,211,153,0.92)'
                  : effStudio.liveParticles === 'stardust'
                    ? 'rgba(251,191,36,0.92)'
                    : 'rgba(103,232,249,0.92)';
              const pFade =
                effStudio.liveParticles === 'sparks'
                  ? 'rgba(52,211,153,0)'
                  : effStudio.liveParticles === 'stardust'
                    ? 'rgba(251,191,36,0)'
                    : 'rgba(103,232,249,0)';
              return (
                <span
                  key={idx}
                  className="animate-particle absolute rounded-full"
                  style={{
                    left: p.left,
                    top: p.top,
                    width: p.size * 2.2,
                    height: p.size * 2.2,
                    animationDelay: p.delay,
                    animationDuration: p.dur,
                    background: `radial-gradient(circle, ${pColor} 0%, ${pColor} 32%, ${pFade} 72%)`,
                  }}
                />
              );
            })}
          </div>
        )}
      </div>

      <div className="relative z-10">
        <TopBar
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
          blockerActive={activeLock.active}
          onOpenBlockerPreview={handleOpenBlocker}
          onOpenAppearance={handleOpenAppearance}
          appearanceOpen={appearanceOpen}
          onOpenWealthCentre={handleOpenAbilities}
          wealthOpen={abilitiesOpen}
          currentLeague={progression.currentLeague}
          wealthTierId={wealth.currentTierId}
          crestFrame={effStudio.crestFrame}
          netWorthUsd={computeNetWorthUsd(wealth)}
          currencyMode={wealth.currencyMode}
          usdToLkr={fxRate.usdToLkr}
          overtimeActive={isFocusRushActive(progression)}
          hasMissingPermissions={missingPermCount > 0}
          liveBannerText={liveBanner?.text ?? null}
          liveBannerSubject={liveBanner?.subject ?? null}
          onOpenLiveBanner={handleOpenLiveBanner}
        />

        {/* League Promotion / Trophy Feedback Toast */}
        {leagueBanner && (
          <div className="animate-water-bubble-in mx-auto mt-2 max-w-md px-4">
            <div
              className={`ios-glass-modal flex items-center justify-between gap-2.5 rounded-full border px-4 py-2 text-xs ${
                leagueBanner.tone === 'promo'
                  ? 'border-amber-400/70'
                  : leagueBanner.tone === 'loss'
                    ? 'border-rose-500/60'
                    : 'border-emerald-400/60'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                {leagueBanner.tone === 'promo' ? (
                  <LeagueCrest league={progression.currentLeague} size="xs" />
                ) : leagueBanner.tone === 'loss' ? (
                  <TrendingDown className="h-4 w-4 shrink-0 text-rose-500" />
                ) : (
                  <TrendingUp className="h-4 w-4 shrink-0 text-emerald-500" />
                )}
                <div className="min-w-0">
                  <p className="truncate font-bold text-[#07142B] dark:text-white">
                    {leagueBanner.text}
                  </p>
                  {leagueBanner.subtext && (
                    <p className="truncate text-[10.5px] text-[#0B234A]/75 dark:text-sky-200/80">
                      {leagueBanner.subtext}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLeagueBanner(null)}
                aria-label="Dismiss trophy alert"
                className="tactile-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Floating Pre-Slot / End-of-Slot Alert Toast */}
        {reminderToast && (
          <div className="animate-water-bubble-in mx-auto mt-2 max-w-md px-4">
            <div className="ios-glass-modal flex items-center justify-between gap-3 rounded-full px-4 py-2.5 text-xs">
              <div className="flex min-w-0 items-center gap-2.5">
                <Bell className="h-4 w-4 shrink-0 text-blue-600 dark:text-cyan-300" />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#07142B] dark:text-white">
                    {reminderToast.title}
                  </p>
                  <p className="truncate text-[11px] text-[#0B234A]/75 dark:text-sky-200/80">
                    {reminderToast.subtitle} · {reminderToast.startTime}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissReminderToast}
                aria-label="Dismiss reminder"
                className="tactile-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#07142B] dark:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <main
          ref={mainRef}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
        >
          <div
            key={activeTab}
            className={
              tabDirection === 'right'
                ? 'animate-tab-right'
                : tabDirection === 'left'
                  ? 'animate-tab-left'
                  : undefined
            }
          >
          <ViewErrorBoundary resetKey={activeTab}>
          {activeTab === 'day' && (
            <DayView
              todayISO={liveTodayISO}
              slots={slots}
              tasks={tasks}
              missedItems={missedItems}
              papers={papers}
              dailyLogs={dailyLogs}
              activeLock={activeLock}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              unitCoveredMap={unitCoveredMap}
              progression={progression}
              wealthTransactions={wealth.transactions}
              studio={studio}
              pendingMissedCount={pendingMissedCount}
              unreviewedPapersCount={unreviewedPapersCount}
              onToggleSlotComplete={handleToggleSlotComplete}
              onToggleQueuedSessionComplete={handleToggleQueuedSessionComplete}
              onMarkSlotIncomplete={handleMarkSlotIncomplete}
              onUpdateSlot={handleUpdateSlot}
              onDeleteSlot={handleDeleteSlot}
              onUnscheduleSlot={handleUnscheduleSlot}
              onLinkSlotToSeries={handleLinkSlotToSeries}
              onToggleTaskComplete={handleToggleTaskComplete}
              onUpdateTask={handleUpdateTask}
              onConvertSlotToSeries={handleConvertSlotToSeries}
              onRequestSlotPicker={handleRequestSlotPicker}
              onScheduleStandaloneSlot={(session, sug) => {
                const targetDate = sug.dateISO ?? resolveDateISOForSlotDay(sug.day);
                handleUpdateSlot({
                  ...session,
                  isUnscheduled: false,
                  day: sug.day,
                  specificDateISO: targetDate,
                  startTime: sug.startTime,
                  endTime: sug.endTime,
                  autoBlock: sug.autoBlock,
                  plannedDurationMins: getDurationMinutes(sug.startTime, sug.endTime),
                });
              }}
              onToggleMissedCovered={handleToggleMissedCovered}
              onQuickAddSlot={handleAddSlot}
              onQuickAddTask={handleAddTask}
              onQuickAddMissed={handleAddMissed}
              onOpenBlockerPreview={handleOpenBlocker}
              onOpenAbilities={handleOpenAbilities}
              onOpenExamCountdown={handleOpenExamCountdown}
              onOpenLeaderboard={handleOpenLeaderboard}
              goalsSummary={goalsSummary}
              onOpenGoals={handleOpenGoals}
              inspectDateRequest={inspectDayRequest}
              onOpenWeeklyFocusSuggest={handleOpenWeeklyFocusSuggest}
              onAcceptWeeklyFocusPlan={handleAcceptAndScheduleWeeklyFocus}
              onGoToTimetable={handleGoToTimetable}
              onOpenPlannerForTask={openPlannerTask}
              onOpenPlanner={handleGoToPlanner}
              onOpenMissedPage={handleGoToMissed}
              onOpenPapers={handleGoToPapers}
              onOpenAutoPlanDay={handleOpenAutoPlanDay}
              onOpenBounceBack={() => setBounceBackOpen(true)}
              onStartFocusSession={handleStartFocusSession}
              onRequestCutSlot={handleRequestCutSlot}
            />
          )}

          {activeTab === 'timetable' && (
            <TimetableView
              slots={slots}
              tasks={tasks}
              missedItems={missedItems}
              studio={studio}
              weekOffset={weekOffset}
              onChangeWeekOffset={setWeekOffset}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              onChangeFridayModeForWeek={handleChangeFridayModeForWeek}
              onResetFridayOverrideForWeek={handleResetFridayOverrideForWeek}
              dailyLogs={dailyLogs}
              onResetCleanSchedule={handleResetCleanSchedule}
              isActive={true}
              onDragActiveChange={setIsTimetableDragging}
              onAddSlot={handleAddSlot}
              onUpdateSlot={handleUpdateSlot}
              onDeleteSlot={handleDeleteSlot}
              onUnscheduleSlot={handleUnscheduleSlot}
              onLinkSlotToSeries={handleLinkSlotToSeries}
              onSkipSlotForDate={handleSkipSlotForDate}
              onRestoreSkippedSlotForDate={handleRestoreSkippedSlotForDate}
              onMoveRecurringSlotOneWeekOnly={handleMoveRecurringSlotOneWeekOnly}
              onOpenReviseLoop={setReviseLoopClassSlot}
              onToggleSlotComplete={handleToggleSlotComplete}
              onOpenPlannerForTask={openPlannerTask}
              onConvertSlotToSeries={handleConvertSlotToSeries}
              onOpenMissedPage={handleGoToMissed}
              onOpenAutoPlanDay={handleOpenAutoPlanDay}
              onStartFocusSession={handleStartFocusSession}
              onRequestCutSlot={handleRequestCutSlot}
            />
          )}

          {activeTab === 'planner' && (
            <PlannerView
              tasks={tasks}
              missedItems={missedItems}
              slots={slots}
              dailyLogs={dailyLogs}
              fridayWeekMode={fridayWeekMode}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              unitCoveredMap={unitCoveredMap}
              focusRushActive={isFocusRushActive(progression)}
              focusedTaskId={focusedTaskId}
              onClearFocusedTask={handleClearFocusedTask}
              onAddTask={handleAddTask}
              onUpdateTask={handleUpdateTask}
              onDeleteTask={handleDeleteTask}
              onReorderTasks={handleReorderTasks}
              onAddSlot={handleAddSlot}
              onUpdateSlot={handleUpdateSlot}
              onDeleteSlot={handleDeleteSlot}
              onUnscheduleSlot={handleUnscheduleSlot}
              onUnscheduleSlots={handleUnscheduleSlots}
              onLinkSlotToSeries={handleLinkSlotToSeries}
              onApproveSuggestedSlot={handleApproveSuggestedSlot}
              onApproveSuggestedSlotsBatch={handleApproveSuggestedSlotsBatch}
              onRequestSlotPicker={handleRequestSlotPicker}
              onToggleLinkedSlotComplete={handleToggleLinkedSlotComplete}
              onMarkLinkedSlotIncomplete={handleMarkLinkedSlotIncomplete}
              onDeleteLinkedSlot={handleDeleteSlot}
              onToggleUnitCovered={handleToggleUnitCovered}
              onOpenWeeklyFocusSuggest={handleOpenWeeklyFocusSuggest}
              onOpenFocusRush={handleOpenBlocker}
              studio={studio}
              userTemplates={userTemplates}
              onSaveUserTemplate={handleSaveUserTemplate}
              onDeleteUserTemplate={handleDeleteUserTemplate}
              onPushUndo={pushUndo}
              onStartFocusSession={handleStartFocusSession}
              onCreateWrapUpRescueSeries={handleCreateWrapUpRescueSeries}
            />
          )}

          {activeTab === 'classes' && (
            <ClassesSectionPanel
              managedClasses={managedClasses}
              savedTutors={savedTutors}
              slots={slots}
              tasks={tasks}
              dailyLogs={dailyLogs}
              onAddManagedClass={handleAddManagedClass}
              onUpdateManagedClass={handleUpdateManagedClass}
              onDeleteManagedClass={handleDeleteManagedClass}
              onSyncClassFixtures={handleSyncClassFixtures}
              onPlanClassReviseLoop={handlePlanClassReviseLoop}
              onToggleReviseSlotComplete={handleToggleLinkedSlotComplete}
              onOpenReviseSeriesTask={openPlannerTask}
              onAddSavedTutor={handleAddSavedTutor}
              onDeleteSavedTutor={handleDeleteSavedTutor}
            />
          )}

          {activeTab === 'missed' && (
            <MissedView
              missedItems={missedItems}
              slots={slots}
              dailyLogs={dailyLogs}
              fridayWeekMode={fridayWeekMode}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              canSmartGapFill={isAbilityActive(progression, 'smart_gap_filler')}
              onOpenAbilities={handleOpenAbilities}
              onRunSmartGapFiller={handleRunSmartGapFiller}
              onAddMissed={handleAddMissed}
              onUpdateMissed={handleUpdateMissed}
              onDeleteMissed={handleDeleteMissed}
              onApproveMissedSlots={handleApproveMissedSlots}
              onRequestSlotPicker={handleRequestSlotPicker}
              onToggleLinkedSlotComplete={handleToggleLinkedSlotComplete}
              onDeleteLinkedSlot={handleDeleteSlot}
              onConvertToCoverSeries={handleConvertMissedToCoverSeries}
            />
          )}

          {activeTab === 'papers' && (
            <PapersView
              papers={papers}
              tasks={tasks}
              reviewChainActive={isAbilityActive(progression, 'review_chain_radar')}
              onOpenAbilities={handleOpenAbilities}
              onAddPaper={handleAddPaper}
              onUpdatePaper={handleUpdatePaper}
              onDeletePaper={handleDeletePaper}
              onCreateOrOpenReviewTask={handleCreateOrOpenReviewTask}
              onToggleReviewStatus={handleToggleReviewStatus}
              isDark={isDark}
            />
          )}
          </ViewErrorBoundary>

          </div>
        </main>

        <BottomNav
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          badges={navBadges}
        />

        {examCountdownOpen &&
          typeof document !== 'undefined' && (
            <ViewErrorBoundary
              modalMode
              resetKey={`countdown-${String(examCountdownOpen)}`}
              onRecover={handleCloseExamCountdown}
            >
              {createPortal(
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Exam Countdown"
                  className="animate-overlay-in sheet-scroll fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-[#EAF2FF]/[0.97] text-[#07142B] dark:bg-[#03091B]/[0.97] dark:text-white"
                >
                  <header className="ios-glass-topbar sticky top-0 z-20">
                    <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3.5 sm:px-6">
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          handleCloseExamCountdown();
                        }}
                        className="ios-glass-control inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#07142B] transition-transform active:scale-95 dark:text-white"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Back</span>
                      </button>
                      <span className="font-brand text-sm font-bold tracking-tight text-[#07142B] dark:text-white sm:text-base">
                        Exam Countdown
                      </span>
                      <div className="w-16" aria-hidden="true" />
                    </div>
                  </header>

                  <CountdownView
                    activeLock={activeLock}
                    onOpenBlockerPreview={() => {
                      handleCloseExamCountdown();
                      handleOpenBlocker();
                    }}
                    isActive={true}
                    calmBackdrop={calmBackdrop}
                    unitCoveredMap={unitCoveredMap}
                    papers={papers}
                    missedItems={missedItems}
                    dailyLogs={dailyLogs}
                    progression={progression}
                    onOpenAbilities={() => {
                      handleCloseExamCountdown();
                      handleOpenAbilities();
                    }}
                  />
                </div>,
                document.body,
              )}
            </ViewErrorBoundary>
          )}

        {blockerModalOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`blocker-${String(blockerModalOpen)}`}
            onRecover={handleCloseBlocker}
          >
            <FocusRushSheet
              open
              activeLock={activeLock}
              progression={progression}
              missingPermissionsCount={missingPermCount}
              onStartManualLock={handleStartManualLock}
              onActivateFocusRush={handleActivateFocusRush}
              onOpenPermissions={handleOpenPermissions}
              onClose={handleCloseBlocker}
            />
          </ViewErrorBoundary>
        )}

        {abilitiesOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`wealth-${String(abilitiesOpen)}-${wealth.currentTierId}`}
            onRecover={handleCloseAbilities}
          >
            <WealthCentreOverlay
              open
              onClose={handleCloseAbilities}
              wealth={wealth}
              fxRate={fxRate}
              onRefreshFx={handleRefreshFx}
              fxRefreshing={fxRefreshing}
              onChangeCurrencyMode={handleChangeCurrencyMode}
              progression={progression}
              studio={effStudio}
              streakDays={progression.streakDays}
              onPurchaseVehicle={handlePurchaseVehicle}
              onPurchaseLuxury={handlePurchaseLuxury}
              onSellAsset={handleSellAsset}
              onSetFeaturedAsset={handleSetFeaturedAsset}
              onToggleWishlist={handleToggleWishlist}
              onTransferToReserve={handleTransferToReserve}
              onUnlockAbility={handleUnlockAbility}
              onBuyCharge={handleBuyCharge}
              onActivateOvertime={handleActivateFocusRush}
              onBuyGear={handleBuyTacticalGear}
              onUseHourglass={handleUseScholarHourglass}
              onBuyArtifact={handleBuyVaultArtifact}
              onEquipArtifact={handleEquipVaultArtifact}
              onBuyRingSkin={handleBuyRingSkin}
              onEquipRingSkin={handleEquipRingSkin}
              onBuyCrestFrame={handleBuyCrestFrame}
              onEquipCrestFrame={handleEquipCrestFrame}
              onOpenAppearance={handleOpenAppearance}
              initialSection={wealthInitialSection}
              kavindiProfile={kavindiProfile}
              todayISO={liveTodayISO}
              onUpdateKavindiSalary={handleUpdateKavindiSalary}
              onPayKavindiSalary={handlePayKavindiSalary}
            />
          </ViewErrorBoundary>
        )}

        {leaderboardOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`leaderboard-${String(leaderboardOpen)}`}
            onRecover={handleCloseLeaderboard}
          >
            <RecordsLeaderboardOverlay
              open
              todayISO={liveTodayISO}
              slots={slots}
              dailyLogs={dailyLogs}
              papers={papers}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              onClose={handleCloseLeaderboard}
              onInspectDate={handleInspectDateFromLeaderboard}
            />
          </ViewErrorBoundary>
        )}

        {goalsOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`goals-${String(goalsOpen)}`}
            onRecover={handleCloseGoals}
          >
            <GoalsOverlay
              open
              todayISO={liveTodayISO}
              goals={goals}
              evaluatedGoals={evaluatedGoals}
              summary={goalsSummary}
              tasks={tasks}
              onClose={handleCloseGoals}
              onAddGoal={handleAddGoal}
              onUpdateGoal={handleUpdateGoal}
              onDeleteGoal={handleDeleteGoal}
              onAdjustManualGoal={handleAdjustManualGoal}
              onClaimReward={handleClaimGoalReward}
            />
          </ViewErrorBoundary>
        )}

        {weeklyFocusSuggestOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`weekly-suggest-${String(weeklyFocusSuggestOpen)}`}
            onRecover={handleCloseWeeklyFocusSuggest}
          >
            <WeeklyFocusSuggestSheet
              open
              slots={slots}
              tasks={tasks}
              missedItems={missedItems}
              papers={papers}
              unitCoveredMap={unitCoveredMap}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              onSaveTaskOnly={handleSaveWeeklyFocusTaskOnly}
              onAcceptAndSchedule={handleAcceptAndScheduleWeeklyFocus}
              onClose={handleCloseWeeklyFocusSuggest}
            />
          </ViewErrorBoundary>
        )}

        {autoPlanOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`auto-plan-${String(autoPlanOpen)}`}
            onRecover={handleCloseAutoPlanDay}
          >
            <AutoPlanDaySheet
              open
              dateISO={liveTodayISO}
              slots={slots}
              tasks={tasks}
              missedItems={missedItems}
              papers={papers}
              dailyLogs={dailyLogs}
              unitCoveredMap={unitCoveredMap}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              onApplyBlocks={handleApplyAutoPlanBlocks}
              onClose={handleCloseAutoPlanDay}
            />
          </ViewErrorBoundary>
        )}

        {appearanceOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`appearance-${String(appearanceOpen)}`}
            onRecover={handleCloseAppearance}
          >
            <AppearanceSheet
              open
              transparency={glassTransparency}
              onChangeTransparency={handleChangeTransparency}
              calmBackdrop={calmBackdrop}
              onToggleCalmBackdrop={handleToggleCalmBackdrop}
              isDark={isDark}
              onToggleTheme={handleToggleTheme}
              currentLeague={progression.currentLeague}
              progression={progression}
              studio={studio}
              onChangeStudio={setStudio}
              missingPermCount={missingPermCount}
              onOpenPermissions={handleOpenPermissions}
              onExportBackupJson={handleExportBackupJson}
              onImportBackupJson={handleImportBackupJson}
              onClose={handleCloseAppearance}
            />
          </ViewErrorBoundary>
        )}

        {permissionsOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`perms-${String(permissionsOpen)}`}
            onRecover={handleClosePermissions}
          >
            <PermissionsSheet
              open
              initialStatus={nativePerms}
              onStatusUpdated={setNativePerms}
              onClose={handleClosePermissions}
            />
          </ViewErrorBoundary>
        )}

        {reviseLoopClassSlot !== null && (
          <ViewErrorBoundary
            modalMode
            resetKey={`revise-${reviseLoopClassSlot.id}`}
            onRecover={() => setReviseLoopClassSlot(null)}
          >
            <ReviseLoopSheet
              open
              classSlot={reviseLoopClassSlot}
              allSlots={slots}
              fridayWeekMode={fridayWeekMode}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              onApproveLoop={handleApproveReviseLoop}
              onClose={() => setReviseLoopClassSlot(null)}
            />
          </ViewErrorBoundary>
        )}

        {pendingCheckInQueue.length > 0 &&
          !slotPickerState &&
          !cutSessionState &&
          !liveFocusSession &&
          !blockerModalOpen &&
          !appearanceOpen &&
          !abilitiesOpen &&
          !permissionsOpen &&
          !examCountdownOpen &&
          !leaderboardOpen &&
          !weeklyFocusSuggestOpen &&
          !autoPlanOpen &&
          !bounceBackOpen && (
            <ViewErrorBoundary
              modalMode
              resetKey={`checkin-${pendingCheckInQueue[0]?.key ?? 'q'}`}
              onRecover={handleDismissCheckInsForNow}
            >
              <SlotCheckInModal
                queue={pendingCheckInQueue}
                missedItems={missedItems}
                pardonScrollCharges={progression.pardonScrollCharges ?? 0}
                redemptionStats={redemptionStats}
                onComplete={handleCheckInComplete}
                onSplitAndFinish={handleCheckInSplit}
                onMissedChooseRescue={handleCheckInMissedRescue}
                onMissedDrop={handleCheckInMissedDrop}
                onDoubleBustLock={handleCheckInDoubleBustLock}
                onUsePardonScroll={handleCheckInUsePardonScroll}
                onDismissForNow={handleDismissCheckInsForNow}
              />
            </ViewErrorBoundary>
          )}

        {liveFocusSession && (
          <ViewErrorBoundary
            modalMode
            resetKey={`live-focus-${liveFocusSession.id}`}
            onRecover={() => setLiveFocusSlotId(null)}
          >
            <LiveFocusSessionModal
              open
              session={liveFocusSession}
              seriesTask={liveFocusSeriesTask}
              nextQueuedSession={liveFocusMeta.nextQueued}
              seriesStreak={liveFocusMeta.streak}
              progression={progression}
              onToggleChecklistItem={handleLiveFocusToggleChecklistItem}
              onStartManualLock={handleStartManualLock}
              onReleaseLock={clearExpiredManualLock}
              onCompleteSession={handleLiveFocusCompleteSession}
              onSwitchSession={(nextSlot) => {
                setLiveFocusSlotId(nextSlot.id);
                if (nextSlot.autoBlock) {
                  handleStartManualLock(Math.max(15, getEffectiveDurationMinutes(nextSlot) || 60));
                }
              }}
              onCutSessionEarly={(slot, elapsedMins) => {
                setLiveFocusSlotId(null);
                const originISO = slot.specificDateISO ?? resolveDateISOForSlotDay(slot.day);
                const sMin = toMinutes(slot.startTime);
                const eMin = toExtendedEndMinutes(slot.startTime, slot.endTime);
                const rawCut = Math.max(sMin + 15, Math.min(eMin - 15, sMin + elapsedMins));
                const snappedCut = Math.round(rawCut / 15) * 15;
                const clampedCut = Math.max(sMin + 15, Math.min(eMin - 15, snappedCut));
                handleRequestCutSlot(slot, originISO, minutesToHHMM(clampedCut));
              }}
              onClose={() => setLiveFocusSlotId(null)}
            />
          </ViewErrorBoundary>
        )}

        {cutSessionState && (
          <ViewErrorBoundary
            modalMode
            resetKey={`cut-session-${cutSessionState.slot.id}`}
            onRecover={() => setCutSessionState(null)}
          >
            <CutSessionSheet
              open
              slot={cutSessionState.slot}
              originDateISO={cutSessionState.originDateISO}
              initialCutTimeHHMM={cutSessionState.initialCutTimeHHMM}
              allSlots={slots}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              onConfirmCut={handleConfirmCutSession}
              onClose={() => setCutSessionState(null)}
            />
          </ViewErrorBoundary>
        )}

        {slotPickerState && (
          <ViewErrorBoundary
            modalMode
            resetKey="slot-picker"
            onRecover={() => setSlotPickerState(null)}
          >
            <SmartSlotPickerSheet
              open
              target={slotPickerState.payload}
              slots={slots}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              onConfirmSlot={slotPickerState.onConfirm}
              onConfirmBatchSlots={slotPickerState.onConfirmBatch}
              onClose={() => setSlotPickerState(null)}
            />
          </ViewErrorBoundary>
        )}

        {bounceBackOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`bounce-back-${String(bounceBackOpen)}`}
            onRecover={() => setBounceBackOpen(false)}
          >
            <BounceBackSheet
              open={bounceBackOpen}
              todayISO={liveTodayISO}
              slots={slots}
              dailyLogs={dailyLogs}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              progression={progression}
              onApply={handleApplyBounceBack}
              onClose={() => setBounceBackOpen(false)}
            />
          </ViewErrorBoundary>
        )}

        <BreakTimerOverlay
          slots={slots}
          fridayAnchor={fridayAnchor}
          fridayOverrides={fridayOverrides}
          hidden={Boolean(liveFocusSlotId)}
        />

        <AriaAssistantSheet
          open={ariaOpen}
          onOpen={() => setAriaOpen(true)}
          onClose={() => setAriaOpen(false)}
          snapshot={ariaSnapshot}
          onExecuteAction={handleAriaExecuteAction}
          kavindiProfile={kavindiProfile}
          wealth={wealth}
          fxRate={fxRate}
          todayISO={liveTodayISO}
          onUpdateKavindiSalary={handleUpdateKavindiSalary}
          onToggleKavindiAutoPay={handleToggleKavindiAutoPay}
          onPayKavindiSalary={handlePayKavindiSalary}
          onGiveKavindiBonus={handleGiveKavindiBonus}
          hideLauncher={
            isTimetableDragging ||
            Boolean(liveFocusSlotId) ||
            examCountdownOpen ||
            blockerModalOpen ||
            appearanceOpen ||
            abilitiesOpen ||
            leaderboardOpen ||
            goalsOpen ||
            autoPlanOpen ||
            bounceBackOpen ||
            weeklyFocusSuggestOpen ||
            Boolean(slotPickerState)
          }
        />

        {undoToastLabel && undoStack.length > 0 && (
          <div className="fixed bottom-20 left-1/2 z-[65] -translate-x-1/2 px-3">
            <div className="ios-glass-modal animate-water-bubble-in flex items-center gap-2.5 rounded-full border border-cyan-500/40 px-3.5 py-2 text-xs shadow-lg">
              <span className="max-w-[200px] truncate font-semibold text-[#07142B] dark:text-white">
                {undoToastLabel}
              </span>
              <button
                type="button"
                onClick={handleUndo}
                className="tactile-press inline-flex items-center gap-1 rounded-full bg-cyan-500 px-2.5 py-1 text-[11px] font-bold text-white"
              >
                <Undo2 className="h-3 w-3" />
                Undo
              </button>
              <button
                type="button"
                onClick={() => setUndoToastLabel(null)}
                aria-label="Dismiss undo"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#0B234A]/65 dark:text-sky-200/70"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
