export type TabId =
  | 'dashboard'
  | 'timetable'
  | 'planner'
  | 'classes'
  | 'missed'
  | 'day'
  | 'papers'
  | 'countdown';

export type CoreSubjectId = 'biology' | 'physics' | 'chemistry';
export type SubjectId = CoreSubjectId | 'other';

export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export type SlotCategory = 'class' | 'self-study';

export type ClassMode = 'online' | 'physical';

export type RevisionStage = 'r1' | 'r2' | 'r3' | 'r4';

export type PaperFormat = 'both' | 'part1' | 'part2';

export type TimePreference = 'any' | 'morning' | 'afternoon' | 'night' | 'late-night';

export interface TimeExclusionWindow {
  id: string;
  label?: string;
  startTime: string; // HH:MM (24h)
  endTime: string;   // HH:MM (24h)
}

export type TaskImportance = 'low' | 'medium' | 'high' | 'urgent';

export type WeekPattern = 'every' | 'biweekly' | 'week-a' | 'week-b';

export type FridayWeekMode = 'bio-week' | 'chem-only-week';

export type MissedCategory = 'recording' | 'homework';

export interface FridayAnchor {
  mondayISO: string;
  mode: FridayWeekMode;
}

export type FridayWeekOverrides = Record<string, FridayWeekMode>;

export type PaperReviewStatus = 'none' | 'needs-review' | 'reviewed';

export interface SyllabusUnit {
  id: string;
  subject: SubjectId;
  number: number;
  code: string;
  title: string;
}

export interface ClassPreset {
  id: string;
  subject: SubjectId;
  title: string;
  teacher: string;
  kind: 'Theory' | 'Paper' | 'Revision' | 'Catch-Up' | 'School';
  defaultMode: ClassMode;
  defaultTravelBeforeMins: number;
  defaultTravelAfterMins: number;
  supportsReviseLoop: boolean;
  isSchool?: boolean;
  defaultAutoBlock?: boolean;
}

export type RegularSlotKind = 'general' | 'unit-covering' | 'homework' | 'missed';

export type SessionKind = 'live' | 'recording' | 'discussion' | 'study' | 'revision' | 'questions';

export type SeriesRingStyle = 'donut' | 'segmented' | 'bar' | 'ticks';
export type SeriesChecklistStyle =
  | 'circle'
  | 'square'
  | 'star'
  | 'habit-ring'
  | 'diamond'
  | 'hexagon'
  | 'capsule'
  | 'glow-dot';
export type CheckedItemTreatment =
  | 'strike'
  | 'dim'
  | 'strike-dim'
  | 'tint'
  | 'move-done'
  | 'collapse-done';
export type SessionDensityMode = 'compact' | 'comfortable' | 'detailed';
export type SeriesRecurrencePattern = 'none' | 'weekly' | 'biweekly' | 'week-a' | 'week-b';
export type SeriesRarity = 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary';

export interface UndoEntry {
  id: string;
  label: string;
  timestampMs: number;
  slots: TimetableSlot[];
  tasks: StudyTask[];
  missedItems: MissedLessonItem[];
  unitCoveredMap: Record<string, boolean>;
}

export interface SeriesTemplateSessionSpec {
  titleSuffix: string;
  sessionKind: SessionKind;
  durationMins: number;
  dependsOnIndex?: number; // 0-based index inside template
  checklist?: string[];
}

export interface SeriesTemplate {
  id: string;
  name: string;
  description: string;
  isBuiltIn?: boolean;
  subject?: SubjectId;
  defaultSessionMins: number;
  sessions: SeriesTemplateSessionSpec[];
  backlog?: string[];
}

