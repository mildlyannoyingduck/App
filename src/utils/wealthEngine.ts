import {
  AbilityId,
  AssetCollectionId,
  CareerRankId,
  CrestFrameId,
  DayCompletionLog,
  FridayAnchor,
  FridayWeekOverrides,
  KavindiPayrollEntry,
  KavindiProfileState,
  LeagueId,
  LuxuryMarketplaceItem,
  MissedLessonItem,
  OwnedAsset,
  PaperEntry,
  ProgressionState,
  RingSkinId,
  TimetableSlot,
  VaultArtifactId,
  VehicleCatalogItem,
  WealthSnapshotPoint,
  WealthState,
  WealthTierId,
  WealthTransaction,
  WealthTransactionCategory,
} from '../types';
import {
  diffDaysISO,
  getMondayOfWeek,
  getTodayISO,
  parseISODateLocal,
  toISODate,
} from './dateUtils';
import { ABILITIES, CREST_FRAMES, RING_SKINS, TACTICAL_GEAR, VAULT_ARTIFACTS } from './progressionEngine';
import { computeDatePureMinutes } from './studyGrades';
import { getEffectiveDurationMinutes } from './timeUtils';

export const WEALTH_STATE_VERSION = 1;

export interface WealthTierSpec {
  id: WealthTierId;
  order: number;
  name: string;
  shortName: string;
  minNetWorthUsd: number;
  badgeColor: string;
  gradientClass: string;
  leagueEquivalent: LeagueId;
  privilege: string;
}

export const WEALTH_TIERS: WealthTierSpec[] = [
  {
    id: 'dorm_hustler',
    order: 0,
    name: 'Dorm Hustler',
    shortName: 'Dorm Hustler',
    minNetWorthUsd: 0,
    badgeColor: '#64748B',
    gradientClass: 'from-slate-500 to-slate-700',
    leagueEquivalent: 'bronze',
    privilege: 'Base Private Checking & Dealership Access',
  },
  {
    id: 'campus_investor',
    order: 1,
    name: 'Campus Investor',
    shortName: 'Campus Inv.',
    minNetWorthUsd: 25_000,
    badgeColor: '#0284C7',
    gradientClass: 'from-sky-500 to-blue-700',
    leagueEquivalent: 'silver',
    privilege: 'Priority JDM & Technology Marketplace',
  },
  {
    id: 'market_operator',
    order: 2,
    name: 'Market Operator',
    shortName: 'Operator',
    minNetWorthUsd: 100_000,
    badgeColor: '#D97706',
    gradientClass: 'from-amber-400 to-amber-600',
    leagueEquivalent: 'gold',
    privilege: 'Smart Gap-Fill & Neon Frost Studio',
  },
  {
    id: 'executive_partner',
    order: 3,
    name: 'Executive Partner',
    shortName: 'Partner',
    minNetWorthUsd: 400_000,
    badgeColor: '#06B6D4',
    gradientClass: 'from-cyan-400 to-blue-600',
    leagueEquivalent: 'platinum',
    privilege: 'Weak-Spot Radar & Acoustic Suites',
  },
  {
    id: 'capital_director',
    order: 4,
    name: 'Capital Director',
    shortName: 'Director',
    minNetWorthUsd: 1_500_000,
    badgeColor: '#3B82F6',
    gradientClass: 'from-blue-500 to-indigo-700',
    leagueEquivalent: 'diamond',
    privilege: 'Readiness Index & Iridescent Studio',
  },
  {
    id: 'private_magnate',
    order: 5,
    name: 'Private Magnate',
    shortName: 'Magnate',
    minNetWorthUsd: 5_000_000,
    badgeColor: '#8B5CF6',
    gradientClass: 'from-violet-500 to-indigo-700',
    leagueEquivalent: 'apex',
    privilege: 'Hypercar Allocation & Aviation Desk',
  },
  {
    id: 'zenith_billionaire',
    order: 6,
    name: 'Zenith Billionaire',
    shortName: 'Zenith',
    minNetWorthUsd: 25_000_000,
    badgeColor: '#F59E0B',
    gradientClass: 'from-amber-400 via-yellow-500 to-cyan-400',
    leagueEquivalent: 'zenith',
    privilege: 'Sovereign Reserve & Dividend Monday Vault',
  },
];

export function getWealthTierForNetWorth(netWorthUsd: number): WealthTierSpec {
  const safe = Math.max(0, netWorthUsd);
  for (let i = WEALTH_TIERS.length - 1; i >= 0; i -= 1) {
    if (safe >= WEALTH_TIERS[i].minNetWorthUsd) return WEALTH_TIERS[i];
  }
  return WEALTH_TIERS[0];
}

export function getWealthTierById(id: WealthTierId): WealthTierSpec {
  return WEALTH_TIERS.find((t) => t.id === id) ?? WEALTH_TIERS[0];
}

export interface CareerRankSpec {
  id: CareerRankId;
  order: number;
  title: string;
  department: string;
  minHours: number;
  minPapers: number;
  minUnits: number;
  minStreakDays: number;
  weeklySalaryUsd: number;
  monthlyDividendUsd: number;
  perk: string;
}

