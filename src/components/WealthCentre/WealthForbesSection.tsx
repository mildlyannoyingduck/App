import {
  Briefcase,
  Coins,
  Crown,
  Search,
  Shuffle,
  Sparkles,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
const kavindiAvatarImg = '/assets/aistudio/file_00000000501c9211b13d855d14c510b8_e7cd02f7.png';
import { CurrencyDisplayMode, KavindiProfileState, WealthState } from '../../types';
import { formatCurrency } from '../../utils/exchangeRate';
import { haptics } from '../../utils/haptics';
import { computeNetWorthUsd, getWealthTierForNetWorth } from '../../utils/wealthEngine';
import { WealthAmount } from './WealthCharts';

interface WealthForbesSectionProps {
  wealth: WealthState;
  kavindi: KavindiProfileState;
  mode: CurrencyDisplayMode;
  usdToLkr: number | null;
  todayISO: string;
  onUpdateKavindiSalary: (usd: number) => void;
  onPayKavindiSalary: () => { ok: boolean; message: string };
}

type ForbesFilterId = 'all' | 'near' | 'asia' | 'billionaires';

interface ForbesListItem {
  id: string;
  name: string;
  age: number;
  country: string;
  isAsia: boolean;
  company: string;
  industry: string;
  netWorthUsd: number;
  kind: 'npc' | 'you' | 'kavindi';
  badge?: string;
}

const FIRST_NAMES_GLOBAL = [
  'Lucas',
  'Elena',
  'Hiroshi',
  'Nadia',
  'Mateo',
  'Claire',
  'Vikram',
  'Sofia',
  'Henrik',
  'Amina',
  'Julian',
  'Mei',
  'Sebastian',
  'Priya',
  'Rafael',
  'Ingrid',
  'Tariq',
  'Yuki',
  'Dinesh',
  'Camille',
  'Sander',
  'Ananya',
  'Gideon',
  'Nethmi',
  'Kasun',
  'Dilshan',
  'Tharindu',
  'Rohan',
  'Marcus',
  'Zara',
];

const LAST_NAMES_GLOBAL = [
  'Lindqvist',
  'Morimoto',
  'Al-Mansoor',
  'Kowalski',
  'Jayasuriya',
  'Delacroix',
  'Vandenberg',
  'Wickramasinghe',
  'Castellano',
  'Rathnayake',
  'Okafor',
  'Bauer',
  'Tanaka',
  'Samarasinghe',
  'Mercer',
  'Nordstrom',
  'Subramanian',
  'Rossi',
  'Perera-Silva',
  'Halvorsen',
  'Fernando',
  'Chen-Wei',
  'kulkarni',
  'Alvarez',
  'Gunawardena',
  'Moreau',
  'Kessler',
  'De Mel',
  'Takahashi',
  'Sterling',
];

const REGIONS: Array<{ country: string; isAsia: boolean }> = [
  { country: 'Sri Lanka', isAsia: true },
  { country: 'Singapore', isAsia: true },
  { country: 'Switzerland', isAsia: false },
  { country: 'United States', isAsia: false },
  { country: 'Japan', isAsia: true },
  { country: 'UAE', isAsia: true },
  { country: 'United Kingdom', isAsia: false },
  { country: 'Germany', isAsia: false },
  { country: 'India', isAsia: true },
  { country: 'South Korea', isAsia: true },
];

const INDUSTRIES: Array<{ industry: string; companySuffix: string }> = [
  { industry: 'Semiconductors', companySuffix: 'Silicon Labs' },
  { industry: 'Biotech & Pharma', companySuffix: 'BioSciences' },
  { industry: 'Clean Energy', companySuffix: 'Solaris Grid' },
  { industry: 'Ceylon Exports & Logistics', companySuffix: 'Maritime Holdings' },
  { industry: 'Quant Finance', companySuffix: 'Capital Partners' },
  { industry: 'Luxury Hospitality', companySuffix: 'Resorts Group' },
  { industry: 'Aerospace & Robotics', companySuffix: 'Orbital Dynamics' },
  { industry: 'Enterprise Cloud', companySuffix: 'Vertex Systems' },
  { industry: 'MedTech Devices', companySuffix: 'Helix Medical' },
  { industry: 'Real Estate', companySuffix: 'Crown Estates' },
];

// Net worth brackets spanning local scholars/founders up to global titans
const BASE_TIERS_USD = [
  148_500_000_000,
  112_400_000_000,
  86_200_000_000,
  64_900_000_000,
  41_500_000_000,
  26_800_000_000,
  14_300_000_000,
  6_750_000_000,
  2_900_000_000,
  1_250_000_000,
  680_000_000,
  340_000_000,
  145_000_000,
  68_000_000,
  29_500_000,
  12_800_000,
  5_400_000,
  2_150_000,
  920_000,
  410_000,
  185_000,
  72_000,
  28_500,
  11_200,
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function capName(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function generateForbesPeople(seed: number): ForbesListItem[] {
  const rng = mulberry32(seed);
  const usedNames = new Set<string>(['Kavindi Perera', 'You']);
  const results: ForbesListItem[] = [];

  for (let i = 0; i < BASE_TIERS_USD.length; i += 1) {
    let fullName = '';
    for (let guard = 0; guard < 25; guard += 1) {
      const f = FIRST_NAMES_GLOBAL[Math.floor(rng() * FIRST_NAMES_GLOBAL.length)];
      const l = capName(LAST_NAMES_GLOBAL[Math.floor(rng() * LAST_NAMES_GLOBAL.length)]);
      const candidate = `${f} ${l}`;
      if (!usedNames.has(candidate)) {
        fullName = candidate;
        usedNames.add(candidate);
        break;
      }
    }
    if (!fullName) {
      fullName = `A. Sterling ${i + 1}`;
    }

    const region = REGIONS[Math.floor(rng() * REGIONS.length)];
    const ind = INDUSTRIES[Math.floor(rng() * INDUSTRIES.length)];
    const jitter = 0.88 + rng() * 0.24;
    const netWorthUsd = Math.round(BASE_TIERS_USD[i] * jitter);
    const surname = fullName.split(' ').slice(-1)[0];

    results.push({
      id: `forbes-${seed}-${i}`,
      name: fullName,
      age: 26 + Math.floor(rng() * 52),
      country: region.country,
      isAsia: region.isAsia,
      company: `${surname} ${ind.companySuffix}`,
      industry: ind.industry,
      netWorthUsd,
      kind: 'npc',
    });
  }

  return results;
}

export function WealthForbesSection({
  wealth,
  kavindi,
  mode,
  usdToLkr,
  todayISO,
  onUpdateKavindiSalary,
  onPayKavindiSalary,
}: WealthForbesSectionProps) {
  const [seed, setSeed] = useState<number>(202708);
  const [filter, setFilter] = useState<ForbesFilterId>('all');
  const [search, setSearch] = useState('');
  const [payNotice, setPayNotice] = useState<{ ok: boolean; message: string } | null>(null);

  const userNetWorthUsd = computeNetWorthUsd(wealth);
  const userTier = getWealthTierForNetWorth(userNetWorthUsd);
  const paidToday = kavindi.lastPaidDateISO === todayISO;
  const fmtCompact = (usd: number) =>
    formatCurrency(usd, { mode, rate: usdToLkr, compact: true });

  const fullRankedList = useMemo(() => {
    const npcs = generateForbesPeople(seed);
    const youRow: ForbesListItem = {
      id: '__you__',
      name: 'You (Scholar Sovereign)',
      age: 19,
      country: 'Sri Lanka',
      isAsia: true,
      company: `${userTier.name} Holdings`,
      industry: 'BioScholar Private Wealth',
      netWorthUsd: userNetWorthUsd,
      kind: 'you',
      badge: 'YOU',
    };
    const kavindiRow: ForbesListItem = {
      id: '__kavindi__',
      name: kavindi.fullName,
      age: kavindi.age,
      country: 'Sri Lanka',
      isAsia: true,
      company: 'Executive Study Office',
      industry: kavindi.role,
      netWorthUsd: kavindi.netWorthUsd,
      kind: 'kavindi',
      badge: 'YOUR AIDE',
    };

    const combined = [...npcs, youRow, kavindiRow].sort((a, b) => b.netWorthUsd - a.netWorthUsd);
    return combined.map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));
  }, [seed, userNetWorthUsd, userTier.name, kavindi.fullName, kavindi.age, kavindi.role, kavindi.netWorthUsd]);

  const youEntry = fullRankedList.find((r) => r.kind === 'you')!;
  const kavindiEntry = fullRankedList.find((r) => r.kind === 'kavindi')!;
  const personAboveYou =
    youEntry.rank > 1 ? fullRankedList[youEntry.rank - 2] : null;
  const gapToNextRankUsd = personAboveYou
    ? Math.max(1, personAboveYou.netWorthUsd - youEntry.netWorthUsd)
    : 0;

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fullRankedList.filter((item) => {
      if (filter === 'near') {
        const nearYou = Math.abs(item.rank - youEntry.rank) <= 4;
        const nearKavindi = Math.abs(item.rank - kavindiEntry.rank) <= 2;
        if (!nearYou && !nearKavindi) return false;
      } else if (filter === 'asia') {
        if (!item.isAsia && item.kind === 'npc') return false;
      } else if (filter === 'billionaires') {
        if (item.netWorthUsd < 1_000_000_000 && item.kind === 'npc') return false;
      }

      if (q) {
        const hay = `${item.name} ${item.company} ${item.industry} ${item.country}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [fullRankedList, filter, search, youEntry.rank, kavindiEntry.rank]);

  return (
    <div className="min-w-0 w-full space-y-5">
      {/* Forbes Standing Hero */}
      <section className="wealth-hero-surface relative overflow-hidden rounded-[36px] p-5 sm:p-6">
        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#8F6507] dark:text-[#F8E3A3]">
              <Trophy className="h-4 w-4 text-[#D4AF37]" />
              <span>FORBES GLOBAL RICH LIST</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="font-brand text-2xl font-extrabold tracking-tight text-[#07142B] sm:text-3xl dark:text-white">
                Ranked #{youEntry.rank}
              </h2>
              <span className="text-xs font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                of {fullRankedList.length} verified fortunes
              </span>
            </div>
            <p className="text-xs font-medium text-[#0B234A]/75 dark:text-sky-100/80">
              {personAboveYou
                ? `${fmtCompact(gapToNextRankUsd)} away from overtaking #${personAboveYou.rank} ${personAboveYou.name}`
                : 'You hold the #1 seat on the Global Rich List.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="wealth-tile rounded-2xl px-3.5 py-2 text-xs">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/65">
                Kavindi&apos;s Rank
              </span>
              <span className="font-brand text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                #{kavindiEntry.rank} · {fmtCompact(kavindi.netWorthUsd)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                haptics.tap();
                setSeed((s) => (s * 1664525 + 1013904223) >>> 0);
              }}
              className="wealth-nav-active tactile-press inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold shadow-md"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>Shuffle Names</span>
            </button>
          </div>
        </div>
      </section>

      {/* Kavindi Staff Payroll Quick Manager inside Wealth Hub */}
      <section className="wealth-card rounded-[28px] p-4 sm:p-5">
        <div className="flex flex-col gap-3.5 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full ring-2 ring-emerald-500/70">
              <img
                src={kavindiAvatarImg}
                alt={kavindi.fullName}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-[50%_20%]"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-brand truncate text-sm font-extrabold text-[#07142B] dark:text-white">
                  {kavindi.fullName}
                </h3>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  Executive Aide · {kavindi.age}y
                </span>
              </div>
              <p className="text-xs text-[#0B234A]/70 dark:text-sky-200/75">
                Daily Salary: <strong className="tabular-nums">{fmtCompact(kavindi.dailySalaryUsd)}/day</strong> · Forbes Net Worth{' '}
                <strong className="tabular-nums">{fmtCompact(kavindi.netWorthUsd)}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[100, 250, 500, 1000].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => {
                  haptics.tick();
                  onUpdateKavindiSalary(amt);
                }}
                className={`tactile-press rounded-full px-2.5 py-1.5 text-[11px] font-bold transition ${
                  kavindi.dailySalaryUsd === amt
                    ? 'wealth-nav-active'
                    : 'wealth-tile text-[#0B234A]/80 dark:text-sky-100'
                }`}
              >
                {fmtCompact(amt)}/d
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                const res = onPayKavindiSalary();
                setPayNotice(res);
                if (res.ok) haptics.success();
                else haptics.tick();
              }}
              className="tactile-press inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-emerald-500"
            >
              <Coins className="h-3.5 w-3.5" />
              <span>{paidToday ? 'Pay Extra Day' : 'Pay Today'}</span>
            </button>
          </div>
        </div>

        {payNotice && (
          <p
            className={`mt-2.5 rounded-2xl px-3 py-2 text-xs font-semibold ${
              payNotice.ok
                ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-500/15 text-rose-800 dark:text-rose-200'
            }`}
          >
            {payNotice.message}
          </p>
        )}
      </section>

      {/* Search & Filter Controls */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="wealth-tile flex flex-1 items-center gap-2 rounded-full px-3.5 py-2">
          <Search className="h-4 w-4 shrink-0 text-[#0B234A]/55 dark:text-sky-200/60" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search names, industries, or countries..."
            className="min-w-0 flex-1 bg-transparent text-xs font-medium text-[#07142B] outline-none placeholder:text-[#0B234A]/45 dark:text-white dark:placeholder:text-sky-200/45"
          />
        </div>

        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'all', label: 'All Listed' },
              { id: 'near', label: 'Near You' },
              { id: 'asia', label: 'Sri Lanka & Asia' },
              { id: 'billionaires', label: `Billionaires (${fmtCompact(1_000_000_000)}+)` },
            ] as const
          ).map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  haptics.tick();
                  setFilter(f.id);
                }}
                className={`tactile-press shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap ${
                  active
                    ? 'wealth-nav-active'
                    : 'wealth-tile text-[#0B234A]/80 dark:text-sky-100'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Forbes Ranked Leaderboard */}
      <div className="wealth-card divide-y divide-[#07142B]/8 overflow-hidden rounded-[28px] dark:divide-white/8">
        {filteredList.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#0B234A]/65 dark:text-sky-200/70">
            No Forbes entries match your filter.
          </div>
        ) : (
          filteredList.map((entry) => {
            const isYou = entry.kind === 'you';
            const isKavindi = entry.kind === 'kavindi';
            const isTopThree = entry.rank <= 3;

            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors sm:px-5 ${
                  isYou
                    ? 'bg-gradient-to-r from-[#D4AF37]/16 via-amber-400/10 to-transparent'
                    : isKavindi
                      ? 'bg-gradient-to-r from-emerald-500/14 via-cyan-400/8 to-transparent'
                      : 'hover:bg-white/35 dark:hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  {/* Rank Badge */}
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold tabular-nums ${
                      entry.rank === 1
                        ? 'bg-gradient-to-br from-amber-300 to-yellow-600 text-white shadow-sm'
                        : isTopThree
                          ? 'bg-amber-500/18 text-amber-800 dark:text-amber-300'
                          : isYou
                            ? 'bg-[#D4AF37] text-white'
                            : isKavindi
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#07142B]/6 text-[#0B234A]/75 dark:bg-white/8 dark:text-sky-100'
                    }`}
                  >
                    {entry.rank === 1 ? <Crown className="h-4 w-4" /> : `#${entry.rank}`}
                  </div>

                  {/* Optional Avatar for Kavindi */}
                  {isKavindi && (
                    <img
                      src={kavindiAvatarImg}
                      alt={entry.name}
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 shrink-0 rounded-full object-cover object-[50%_20%] ring-2 ring-emerald-500/60"
                    />
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs font-extrabold text-[#07142B] sm:text-sm dark:text-white">
                        {entry.name}
                      </p>
                      {isYou && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#D4AF37]/25 px-2 py-0.5 text-[10px] font-extrabold text-[#8F6507] dark:text-[#F8E3A3]">
                          <UserCheck className="h-3 w-3" />
                          YOU
                        </span>
                      )}
                      {isKavindi && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                          <Sparkles className="h-3 w-3" />
                          YOUR AIDE
                        </span>
                      )}
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                      <span className="inline-flex items-center gap-1">
                        <Briefcase className="h-3 w-3 opacity-70" />
                        {entry.company}
                      </span>
                      <span>·</span>
                      <span>{entry.industry}</span>
                      <span>·</span>
                      <span>
                        {entry.country} · Age {entry.age}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Net Worth Value */}
                <div className="shrink-0 text-right">
                  <WealthAmount
                    amountUsd={entry.netWorthUsd}
                    mode={mode}
                    usdToLkr={usdToLkr}
                    compact
                    primaryClassName={`font-brand text-sm font-extrabold sm:text-base ${
                      isYou
                        ? 'text-[#8F6507] dark:text-[#F8E3A3]'
                        : isKavindi
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-[#07142B] dark:text-white'
                    }`}
                    secondaryClassName="text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70"
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