export interface TimetableSlot {
  id: string;
  day: DayOfWeek;
  startTime: string; // HH:MM (24h)
  endTime: string;   // HH:MM (24h)
  intervalStartTime?: string; // HH:MM (24h) break start inside session (excluded from working hours)
  intervalEndTime?: string;   // HH:MM (24h) break end inside session (excluded from working hours)
  category: SlotCategory;
  subject: SubjectId;
  classPresetId?: string;
  title: string;
  subtitle: string;
  autoBlock: boolean;
  mode?: ClassMode;
  travelBeforeMins?: number;
  travelAfterMins?: number;
  linkedTaskId?: string;
  linkedMissedId?: string;
  seriesDayIndex?: number;
  seriesOrder?: number;
  seasonId?: string;
  sessionKind?: SessionKind;
  playbackSpeed?: 1 | 1.25 | 1.5 | 2;
  isUnscheduled?: boolean;
  plannedDurationMins?: number;
  isCompleted?: boolean;
  unitId?: string;
  revisionStage?: RevisionStage;
  sourceClassSlotId?: string;
  checklist?: StudyChecklistItem[];
  notes?: string;
  taskKind?: RegularSlotKind;
  importance?: TaskImportance;
  deadlineISO?: string;
  weekPattern?: WeekPattern;
  biweeklyAnchorISO?: string; // Reference Monday/date YYYY-MM-DD when weekPattern === 'biweekly'
  specificDateISO?: string; // One-off YYYY-MM-DD date; when omitted slot repeats weekly
  skippedDates?: string[];  // YYYY-MM-DD dates where a recurring slot is cancelled for that week only
  expiresAtISO?: string;
  isCatchUpClass?: boolean;
  isSchool?: boolean;
  isRescueSlot?: boolean;       // 1-time recovery slot created from missed check-in
  rescueSourceKey?: string;     // `${originDateISO}::${originSlotId}`
  rescheduleLocked?: boolean;   // True if failed or locked after rescue
  dependsOn?: string[];         // Session IDs required before this session
  metadataLocked?: boolean;     // Skip Series metadata sync overrides when true
  iconOverride?: string;        // Custom emoji/icon glyph override
  accentColorOverride?: string; // Custom hex accent color override
  allowOvernight?: boolean;     // Allow crossing 12:00 AM midnight cleanly
  doubleOrNothing?: boolean;    // Opt-in +40 / -100 XP risk rescue
}

export interface DayCompletionLog {
  dateISO: string; // YYYY-MM-DD
  completedSlotIds: string[];
  incompleteSlotIds?: string[];
  loggedMinutesBySlot?: Record<string, number>;
  plannedMinutes: number;
  completedMinutes: number;
  tasksTotal: number;
  tasksDone: number;
  selfMinutes?: number;
  classMinutes?: number;
  schoolMinutes?: number;
}

export interface PaperEntry {
  id: string;
  paperName: string;
  subject: SubjectId;
  classLabel: string;
  date: string; // YYYY-MM-DD
  format: PaperFormat;
  part1Score?: number;
  part1Max?: number;
  part2Score?: number;
  part2Max?: number;
  combinedPercent: number;
  note?: string;
  reviewStatus?: PaperReviewStatus;
  weakUnitIds?: string[];
  mistakesChecklist?: StudyChecklistItem[];
  linkedReviewTaskId?: string;
}

export interface StudySubtaskItem {
  id: string;
  text: string;
  done: boolean;
}

export interface StudyChecklistItem {
  id: string;
  text: string;
  done: boolean;
  dayIndex?: number; // 1-based Day number inside a Series (Day 1, Day 2...)
  subtasks?: StudySubtaskItem[];
}

export interface StudyTask {
  id: string;
  title: string;
  subject: SubjectId;
  unitId?: string;
  kind: 'task' | 'revision-loop' | 'paper-review' | 'homework' | 'missed';
  plannedDays?: number;
  sourceClassSlotId?: string;
  sourceClassTitle?: string;
  linkedPaperId?: string;
  defaultSessionMins: number;
  targetMinutes?: number;
  deadlineISO?: string;
  importance?: TaskImportance;
  checklist: StudyChecklistItem[];
  notes: string;
  status: 'active' | 'completed';
  order: number;
  createdAtISO: string;
  autoBlockDefault: boolean;
  iconEmoji?: string;
  tagline?: string;
  colorTheme?: string;
  ringStyle?: SeriesRingStyle;
  checklistStyle?: SeriesChecklistStyle;
  checkedTreatment?: CheckedItemTreatment;
  recurrencePattern?: SeriesRecurrencePattern;
  parentSeriesId?: string;
  occurrenceIndex?: number;
  lastClonedISO?: string;
  cycleWeekISO?: string;
  seriesStreakCount?: number;
  postMortemHandled?: boolean;
  coverMixPreset?: 'recordings' | 'rec-rev' | 'full-cover';
  seasons?: SeriesSeason[];
}