export const CAREER_RANKS: CareerRankSpec[] = [
  {
    id: 'trainee_scholar',
    order: 0,
    title: 'Trainee Scholar',
    department: 'Foundations Desk',
    minHours: 0,
    minPapers: 0,
    minUnits: 0,
    minStreakDays: 0,
    weeklySalaryUsd: 2_500,
    monthlyDividendUsd: 8_000,
    perk: 'Entry Weekly Stipend',
  },
  {
    id: 'junior_analyst',
    order: 1,
    title: 'Junior Analyst',
    department: 'Core Science Division',
    minHours: 10,
    minPapers: 1,
    minUnits: 1,
    minStreakDays: 2,
    weeklySalaryUsd: 6_000,
    monthlyDividendUsd: 18_000,
    perk: '+$6,000 weekly base payroll',
  },
  {
    id: 'research_associate',
    order: 2,
    title: 'Research Associate',
    department: 'Molecular & Mechanics',
    minHours: 25,
    minPapers: 3,
    minUnits: 3,
    minStreakDays: 3,
    weeklySalaryUsd: 12_500,
    monthlyDividendUsd: 35_000,
    perk: '+$12,500 weekly payroll',
  },
  {
    id: 'senior_associate',
    order: 3,
    title: 'Senior Associate',
    department: 'Bio-Quantitative Desk',
    minHours: 55,
    minPapers: 6,
    minUnits: 6,
    minStreakDays: 5,
    weeklySalaryUsd: 24_000,
    monthlyDividendUsd: 65_000,
    perk: '+$24,000 weekly payroll',
  },
  {
    id: 'division_lead',
    order: 4,
    title: 'Division Lead',
    department: 'A/L Strategy Group',
    minHours: 95,
    minPapers: 10,
    minUnits: 10,
    minStreakDays: 7,
    weeklySalaryUsd: 42_000,
    monthlyDividendUsd: 120_000,
    perk: 'Senior Division Retainer',
  },
  {
    id: 'principal_fellow',
    order: 5,
    title: 'Principal Fellow',
    department: 'Applied Sciences Guild',
    minHours: 150,
    minPapers: 15,
    minUnits: 15,
    minStreakDays: 10,
    weeklySalaryUsd: 70_000,
    monthlyDividendUsd: 200_000,
    perk: 'Fellowship Equity Bonus',
  },
  {
    id: 'managing_director',
    order: 6,
    title: 'Managing Director',
    department: 'Private Wealth & Research',
    minHours: 220,
    minPapers: 22,
    minUnits: 20,
    minStreakDays: 14,
    weeklySalaryUsd: 115_000,
    monthlyDividendUsd: 350_000,
    perk: 'Director Carry & Bonus',
  },
  {
    id: 'executive_partner',
    order: 7,
    title: 'Executive Partner',
    department: 'Global Advisory Board',
    minHours: 320,
    minPapers: 30,
    minUnits: 25,
    minStreakDays: 20,
    weeklySalaryUsd: 185_000,
    monthlyDividendUsd: 550_000,
    perk: 'Partnership Profit Share',
  },
  {
    id: 'vice_chair',
    order: 8,
    title: 'Vice Chair',
    department: 'Executive Committee',
    minHours: 440,
    minPapers: 40,
    minUnits: 30,
    minStreakDays: 25,
    weeklySalaryUsd: 280_000,
    monthlyDividendUsd: 850_000,
    perk: 'Chairmen Private Allocation',
  },
  {
    id: 'sovereign_chancellor',
    order: 9,
    title: 'Sovereign Chancellor',
    department: 'Apex Endowment Office',
    minHours: 600,
    minPapers: 52,
    minUnits: 35,
    minStreakDays: 30,
    weeklySalaryUsd: 450_000,
    monthlyDividendUsd: 1_400_000,
    perk: 'Maximum Academic Payroll & Reserve Honors',
  },
];

export function getCareerRankById(id: CareerRankId): CareerRankSpec {
  return CAREER_RANKS.find((r) => r.id === id) ?? CAREER_RANKS[0];
}

export interface PortfolioCollectionSpec {
  id: AssetCollectionId;
  name: string;
  targetCount: number;
  description: string;
}

export const PORTFOLIO_COLLECTIONS: PortfolioCollectionSpec[] = [
  { id: 'jdm_garage', name: 'JDM Garage', targetCount: 5, description: 'Japanese icons & street legends' },
  { id: 'supercar_club', name: 'Supercar Club', targetCount: 4, description: 'Mid-engine & V12 exotics' },
  { id: 'ultra_luxury_marques', name: 'Ultra-Luxury Marques', targetCount: 3, description: 'Coachbuilt flagships & grand tourers' },
  { id: 'timepiece_vault', name: 'Timepiece Vault', targetCount: 4, description: 'Swiss haute horlogerie' },
  { id: 'property_portfolio', name: 'Property Portfolio', targetCount: 3, description: 'Residences, chalets & estates' },
  { id: 'tech_command', name: 'Tech Command Setup', targetCount: 4, description: 'Pro studio & ergonomic hardware' },
  { id: 'aviation_marine_fleet', name: 'Aviation & Marine Fleet', targetCount: 2, description: 'Private jets & yachts' },
];

export interface WealthAchievementSpec {
  id: string;
  title: string;
  description: string;
  category: 'Wealth' | 'Career' | 'Collection' | 'Mastery';
  rewardUsd: number;
}

export const WEALTH_ACHIEVEMENTS: WealthAchievementSpec[] = [
  { id: 'first_paycheck', title: 'First Study Payout', description: 'Earn your first virtual study income', category: 'Wealth', rewardUsd: 2_500 },
  { id: 'networth_100k', title: 'Six-Figure Scholar', description: 'Reach $100,000 Net Worth', category: 'Wealth', rewardUsd: 10_000 },
  { id: 'networth_1m', title: 'Study Millionaire', description: 'Cross $1,000,000 Net Worth', category: 'Wealth', rewardUsd: 50_000 },
  { id: 'networth_5m', title: 'Private Magnate', description: 'Cross $5,000,000 Net Worth', category: 'Wealth', rewardUsd: 150_000 },
  { id: 'networth_25m', title: 'Zenith Billionaire Vault', description: 'Unlock Sovereign Reserve at $25,000,000+', category: 'Wealth', rewardUsd: 500_000 },
  { id: 'first_car', title: 'Keys in Hand', description: 'Acquire your first vehicle from the Dealership', category: 'Collection', rewardUsd: 5_000 },
  { id: 'five_assets', title: 'Diversified Collector', description: 'Own 5+ assets across vehicles & luxury goods', category: 'Collection', rewardUsd: 25_000 },
  { id: 'jdm_collector', title: 'Midnight Touge Collector', description: 'Own 3+ JDM Garage vehicles', category: 'Collection', rewardUsd: 35_000 },
  { id: 'watch_collector', title: 'Horology Patron', description: 'Own 2+ luxury timepieces', category: 'Collection', rewardUsd: 30_000 },
  { id: 'property_owner', title: 'Deed Holder', description: 'Acquire your first Real Estate property', category: 'Collection', rewardUsd: 75_000 },
  { id: 'career_director', title: 'Executive Rank', description: 'Reach Division Lead or higher via real study metrics', category: 'Career', rewardUsd: 40_000 },
  { id: 'streak_10d', title: 'Max Streak Yield', description: 'Hit the +30% streak earnings multiplier (10d+)', category: 'Mastery', rewardUsd: 20_000 },
];

export const WEALTH_ABILITY_COSTS_USD: Record<AbilityId, number> = {
  focus_rush: 24_000,
  streak_shield: 36_000,
  smart_gap_filler: 65_000,
  subject_balance_radar: 75_000,
  review_chain_radar: 110_000,
  exam_readiness_index: 165_000,
  focus_soundscapes: 90_000,
};

export const WEALTH_ABILITY_LABELS: Record<
  AbilityId,
  { name: string; tagline: string; description: string }
