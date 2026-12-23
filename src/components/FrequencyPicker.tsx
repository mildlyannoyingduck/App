import {
  Calendar,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronDown,
  Repeat,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { haptics } from '../utils/haptics';
import { PlanningFrequencyId } from '../utils/schedulerEngine';

export type FrequencyCategory = 'all' | 'daily' | 'weekly' | 'days' | 'monthly';

export interface FrequencyOption {
  id: PlanningFrequencyId;
  label: string;
  shortLabel: string;
  description: string;
  category: Exclude<FrequencyCategory, 'all'>;
  badge: string;
  /** 7-dot weekly rhythm pattern (Mon..Sun) where 1 = active slot, 0 = rest */
  dots: [number, number, number, number, number, number, number];
}

export const FREQUENCY_OPTIONS: FrequencyOption[] = [
  // Smart
  {
    id: 'auto',
    label: 'Auto Balanced',
    shortLabel: 'Auto',
    description: 'Evenly spreads every session across your full window',
    category: 'weekly',
    badge: 'Smart',
    dots: [1, 0, 1, 0, 1, 0, 1],
  },
  // Daily & Short Intervals
  {
    id: 'every-day',
    label: 'Every day of the week',
    shortLabel: 'Every day',
    description: 'Daily steady streak · Mon to Sun',
    category: 'daily',
    badge: '7×/wk',
    dots: [1, 1, 1, 1, 1, 1, 1],
  },
  {
    id: 'every-other-day',
    label: 'Every other day',
    shortLabel: 'Alt days',
    description: '1 rest day between each session',
    category: 'daily',
    badge: '2d gap',
    dots: [1, 0, 1, 0, 1, 0, 1],
  },
  {
    id: 'every-3-days',
    label: 'Every 3 days',
    shortLabel: 'Every 3d',
    description: 'Light spaced cadence · 2 rest days',
    category: 'daily',
    badge: '3d gap',
    dots: [1, 0, 0, 1, 0, 0, 1],
  },
  {
    id: 'every-4-days',
    label: 'Every 4 days',
    shortLabel: 'Every 4d',
    description: 'About twice every 8 days',
    category: 'daily',
    badge: '4d gap',
    dots: [1, 0, 0, 0, 1, 0, 0],
  },
  {
    id: 'every-5-days',
    label: 'Every 5 days',
    shortLabel: 'Every 5d',
    description: 'Wide recovery gap between blocks',
    category: 'daily',
    badge: '5d gap',
    dots: [1, 0, 0, 0, 0, 1, 0],
  },
  // Weekly Cadences
  {
    id: '1x-week',
    label: 'Once a week',
    shortLabel: '1×/wk',
    description: 'One focused session per week',
    category: 'weekly',
    badge: '1×/wk',
    dots: [1, 0, 0, 0, 0, 0, 0],
  },
  {
    id: '2x-week',
    label: 'Twice a week',
    shortLabel: '2×/wk',
    description: 'Evenly spaced 2 sessions weekly',
    category: 'weekly',
    badge: '2×/wk',
    dots: [1, 0, 0, 1, 0, 0, 0],
  },
  {
    id: '3x-week',
    label: '3 times a week',
    shortLabel: '3×/wk',
    description: 'Classic balanced study rhythm',
    category: 'weekly',
    badge: '3×/wk',
    dots: [1, 0, 1, 0, 1, 0, 0],
  },
  {
    id: '4x-week',
    label: '4 times a week',
    shortLabel: '4×/wk',
    description: 'Strong momentum with 3 rest days',
    category: 'weekly',
    badge: '4×/wk',
    dots: [1, 1, 0, 1, 0, 1, 0],
  },
  {
    id: '5x-week',
    label: '5 times a week',
    shortLabel: '5×/wk',
    description: 'High consistency with 2 rest days',
    category: 'weekly',
    badge: '5×/wk',
    dots: [1, 1, 1, 1, 1, 0, 0],
  },
  {
    id: '6x-week',
    label: '6 times a week',
    shortLabel: '6×/wk',
    description: 'Intensive push · 1 weekly recovery day',
    category: 'weekly',
    badge: '6×/wk',
    dots: [1, 1, 1, 1, 1, 1, 0],
  },
  // Days of Week Combos & Every Single Weekday
  {
    id: 'weekdays',
    label: 'Weekdays only',
    shortLabel: 'Mon–Fri',
    description: 'Monday through Friday',
    category: 'days',
    badge: 'M–F',
    dots: [1, 1, 1, 1, 1, 0, 0],
  },
  {
    id: 'weekends',
    label: 'Weekends only',
    shortLabel: 'Sat–Sun',
    description: 'Saturday and Sunday deep blocks',
    category: 'days',
    badge: 'S–S',
    dots: [0, 0, 0, 0, 0, 1, 1],
  },
  {
    id: 'mon-wed-fri',
    label: 'Mon · Wed · Fri',
    shortLabel: 'MWF',
    description: 'Alternating weekday rhythm',
    category: 'days',
    badge: '3×/wk',
    dots: [1, 0, 1, 0, 1, 0, 0],
  },
  {
    id: 'tue-thu-sat',
    label: 'Tue · Thu · Sat',
    shortLabel: 'TTS',
    description: 'Mid-week through Saturday cadence',
    category: 'days',
    badge: '3×/wk',
    dots: [0, 1, 0, 1, 0, 1, 0],
  },
  {
    id: 'mon-thu',
    label: 'Mon · Thu',
    shortLabel: 'M·Th',
    description: 'Start & late-week check-in',
    category: 'days',
    badge: '2×/wk',
    dots: [1, 0, 0, 1, 0, 0, 0],
  },
  {
    id: 'tue-fri',
    label: 'Tue · Fri',
    shortLabel: 'Tu·F',
    description: 'Two evenly spaced weekdays',
    category: 'days',
    badge: '2×/wk',
    dots: [0, 1, 0, 0, 1, 0, 0],
  },
  {
    id: 'wed-sat',
    label: 'Wed · Sat',
    shortLabel: 'W·Sa',
    description: 'Mid-week + weekend anchor',
    category: 'days',
    badge: '2×/wk',
    dots: [0, 0, 1, 0, 0, 1, 0],
  },
  {
    id: 'every-mon',
    label: 'Every Monday',
    shortLabel: 'Mondays',
    description: 'Weekly on Mondays',
    category: 'days',
    badge: 'Mon',
    dots: [1, 0, 0, 0, 0, 0, 0],
  },
  {
    id: 'every-tue',
    label: 'Every Tuesday',
    shortLabel: 'Tuesdays',
    description: 'Weekly on Tuesdays',
    category: 'days',
    badge: 'Tue',
    dots: [0, 1, 0, 0, 0, 0, 0],
  },
  {
    id: 'every-wed',
    label: 'Every Wednesday',
    shortLabel: 'Wednesdays',
    description: 'Weekly on Wednesdays',
    category: 'days',
    badge: 'Wed',
    dots: [0, 0, 1, 0, 0, 0, 0],
  },
  {
    id: 'every-thu',
    label: 'Every Thursday',
    shortLabel: 'Thursdays',
    description: 'Weekly on Thursdays',
    category: 'days',
    badge: 'Thu',
    dots: [0, 0, 0, 1, 0, 0, 0],
  },
  {
    id: 'every-fri',
    label: 'Every Friday',
    shortLabel: 'Fridays',
    description: 'Weekly on Fridays',
    category: 'days',
    badge: 'Fri',
    dots: [0, 0, 0, 0, 1, 0, 0],
  },
  {
    id: 'every-sat',
    label: 'Every Saturday',
    shortLabel: 'Saturdays',
    description: 'Weekly on Saturdays',
    category: 'days',
    badge: 'Sat',
    dots: [0, 0, 0, 0, 0, 1, 0],
  },
  {
    id: 'every-sun',
    label: 'Every Sunday',
    shortLabel: 'Sundays',
    description: 'Weekly on Sundays',
    category: 'days',
    badge: 'Sun',
    dots: [0, 0, 0, 0, 0, 0, 1],
  },
  // Long Intervals & Monthly
  {
    id: 'every-10-days',
    label: 'Every 10 days',
    shortLabel: '10d gap',
    description: 'Three sessions per month',
    category: 'monthly',
    badge: '10d gap',
    dots: [1, 0, 0, 0, 0, 0, 0],
  },
  {
    id: 'biweekly',
    label: 'Biweekly (Every 2 weeks)',
    shortLabel: 'Biweekly',
    description: 'Once every 14 days',
    category: 'monthly',
    badge: '14d gap',
    dots: [1, 0, 0, 0, 0, 0, 0],
  },
  {
    id: 'every-3-weeks',
    label: 'Every 3 weeks',
    shortLabel: '3w gap',
    description: 'Long-cycle check-in · 21 days',
    category: 'monthly',
    badge: '21d gap',
    dots: [1, 0, 0, 0, 0, 0, 0],
  },
  {
    id: 'monthly',
    label: 'Once a month',
    shortLabel: 'Monthly',
    description: 'Once every 30 days',
    category: 'monthly',
    badge: '30d gap',
    dots: [1, 0, 0, 0, 0, 0, 0],
  },
  {
    id: 'bimonthly',
    label: 'Every 2 months',
    shortLabel: '2 months',
    description: 'Long-term revision milestone · 60d',
    category: 'monthly',
    badge: '60d gap',
    dots: [1, 0, 0, 0, 0, 0, 0],
  },
];

const CATEGORY_TABS: Array<{
  id: FrequencyCategory;
  label: string;
  Icon: typeof Sparkles;
}> = [
  { id: 'all', label: 'All', Icon: Repeat },
  { id: 'daily', label: 'Daily', Icon: CalendarDays },
  { id: 'weekly', label: 'Weekly', Icon: CalendarRange },
  { id: 'days', label: 'Days', Icon: Calendar },
  { id: 'monthly', label: 'Monthly', Icon: CalendarRange },
];

export function getFrequencyOption(id: PlanningFrequencyId): FrequencyOption {
  return FREQUENCY_OPTIONS.find((opt) => opt.id === id) ?? FREQUENCY_OPTIONS[0];
}

interface FrequencyPickerProps {
  value: PlanningFrequencyId;
  onChange: (next: PlanningFrequencyId) => void;
  sessionCount: number;
  spanDaysLabel?: string;
}

export const FrequencyPicker = memo(function FrequencyPicker({
  value,
  onChange,
  sessionCount,
  spanDaysLabel,
}: FrequencyPickerProps) {
  const [expanded, setExpanded] = useState(false);
  const [category, setCategory] = useState<FrequencyCategory>('all');
  const [query, setQuery] = useState('');

  const activeOpt = getFrequencyOption(value);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FREQUENCY_OPTIONS.filter((opt) => {
      if (category !== 'all' && opt.category !== category) return false;
      if (!q) return true;
      return (
        opt.label.toLowerCase().includes(q) ||
        opt.description.toLowerCase().includes(q) ||
        opt.badge.toLowerCase().includes(q) ||
        opt.shortLabel.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  return (
    <div className="ios-glass-control overflow-hidden rounded-[22px] border border-white/25 transition-all dark:border-sky-300/18">
      {/* Collapsed Header Trigger */}
      <button
        type="button"
        onClick={() => {
          haptics.tick();
          setExpanded((v) => !v);
        }}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-white/10"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500/25 to-cyan-400/25 text-blue-700 shadow-inner dark:from-cyan-400/25 dark:to-blue-500/20 dark:text-cyan-200">
            {value === 'auto' ? (
              <Sparkles className="h-4 w-4" />
            ) : (
              <Repeat className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/70">
                Frequency
              </span>
              <span className="rounded-full bg-blue-600/15 px-1.5 py-0.5 text-[9.5px] font-bold text-blue-700 dark:bg-cyan-400/18 dark:text-cyan-200">
                {activeOpt.badge}
              </span>
            </div>
            <p className="truncate text-xs font-bold text-[#07142B] dark:text-white">
              {activeOpt.label}
              {spanDaysLabel ? (
                <span className="ml-1 font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                  · {spanDaysLabel}
                </span>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Mini 7-day dot rhythm indicator */}
          <div className="hidden items-center gap-[3px] sm:flex" aria-hidden="true">
            {activeOpt.dots.map((on, idx) => (
              <span
                key={idx}
                className={`h-1.5 w-1.5 rounded-full transition-colors ${
                  on
                    ? 'bg-blue-600 dark:bg-cyan-300'
                    : 'bg-[#0B234A]/18 dark:bg-white/18'
                }`}
              />
            ))}
          </div>
          <ChevronDown
            className={`h-4 w-4 text-[#0B234A]/70 transition-transform duration-200 dark:text-sky-200/80 ${
              expanded ? 'rotate-180 text-blue-600 dark:text-cyan-300' : ''
            }`}
          />
        </div>
      </button>

      {/* Expandable Stylish Frequency Catalog */}
      {expanded && (
        <div className="border-t border-white/25 px-3 pb-3 pt-2.5 dark:border-sky-300/15">
          {/* Search Input */}
          <div className="ios-glass-tile flex items-center gap-2 rounded-full px-3 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#0B234A]/50 dark:text-sky-200/60" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${FREQUENCY_OPTIONS.length} frequencies (e.g. twice, Monday, monthly)`}
              className="w-full bg-transparent text-[11px] font-medium text-[#07142B] placeholder:text-[#0B234A]/45 focus:outline-none dark:text-white dark:placeholder:text-sky-200/45"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear frequency search"
                className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#0B234A]/10 dark:bg-white/15"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </div>

          {/* Category Filter Chips */}
          <div className="no-scrollbar mt-2 flex items-center gap-1 overflow-x-auto pb-0.5">
            {CATEGORY_TABS.map((tab) => {
              const active = category === tab.id;
              const Icon = tab.Icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setCategory(tab.id);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-all ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                      : 'ios-glass-tile text-[#0B234A]/75 dark:text-sky-200/80'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* 2-Column Scrollable Grid of Frequency Cards */}
          <div className="mt-2.5 grid max-h-60 grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-2">
            {filteredOptions.length === 0 ? (
              <p className="col-span-full py-4 text-center text-[11px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                No matching frequencies found.
              </p>
            ) : (
              filteredOptions.map((opt) => {
                const selected = opt.id === value;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onChange(opt.id);
                      setExpanded(false);
                    }}
                    className={`group flex flex-col justify-between rounded-[16px] border p-2.5 text-left transition-all active:scale-[0.98] ${
                      selected
                        ? 'border-blue-500/70 bg-blue-500/18 shadow-sm dark:border-cyan-300/70 dark:bg-cyan-400/16'
                        : 'ios-glass-tile border-transparent hover:border-blue-400/35 dark:hover:border-cyan-300/30'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[11.5px] font-bold leading-snug text-[#07142B] dark:text-white">
                        {opt.label}
                      </span>
                      {selected ? (
                        <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]">
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-[#0B234A]/8 px-1.5 py-0.5 text-[9.5px] font-bold text-[#0B234A]/70 dark:bg-white/10 dark:text-sky-200/80">
                          {opt.badge}
                        </span>
                      )}
                    </div>

                    <p className="mt-0.5 text-[10px] leading-tight text-[#0B234A]/68 dark:text-sky-200/72">
                      {opt.description}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-[3px]" aria-hidden="true">
                        {opt.dots.map((on, idx) => (
                          <span
                            key={idx}
                            className={`h-1.5 w-1.5 rounded-full ${
                              on
                                ? selected
                                  ? 'bg-blue-600 dark:bg-cyan-300'
                                  : 'bg-blue-500/70 dark:bg-cyan-300/75'
                                : 'bg-[#0B234A]/14 dark:bg-white/14'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="tabular-nums text-[9px] font-semibold text-[#0B234A]/55 dark:text-sky-200/55">
                        {sessionCount}s
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
});