export interface SeriesSeason {
  id: string;
  title: string;
  subtitle?: string;
  unitId?: string;
  colorTheme?: string;
  order: number;
}

export interface MissedLessonItem {
  id: string;
  category: MissedCategory;
  subject: SubjectId;
  unitId?: string;
  title: string;
  notes: string;
  estimatedMins: number;
  playbackSpeed?: 1 | 1.25 | 1.5 | 2;
  deadlineISO?: string;
  importance: TaskImportance;
  status: 'active' | 'covered';
  autoBlockDefault: boolean;
  createdAtISO: string;
  rescheduleLocked?: boolean;
}

export interface SlotSuggestion {
  id: string;
  day: DayOfWeek;
  startTime: string;
  endTime: string;
  durationMins: number;
  reason: string;
  autoBlock: boolean;
  revisionStage?: RevisionStage;
  note?: string;
  deadlineFit?: 'before-deadline' | 'after-deadline' | 'no-deadline';
  dateISO?: string;
  seriesDayIndex?: number;
  sessionTitle?: string;
  targetSessionId?: string;
}

export interface WeekPerformance {
  weekStartISO: string;
  label: string;
  range: string;
  completionPercent: number;
  tasksDone: number;
  tasksTotal: number;
  hoursCompleted: number;
  hoursPlanned: number;
}

export interface NativePermissionStatus {
  isNativeAndroid: boolean;
  usageAccess: boolean;
  overlayAccess: boolean;
  notifications: boolean;
  batteryUnrestricted: boolean;
}

export interface ActiveLockInfo {
  active: boolean;
  reason: string;
  untilTimeLabel: string;
  untilTimestampMs: number;
  source: 'auto-slot' | 'manual' | 'none';
}

/* =====================================================================
 * v3.2.0 LEAGUES, COC TROPHY PENALTIES, ABILITIES & APPEARANCE STUDIO
 * ===================================================================== */

export type LeagueId =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'apex'
  | 'zenith';

export type VaultArtifactId =
  | 'dna_helix'
  | 'quantum_pendulum'
  | 'alchemist_flask'
  | 'astrolabe_compass'
  | 'zenith_crown_relic';

export type RingSkinId = 'classic' | 'cryo' | 'solar' | 'prism';
export type CrestFrameId = 'none' | 'titanium_halo' | 'diamond_laurel' | 'zenith_wings';

export type DivisionNumber = 3 | 2 | 1;

export type AbilityId =
  | 'streak_shield'
  | 'focus_rush'
  | 'smart_gap_filler'
  | 'subject_balance_radar'
  | 'focus_soundscapes'
  | 'review_chain_radar'
  | 'exam_readiness_index';

export type AccentPresetId =
  | 'arctic'
  | 'cyan'
  | 'emerald'
  | 'cobalt'
  | 'violet'
  | 'holo'
  | 'solar-gold';

export type SubjectPaletteId =
  | 'classic'
  | 'neon-frost'
  | 'pastel-prism'
  | 'vivid-lab';

export type AuroraThemeId =
  | 'sapphire'
  | 'polar-dawn'
  | 'bio-reef'
  | 'midnight-violet'
  | 'cyber-holo'
  | 'liquid-chrome'
  | 'abyssal-gold'
  | 'custom';

export type LiveParticlesMode = 'off' | 'crystals' | 'sparks' | 'stardust';
export type CompletionFxMode = 'ripple' | 'burst' | 'aurora';
export type SoundscapePresetId = 'rain' | 'hum' | 'ocean';