> = {
  focus_rush: {
    name: '2× Overtime Mode',
    tagline: '2× Study Income (90m) · Locked Focus Shield',
    description: 'Doubles session cash payouts during deep work while Focus Shield locks distracting apps.',
  },
  streak_shield: {
    name: 'Streak Insurance',
    tagline: 'Protects +3%/day earnings multiplier',
    description: 'Automatically covers one zero-study day so your streak yield multiplier never resets.',
  },
  smart_gap_filler: {
    name: 'Smart Gap-Fill',
    tagline: 'Auto-slots Missed Work into open gaps',
    description: 'Scans open weekly gaps and schedules caught-up recordings without breaking classes.',
  },
  subject_balance_radar: {
    name: 'Subject Balance Radar',
    tagline: 'Detects lowest-investment subject',
    description: 'Flags Bio/Phy/Chem imbalances on Today overview to stabilize weekly study returns.',
  },
  review_chain_radar: {
    name: 'Weak-Spot Radar',
    tagline: '1.5× Paper Review Cash ($12,750)',
    description: 'Aggregates weak syllabus units across past papers and boosts Paper Review payouts 1.5×.',
  },
  exam_readiness_index: {
    name: 'Exam Readiness Index',
    tagline: 'Composite 2027 Readiness Score',
    description: 'Synthesizes 35-unit progress, paper averages, and weekly velocity on Countdown.',
  },
  focus_soundscapes: {
    name: 'Executive Soundscapes',
    tagline: 'Offline Rain / 40Hz / Ocean Audio',
    description: 'Pure Web-Audio ambient acoustics built directly into the Live Focus Timer.',
  },
};

export const WEALTH_GEAR_COSTS_USD: Record<'pardon_scroll' | 'scholar_hourglass', number> = {
  pardon_scroll: 18_000,
  scholar_hourglass: 14_000,
};

export function getCosmeticPriceUsd(costCrystals: number): number {
  return Math.max(5_000, Math.round(costCrystals * 450));
}

/* =====================================================================
 * STUDY-TO-MONEY EARNINGS ENGINE
 * ===================================================================== */

/**
 * Self-study daily cumulative marginal rate bands:
 * 0–60m = $2,500/30m, 60–120m = $4,000/30m, 120–180m = $6,000/30m, 180m+ = $8,500/30m.
 */
export function computeSelfStudyEarningsForSession(
  existingDaySelfMins: number,
  addedMins: number,
): number {
  const start = Math.max(0, Math.round(existingDaySelfMins));
  const dur = Math.max(0, Math.round(addedMins));
  if (dur <= 0) return 0;

  const end = start + dur;
  const bands: Array<{ from: number; to: number; ratePerMin: number }> = [
    { from: 0, to: 60, ratePerMin: 2_500 / 30 },
    { from: 60, to: 120, ratePerMin: 4_000 / 30 },
    { from: 120, to: 180, ratePerMin: 6_000 / 30 },
    { from: 180, to: Number.POSITIVE_INFINITY, ratePerMin: 8_500 / 30 },
  ];

  let total = 0;
  for (const b of bands) {
    const overlapStart = Math.max(start, b.from);
    const overlapEnd = Math.min(end, b.to);
    if (overlapEnd > overlapStart) {
      total += (overlapEnd - overlapStart) * b.ratePerMin;
    }
  }
  return Math.round(total);
}

export function getStreakYieldMultiplier(streakDays: number): number {
  const bonusSteps = Math.min(10, Math.max(0, Math.floor(streakDays)));
  return 1 + bonusSteps * 0.03; // +3% per day up to +30%
}

export const ACADEMIC_PAYOUTS_USD = {
  classPer30m: 1_500,
  physicalCommuteGrit: 2_000,
  missedRecordingPer30m: 1_800,
  schoolFlat: 1_500,
  subtaskItem: 750,
  syllabusUnit: 6_000,
  paperBase: 10_000,
  paperDistinctionBonus: 5_000,
  paperReviewBase: 8_500,
  beatYesterday: 15_000,
  beatLastWeek: 60_000,
  dailyGradeA: 12_000,
  dailyGradeS: 15_000,
  weeklyGradeA: 35_000,
  weeklyGradeS: 45_000,
  rescueTurnaroundBonus: 5_000,
  doubleOrNothingWinBonus: 10_000,
  doubleOrNothingLossFine: 25_000,
  overtimeIgniteBonus: 5_000,
} as const;

export function computeSlotCashPreview(
  slot: TimetableSlot,
  missedItems?: MissedLessonItem[],
  existingDaySelfMins = 0,
): number {
  const isSchool = Boolean(
    slot.isSchool ||
      slot.classPresetId === 'school-hours' ||
      slot.title.toLowerCase().includes('school'),
  );
  if (isSchool) return ACADEMIC_PAYOUTS_USD.schoolFlat;

  const mins = Math.max(15, getEffectiveDurationMinutes(slot));
  const isMissedRec =
    Boolean(slot.linkedMissedId) ||
    slot.taskKind === 'missed' ||
    slot.sessionKind === 'recording' ||
    slot.title.toLowerCase().includes('recording');

  let base = 0;
  if (isMissedRec) {
    const linked = slot.linkedMissedId
      ? missedItems?.find((m) => m.id === slot.linkedMissedId)
      : undefined;
    const speed = linked?.playbackSpeed ?? slot.playbackSpeed ?? 1;
    const adjMins = speed > 1 ? Math.max(15, Math.round(mins / speed)) : mins;
    base = Math.round((adjMins / 30) * ACADEMIC_PAYOUTS_USD.missedRecordingPer30m);
  } else if (slot.category === 'class') {
    base = Math.round((mins / 30) * ACADEMIC_PAYOUTS_USD.classPer30m);
    if (slot.mode === 'physical') base += ACADEMIC_PAYOUTS_USD.physicalCommuteGrit;
  } else {
    base = computeSelfStudyEarningsForSession(existingDaySelfMins, mins);
  }

  if (slot.isRescueSlot) {
    base += ACADEMIC_PAYOUTS_USD.rescueTurnaroundBonus;
    if (slot.doubleOrNothing) base += ACADEMIC_PAYOUTS_USD.doubleOrNothingWinBonus;
  }
  return Math.max(750, base);
}

export function computeMissedSlotFineUsd(
  slot: TimetableSlot,
  missedItems?: MissedLessonItem[],
): number {
  const base = computeSlotCashPreview({ ...slot, isRescueSlot: false, doubleOrNothing: false }, missedItems, 0);
  const rawFine = Math.round(base * 0.5);
  return Math.max(2_500, Math.min(12_000, rawFine));
}

/* =====================================================================
 * NET WORTH, SNAPSHOTS & ATOMIC STATE HELPERS
 * ===================================================================== */

export function computeTotalAssetValueUsd(ownedAssets: OwnedAsset[]): number {
  return Math.round(ownedAssets.reduce((sum, a) => sum + Math.max(0, a.currentValueUsd), 0));
}

export function computeNetWorthUsd(state: Pick<WealthState, 'liquidCashUsd' | 'ownedAssets' | 'reservedEndowmentUsd'>): number {
  return Math.max(
    0,
    Math.round(
      Math.max(0, state.liquidCashUsd) +
        computeTotalAssetValueUsd(state.ownedAssets) +
        Math.max(0, state.reservedEndowmentUsd),
    ),
  );
}

