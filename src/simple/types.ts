export type SimpleDayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export type SimpleSubjectId =
  | 'chemistry'
  | 'physics'
  | 'pure-maths'
  | 'applied-maths';

export type SimpleSlotCategory = 'class' | 'self-study';

export type SimpleTabId = 'home' | 'timetable';

export interface SimpleSlot {
  id: string;
  title: string;
  subject: SimpleSubjectId;
  category: SimpleSlotCategory;
  day: SimpleDayOfWeek;
  /** If set, this slot occurs only on this exact YYYY-MM-DD date. Otherwise it repeats weekly on `day`. */
  specificDateISO?: string;
  /** 24-hour HH:mm format */
  startTime: string;
  /** 24-hour HH:mm format */
  endTime: string;
  /** Optional 24-hour HH:mm break start inside slot (excluded from study hours and phone lock) */
  intervalStartTime?: string;
  /** Optional 24-hour HH:mm break end inside slot (excluded from study hours and phone lock) */
  intervalEndTime?: string;
  /** Automatically locks the phone during this slot */
  autoBlock: boolean;
}

export interface SimpleDayLog {
  completedSlotIds: string[];
}

export interface SimpleLockInfo {
  active: boolean;
  source: 'none' | 'auto-slot' | 'manual';
  title: string;
  untilTimeLabel: string;
  untilTimestampMs: number;
  onBreak?: {
    title: string;
    untilTimeLabel: string;
  };
}

export interface SimpleSubjectMeta {
  id: SimpleSubjectId;
  label: string;
  shortLabel: string;
  dot: string;
  text: string;
  softBg: string;
  border: string;
  barFill: string;
  chipActive: string;
}

export const SIMPLE_DAYS: SimpleDayOfWeek[] = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
];

export const SIMPLE_SUBJECT_ORDER: SimpleSubjectId[] = [
  'chemistry',
  'physics',
  'pure-maths',
  'applied-maths',
];

export const SIMPLE_SUBJECT_META: Record<SimpleSubjectId, SimpleSubjectMeta> = {
  chemistry: {
    id: 'chemistry',
    label: 'Chemistry',
    shortLabel: 'Chemistry',
    dot: 'bg-sky-500',
    text: 'text-sky-700 dark:text-cyan-300',
    softBg: 'bg-sky-500/12 dark:bg-cyan-400/14',
    border: 'border-sky-400/45 dark:border-cyan-300/35',
    barFill: 'bg-sky-500',
    chipActive: 'bg-sky-600 text-white shadow-sm dark:bg-cyan-500 dark:text-[#04143B]',
  },
  physics: {
    id: 'physics',
    label: 'Physics',
    shortLabel: 'Physics',
    dot: 'bg-amber-500',
    text: 'text-amber-700 dark:text-amber-300',
    softBg: 'bg-amber-500/12 dark:bg-amber-400/14',
    border: 'border-amber-400/45 dark:border-amber-300/35',
    barFill: 'bg-amber-500',
    chipActive: 'bg-amber-500 text-white shadow-sm',
  },
  'pure-maths': {
    id: 'pure-maths',
    label: 'Pure Mathematics',
    shortLabel: 'Pure Maths',
    dot: 'bg-emerald-500',
    text: 'text-emerald-700 dark:text-emerald-300',
    softBg: 'bg-emerald-500/12 dark:bg-emerald-400/14',
    border: 'border-emerald-400/45 dark:border-emerald-300/35',
    barFill: 'bg-emerald-500',
    chipActive: 'bg-emerald-600 text-white shadow-sm dark:bg-emerald-500',
  },
  'applied-maths': {
    id: 'applied-maths',
    label: 'Applied Mathematics',
    shortLabel: 'Applied Maths',
    dot: 'bg-violet-500',
    text: 'text-violet-700 dark:text-violet-300',
    softBg: 'bg-violet-500/12 dark:bg-violet-400/14',
    border: 'border-violet-400/45 dark:border-violet-300/35',
    barFill: 'bg-violet-500',
    chipActive: 'bg-violet-600 text-white shadow-sm dark:bg-violet-500',
  },
};