export interface AppearanceStudioConfig {
  accentPreset: AccentPresetId;
  customTitle: string;
  subjectPalette: SubjectPaletteId;
  auroraTheme: AuroraThemeId;
  prismBorders: boolean;
  liveParticles: LiveParticlesMode;
  completionFx: CompletionFxMode;
  showCrestInHeader: boolean;
  ringSkin?: RingSkinId;
  crestFrame?: CrestFrameId;
  customBgHex: string;
  customOrb1Hex: string;
  customOrb2Hex: string;
  customRimHex: string;
  sessionDensity?: SessionDensityMode;
  showBreakIntervals?: boolean;
  showTransitBuffers?: boolean;
  showSeriesRailOnBlocks?: boolean;
  showAutoLockBadge?: boolean;
  showChecklistBarOnBlocks?: boolean;
  showGhostDeadlineSlots?: boolean;
  subjectColorWash?: boolean;
  defaultRingStyle?: SeriesRingStyle;
  defaultChecklistStyle?: SeriesChecklistStyle;
  defaultCheckedTreatment?: CheckedItemTreatment;
  kindIcons?: Partial<Record<SessionKind, string>>;
}

export type SlotCheckInOutcome =
  | 'completed'
  | 'split'
  | 'missed-rescued'
  | 'missed-dropped'
  | 'failed-locked'
  | 'excused';

export interface SlotCheckInEntry {
  key: string; // `${dateISO}::${slotId}`
  dateISO: string;
  slotId: string;
  outcome: SlotCheckInOutcome;
  xpDelta: number;
  resolvedAtMs: number;
  rescueSlotId?: string;
}

export interface ProgressLogEntry {
  id: string;
  timestampMs: number;
  deltaXp: number;
  deltaCrystals: number;
  label: string;
  tone: 'gain' | 'penalty' | 'comeback' | 'shop' | 'bounty' | 'reversal';
}

export interface ProgressionState {
  xp: number; // COC-style fluctuating League Rating (min 0)
  lifetimeXpEarned: number;
  crystals: number; // Spendable currency for buying & recharging abilities
  highestLeagueReached: LeagueId;
  currentLeague: LeagueId;
  promoShieldUntilMs: number; // 24h demotion grace after entering a higher league
  unlockedAbilities: Partial<Record<AbilityId, boolean>>;
  streakShieldCharges: number;
  focusRushCharges: number;
  focusRushUntilMs: number;
  streakDays: number;
  lastStudyDateISO: string;
  checkInAnchorISO: string; // Prevents Day-1 phantom penalties for historical dates
  checkIns: Record<string, SlotCheckInEntry>;
  rewardedEntities?: Record<string, { xp: number; cry: number }>;
  claimedBounties?: Record<string, string>;
  xpRulesVersion?: number;
  zenithSeasonMondayISO?: string;
  zenithSeasonsCompleted?: number;
  zenithBestXp?: number;
  zenithCumulativeSurplusXp?: number;
  ownedArtifacts?: Partial<Record<VaultArtifactId, boolean>>;
  equippedArtifact?: VaultArtifactId | null;
  ownedRingSkins?: Partial<Record<RingSkinId, boolean>>;
  ownedCrestFrames?: Partial<Record<CrestFrameId, boolean>>;
  pardonScrollCharges?: number;
  hourglassCharges?: number;
  excusedDateISOs?: string[];
  redemptionAttempts?: number;
  redemptionWins?: number;
  history: ProgressLogEntry[];
}

/* =====================================================================
 * V8 WEALTH CENTRE & VIRTUAL TYCOON ECONOMY TYPES
 * ===================================================================== */

export type CurrencyDisplayMode = 'usd' | 'lkr' | 'dual';

export interface ExchangeRateState {
  usdToLkr: number | null;
  sourceLabel: string;
  fetchedAtMs: number | null;
  status: 'live' | 'cached' | 'offline' | 'loading';
  errorMessage?: string;
}

export type WealthTierId =
  | 'dorm_hustler'
  | 'campus_investor'
  | 'market_operator'
  | 'executive_partner'
  | 'capital_director'
  | 'private_magnate'
  | 'zenith_billionaire';