function upsertSnapshot(
  snapshots: WealthSnapshotPoint[],
  state: Pick<WealthState, 'liquidCashUsd' | 'ownedAssets' | 'reservedEndowmentUsd'>,
  dateISO: string,
): WealthSnapshotPoint[] {
  const assetValueUsd = computeTotalAssetValueUsd(state.ownedAssets);
  const netWorthUsd = Math.round(state.liquidCashUsd + assetValueUsd + state.reservedEndowmentUsd);
  const point: WealthSnapshotPoint = {
    dateISO,
    netWorthUsd,
    liquidCashUsd: Math.round(state.liquidCashUsd),
    assetValueUsd,
    reservedEndowmentUsd: Math.round(state.reservedEndowmentUsd),
  };
  const filtered = snapshots.filter((s) => s.dateISO !== dateISO);
  return [...filtered, point].sort((a, b) => a.dateISO.localeCompare(b.dateISO)).slice(-90);
}

function syncTierMetadata(next: WealthState, todayISO: string): WealthState {
  const netWorth = computeNetWorthUsd(next);
  const tier = getWealthTierForNetWorth(netWorth);
  const highestPrev = getWealthTierById(next.highestTierId);
  const highestTierId = tier.order > highestPrev.order ? tier.id : next.highestTierId;
  return {
    ...next,
    peakNetWorthUsd: Math.max(next.peakNetWorthUsd, netWorth),
    currentTierId: tier.id,
    highestTierId,
    historySnapshots: upsertSnapshot(next.historySnapshots, next, todayISO),
  };
}

export function createInitialWealthState(todayISO = getTodayISO()): WealthState {
  return {
    version: WEALTH_STATE_VERSION,
    liquidCashUsd: 0,
    reservedEndowmentUsd: 0,
    lifetimeEarningsUsd: 0,
    lifetimeSpentUsd: 0,
    lifetimeFinesUsd: 0,
    peakNetWorthUsd: 0,
    currentTierId: 'dorm_hustler',
    highestTierId: 'dorm_hustler',
    currencyMode: 'usd',
    ownedAssets: [],
    wishlistIds: [],
    featuredAssetInstanceId: null,
    transactions: [],
    rewardedSources: {},
    unlockedAchievements: {},
    employment: {
      currentRankId: 'trainee_scholar',
      highestRankId: 'trainee_scholar',
      weeklySalaryUsd: CAREER_RANKS[0].weeklySalaryUsd,
      monthlyDividendUsd: CAREER_RANKS[0].monthlyDividendUsd,
      lastWeeklyPayrollWeekISO: null,
      lastMonthlyPayrollMonthISO: null,
      lifetimeSalaryPaidUsd: 0,
      verifiedStudyHours: 0,
      verifiedPapersCount: 0,
      verifiedUnitsCount: 0,
      promotionHistory: [
        {
          rankId: 'trainee_scholar',
          title: CAREER_RANKS[0].title,
          promotedAtISO: todayISO,
        },
      ],
    },
    historySnapshots: [
      {
        dateISO: todayISO,
        netWorthUsd: 0,
        liquidCashUsd: 0,
        assetValueUsd: 0,
        reservedEndowmentUsd: 0,
      },
    ],
    lastValuationDateISO: todayISO,
    lastDividendMondayISO: null,
    migrationCompleted: false,
  };
}

export interface RecordWealthEventParams {
  sourceKey?: string;
  category: WealthTransactionCategory;
  title: string;
  subtitle?: string;
  amountUsd: number; // positive credit or negative debit
  dateISO?: string;
  exchangeRateSnapshot: number | null;
  eligibleForStreakMultiplier?: boolean;
  streakDays?: number;
  overtime2x?: boolean;
  meta?: Record<string, string | number | boolean>;
}

export function recordWealthEvent(
  prev: WealthState,
  params: RecordWealthEventParams,
): { nextState: WealthState; appliedAmountUsd: number; skippedDuplicate: boolean } {
  const dateISO = params.dateISO ?? getTodayISO();
  if (params.sourceKey && prev.rewardedSources[params.sourceKey]) {
    return { nextState: prev, appliedAmountUsd: 0, skippedDuplicate: true };
  }

  let finalAmount = Math.round(params.amountUsd);
  let subtitle = params.subtitle;

  if (finalAmount > 0 && params.eligibleForStreakMultiplier && (params.streakDays ?? 0) > 0) {
    const mult = getStreakYieldMultiplier(params.streakDays ?? 0);
    if (mult > 1) {
      finalAmount = Math.round(finalAmount * mult);
      const pct = Math.round((mult - 1) * 100);
      subtitle = subtitle ? `${subtitle} · +${pct}% streak` : `+${pct}% streak yield`;
    }
  }
  if (finalAmount > 0 && params.overtime2x) {
    finalAmount = Math.round(finalAmount * 2);
    subtitle = subtitle ? `${subtitle} · 2× Overtime` : '2× Overtime Mode';
  }

  if (finalAmount === 0) {
    return { nextState: prev, appliedAmountUsd: 0, skippedDuplicate: false };
  }

  const nextLiquid = Math.max(0, Math.round(prev.liquidCashUsd + finalAmount));
  const actualDelta = finalAmount >= 0 ? finalAmount : -(prev.liquidCashUsd - nextLiquid);

  const tx: WealthTransaction = {
    id: `wtx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestampMs: Date.now(),
    dateISO,
    category: params.category,
    title: params.title,
    subtitle,
    amountUsd: actualDelta,
    balanceAfterUsd: nextLiquid,
    exchangeRateSnapshot: params.exchangeRateSnapshot,
    sourceKey: params.sourceKey,
    meta: params.meta,
  };

  const rewardedSources = params.sourceKey
    ? {
        ...prev.rewardedSources,
        [params.sourceKey]: {
          amountUsd: actualDelta,
          dateISO,
          timestampMs: tx.timestampMs,
        },
      }
    : prev.rewardedSources;

  const updated: WealthState = {
    ...prev,
    liquidCashUsd: nextLiquid,
    lifetimeEarningsUsd:
      actualDelta > 0 && params.category !== 'asset_sale'
        ? prev.lifetimeEarningsUsd + actualDelta
        : prev.lifetimeEarningsUsd,
    lifetimeSpentUsd:
      actualDelta < 0 && params.category !== 'fine_penalty'
        ? prev.lifetimeSpentUsd + Math.abs(actualDelta)
        : prev.lifetimeSpentUsd,
    lifetimeFinesUsd:
      params.category === 'fine_penalty' && actualDelta < 0
        ? prev.lifetimeFinesUsd + Math.abs(actualDelta)
        : prev.lifetimeFinesUsd,
    transactions: [tx, ...prev.transactions].slice(0, 260),
    rewardedSources,
  };

  const synced = syncTierMetadata(updated, dateISO);
  return {
    nextState: synced,
    appliedAmountUsd: actualDelta,
    skippedDuplicate: false,
  };
}

export function reverseWealthSource(
  prev: WealthState,
  sourceKey: string,
  title: string,
  exchangeRateSnapshot: number | null,
  dateISO = getTodayISO(),
): WealthState {
  const existing = prev.rewardedSources[sourceKey];
  if (!existing || existing.amountUsd <= 0) return prev;
  const nextLiquid = Math.max(0, prev.liquidCashUsd - existing.amountUsd);
  const nextRewarded = { ...prev.rewardedSources };
  delete nextRewarded[sourceKey];
  const tx: WealthTransaction = {
    id: `wtx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestampMs: Date.now(),
    dateISO,
    category: 'study_earning',
    title: `Reversed: ${title}`,
    subtitle: 'Session unmarked',
    amountUsd: -existing.amountUsd,
    balanceAfterUsd: nextLiquid,
    exchangeRateSnapshot,
  };
  return syncTierMetadata(
    {
      ...prev,
      liquidCashUsd: nextLiquid,
      lifetimeEarningsUsd: Math.max(0, prev.lifetimeEarningsUsd - existing.amountUsd),
      transactions: [tx, ...prev.transactions].slice(0, 260),
      rewardedSources: nextRewarded,
    },
    dateISO,
  );
}

/* =====================================================================
 * ASSET PURCHASE, SALE & DETERMINISTIC VALUATION
 * ===================================================================== */

export function purchaseVehicleAsset(
  prev: WealthState,
  vehicle: VehicleCatalogItem,
  exchangeRateSnapshot: number | null,
  dateISO = getTodayISO(),
): { nextState: WealthState; ok: boolean; reason?: string; ownedAsset?: OwnedAsset } {
  if (prev.liquidCashUsd < vehicle.priceUsd) {
    return { nextState: prev, ok: false, reason: 'Insufficient Liquid Cash' };
  }
  const nowMs = Date.now();
  const nextLiquid = prev.liquidCashUsd - vehicle.priceUsd;
  const asset: OwnedAsset = {
    instanceId: `ast-${vehicle.id}-${nowMs}`,
    catalogId: vehicle.id,
    kind: 'vehicle',
    brand: vehicle.brand,
    name: `${vehicle.year} ${vehicle.brand} ${vehicle.model}`,
    category: vehicle.category,
    collectionId: vehicle.collectionId,
    purchasePriceUsd: vehicle.priceUsd,
    currentValueUsd: vehicle.priceUsd,
    purchaseDateISO: dateISO,
    purchasedAtMs: nowMs,
    lastValuationDateISO: dateISO,
    appreciationBias: vehicle.appreciationBias,
    resaleFeeRate: vehicle.category === 'Hypercar' || vehicle.category === 'Classic' ? 0.03 : 0.05,
    accentColor: vehicle.accentColor,
    subtitle: `${vehicle.year} · ${vehicle.category} · ${vehicle.condition === 'new' ? 'New' : 'Certified'}`,
    specsSummary: `${vehicle.horsepower} HP · ${vehicle.engine} · ${vehicle.drivetrain}`,
  };

  const tx: WealthTransaction = {
    id: `wtx-${nowMs}`,
    timestampMs: nowMs,
    dateISO,
    category: 'asset_purchase',
    title: `Purchased ${asset.name}`,
    subtitle: `${vehicle.category} Dealership`,
    amountUsd: -vehicle.priceUsd,
    balanceAfterUsd: nextLiquid,
    exchangeRateSnapshot,
  };

  const nextState = syncTierMetadata(
    {
      ...prev,
      liquidCashUsd: nextLiquid,
      lifetimeSpentUsd: prev.lifetimeSpentUsd + vehicle.priceUsd,
      ownedAssets: [asset, ...prev.ownedAssets],
      featuredAssetInstanceId: prev.featuredAssetInstanceId ?? asset.instanceId,
      transactions: [tx, ...prev.transactions].slice(0, 260),
    },
    dateISO,
  );
  return { nextState, ok: true, ownedAsset: asset };
}

export function purchaseLuxuryAsset(
  prev: WealthState,
  item: LuxuryMarketplaceItem,
  exchangeRateSnapshot: number | null,
  dateISO = getTodayISO(),
): { nextState: WealthState; ok: boolean; reason?: string; ownedAsset?: OwnedAsset } {
  if (prev.liquidCashUsd < item.priceUsd) {
    return { nextState: prev, ok: false, reason: 'Insufficient Liquid Cash' };
  }
  const nowMs = Date.now();
  const nextLiquid = prev.liquidCashUsd - item.priceUsd;
  const asset: OwnedAsset = {
    instanceId: `ast-${item.id}-${nowMs}`,
    catalogId: item.id,
    kind: 'luxury',
    brand: item.brand,
    name: `${item.brand} ${item.name}`,
    category: item.category,
    collectionId: item.collectionId,
    purchasePriceUsd: item.priceUsd,
    currentValueUsd: item.priceUsd,
    purchaseDateISO: dateISO,
    purchasedAtMs: nowMs,
    lastValuationDateISO: dateISO,
    appreciationBias: item.appreciationBias,
    resaleFeeRate: item.category === 'Real Estate' || item.category === 'Watches & Jewellery' ? 0.03 : 0.06,
    accentColor: item.accentColor,
    subtitle: `${item.subcategory} · ${item.origin}`,
    specsSummary: item.specs.slice(0, 3).map((s) => `${s.label}: ${s.value}`).join(' · '),
  };

  const tx: WealthTransaction = {
    id: `wtx-${nowMs}`,
    timestampMs: nowMs,
    dateISO,
    category: 'asset_purchase',
    title: `Acquired ${asset.name}`,
    subtitle: item.category,
    amountUsd: -item.priceUsd,
    balanceAfterUsd: nextLiquid,
    exchangeRateSnapshot,
  };

  const nextState = syncTierMetadata(
    {
      ...prev,
      liquidCashUsd: nextLiquid,
      lifetimeSpentUsd: prev.lifetimeSpentUsd + item.priceUsd,
      ownedAssets: [asset, ...prev.ownedAssets],
      featuredAssetInstanceId: prev.featuredAssetInstanceId ?? asset.instanceId,
      transactions: [tx, ...prev.transactions].slice(0, 260),
    },
    dateISO,
  );
  return { nextState, ok: true, ownedAsset: asset };
}

export function sellOwnedAsset(
  prev: WealthState,
  instanceId: string,
  exchangeRateSnapshot: number | null,
  dateISO = getTodayISO(),
): { nextState: WealthState; ok: boolean; proceedsUsd: number } {
  const target = prev.ownedAssets.find((a) => a.instanceId === instanceId);
  if (!target) return { nextState: prev, ok: false, proceedsUsd: 0 };

  const proceedsUsd = Math.max(100, Math.round(target.currentValueUsd * (1 - target.resaleFeeRate)));
  const nowMs = Date.now();
  const nextLiquid = prev.liquidCashUsd + proceedsUsd;
  const remaining = prev.ownedAssets.filter((a) => a.instanceId !== instanceId);

  const tx: WealthTransaction = {
    id: `wtx-${nowMs}`,
    timestampMs: nowMs,
    dateISO,
    category: 'asset_sale',
    title: `Sold ${target.name}`,
    subtitle: `Net proceeds after ${Math.round(target.resaleFeeRate * 100)}% brokerage`,
    amountUsd: proceedsUsd,
    balanceAfterUsd: nextLiquid,
    exchangeRateSnapshot,
  };

  const nextState = syncTierMetadata(
    {
      ...prev,
      liquidCashUsd: nextLiquid,
      ownedAssets: remaining,
      featuredAssetInstanceId:
        prev.featuredAssetInstanceId === instanceId
          ? remaining[0]?.instanceId ?? null
          : prev.featuredAssetInstanceId,
      transactions: [tx, ...prev.transactions].slice(0, 260),
    },
    dateISO,
  );
  return { nextState, ok: true, proceedsUsd };
}