export type CareerRankId =
  | 'trainee_scholar'
  | 'junior_analyst'
  | 'research_associate'
  | 'senior_associate'
  | 'division_lead'
  | 'principal_fellow'
  | 'managing_director'
  | 'executive_partner'
  | 'vice_chair'
  | 'sovereign_chancellor';

export type WealthSectionId =
  | 'overview'
  | 'forbes'
  | 'career'
  | 'banking'
  | 'dealership'
  | 'marketplace'
  | 'portfolio'
  | 'achievements'
  | 'upgrades';

export type WealthTransactionCategory =
  | 'study_earning'
  | 'academic_bonus'
  | 'salary_payroll'
  | 'assistant_payroll'
  | 'dividend_yield'
  | 'asset_purchase'
  | 'asset_sale'
  | 'fine_penalty'
  | 'ability_purchase'
  | 'cosmetic_purchase'
  | 'migration_conversion'
  | 'sovereign_reserve';

export interface WealthTransaction {
  id: string;
  timestampMs: number;
  dateISO: string;
  category: WealthTransactionCategory;
  title: string;
  subtitle?: string;
  amountUsd: number;
  balanceAfterUsd: number;
  exchangeRateSnapshot: number | null;
  sourceKey?: string;
  meta?: Record<string, string | number | boolean>;
}

export type VehicleCategory =
  | 'Economy'
  | 'Hot Hatch'
  | 'JDM'
  | 'Sports'
  | 'Executive'
  | 'Luxury Sedan'
  | 'Luxury SUV'
  | 'Supercar'
  | 'Hypercar'
  | 'Ultra-Luxury'
  | 'Electric Performance'
  | 'Classic';

export type LuxuryCategory =
  | 'Watches & Jewellery'
  | 'Real Estate'
  | 'Technology'
  | 'Aviation'
  | 'Marine';

export type AssetCollectionId =
  | 'jdm_garage'
  | 'supercar_club'
  | 'ultra_luxury_marques'
  | 'timepiece_vault'
  | 'property_portfolio'
  | 'tech_command'
  | 'aviation_marine_fleet';

export interface VehicleCatalogItem {
  id: string;
  brand: string;
  model: string;
  year: number;
  category: VehicleCategory;
  country: string;
  condition: 'new' | 'used';
  priceUsd: number;
  horsepower: number;
  engine: string;
  drivetrain: 'FWD' | 'RWD' | 'AWD' | '4WD';
  zeroToSixtySec: number;
  topSpeedMph: number;
  performanceClass: 'Daily' | 'Sport' | 'Track' | 'GT' | 'Hyper' | 'Bespoke' | 'Heritage';
  collectionId: AssetCollectionId;
  appreciationBias: 'depreciate' | 'stable' | 'appreciate';
  accentColor: string;
  description: string;
}

export interface LuxuryMarketplaceItem {
  id: string;
  brand: string;
  name: string;
  category: LuxuryCategory;
  subcategory: string;
  condition: 'new' | 'estate' | 'certified';
  priceUsd: number;
  year: number;
  origin: string;
  specs: Array<{ label: string; value: string }>;
  collectionId: AssetCollectionId;
  appreciationBias: 'depreciate' | 'stable' | 'appreciate';
  accentColor: string;
  description: string;
}

export interface OwnedAsset {
  instanceId: string;
  catalogId: string;
  kind: 'vehicle' | 'luxury';
  brand: string;
  name: string;
  category: string;
  collectionId: AssetCollectionId;
  purchasePriceUsd: number;
  currentValueUsd: number;
  purchaseDateISO: string;
  purchasedAtMs: number;
  lastValuationDateISO: string;
  appreciationBias: 'depreciate' | 'stable' | 'appreciate';
  resaleFeeRate: number;
  accentColor: string;
  subtitle: string;
  specsSummary: string;
}