/**
 * Deterministic daily valuation model — adjusts values strictly once per elapsed calendar day.
 */
export function applyScheduledAssetValuations(
  prev: WealthState,
  todayISO = getTodayISO(),
): WealthState {
  if (prev.ownedAssets.length === 0 || prev.lastValuationDateISO >= todayISO) {
    return prev.lastValuationDateISO === todayISO ? prev : { ...prev, lastValuationDateISO: todayISO };
  }

  let changed = false;
  const updatedAssets = prev.ownedAssets.map((asset) => {
    const days = Math.max(0, diffDaysISO(asset.lastValuationDateISO, todayISO));
    if (days <= 0) return asset;
    changed = true;
    // Daily deterministic multiplier by asset appreciation class
    const annualRate =
      asset.appreciationBias === 'appreciate'
        ? 0.085
        : asset.appreciationBias === 'stable'
          ? 0.015
          : -0.045;
    const factor = Math.pow(1 + annualRate, Math.min(365, days) / 365);
    const floorVal = Math.round(asset.purchasePriceUsd * 0.45);
    const nextVal = Math.max(floorVal, Math.round(asset.currentValueUsd * factor));
    return {
      ...asset,
      currentValueUsd: nextVal,
      lastValuationDateISO: todayISO,
    };
  });

  if (!changed) return { ...prev, lastValuationDateISO: todayISO };
  return syncTierMetadata(
    {
      ...prev,
      ownedAssets: updatedAssets,
      lastValuationDateISO: todayISO,
    },
    todayISO,
  );
}

/* =====================================================================
 * CAREER PROGRESSION, PAYROLL & SOVEREIGN RESERVE DIVIDENDS
 * ===================================================================== */

export function evaluateCareerAndPayroll(params: {
  prev: WealthState;
  slots: TimetableSlot[];
  dailyLogs: Record<string, DayCompletionLog>;
  papers: PaperEntry[];
  unitCoveredMap: Record<string, boolean>;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  streakDays: number;
  todayISO?: string;
  exchangeRateSnapshot: number | null;
}): { nextState: WealthState; promotedRank: CareerRankSpec | null; payrollCreditedUsd: number } {
  const todayISO = params.todayISO ?? getTodayISO();
  const resolver = params.fridayAnchor
    ? { anchor: params.fridayAnchor, overrides: params.fridayOverrides }
    : ('bio-week' as const);

  // Sum real verified study minutes across all dailyLogs + papers
  let totalStudyMins = 0;
  for (const dateISO of Object.keys(params.dailyLogs)) {
    const pure = computeDatePureMinutes(
      dateISO,
      params.slots,
      params.dailyLogs,
      params.papers,
      resolver,
    );
    totalStudyMins += pure.selfMins + pure.classMins;
  }
  const verifiedStudyHours = Math.round((totalStudyMins / 60) * 10) / 10;
  const verifiedPapersCount = params.papers.length;
  const verifiedUnitsCount = Object.values(params.unitCoveredMap).filter(Boolean).length;

  let earnedRank = CAREER_RANKS[0];
  for (const rank of CAREER_RANKS) {
    if (
      verifiedStudyHours >= rank.minHours &&
      verifiedPapersCount >= rank.minPapers &&
      verifiedUnitsCount >= rank.minUnits &&
      params.streakDays >= rank.minStreakDays
    ) {
      earnedRank = rank;
    }
  }

  const prevRank = getCareerRankById(params.prev.employment.currentRankId);
  const highestPrev = getCareerRankById(params.prev.employment.highestRankId);
  const promotedRank = earnedRank.order > highestPrev.order ? earnedRank : null;
  const nextHighest = earnedRank.order > highestPrev.order ? earnedRank : highestPrev;
  const activeRank = earnedRank.order > prevRank.order ? earnedRank : prevRank;

  const promotionHistory = promotedRank
    ? [
        {
          rankId: promotedRank.id,
          title: promotedRank.title,
          promotedAtISO: todayISO,
        },
        ...params.prev.employment.promotionHistory,
      ]
    : params.prev.employment.promotionHistory;

  let next: WealthState = {
    ...params.prev,
    employment: {
      ...params.prev.employment,
      currentRankId: activeRank.id,
      highestRankId: nextHighest.id,
      weeklySalaryUsd: activeRank.weeklySalaryUsd,
      monthlyDividendUsd: activeRank.monthlyDividendUsd,
      verifiedStudyHours,
      verifiedPapersCount,
      verifiedUnitsCount,
      promotionHistory,
    },
  };

  let payrollCreditedUsd = 0;

  // Weekly payroll check (triggered once per week when week has at least 1 logged completion)
  const currentWeekMondayISO = toISODate(getMondayOfWeek(parseISODateLocal(todayISO)));
  const hasStudyLogs = Object.keys(params.dailyLogs).length > 0;
  if (hasStudyLogs && next.employment.lastWeeklyPayrollWeekISO !== currentWeekMondayISO) {
    const res = recordWealthEvent(next, {
      sourceKey: `payroll-week::${currentWeekMondayISO}`,
      category: 'salary_payroll',
      title: `Weekly Salary · ${activeRank.title}`,
      subtitle: `${activeRank.department} payroll statement`,
      amountUsd: activeRank.weeklySalaryUsd,
      dateISO: todayISO,
      exchangeRateSnapshot: params.exchangeRateSnapshot,
    });
    if (!res.skippedDuplicate) {
      payrollCreditedUsd += res.appliedAmountUsd;
      next = {
        ...res.nextState,
        employment: {
          ...res.nextState.employment,
          lastWeeklyPayrollWeekISO: currentWeekMondayISO,
          lifetimeSalaryPaidUsd:
            res.nextState.employment.lifetimeSalaryPaidUsd + res.appliedAmountUsd,
        },
      };
    }
  }

  // Monthly performance bonus check (once per YYYY-MM when active study hours >= 10)
  const currentMonthKey = todayISO.slice(0, 7);
  if (verifiedStudyHours >= 10 && next.employment.lastMonthlyPayrollMonthISO !== currentMonthKey) {
    const res = recordWealthEvent(next, {
      sourceKey: `payroll-month::${currentMonthKey}`,
      category: 'dividend_yield',
      title: `Monthly Performance Bonus · ${activeRank.title}`,
      subtitle: `${currentMonthKey} verified academic payout`,
      amountUsd: activeRank.monthlyDividendUsd,
      dateISO: todayISO,
      exchangeRateSnapshot: params.exchangeRateSnapshot,
    });
    if (!res.skippedDuplicate) {
      payrollCreditedUsd += res.appliedAmountUsd;
      next = {
        ...res.nextState,
        employment: {
          ...res.nextState.employment,
          lastMonthlyPayrollMonthISO: currentMonthKey,
          lifetimeSalaryPaidUsd:
            res.nextState.employment.lifetimeSalaryPaidUsd + res.appliedAmountUsd,
        },
      };
    }
  }

  // Sovereign Reserve & Dividend Monday (for Zenith Billionaire tier $25M+ with endowment > 0)
  if (
    computeNetWorthUsd(next) >= 25_000_000 &&
    next.reservedEndowmentUsd > 0 &&
    next.lastDividendMondayISO !== currentWeekMondayISO &&
    parseISODateLocal(todayISO).getDay() === 1
  ) {
    const yieldRate = params.streakDays >= 7 ? 0.03 : 0.015;
    const yieldUsd = Math.round(next.reservedEndowmentUsd * yieldRate);
    if (yieldUsd > 0) {
      const res = recordWealthEvent(next, {
        sourceKey: `dividend-monday::${currentWeekMondayISO}`,
        category: 'sovereign_reserve',
        title: 'Dividend Monday · Sovereign Reserve',
        subtitle: `${(yieldRate * 100).toFixed(1)}% weekly endowment yield`,
        amountUsd: yieldUsd,
        dateISO: todayISO,
        exchangeRateSnapshot: params.exchangeRateSnapshot,
      });
      if (!res.skippedDuplicate) {
        payrollCreditedUsd += res.appliedAmountUsd;
        next = {
          ...res.nextState,
          lastDividendMondayISO: currentWeekMondayISO,
        };
      }
    }
  }

  return { nextState: next, promotedRank, payrollCreditedUsd };
}

export function evaluateWealthAchievements(
  prev: WealthState,
  streakDays: number,
  exchangeRateSnapshot: number | null,
  todayISO = getTodayISO(),
): { nextState: WealthState; newlyUnlocked: WealthAchievementSpec[] } {
  const netWorth = computeNetWorthUsd(prev);
  const rank = getCareerRankById(prev.employment.highestRankId);
  const jdmCount = prev.ownedAssets.filter((a) => a.collectionId === 'jdm_garage').length;
  const watchCount = prev.ownedAssets.filter((a) => a.collectionId === 'timepiece_vault').length;
  const propCount = prev.ownedAssets.filter((a) => a.collectionId === 'property_portfolio').length;

  const checks: Record<string, boolean> = {
    first_paycheck: prev.lifetimeEarningsUsd > 0,
    networth_100k: netWorth >= 100_000,
    networth_1m: netWorth >= 1_000_000,
    networth_5m: netWorth >= 5_000_000,
    networth_25m: netWorth >= 25_000_000,
    first_car: prev.ownedAssets.some((a) => a.kind === 'vehicle'),
    five_assets: prev.ownedAssets.length >= 5,
    jdm_collector: jdmCount >= 3,
    watch_collector: watchCount >= 2,
    property_owner: propCount >= 1,
    career_director: rank.order >= 4,
    streak_10d: streakDays >= 10,
  };

  let cur = prev;
  const newlyUnlocked: WealthAchievementSpec[] = [];
  for (const spec of WEALTH_ACHIEVEMENTS) {
    if (cur.unlockedAchievements[spec.id]) continue;
    if (!checks[spec.id]) continue;
    newlyUnlocked.push(spec);
    const res = recordWealthEvent(
      {
        ...cur,
        unlockedAchievements: { ...cur.unlockedAchievements, [spec.id]: todayISO },
      },
      {
        sourceKey: `achv::${spec.id}`,
        category: 'academic_bonus',
        title: `Milestone Bonus · ${spec.title}`,
        subtitle: spec.description,
        amountUsd: spec.rewardUsd,
        dateISO: todayISO,
        exchangeRateSnapshot,
      },
    );
    cur = res.nextState;
  }

  return { nextState: cur, newlyUnlocked };
}

/* =====================================================================
 * ONE-TIME IDEMPOTENT LEGACY MIGRATION (XP & CRYSTALS -> CURRENCY)
 * ===================================================================== */

/**
 * Deterministically converts an existing ProgressionState (local or imported JSON)
 * into WealthState starting currency, endowment, and transaction records.
 * Strictly idempotent: running on an already-migrated WealthState returns it unchanged.
 */
export function migrateProgressionToWealth(params: {
  existingWealth?: WealthState | null;
  progression: ProgressionState;
  slots: TimetableSlot[];
  dailyLogs: Record<string, DayCompletionLog>;
  papers: PaperEntry[];
  unitCoveredMap: Record<string, boolean>;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  exchangeRateSnapshot: number | null;
  todayISO?: string;
}): WealthState {
  const todayISO = params.todayISO ?? getTodayISO();
  const base = params.existingWealth ?? createInitialWealthState(todayISO);

  if (base.migrationCompleted) {
    return base;
  }

  const prog = params.progression;
  const legacyXp = Math.max(0, Math.round(prog.xp || 0));
  const legacyCrystals = Math.max(0, Math.round(prog.crystals || 0));
  const legacySurplusXp = Math.max(0, Math.round(prog.zenithCumulativeSurplusXp || 0));

  // Conversion rates aligned with V8 tycoon economy scale:
  // 1 XP -> $120 Liquid Cash, 1 Crystal -> $400 Liquid Cash, Surplus XP -> $100 Reserved Endowment
  const cashFromXp = legacyXp * 120;
  const cashFromCrystals = legacyCrystals * 400;
  const convertedCashUsd = cashFromXp + cashFromCrystals;
  const convertedEndowmentUsd = legacySurplusXp * 100;

  let next: WealthState = {
    ...base,
    reservedEndowmentUsd: base.reservedEndowmentUsd + convertedEndowmentUsd,
    migrationCompleted: true,
    migrationSummary: {
      migratedAtMs: Date.now(),
      legacyXp,
      legacyCrystals,
      legacySurplusXp,
      convertedCashUsd,
      convertedEndowmentUsd,
    },
  };

  if (convertedCashUsd > 0) {
    const res = recordWealthEvent(next, {
      sourceKey: 'v8-legacy-xp-crystal-migration',
      category: 'migration_conversion',
      title: 'V8 Account Migration · Legacy Balance Converted',
      subtitle: `${legacyXp.toLocaleString()} XP ($${cashFromXp.toLocaleString()}) + ${legacyCrystals.toLocaleString()} Crystals ($${cashFromCrystals.toLocaleString()})`,
      amountUsd: convertedCashUsd,
      dateISO: todayISO,
      exchangeRateSnapshot: params.exchangeRateSnapshot,
    });
    next = res.nextState;
  } else {
    next = syncTierMetadata(next, todayISO);
  }

  // Carry over rewarded entity keys so historical slots/papers aren't double-paid on import
  const seededSources: WealthState['rewardedSources'] = { ...next.rewardedSources };
  for (const [k, v] of Object.entries(prog.rewardedEntities ?? {})) {
    if (!seededSources[k]) {
      seededSources[k] = {
        amountUsd: Math.round((v.xp || 0) * 120 + (v.cry || 0) * 400),
        dateISO: todayISO,
        timestampMs: Date.now(),
      };
    }
  }
  for (const [k, ci] of Object.entries(prog.checkIns ?? {})) {
    const slotKey = `slot-check::${k}`;
    if (!seededSources[slotKey]) {
      seededSources[slotKey] = {
        amountUsd: Math.round(Math.abs(ci.xpDelta || 0) * 120),
        dateISO: ci.dateISO || todayISO,
        timestampMs: ci.resolvedAtMs || Date.now(),
      };
    }
  }
  next = { ...next, rewardedSources: seededSources };

  // Seed Career rank & achievements silently without triggering bonus inflation beyond earned milestones
  const careerRes = evaluateCareerAndPayroll({
    prev: next,
    slots: params.slots,
    dailyLogs: params.dailyLogs,
    papers: params.papers,
    unitCoveredMap: params.unitCoveredMap,
    fridayAnchor: params.fridayAnchor,
    fridayOverrides: params.fridayOverrides,
    streakDays: prog.streakDays || 0,
    todayISO,
    exchangeRateSnapshot: params.exchangeRateSnapshot,
  });
  next = careerRes.nextState;

  return next;
}