export interface EmploymentState {
  currentRankId: CareerRankId;
  highestRankId: CareerRankId;
  weeklySalaryUsd: number;
  monthlyDividendUsd: number;
  lastWeeklyPayrollWeekISO: string | null;
  lastMonthlyPayrollMonthISO: string | null;
  lifetimeSalaryPaidUsd: number;
  verifiedStudyHours: number;
  verifiedPapersCount: number;
  verifiedUnitsCount: number;
  promotionHistory: Array<{
    rankId: CareerRankId;
    title: string;
    promotedAtISO: string;
  }>;
}

export interface WealthSnapshotPoint {
  dateISO: string;
  netWorthUsd: number;
  liquidCashUsd: number;
  assetValueUsd: number;
  reservedEndowmentUsd: number;
}

export interface WealthState {
  version: number;
  liquidCashUsd: number;
  reservedEndowmentUsd: number;
  lifetimeEarningsUsd: number;
  lifetimeSpentUsd: number;
  lifetimeFinesUsd: number;
  peakNetWorthUsd: number;
  currentTierId: WealthTierId;
  highestTierId: WealthTierId;
  currencyMode: CurrencyDisplayMode;
  ownedAssets: OwnedAsset[];
  wishlistIds: string[];
  featuredAssetInstanceId: string | null;
  transactions: WealthTransaction[];
  rewardedSources: Record<string, { amountUsd: number; dateISO: string; timestampMs: number }>;
  unlockedAchievements: Record<string, string>;
  employment: EmploymentState;
  historySnapshots: WealthSnapshotPoint[];
  lastValuationDateISO: string;
  lastDividendMondayISO: string | null;
  migrationCompleted: boolean;
  migrationSummary?: {
    migratedAtMs: number;
    legacyXp: number;
    legacyCrystals: number;
    legacySurplusXp: number;
    convertedCashUsd: number;
    convertedEndowmentUsd: number;
  };
}

export type GoalType = 'hours' | 'papers' | 'streak' | 'series' | 'custom';
export type GoalTimeframe = 'daily' | 'weekly' | 'monthly' | 'deadline' | 'all-time';
export type GoalHoursScope = 'total' | 'class' | 'self-study';
export type GoalPaperMetric = 'count' | 'avg-score';

export interface StudyGoal {
  id: string;
  title: string;
  type: GoalType;
  timeframe: GoalTimeframe;
  targetValue: number;
  unitLabel: string;
  subject?: SubjectId | 'all';
  hoursScope?: GoalHoursScope;
  paperMetric?: GoalPaperMetric;
  linkedTaskId?: string;
  currentManualValue?: number;
  deadlineISO?: string;
  recurring?: boolean;
  rewardCashUsd?: number;
  claimedPeriodKeys?: string[];
  createdAtISO: string;
  archived?: boolean;
}

export interface ClassFixture {
  id: string;
  day: DayOfWeek;
  startTime: string; // HH:MM (24h)
  endTime: string;   // HH:MM (24h)
  mode: ClassMode;
  travelBeforeMins?: number;
  travelAfterMins?: number;
  repeatPattern?: WeekPattern | 'one-off';
  biweeklyAnchorISO?: string;
  specificDateISO?: string;
}

export interface ManagedClassEntry {
  id: string;
  classPresetId: string;
  title: string;
  subject: SubjectId;
  tutorName: string;
  fixtures: ClassFixture[];
  autoBlock?: boolean;
  linkedSlotIds?: string[];
  createdAtISO: string;
}

export interface KavindiPayrollEntry {
  id: string;
  dateISO: string;
  timestampMs: number;
  kind: 'daily_salary' | 'bonus';
  amountUsd: number;
  note?: string;
}

export interface KavindiProfileState {
  fullName: string;
  role: string;
  age: number;
  location: string;
  bio: string;
  phoneLabel: string;
  dailySalaryUsd: number;
  autoPayDaily: boolean;
  netWorthUsd: number;
  totalSalaryPaidUsd: number;
  daysEmployed: number;
  lastPaidDateISO: string | null;
  joinedDateISO: string;
  payrollHistory: KavindiPayrollEntry[];
}