export function describeUnlockMeta(id: string): {
  title: string;
  costUsd: number;
} {
  const ab = ABILITIES.find((a) => a.id === id);
  if (ab) return { title: WEALTH_ABILITY_LABELS[ab.id].name, costUsd: WEALTH_ABILITY_COSTS_USD[ab.id] };
  const skin = RING_SKINS.find((r) => r.id === (id as RingSkinId));
  if (skin) return { title: skin.name, costUsd: getCosmeticPriceUsd(skin.costCrystals) };
  const frame = CREST_FRAMES.find((f) => f.id === (id as CrestFrameId));
  if (frame) return { title: frame.name, costUsd: getCosmeticPriceUsd(frame.costCrystals) };
  const art = VAULT_ARTIFACTS.find((a) => a.id === (id as VaultArtifactId));
  if (art) return { title: art.name, costUsd: getCosmeticPriceUsd(art.costCrystals) };
  const gear = TACTICAL_GEAR.find((g) => g.id === id);
  if (gear) return { title: gear.name, costUsd: WEALTH_GEAR_COSTS_USD[gear.id] };
  return { title: id, costUsd: 10_000 };
}

export function createDefaultKavindiProfileState(
  todayISO: string = getTodayISO(),
): KavindiProfileState {
  return {
    fullName: 'Kavindi Perera',
    role: 'Personal Study & Executive Aide',
    age: 24,
    location: 'Colombo, Sri Lanka',
    bio: 'Always awake offline — organizing your A/L timetable, classes & recall loops.',
    phoneLabel: '+94 77 ••• 2027',
    dailySalaryUsd: 250,
    autoPayDaily: true,
    netWorthUsd: 18_400,
    totalSalaryPaidUsd: 0,
    daysEmployed: 1,
    lastPaidDateISO: null,
    joinedDateISO: todayISO,
    payrollHistory: [],
  };
}

export function applyKavindiPayrollTransaction(params: {
  wealth: WealthState;
  kavindi: KavindiProfileState;
  amountUsd: number;
  kind: 'daily_salary' | 'bonus';
  dateISO: string;
  exchangeRateSnapshot: number | null;
  note?: string;
}): {
  ok: boolean;
  reason?: string;
  nextWealth: WealthState;
  nextKavindi: KavindiProfileState;
} {
  const cleanAmount = Math.max(0, Math.round(params.amountUsd));
  if (cleanAmount <= 0) {
    return {
      ok: false,
      reason: 'Salary or bonus amount must be greater than $0.',
      nextWealth: params.wealth,
      nextKavindi: params.kavindi,
    };
  }
  if (params.wealth.liquidCashUsd < cleanAmount) {
    return {
      ok: false,
      reason: `Insufficient liquid cash ($${Math.round(params.wealth.liquidCashUsd).toLocaleString()} available).`,
      nextWealth: params.wealth,
      nextKavindi: params.kavindi,
    };
  }

  const nowMs = Date.now();
  const nextCash = Math.max(0, Math.round(params.wealth.liquidCashUsd - cleanAmount));
  const txTitle =
    params.kind === 'bonus'
      ? `Bonus to ${params.kavindi.fullName}`
      : `Daily Salary · ${params.kavindi.fullName}`;
  const tx: WealthTransaction = {
    id: `tx-kav-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    timestampMs: nowMs,
    dateISO: params.dateISO,
    category: 'assistant_payroll',
    title: txTitle,
    subtitle:
      params.note ??
      (params.kind === 'bonus'
        ? 'Performance bonus from executive account'
        : `Daily executive aide salary ($${params.kavindi.dailySalaryUsd.toLocaleString()}/day)`),
    amountUsd: -cleanAmount,
    balanceAfterUsd: nextCash,
    exchangeRateSnapshot: params.exchangeRateSnapshot,
  };

  const nextWealth = syncTierMetadata(
    {
      ...params.wealth,
      liquidCashUsd: nextCash,
      lifetimeSpentUsd: Math.round((params.wealth.lifetimeSpentUsd || 0) + cleanAmount),
      transactions: [tx, ...params.wealth.transactions].slice(0, 320),
    },
    params.dateISO,
  );

  const entry: KavindiPayrollEntry = {
    id: `kavpay-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    dateISO: params.dateISO,
    timestampMs: nowMs,
    kind: params.kind,
    amountUsd: cleanAmount,
    note: params.note,
  };

  const isNewDay = params.kavindi.lastPaidDateISO !== params.dateISO;
  const nextKavindi: KavindiProfileState = {
    ...params.kavindi,
    netWorthUsd: Math.round(params.kavindi.netWorthUsd + cleanAmount),
    totalSalaryPaidUsd: Math.round(params.kavindi.totalSalaryPaidUsd + cleanAmount),
    daysEmployed:
      params.kind === 'daily_salary' && isNewDay
        ? params.kavindi.daysEmployed + 1
        : params.kavindi.daysEmployed,
    lastPaidDateISO:
      params.kind === 'daily_salary' ? params.dateISO : params.kavindi.lastPaidDateISO,
    payrollHistory: [entry, ...params.kavindi.payrollHistory].slice(0, 120),
  };

  return { ok: true, nextWealth, nextKavindi };
}

