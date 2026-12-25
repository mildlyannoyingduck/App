import { DEALERSHIP_VEHICLES } from '../data/dealershipCatalog';
import { LUXURY_MARKETPLACE_ITEMS } from '../data/luxuryCatalog';
import { SUBJECT_META } from '../data/previewData';
import {
  AbilityId,
  ClassFixture,
  ClassMode,
  CrestFrameId,
  DayOfWeek,
  ManagedClassEntry,
  RingSkinId,
  SubjectId,
  TimetableSlot,
  VaultArtifactId,
  WeekPattern,
} from '../types';
import type {
  AriaAction,
  AriaActionButton,
  AriaAppSnapshot,
  AriaMessage,
} from './ariaAssistantEngine';
import {
  addDaysISO,
  formatShortDateISO,
  getDayOfWeek,
  getMondayISOForDate,
  getTodayISO,
  parseISODateLocal,
} from './dateUtils';
import { formatCurrency } from './exchangeRate';
import {
  CREST_FRAMES,
  RING_SKINS,
  TACTICAL_GEAR,
  VAULT_ARTIFACTS,
} from './progressionEngine';
import {
  getActiveSlotsForExactDate,
  isSlotActiveOnDate,
  minutesToHHMM,
} from './schedulerEngine';
import { evaluateWeeklyStudyGrade } from './studyGrades';
import {
  formatDuration,
  formatTime12h,
  getDurationMinutes,
  getEffectiveDurationMinutes,
  toMinutes,
} from './timeUtils';
import {
  WEALTH_ABILITY_COSTS_USD,
  WEALTH_ABILITY_LABELS,
  WEALTH_GEAR_COSTS_USD,
} from './wealthEngine';

export interface AriaConversationContext {
  lastSubject?: SubjectId;
  lastClassId?: string;
  lastClassTitle?: string;
  lastFixtureId?: string;
  lastSlotId?: string;
  lastSlotTitle?: string;
  lastTaskId?: string;
  lastTaskTitle?: string;
  lastMissedId?: string;
  lastPaperId?: string;
  lastGoalId?: string;
  lastDateISO?: string;
  lastTimeRange?: { startTime: string; endTime: string };
  lastActionLabel?: string;
}

export interface ConflictMatch {
  slotId: string;
  title: string;
  startTime: string;
  endTime: string;
  includesTravel: boolean;
}

const WEEKDAY_TOKENS: Array<{ aliases: string[]; dow: DayOfWeek; offsetFromMon: number }> = [
  { aliases: ['monday', 'mon'], dow: 'Mon', offsetFromMon: 0 },
  { aliases: ['tuesday', 'tues', 'tue'], dow: 'Tue', offsetFromMon: 1 },
  { aliases: ['wednesday', 'wed'], dow: 'Wed', offsetFromMon: 2 },
  { aliases: ['thursday', 'thurs', 'thu'], dow: 'Thu', offsetFromMon: 3 },
  { aliases: ['friday', 'fri'], dow: 'Fri', offsetFromMon: 4 },
  { aliases: ['saturday', 'sat'], dow: 'Sat', offsetFromMon: 5 },
  { aliases: ['sunday', 'sun'], dow: 'Sun', offsetFromMon: 6 },
];

/* =====================================================================
 * 1. NATURAL LANGUAGE NORMALIZATION & TYPO/SHORTHAND EXPANSION
 * ===================================================================== */

const SHORTHAND_MAP: Array<[RegExp, string]> = [
  [/\b(?:pls|plz|kindly)\b/gi, ''],
  [/^(?:hey\s+kavindi|kavindi|hi\s+kavindi|yo\s+kavindi|ok\s+kavindi|okay\s+kavindi)[,\s]+/i, ''],
  [/^(?:can\s+you|could\s+you|would\s+you|will\s+you|please)\s+/i, ''],
  [/\brmv\b|\brm\b|\bdel\b|\bdlt\b/gi, 'delete'],
  [/\btmrw\b|\btmr\b|\btommorow\b|\btomorow\b/gi, 'tomorrow'],
  [/\b2day\b|\btdy\b|\b2nite\b|\btonite\b/gi, 'today'],
  [/\bnxt\b/gi, 'next'],
  [/\bwk\b/gi, 'week'],
  [/\bwks\b/gi, 'weeks'],
  [/\bbi-?wk(?:ly)?\b|\bevery\s+other\s+week\b|\bevery\s+2\s+weeks?\b|\bfortnightly\b/gi, 'biweekly'],
  [/\bwkly\b|\bevery\s+week\b/gi, 'weekly'],
  [/\bppr\b|\bpprs\b/gi, 'paper'],
  [/\bdisc\b/gi, 'discussion'],
  [/\bphys\b|\bphy\b/gi, 'physics'],
  [/\bchm\b|\bchem\b/gi, 'chemistry'],
  [/\bbiolog\b|\bbiologyy\b/gi, 'biology'],
  [/\bcls\b/gi, 'class'],
  [/\bsess\b|\bses\b/gi, 'session'],
  [/\brev\b/gi, 'revise'],
  [/\bhrs\b/gi, 'hours'],
  [/\bhr\b/gi, 'hour'],
  [/\bnw\b/gi, 'net worth'],
  [/\bsal\b/gi, 'salary'],
  [/\bfx\b/gi, 'exchange rate'],
  [/\bbg\b/gi, 'backdrop'],
  [/\btransp\b/gi, 'transparency'],
  [/\bschedual\b|\bshcedule\b|\bsched\b/gi, 'schedule'],
  [/\bavailablity\b|\bavail\b/gi, 'available'],
  [/\bcalender\b/gi, 'calendar'],
  [/\btimetabel\b|\btt\b/gi, 'timetable'],
  [/\bfoucs\b|\bfocs\b/gi, 'focus'],
  [/\bunlok\b/gi, 'unlock'],
  [/\bcomplate\b|\bcmp\b/gi, 'complete'],
  [/\brestoe\b/gi, 'restore'],
  [/\bupdt\b/gi, 'update'],
  [/\bswitvh\b|\bswtich\b/gi, 'switch'],
  [/\bcurr\b/gi, 'currency'],
  [/\brun\s+back\b/gi, 'bounce back'],
  [/\bautoplan\b/gi, 'auto plan'],
];

export function normalizeNaturalCommand(raw: string): string {
  let out = raw.trim();
  for (const [pattern, replacement] of SHORTHAND_MAP) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}

/* =====================================================================
 * 2. FUZZY MATCHING & SCORING
 * ===================================================================== */

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen > 48) return Math.abs(a.length - b.length);
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[b.length];
}

export function fuzzyScore(query: string, candidate: string): number {
  const q = query.toLowerCase().trim();
  const c = candidate.toLowerCase().trim();
  if (!q || !c) return 0;
  if (q === c) return 1;
  if (c.includes(q)) return 0.88 + Math.min(0.1, q.length / Math.max(1, c.length) * 0.1);
  if (q.includes(c) && c.length >= 3) return 0.8;

  const qTokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
  const cTokens = c.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
  if (qTokens.length === 0 || cTokens.length === 0) return 0;

  let hits = 0;
  for (const qt of qTokens) {
    let bestTok = 0;
    for (const ct of cTokens) {
      if (ct === qt) {
        bestTok = 1;
        break;
      }
      if (ct.startsWith(qt) || qt.startsWith(ct)) {
        bestTok = Math.max(bestTok, 0.82);
        continue;
      }
      const dist = levenshtein(qt, ct);
      const sim = 1 - dist / Math.max(qt.length, ct.length);
      if (sim >= 0.65) bestTok = Math.max(bestTok, sim * 0.85);
    }
    hits += bestTok;
  }
  return hits / qTokens.length;
}

export function findBestFuzzyMatch<T>(
  query: string,
  items: T[],
  getLabel: (item: T) => string,
  minScore = 0.52,
): T | null {
  let best: T | null = null;
  let bestScore = minScore;
  for (const item of items) {
    const score = fuzzyScore(query, getLabel(item));
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

/* =====================================================================
 * 3. COMPOUND MULTI-ACTION SPLITTER
 * ===================================================================== */

const LEADING_ACTION_VERB =
  /^(?:add|create|make|new|schedule|plan|book|put|move|shift|reschedule|push|postpone|edit|update|change|set|rename|delete|remove|clear|wipe|reset|drop|skip|unskip|restore|mark|complete|finish|toggle|switch|convert|turn|pay|give|raise|bump|transfer|reserve|buy|purchase|sell|unlock|activate|use|ignite|equip|unequip|lock|open|show|go|list|refresh|adjust|start|focus|run|log|save|generate|auto|export|undo|what|how|when|wishlist|feature)\b/i;

export function splitCompoundCommands(normalized: string): string[] {
  const clean = normalized.trim();
  if (!clean) return [];
  // Do not split if it looks like a single "create class ... on Monday and Friday ..." or "and auto schedule"
  const explicitParts = clean
    .split(/\s*(?:;|\band\s+then\b|\bthen\b|\balso\b)\s*/i)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);

  if (explicitParts.length >= 2 && explicitParts.every((p) => LEADING_ACTION_VERB.test(p))) {
    return explicitParts;
  }

  // Carefully split on ", and " or ", " or " and " only when the right side begins with a clear action verb
  const regex = /,\s+(?:and\s+)?|\s+and\s+/gi;
  const parts: string[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(clean)) !== null) {
    const before = clean.slice(lastIndex, match.index).trim();
    const after = clean.slice(match.index + match[0].length).trim();
    const isSeriesAutoTail = /^(?:auto\s*schedule|schedule\s+it|keep\s+it|revise\s+loop)/i.test(after);
    const isDayConnector =
      /\b(mon|monday|tue|tues|tuesday|wed|wednesday|thu|thurs|thursday|fri|friday|sat|saturday|sun|sunday)\s*$/i.test(
        before,
      );
    if (
      before.length >= 5 &&
      !isSeriesAutoTail &&
      !isDayConnector &&
      LEADING_ACTION_VERB.test(before) &&
      LEADING_ACTION_VERB.test(after)
    ) {
      parts.push(before);
      lastIndex = match.index + match[0].length;
    }
  }
  const tail = clean.slice(lastIndex).trim();
  if (parts.length > 0 && tail) {
    parts.push(tail);
    return parts;
  }

  return [clean];
}

/* =====================================================================
 * 4. CONFLICT DETECTION, NEAREST OPEN GAP & DELETION IMPACT
 * ===================================================================== */

export function detectSlotConflicts(
  dateISO: string,
  startTime: string,
  endTime: string,
  snap: AriaAppSnapshot,
  excludeSlotIds: string[] = [],
): ConflictMatch[] {
  const newStart = toMinutes(startTime);
  let newEnd = toMinutes(endTime);
  if (newEnd <= newStart) newEnd += 1440;
  const resolver = { anchor: snap.fridayAnchor, overrides: snap.fridayOverrides };
  const active = getActiveSlotsForExactDate(snap.slots, dateISO, resolver);
  const excludeSet = new Set(excludeSlotIds);
  const conflicts: ConflictMatch[] = [];

  for (const s of active) {
    if (excludeSet.has(s.id) || s.isUnscheduled) continue;
    const rawStart = toMinutes(s.startTime);
    let rawEnd = toMinutes(s.endTime);
    if (rawEnd <= rawStart) rawEnd += 1440;
    const bufBefore = s.mode === 'physical' ? (s.travelBeforeMins ?? 0) : 0;
    const bufAfter = s.mode === 'physical' ? (s.travelAfterMins ?? 0) : 0;
    const busyStart = rawStart - bufBefore;
    const busyEnd = rawEnd + bufAfter;
    if (newStart < busyEnd && newEnd > busyStart) {
      const overlapsCore = newStart < rawEnd && newEnd > rawStart;
      conflicts.push({
        slotId: s.id,
        title: s.title,
        startTime: s.startTime,
        endTime: s.endTime,
        includesTravel: !overlapsCore,
      });
    }
  }
  return conflicts;
}

export function findNearestOpenGap(
  dateISO: string,
  preferredStartTime: string,
  durationMins: number,
  snap: AriaAppSnapshot,
  excludeSlotIds: string[] = [],
): { startTime: string; endTime: string } | null {
  const dur = Math.max(15, Math.min(360, durationMins));
  const preferred = toMinutes(preferredStartTime);
  const resolver = { anchor: snap.fridayAnchor, overrides: snap.fridayOverrides };
  const active = getActiveSlotsForExactDate(snap.slots, dateISO, resolver).filter(
    (s) => !s.isUnscheduled && !excludeSlotIds.includes(s.id),
  );
  const busy: Array<[number, number]> = active
    .map((s) => {
      const st = toMinutes(s.startTime);
      let en = toMinutes(s.endTime);
      if (en <= st) en += 1440;
      const bb = s.mode === 'physical' ? (s.travelBeforeMins ?? 0) : 0;
      const ba = s.mode === 'physical' ? (s.travelAfterMins ?? 0) : 0;
      return [Math.max(0, st - bb), Math.min(1440, en + ba)] as [number, number];
    })
    .sort((a, b) => a[0] - b[0]);

  const candidates: number[] = [];
  for (let m = 6 * 60; m + dur <= 23 * 60 + 30; m += 30) {
    const ok = busy.every(([bs, be]) => m + dur <= bs || m >= be);
    if (ok) candidates.push(m);
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred));
  const bestStart = candidates[0];
  return {
    startTime: minutesToHHMM(bestStart),
    endTime: minutesToHHMM(bestStart + dur),
  };
}

export function computeClassDeletionImpact(
  targetSlotIds: string[],
  snap: AriaAppSnapshot,
): { slotCount: number; reviseLoopCount: number; weeklyMinutes: number } {
  const idSet = new Set(targetSlotIds);
  const matchedSlots = snap.slots.filter((s) => idSet.has(s.id));
  const reviseLoops = snap.tasks.filter(
    (t) =>
      t.kind === 'revision-loop' &&
      Boolean(t.sourceClassSlotId) &&
      idSet.has(t.sourceClassSlotId!),
  );
  const weeklyMinutes = matchedSlots.reduce(
    (sum, s) => sum + Math.max(0, getEffectiveDurationMinutes(s)),
    0,
  );
  return {
    slotCount: matchedSlots.length,
    reviseLoopCount: reviseLoops.length,
    weeklyMinutes,
  };
}

/* =====================================================================
 * 5. LOCAL PARSERS (SUBJECT, DAY, TIME, DURATION, MONEY)
 * ===================================================================== */

function parseLocalSubject(low: string): SubjectId | null {
  if (/\b(bio|biology)\b/i.test(low)) return 'biology';
  if (/\b(phy|phys|physics)\b/i.test(low)) return 'physics';
  if (/\b(chem|chm|chemistry)\b/i.test(low)) return 'chemistry';
  if (/\b(other|english|general)\b/i.test(low)) return 'other';
  return null;
}

function parseClockToHHMM(raw: string, fallbackPeriod?: 'am' | 'pm'): string | null {
  const m = raw.trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!m) return null;
  let hh = parseInt(m[1], 10);
  const mm = m[2] ? parseInt(m[2], 10) : 0;
  if (mm < 0 || mm > 59 || hh < 0 || hh > 24) return null;
  const period = (m[3] as 'am' | 'pm' | undefined) ?? fallbackPeriod;
  if (period === 'pm' && hh < 12) hh += 12;
  if (period === 'am' && hh === 12) hh = 0;
  if (hh === 24) hh = 0;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function parseLocalTimeRange(low: string): { startTime: string; endTime: string } | null {
  const rangeMatch = low.match(
    /\b(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*(?:to|until|til|-|–|—)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/i,
  );
  if (rangeMatch) {
    const endPeriod = rangeMatch[2].toLowerCase().includes('pm')
      ? 'pm'
      : rangeMatch[2].toLowerCase().includes('am')
        ? 'am'
        : undefined;
    const startPeriod = rangeMatch[1].toLowerCase().includes('pm')
      ? 'pm'
      : rangeMatch[1].toLowerCase().includes('am')
        ? 'am'
        : endPeriod;
    const st = parseClockToHHMM(rangeMatch[1], startPeriod);
    const en = parseClockToHHMM(rangeMatch[2], endPeriod);
    if (st && en) return { startTime: st, endTime: en };
  }
  const singleMatch = low.match(/\b(?:at|from|to)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i);
  if (singleMatch) {
    const st = parseClockToHHMM(singleMatch[1]);
    if (st) return { startTime: st, endTime: minutesToHHMM(toMinutes(st) + 60) };
  }
  return null;
}

function parseLocalDurationMins(low: string): number | null {
  const hrMin = low.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\s*(?:(\d{1,2})\s*(?:m|min|mins|minute|minutes))?/i);
  if (hrMin) {
    const hrs = parseFloat(hrMin[1]);
    const mins = hrMin[2] ? parseInt(hrMin[2], 10) : 0;
    const total = Math.round(hrs * 60 + mins);
    if (total >= 15 && total <= 720) return total;
  }
  const onlyMin = low.match(/(\d{1,3})\s*(?:m|min|mins|minute|minutes)\b/i);
  if (onlyMin) {
    const total = parseInt(onlyMin[1], 10);
    if (total >= 15 && total <= 720) return total;
  }
  return null;
}

function parseLocalDays(low: string): DayOfWeek[] {
  const found: DayOfWeek[] = [];
  for (const w of WEEKDAY_TOKENS) {
    const re = new RegExp(`\\b(${w.aliases.join('|')})\\b`, 'i');
    if (re.test(low) && !found.includes(w.dow)) found.push(w.dow);
  }
  return found;
}

function parseLocalDateISO(low: string, todayISO: string): string | null {
  if (/\btoday\b/i.test(low)) return todayISO;
  if (/\btomorrow\b/i.test(low)) return addDaysISO(todayISO, 1);
  const days = parseLocalDays(low);
  if (days.length > 0) {
    const want = WEEKDAY_TOKENS.find((w) => w.dow === days[0])!;
    const monISO = getMondayISOForDate(todayISO);
    const isNext = /\bnext\s+(?:mon|tue|wed|thu|fri|sat|sun)/i.test(low);
    let candidate = addDaysISO(monISO, want.offsetFromMon + (isNext ? 7 : 0));
    if (!isNext && candidate < todayISO) candidate = addDaysISO(candidate, 7);
    return candidate;
  }
  return null;
}

function parseLocalMoneyUsd(low: string, snap: AriaAppSnapshot): number | null {
  const m = low.match(
    /(?:\$|rs\.?|lkr|usd)?\s*([\d,]+(?:\.\d+)?)\s*(k|m|million|billion|b)?\s*(lkr|rs\.?|rupees?|usd|dollars?)?/i,
  );
  if (!m) return null;
  let val = parseFloat(m[1].replace(/,/g, ''));
  if (!Number.isFinite(val) || val <= 0) return null;
  const suffix = m[2]?.toLowerCase();
  if (suffix === 'k') val *= 1000;
  if (suffix === 'm' || suffix === 'million') val *= 1_000_000;
  if (suffix === 'b' || suffix === 'billion') val *= 1_000_000_000;
  const isLkr =
    Boolean(m[3] && /lkr|rs|rupee/i.test(m[3])) ||
    (/\b(?:lkr|rs\.?|rupees?)\b/i.test(low) && !/\busd|dollars?|\$/i.test(low));
  if (isLkr) {
    const rate = snap.fxRate?.usdToLkr ?? 300;
    val = val / rate;
  }
  return Math.max(1, Math.round(val));
}

function fmtMoney(amountUsd: number, snap: AriaAppSnapshot): string {
  return formatCurrency(amountUsd, {
    mode: snap.wealth?.currencyMode ?? 'usd',
    rate: snap.fxRate?.usdToLkr ?? null,
  });
}

function parseCadence(low: string): WeekPattern | 'one-off' | null {
  if (/\bbiweekly\b/i.test(low)) return 'biweekly';
  if (/\bweek\s*a\b|\bbio\s*week\b/i.test(low)) return 'week-a';
  if (/\bweek\s*b\b|\bchem\s*(?:only\s*)?week\b/i.test(low)) return 'week-b';
  if (/\bone[\s-]?off\b|\bonce\b|\bsingle\s+date\b/i.test(low)) return 'one-off';
  if (/\bweekly\b|\bevery\s+week\b/i.test(low)) return 'every';
  return null;
}

function makeMsg(
  partial: Omit<AriaMessage, 'id' | 'role' | 'timestampMs'>,
): AriaMessage {
  return {
    id: `aria-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    role: 'aria',
    timestampMs: Date.now(),
    ...partial,
  };
}

/* =====================================================================
 * 6. SMART CONTEXT EXTRACTION FROM ANY ARIA MESSAGE
 * ===================================================================== */

export function deriveContextFromMessage(
  msg: AriaMessage,
  prev: AriaConversationContext | undefined,
  snap: AriaAppSnapshot,
): AriaConversationContext {
  const next: AriaConversationContext = { ...(prev ?? {}) };
  const actions: AriaAction[] = (msg.buttons ?? []).map((b) => b.action);

  for (const a of actions) {
    if (a.type === 'add-slot') {
      next.lastSlotId = a.slot.id;
      next.lastSlotTitle = a.slot.title;
      next.lastSubject = a.slot.subject;
      next.lastDateISO = a.slot.specificDateISO ?? next.lastDateISO;
      next.lastTimeRange = { startTime: a.slot.startTime, endTime: a.slot.endTime };
      next.lastActionLabel = a.slot.title;
      break;
    }
    if (a.type === 'move-slot' || a.type === 'move-slot-one-week') {
      next.lastSlotId = a.slotId;
      next.lastSlotTitle = 'title' in a ? a.title : a.label;
      next.lastDateISO = a.targetDateISO;
      next.lastTimeRange = { startTime: a.startTime, endTime: a.endTime };
      next.lastActionLabel = next.lastSlotTitle;
      break;
    }
    if (a.type === 'delete-managed-class') {
      next.lastClassId = a.entryId;
      next.lastClassTitle = a.title;
      const mc = snap.managedClasses.find((c) => c.id === a.entryId);
      if (mc) next.lastSubject = mc.subject;
      next.lastActionLabel = a.title;
      break;
    }
    if (a.type === 'create-managed-class' || a.type === 'update-managed-class') {
      next.lastClassId = a.entry.id;
      next.lastClassTitle = a.entry.title;
      next.lastSubject = a.entry.subject;
      next.lastActionLabel = a.entry.title;
      break;
    }
    if (a.type === 'update-class-fixture-cadence' || a.type === 'delete-class-fixture') {
      next.lastClassId = a.entryId;
      next.lastFixtureId = a.fixtureId;
      const mc = snap.managedClasses.find((c) => c.id === a.entryId);
      if (mc) {
        next.lastClassTitle = mc.title;
        next.lastSubject = mc.subject;
      }
      next.lastActionLabel = a.label;
      break;
    }
    if (a.type === 'delete-task' || a.type === 'complete-task') {
      next.lastTaskId = a.taskId;
      next.lastTaskTitle = a.title;
      next.lastActionLabel = a.title;
      break;
    }
    if (a.type === 'delete-missed' || a.type === 'toggle-missed-covered') {
      next.lastMissedId = a.itemId;
      next.lastActionLabel = a.title;
      break;
    }
    if (a.type === 'delete-paper' || a.type === 'edit-paper') {
      next.lastPaperId = a.paperId;
      next.lastActionLabel = 'title' in a ? a.title : a.label;
      break;
    }
    if (a.type === 'delete-goal' || a.type === 'adjust-goal-manual') {
      next.lastGoalId = a.goalId;
      next.lastActionLabel = a.title;
      break;
    }
    if (a.type === 'delete-single-slot' && a.slotIds[0]) {
      next.lastSlotId = a.slotIds[0];
      next.lastSlotTitle = a.label;
      next.lastActionLabel = a.label;
      break;
    }
  }
  return next;
}

/* =====================================================================
 * 7. ENRICH EXISTING REPLIES WITH CONFLICTS & DELETION IMPACT
 * ===================================================================== */

export function enrichMessageWithIntelligence(
  msg: AriaMessage,
  snap: AriaAppSnapshot,
  todayISO: string,
): AriaMessage {
  const buttons = [...(msg.buttons ?? [])];
  const bullets = [...(msg.bullets ?? [])];
  let changed = false;

  // Conflict check for add-slot / move-slot
  for (const btn of buttons) {
    if (btn.action.type === 'add-slot' || btn.action.type === 'move-slot') {
      const dateISO =
        btn.action.type === 'add-slot'
          ? btn.action.slot.specificDateISO ?? todayISO
          : btn.action.targetDateISO;
      const startTime =
        btn.action.type === 'add-slot' ? btn.action.slot.startTime : btn.action.startTime;
      const endTime =
        btn.action.type === 'add-slot' ? btn.action.slot.endTime : btn.action.endTime;
      const exclude = btn.action.type === 'move-slot' ? [btn.action.slotId] : [];
      const conflicts = detectSlotConflicts(dateISO, startTime, endTime, snap, exclude);
      if (conflicts.length > 0 && !bullets.some((b) => b.includes('Conflict'))) {
        const c = conflicts[0];
        bullets.push(
          `Conflict warning: overlaps ${c.includesTravel ? 'travel buffer for ' : ''}"${c.title}" (${formatTime12h(c.startTime)}–${formatTime12h(c.endTime)}).`,
        );
        const dur = Math.max(15, getDurationMinutes(startTime, endTime));
        const gap = findNearestOpenGap(dateISO, startTime, dur, snap, exclude);
        if (gap && (gap.startTime !== startTime || gap.endTime !== endTime)) {
          const altAction: AriaAction =
            btn.action.type === 'add-slot'
              ? {
                  type: 'add-slot',
                  slot: { ...btn.action.slot, startTime: gap.startTime, endTime: gap.endTime },
                }
              : {
                  ...btn.action,
                  startTime: gap.startTime,
                  endTime: gap.endTime,
                };
          buttons.push({
            id: `smart-gap-${Date.now()}`,
            label: `Use Open Gap (${formatTime12h(gap.startTime)}–${formatTime12h(gap.endTime)})`,
            tone: 'neutral',
            action: altAction,
          });
        }
        changed = true;
      }
      break;
    }
  }

  // Impact preview for delete-managed-class / delete-all-classes
  for (const btn of buttons) {
    const act = btn.action;
    if (act.type === 'delete-managed-class' && act.removeLinkedSlots) {
      const entry = snap.managedClasses.find((c) => c.id === act.entryId);
      const impact = computeClassDeletionImpact(entry?.linkedSlotIds ?? [], snap);
      if (!bullets.some((b) => b.includes('Impact:')) && (impact.slotCount > 0 || impact.reviseLoopCount > 0)) {
        bullets.push(
          `Impact: removes ${impact.slotCount} timetable slot${impact.slotCount === 1 ? '' : 's'}${impact.reviseLoopCount > 0 ? ` and ${impact.reviseLoopCount} weekly 4-day revise loop${impact.reviseLoopCount === 1 ? '' : 's'}` : ''} (${formatDuration(impact.weeklyMinutes)}/wk).`,
        );
        changed = true;
      }
      break;
    }
    if (btn.action.type === 'delete-all-classes' && btn.action.includeStandaloneClassSlots) {
      const allClassSlotIds = snap.slots.filter((s) => s.category === 'class').map((s) => s.id);
      const impact = computeClassDeletionImpact(allClassSlotIds, snap);
      if (!bullets.some((b) => b.includes('Impact:'))) {
        bullets.push(
          `Impact: removes ${snap.managedClasses.length} saved classes, ${impact.slotCount} class slots (${formatDuration(impact.weeklyMinutes)}/wk), and ${impact.reviseLoopCount} linked 4-day revise loops.`,
        );
        changed = true;
      }
      break;
    }
  }

  if (!changed) return msg;
  return { ...msg, bullets, buttons };
}

/* =====================================================================
 * 8. SMART & OMNIPOTENT COMMAND ROUTER
 * ===================================================================== */

export function tryHandleSmartCommand(
  rawText: string,
  normalized: string,
  snap: AriaAppSnapshot,
  now: Date,
  context?: AriaConversationContext,
): AriaMessage | null {
  const low = normalized.toLowerCase();
  const todayISO = getTodayISO(now);

  // ---- A. FACTORY RESET (full app wipe including Wealth, Papers, Goals, Logs) ----
  if (
    /\b(factory\s+reset|hard\s+reset|full\s+(?:app\s+)?reset|reset\s+(?:the\s+)?(?:entire|whole)\s+app|wipe\s+(?:literally\s+)?(?:the\s+)?(?:entire|whole)\s+app|nuke\s+(?:everything|the\s+app))\b/i.test(
      low,
    )
  ) {
    return makeMsg({
      title: 'Full Factory Reset',
      text: 'This wipes EVERYTHING: saved classes, timetable slots, study series, missed lessons, past papers, goals, daily logs, tutors, Wealth Hub balance/assets, and Kavindi payroll. You can still Undo right after.',
      bullets: [
        `Classes: ${snap.managedClasses.length} · Slots: ${snap.slots.length} · Series: ${snap.tasks.length}`,
        `Papers: ${snap.papers.length} · Goals: ${snap.goals.length} · Tutors: ${snap.savedTutors.length}`,
      ],
      buttons: [
        {
          id: 'fr-confirm',
          label: 'Factory Reset Everything',
          tone: 'danger',
          action: { type: 'factory-reset-all' },
        },
        {
          id: 'fr-study-only',
          label: 'Study Data Only',
          tone: 'neutral',
          action: { type: 'clear-all-study-data' },
        },
      ],
    });
  }

  // ---- B. MULTI-TURN FOLLOW-UP / PRONOUN COMMANDS ----
  if (context && /\b(it|that|this\s+one|same\s+one|the\s+rest)\b/i.test(low)) {
    const shiftMatch = low.match(
      /\b(?:push|move|shift|delay|bump|make)\s+(?:it|that)\s+(?:by\s+)?(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)?\s*(later|earlier|forward|back|before|after)\b/i,
    );
    if (shiftMatch && context.lastSlotId) {
      const slot = snap.slots.find((s) => s.id === context.lastSlotId);
      if (slot) {
        const val = parseFloat(shiftMatch[1]);
        const isHour = shiftMatch[2] ? /^h/i.test(shiftMatch[2]) : val <= 8;
        const deltaMins = Math.round(val * (isHour ? 60 : 1)) * (/earlier|back|before/i.test(shiftMatch[3]) ? -1 : 1);
        const newStart = Math.max(0, Math.min(23 * 60 + 30, toMinutes(slot.startTime) + deltaMins));
        const dur = Math.max(15, getDurationMinutes(slot.startTime, slot.endTime));
        const newEnd = (newStart + dur) % 1440;
        const targetDate = context.lastDateISO ?? slot.specificDateISO ?? todayISO;
        return makeMsg({
          title: `Shift "${slot.title}"`,
          text: `Shift "${slot.title}" ${deltaMins >= 0 ? 'later' : 'earlier'} by ${formatDuration(Math.abs(deltaMins))} to ${formatTime12h(minutesToHHMM(newStart))}–${formatTime12h(minutesToHHMM(newEnd))}?`,
          buttons: [
            {
              id: 'ctx-shift',
              label: `Confirm ${formatTime12h(minutesToHHMM(newStart))}`,
              tone: 'primary',
              action: {
                type: 'move-slot',
                slotId: slot.id,
                targetDateISO: targetDate,
                targetDay: getDayOfWeek(parseISODateLocal(targetDate)),
                startTime: minutesToHHMM(newStart),
                endTime: minutesToHHMM(newEnd),
                title: slot.title,
              },
            },
          ],
          nextContext: {
            ...context,
            lastTimeRange: { startTime: minutesToHHMM(newStart), endTime: minutesToHHMM(newEnd) },
          },
        });
      }
    }

    // Make it X mins / hours long
    if (/\b(?:make|set|change)\s+(?:it|that)\s+(?:to\s+)?(?:\d+(?:\.\d+)?\s*(?:h|hr|hrs|hour|hours|m|min|mins))\b/i.test(low) && !/later|earlier/i.test(low) && context.lastSlotId) {
      const dur = parseLocalDurationMins(low);
      const slot = snap.slots.find((s) => s.id === context.lastSlotId);
      if (dur && slot) {
        const endTime = minutesToHHMM(toMinutes(slot.startTime) + dur);
        return makeMsg({
          title: `Resize "${slot.title}"`,
          text: `Change "${slot.title}" duration to ${formatDuration(dur)} (${formatTime12h(slot.startTime)}–${formatTime12h(endTime)})?`,
          buttons: [
            {
              id: 'ctx-dur',
              label: `Set ${formatDuration(dur)}`,
              tone: 'primary',
              action: {
                type: 'edit-slot',
                slotId: slot.id,
                patch: { endTime, plannedDurationMins: dur },
                label: slot.title,
              },
            },
          ],
        });
      }
    }

    // Change it to online / physical
    if (/\b(?:make|set|change)\s+(?:it|that)\s+(?:to\s+)?(online|physical|in[\s-]?person)\b/i.test(low)) {
      const mode: ClassMode = /online/i.test(low) ? 'online' : 'physical';
      if (context.lastSlotId) {
        const slot = snap.slots.find((s) => s.id === context.lastSlotId);
        if (slot) {
          return makeMsg({
            title: `Update Mode`,
            text: `Switch "${slot.title}" to ${mode === 'physical' ? 'Physical (with 60m travel buffers)' : 'Online'}?`,
            buttons: [
              {
                id: 'ctx-mode',
                label: `Make ${mode === 'physical' ? 'Physical' : 'Online'}`,
                tone: 'primary',
                action: {
                  type: 'edit-slot',
                  slotId: slot.id,
                  patch: {
                    mode,
                    travelBeforeMins: mode === 'physical' ? 60 : 0,
                    travelAfterMins: mode === 'physical' ? 60 : 0,
                  },
                  label: slot.title,
                },
              },
            ],
          });
        }
      }
    }

    // Make it / the rest weekly / biweekly / week-a / week-b
    const ctxCadence = parseCadence(low);
    if (ctxCadence && context.lastClassId) {
      const mc = snap.managedClasses.find((c) => c.id === context.lastClassId);
      if (mc && mc.fixtures.length > 0) {
        const targetFixtures =
          /\brest\b|\ball\b/i.test(low)
            ? mc.fixtures
            : context.lastFixtureId
              ? mc.fixtures.filter((f) => f.id === context.lastFixtureId)
              : mc.fixtures;
        const buttons: AriaActionButton[] = [
          {
            id: 'ctx-cad',
            label: `Set ${ctxCadence === 'every' ? 'Weekly' : ctxCadence}`,
            tone: 'primary',
            action: {
              type: 'update-managed-class',
              syncToTimetable: true,
              entry: {
                ...mc,
                fixtures: mc.fixtures.map((f) =>
                  targetFixtures.some((tf) => tf.id === f.id)
                    ? {
                        ...f,
                        repeatPattern: ctxCadence,
                        biweeklyAnchorISO:
                          ctxCadence === 'biweekly' ? getMondayISOForDate(todayISO) : undefined,
                        specificDateISO: ctxCadence === 'one-off' ? todayISO : undefined,
                      }
                    : f,
                ),
              },
            },
          },
        ];
        return makeMsg({
          title: `Update ${mc.title} Cadence`,
          text: `Set ${targetFixtures.length} day fixture${targetFixtures.length === 1 ? '' : 's'} of "${mc.title}" to ${ctxCadence === 'every' ? 'Weekly' : ctxCadence}?`,
          buttons,
          nextContext: context,
        });
      }
    }

    // Delete / skip / complete / focus it
    if (/^(?:delete|remove)\s+(?:it|that)\b/i.test(low)) {
      if (context.lastClassId) {
        const mc = snap.managedClasses.find((c) => c.id === context.lastClassId);
        if (mc) {
          return makeMsg({
            title: `Delete ${mc.title}?`,
            text: `Remove "${mc.title}" and its synced timetable slots?`,
            buttons: [
              {
                id: 'ctx-del-cls',
                label: 'Delete Class',
                tone: 'danger',
                action: { type: 'delete-managed-class', entryId: mc.id, title: mc.title, removeLinkedSlots: true },
              },
            ],
          });
        }
      }
      if (context.lastSlotId) {
        const slot = snap.slots.find((s) => s.id === context.lastSlotId);
        if (slot) {
          return makeMsg({
            title: `Delete ${slot.title}?`,
            text: `Remove "${slot.title}" from your timetable?`,
            buttons: [
              {
                id: 'ctx-del-slot',
                label: 'Delete Slot',
                tone: 'danger',
                action: { type: 'delete-single-slot', slotIds: [slot.id], label: slot.title },
              },
            ],
          });
        }
      }
    }

    if (/^(?:complete|finish|mark)\s+(?:it|that)(?:\s+done)?\b/i.test(low) && context.lastSlotId) {
      const slot = snap.slots.find((s) => s.id === context.lastSlotId);
      if (slot) {
        const dateISO = context.lastDateISO ?? slot.specificDateISO ?? todayISO;
        return makeMsg({
          title: `Complete ${slot.title}`,
          text: `Mark "${slot.title}" on ${formatShortDateISO(dateISO)} as done?`,
          buttons: [
            {
              id: 'ctx-done',
              label: 'Mark Done',
              tone: 'primary',
              action: { type: 'toggle-slot-complete', slotId: slot.id, dateISO, title: slot.title },
            },
          ],
        });
      }
    }

    if (/\bskip\s+(?:it|that)(?:\s+today)?\b/i.test(low) && context.lastSlotId) {
      const slot = snap.slots.find((s) => s.id === context.lastSlotId);
      if (slot) {
        const dateISO = parseLocalDateISO(low, todayISO) ?? context.lastDateISO ?? todayISO;
        return makeMsg({
          title: `Skip ${slot.title}`,
          text: `Skip "${slot.title}" on ${formatShortDateISO(dateISO)} only?`,
          buttons: [
            {
              id: 'ctx-skip',
              label: `Skip ${formatShortDateISO(dateISO)}`,
              tone: 'danger',
              action: { type: 'skip-slot-date', slotId: slot.id, dateISO, label: slot.title },
            },
          ],
        });
      }
    }

    if (/\bfocus\s+(?:on\s+)?(?:it|that)\b/i.test(low) && context.lastSlotId) {
      const slot = snap.slots.find((s) => s.id === context.lastSlotId);
      if (slot) {
        return makeMsg({
          title: `Start Focus Session`,
          text: `Launch Live Focus timer on "${slot.title}"?`,
          buttons: [
            {
              id: 'ctx-foc',
              label: 'Start Live Focus',
              tone: 'primary',
              action: { type: 'start-focus-session', slotId: slot.id, label: slot.title },
            },
          ],
        });
      }
    }
  }

  // Follow-up day removal when context has a class ("remove friday")
  if (
    context?.lastClassId &&
    /^(?:delete|remove)\s+(?:the\s+)?(mon|monday|tue|tues|tuesday|wed|wednesday|thu|thurs|thursday|fri|friday|sat|saturday|sun|sunday)(?:\s+(?:one|day|fixture))?$/i.test(
      low,
    )
  ) {
    const mc = snap.managedClasses.find((c) => c.id === context.lastClassId);
    const days = parseLocalDays(low);
    const fix = mc?.fixtures.find((f) => f.day === days[0]);
    if (mc && fix) {
      return makeMsg({
        title: `Remove ${fix.day} from ${mc.title}`,
        text: `Remove the ${fix.day} (${formatTime12h(fix.startTime)}–${formatTime12h(fix.endTime)}) fixture from "${mc.title}"?`,
        buttons: [
          {
            id: 'ctx-rm-fix',
            label: `Remove ${fix.day}`,
            tone: 'danger',
            action: {
              type: 'delete-class-fixture',
              entryId: mc.id,
              fixtureId: fix.id,
              label: `${mc.title} (${fix.day})`,
            },
          },
        ],
        nextContext: context,
      });
    }
  }

  // ---- C. CREATE NEW SAVED CLASS (with fixtures, tutor, mode, cadence & optional 4-day revise loop) ----
  if (/\b(?:create|add|new|register)\s+(?:a\s+)?(?:saved\s+)?class\b/i.test(low)) {
    const subject: SubjectId = parseLocalSubject(low) ?? 'biology';
    const days = parseLocalDays(low);
    const timeRange = parseLocalTimeRange(low) ?? { startTime: '16:00', endTime: '18:00' };
    const mode: ClassMode = /\bphysical|in[\s-]?person|hall\b/i.test(low) ? 'physical' : 'online';
    const cadence = parseCadence(low) ?? 'every';
    const tutorMatch = rawText.match(/\b(?:with|by|tutor|teacher)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})/);
    const tutorName = tutorMatch?.[1]?.trim() || snap.savedTutors[0] || 'Self Tutor';
    const titleKind = /\bdiscussion|disc\b/i.test(low)
      ? 'Paper Discussion'
      : /\bpaper\b/i.test(low)
        ? 'Paper Class'
        : /\brevision\b/i.test(low)
          ? 'Revision'
          : 'Theory';
    const quotedTitle = rawText.match(/["']([^"']{2,40})["']/)?.[1]?.trim();
    const title = quotedTitle || `${SUBJECT_META[subject].name} ${titleKind}`;
    const chosenDays: DayOfWeek[] = days.length > 0 ? days : ['Mon'];
    const baseId = `mc-aria-${Date.now()}`;
    const fixtures: ClassFixture[] = chosenDays.map((day, idx) => ({
      id: `fix-aria-${Date.now()}-${idx}`,
      day,
      startTime: timeRange.startTime,
      endTime: timeRange.endTime,
      mode,
      travelBeforeMins: mode === 'physical' ? 60 : 0,
      travelAfterMins: mode === 'physical' ? 60 : 0,
      repeatPattern: cadence,
      biweeklyAnchorISO: cadence === 'biweekly' ? getMondayISOForDate(todayISO) : undefined,
      specificDateISO: cadence === 'one-off' ? (parseLocalDateISO(low, todayISO) ?? todayISO) : undefined,
    }));
    const entry: ManagedClassEntry = {
      id: baseId,
      classPresetId: `${subject}-custom`,
      title,
      subject,
      tutorName,
      fixtures,
      autoBlock: true,
      linkedSlotIds: [],
      createdAtISO: todayISO,
    };
    const autoRevise = /\brevise|4[\s-]?day|recall\b/i.test(low);
    return makeMsg({
      title: `Create Class: ${title}`,
      text: `Save "${title}" in your Classes tab and sync ${chosenDays.join(', ')} (${formatTime12h(timeRange.startTime)}–${formatTime12h(timeRange.endTime)}) to your timetable?`,
      stats: [
        { label: 'Tutor', value: tutorName, accent: 'cyan' },
        { label: 'Mode', value: mode === 'physical' ? 'Physical (+60m travel)' : 'Online', accent: 'blue' },
        { label: 'Cadence', value: cadence === 'every' ? 'Weekly' : cadence, accent: 'emerald' },
      ],
      buttons: [
        {
          id: 'cls-create-sync',
          label: autoRevise ? 'Create + 4-Day Revise' : 'Create & Sync Class',
          tone: 'primary',
          action: {
            type: 'create-managed-class',
            entry,
            syncToTimetable: true,
            autoReviseLoop: autoRevise,
          },
        },
        {
          id: 'cls-create-rev',
          label: 'Create + 4-Day Revise',
          tone: 'neutral',
          action: {
            type: 'create-managed-class',
            entry,
            syncToTimetable: true,
            autoReviseLoop: true,
          },
        },
      ],
      nextContext: {
        lastClassId: entry.id,
        lastClassTitle: entry.title,
        lastSubject: entry.subject,
        lastTimeRange: timeRange,
        lastActionLabel: entry.title,
      },
    });
  }

  // ---- D. EDIT SAVED CLASS (rename / tutor / mode) ----
  if (
    /\b(?:rename|change\s+tutor|set\s+tutor|update\s+tutor|change\s+mode|make\s+.+\s+(?:physical|online))\b/i.test(
      low,
    ) &&
    snap.managedClasses.length > 0
  ) {
    const target =
      findBestFuzzyMatch(low, snap.managedClasses, (c) => `${c.title} ${SUBJECT_META[c.subject].name} ${c.tutorName}`, 0.45) ??
      (context?.lastClassId ? snap.managedClasses.find((c) => c.id === context.lastClassId) ?? null : null);
    if (target) {
      if (/\brename\b/i.test(low)) {
        const toMatch = rawText.match(/\bto\s+["']?([^"']{2,45})["']?$/i);
        const newTitle = toMatch?.[1]?.trim();
        if (newTitle) {
          return makeMsg({
            title: `Rename Class`,
            text: `Rename "${target.title}" to "${newTitle}" and sync the timetable?`,
            buttons: [
              {
                id: 'cls-ren',
                label: `Rename to ${newTitle}`,
                tone: 'primary',
                action: {
                  type: 'update-managed-class',
                  entry: { ...target, title: newTitle },
                  syncToTimetable: true,
                },
              },
            ],
            nextContext: { lastClassId: target.id, lastClassTitle: newTitle, lastSubject: target.subject },
          });
        }
      }
      if (/\btutor\b/i.test(low)) {
        const toMatch = rawText.match(/\bto\s+["']?([^"']{2,45})["']?$/i);
        const newTutor = toMatch?.[1]?.trim();
        if (newTutor) {
          return makeMsg({
            title: `Change Tutor`,
            text: `Set tutor for "${target.title}" to ${newTutor}?`,
            buttons: [
              {
                id: 'cls-tut',
                label: `Set Tutor: ${newTutor}`,
                tone: 'primary',
                action: {
                  type: 'update-managed-class',
                  entry: { ...target, tutorName: newTutor },
                  syncToTimetable: true,
                },
              },
            ],
            nextContext: { lastClassId: target.id, lastClassTitle: target.title, lastSubject: target.subject },
          });
        }
      }
      if (/\b(?:physical|online)\b/i.test(low)) {
        const mode: ClassMode = /\bonline\b/i.test(low) ? 'online' : 'physical';
        return makeMsg({
          title: `Update Class Mode`,
          text: `Set all fixtures of "${target.title}" to ${mode === 'physical' ? 'Physical (+60m travel buffers)' : 'Online'}?`,
          buttons: [
            {
              id: 'cls-mode',
              label: `Make ${mode === 'physical' ? 'Physical' : 'Online'}`,
              tone: 'primary',
              action: {
                type: 'update-managed-class',
                entry: {
                  ...target,
                  fixtures: target.fixtures.map((f) => ({
                    ...f,
                    mode,
                    travelBeforeMins: mode === 'physical' ? (f.travelBeforeMins ?? 60) : 0,
                    travelAfterMins: mode === 'physical' ? (f.travelAfterMins ?? 60) : 0,
                  })),
                },
                syncToTimetable: true,
              },
            },
          ],
          nextContext: { lastClassId: target.id, lastClassTitle: target.title, lastSubject: target.subject },
        });
      }
    }
  }

  // ---- E. GENERATE 4-DAY WEEKLY REVISE LOOP FOR ANY CLASS ----
  if (/\b(?:generate|auto[\s-]?schedule|plan|create|add|setup)\b.*\b(?:4[\s-]?day|revise|recall)\b/i.test(low)) {
    const classSlots = snap.slots.filter((s) => s.category === 'class');
    const subj = parseLocalSubject(low);
    const matched =
      findBestFuzzyMatch(low, classSlots, (s) => `${s.title} ${SUBJECT_META[s.subject].name} ${s.day}`, 0.48) ??
      (subj ? classSlots.find((s) => s.subject === subj) : null) ??
      (context?.lastSlotId ? classSlots.find((s) => s.id === context.lastSlotId) : null) ??
      classSlots[0];
    if (matched) {
      const daysMatch = low.match(/\b([1-4])\s*[\s-]?days?\b/i);
      const count = daysMatch ? parseInt(daysMatch[1], 10) : 4;
      return makeMsg({
        title: `Plan ${count}-Day Revise Loop`,
        text: `Auto-schedule ${count} weekly recall sessions linked to "${matched.title}" (${matched.day}) inside your best open gaps?`,
        buttons: [
          {
            id: 'rev-gen',
            label: `Generate ${count}-Day Loop`,
            tone: 'primary',
            action: {
              type: 'generate-revise-loop',
              classSlotId: matched.id,
              title: matched.title,
              subject: matched.subject,
              days: count,
            },
          },
        ],
        nextContext: { lastSlotId: matched.id, lastSlotTitle: matched.title, lastSubject: matched.subject },
      });
    }
  }

  // ---- F. MOVE RECURRING CLASS ONE WEEK ONLY ----
  if (/\b(?:move|shift|reschedule)\b/i.test(low) && /\b(?:this\s+week\s+only|one\s+week\s+only|just\s+this\s+week|only\s+this\s+week)\b/i.test(low)) {
    const classSlots = snap.slots.filter((s) => s.category === 'class' && !s.specificDateISO);
    const target = findBestFuzzyMatch(low, classSlots, (s) => `${s.title} ${s.day}`, 0.45);
    const targetDate = parseLocalDateISO(low, todayISO);
    const timeRange = parseLocalTimeRange(low);
    if (target && targetDate) {
      const startTime = timeRange?.startTime ?? target.startTime;
      const dur = Math.max(15, getDurationMinutes(target.startTime, target.endTime));
      const endTime = timeRange?.endTime ?? minutesToHHMM(toMinutes(startTime) + dur);
      const sourceMon = getMondayISOForDate(todayISO);
      const srcTok = WEEKDAY_TOKENS.find((w) => w.dow === target.day)!;
      const sourceDateISO = addDaysISO(sourceMon, srcTok.offsetFromMon);
      return makeMsg({
        title: `One-Week Move`,
        text: `Move "${target.title}" for ${formatShortDateISO(sourceDateISO)} only to ${formatShortDateISO(targetDate)} (${formatTime12h(startTime)}–${formatTime12h(endTime)})? All future weeks remain unchanged.`,
        buttons: [
          {
            id: 'mv-one-wk',
            label: `Move This Week Only`,
            tone: 'primary',
            action: {
              type: 'move-slot-one-week',
              slotId: target.id,
              sourceDateISO,
              targetDateISO: targetDate,
              startTime,
              endTime,
              label: target.title,
            },
          },
        ],
        nextContext: { lastSlotId: target.id, lastSlotTitle: target.title, lastDateISO: targetDate },
      });
    }
  }

  // ---- G. RESTORE SKIPPED DATE ----
  if (/\b(?:restore|unskip|undo\s+skip|bring\s+back)\b/i.test(low) && !/default\s+class/i.test(low)) {
    const skippedSlots = snap.slots.filter((s) => (s.skippedDates?.length ?? 0) > 0);
    if (skippedSlots.length > 0) {
      const matched = findBestFuzzyMatch(low, skippedSlots, (s) => `${s.title} ${s.day}`, 0.38) ?? skippedSlots[0];
      const dateISO = matched.skippedDates![matched.skippedDates!.length - 1];
      return makeMsg({
        title: 'Restore Skipped Class',
        text: `Restore "${matched.title}" on ${formatShortDateISO(dateISO)}?`,
        buttons: [
          {
            id: 'unskip-btn',
            label: `Restore ${formatShortDateISO(dateISO)}`,
            tone: 'primary',
            action: { type: 'restore-skipped-date', slotId: matched.id, dateISO, label: matched.title },
          },
        ],
      });
    }
  }

  // ---- H. RESTORE DEFAULT BAKED-IN CLASSES ----
  if (/\b(?:restore|reset|bring\s+back|reload)\s+(?:the\s+)?(?:default|original|baked[\s-]?in)\s+(?:classes|schedule|timetable)\b/i.test(low)) {
    return makeMsg({
      title: 'Restore Default Classes',
      text: 'Replace your current timetable slots with the original clean default class schedule? (You can Undo anytime.)',
      buttons: [
        {
          id: 'rst-def-cls',
          label: 'Restore Default Classes',
          tone: 'danger',
          action: { type: 'restore-default-classes' },
        },
      ],
    });
  }

  // ---- I. START LIVE FOCUS SESSION ----
  if (/\b(?:start\s+focus|live\s+focus|focus\s+on|begin\s+focus|start\s+timer\s+for)\b/i.test(low)) {
    const activeToday = getActiveSlotsForExactDate(snap.slots, todayISO, {
      anchor: snap.fridayAnchor,
      overrides: snap.fridayOverrides,
    });
    const pool = activeToday.length > 0 ? activeToday : snap.slots.filter((s) => !s.isUnscheduled);
    const target = findBestFuzzyMatch(low, pool, (s) => `${s.title} ${SUBJECT_META[s.subject].name}`, 0.42) ?? pool[0];
    if (target) {
      return makeMsg({
        title: `Live Focus: ${target.title}`,
        text: `Start a live focus session on "${target.title}" (${formatTime12h(target.startTime)}–${formatTime12h(target.endTime)})?`,
        buttons: [
          {
            id: 'foc-start',
            label: 'Start Live Focus',
            tone: 'primary',
            action: { type: 'start-focus-session', slotId: target.id, label: target.title },
          },
        ],
        nextContext: { lastSlotId: target.id, lastSlotTitle: target.title, lastSubject: target.subject },
      });
    }
  }

  // ---- J. AUTO-PLAN DAY & BOUNCE BACK ----
  if (/\b(?:auto\s+plan|plan\s+my\s+day|optimize\s+(?:today|tomorrow|my\s+day))\b/i.test(low)) {
    const dateISO = parseLocalDateISO(low, todayISO) ?? todayISO;
    return makeMsg({
      title: 'Auto-Plan Day',
      text: `Open Auto-Plan Day to automatically fill your open study gaps for ${formatShortDateISO(dateISO)}?`,
      buttons: [
        {
          id: 'ap-day',
          label: 'Open Auto-Plan Day',
          tone: 'primary',
          action: { type: 'run-auto-plan-day', dateISO },
        },
      ],
    });
  }

  if (/\b(?:bounce\s+back|recover\s+missed|catch\s+up\s+plan)\b/i.test(low)) {
    return makeMsg({
      title: 'Bounce Back Recovery',
      text: 'Open Bounce Back to redistribute missed sessions across your cleanest open gaps?',
      buttons: [
        {
          id: 'bb-open',
          label: 'Open Bounce Back',
          tone: 'primary',
          action: { type: 'navigate', overlay: 'bounce-back' },
        },
        {
          id: 'sgf-run',
          label: 'Run Smart Gap Filler',
          tone: 'neutral',
          action: { type: 'smart-gap-filler' },
        },
      ],
    });
  }

  // ---- K. WHAT-IF / OVERLOAD INTELLIGENCE ----
  if (/\b(?:what\s+if|if\s+i\s+skip|impact\s+of\s+skipping|how\s+does\s+my\s+grade)\b/i.test(low)) {
    const targetDate = parseLocalDateISO(low, todayISO) ?? todayISO;
    const resolver = { anchor: snap.fridayAnchor, overrides: snap.fridayOverrides };
    const daySlots = getActiveSlotsForExactDate(snap.slots, targetDate, resolver).filter((s) => !s.isUnscheduled);
    const subj = parseLocalSubject(low);
    const matched =
      findBestFuzzyMatch(low, daySlots, (s) => `${s.title} ${SUBJECT_META[s.subject].name}`, 0.45) ??
      (subj ? daySlots.find((s) => s.subject === subj) : daySlots[0]);
    const monISO = getMondayISOForDate(todayISO);
    const sumPlannedSelfMins = (pool: TimetableSlot[], dateISO: string): number =>
      getActiveSlotsForExactDate(pool, dateISO, resolver)
        .filter((s) => !s.isUnscheduled && s.category !== 'class')
        .reduce((sum, s) => sum + Math.max(0, getEffectiveDurationMinutes(s)), 0);
    let currentWeekPureMins = 0;
    for (let i = 0; i < 7; i++) {
      currentWeekPureMins += sumPlannedSelfMins(snap.slots, addDaysISO(monISO, i));
    }
    const lostMins = matched ? getEffectiveDurationMinutes(matched) : 120;
    const simSlots = matched
      ? snap.slots.map((s) =>
          s.id === matched.id
            ? { ...s, skippedDates: [...(s.skippedDates ?? []), targetDate] }
            : s,
        )
      : snap.slots;
    let simWeekPureMins = 0;
    for (let i = 0; i < 7; i++) {
      simWeekPureMins += sumPlannedSelfMins(simSlots, addDaysISO(monISO, i));
    }
    const curGrade = evaluateWeeklyStudyGrade(currentWeekPureMins);
    const simGrade = evaluateWeeklyStudyGrade(simWeekPureMins);
    return makeMsg({
      title: 'What-If Simulation',
      text: matched
        ? `Skipping "${matched.title}" on ${formatShortDateISO(targetDate)} removes ${formatDuration(lostMins)} from this week's plan.`
        : `Skipping ${formatDuration(lostMins)} on ${formatShortDateISO(targetDate)} reduces your weekly study load.`,
      stats: [
        { label: 'Current Plan', value: `${formatDuration(currentWeekPureMins)} (${curGrade.letter})`, accent: 'blue' },
        { label: 'After Skip', value: `${formatDuration(simWeekPureMins)} (${simGrade.letter})`, accent: simWeekPureMins < currentWeekPureMins ? 'amber' : 'emerald' },
        { label: 'Lost Time', value: formatDuration(lostMins), accent: 'rose' },
      ],
      buttons: matched
        ? [
            {
              id: 'wi-skip',
              label: `Skip ${formatShortDateISO(targetDate)}`,
              tone: 'danger',
              action: { type: 'skip-slot-date', slotId: matched.id, dateISO: targetDate, label: matched.title },
            },
            {
              id: 'wi-ap',
              label: 'Auto-Plan Replacement',
              tone: 'neutral',
              action: { type: 'run-auto-plan-day', dateISO: targetDate },
            },
          ]
        : [],
    });
  }

  if (/\b(?:fix|rebalance|optimize|lighten)\b.*\b(?:overload|overloaded|heavy|week|busy)\b/i.test(low)) {
    const monISO = getMondayISOForDate(todayISO);
    const resolver = { anchor: snap.fridayAnchor, overrides: snap.fridayOverrides };
    const dayLoads = Array.from({ length: 7 }, (_, i) => {
      const d = addDaysISO(monISO, i);
      const mins = getActiveSlotsForExactDate(snap.slots, d, resolver)
        .filter((s) => !s.isUnscheduled)
        .reduce((sum, s) => sum + Math.max(0, getEffectiveDurationMinutes(s)), 0);
      return { dateISO: d, dow: getDayOfWeek(parseISODateLocal(d)), mins };
    }).sort((a, b) => b.mins - a.mins);
    const heaviest = dayLoads[0];
    const lightest = dayLoads[dayLoads.length - 1];
    return makeMsg({
      title: 'Weekly Load Analysis',
      text: `Your heaviest day is ${heaviest.dow} (${formatDuration(heaviest.mins)}) and your lightest day is ${lightest.dow} (${formatDuration(lightest.mins)}).`,
      stats: [
        { label: 'Heaviest', value: `${heaviest.dow} · ${formatDuration(heaviest.mins)}`, accent: 'rose' },
        { label: 'Lightest', value: `${lightest.dow} · ${formatDuration(lightest.mins)}`, accent: 'emerald' },
      ],
      buttons: [
        { id: 'reb-sgf', label: 'Run Smart Gap Filler', tone: 'primary', action: { type: 'smart-gap-filler' } },
        { id: 'reb-bb', label: 'Open Bounce Back', tone: 'neutral', action: { type: 'navigate', overlay: 'bounce-back' } },
        { id: 'reb-ap', label: `Auto-Plan ${lightest.dow}`, tone: 'neutral', action: { type: 'run-auto-plan-day', dateISO: lightest.dateISO } },
      ],
    });
  }

  // ---- L. SERIES TEMPLATES ----
  if (/\b(?:list|show)\s+(?:my\s+)?templates?\b/i.test(low)) {
    const templates = snap.userTemplates ?? [];
    return makeMsg({
      title: `Saved Templates (${templates.length})`,
      text: templates.length === 0 ? 'You have no custom series templates saved yet.' : 'Here are your saved series templates:',
      bullets: templates.map((t) => `${t.name} (${SUBJECT_META[t.subject ?? 'other'].short})`),
    });
  }
  if (/\bdelete\s+template\b/i.test(low)) {
    const templates = snap.userTemplates ?? [];
    const target = findBestFuzzyMatch(low, templates, (t) => t.name, 0.42);
    if (target) {
      return makeMsg({
        title: 'Delete Template',
        text: `Remove template "${target.name}"?`,
        buttons: [
          {
            id: 'tpl-del',
            label: `Delete ${target.name}`,
            tone: 'danger',
            action: { type: 'delete-template', templateId: target.id, title: target.name },
          },
        ],
      });
    }
  }

  // ---- M. EDIT PAST PAPER SCORE ----
  if (/\b(?:change|update|edit)\b.*\bpaper\b/i.test(low) && snap.papers.length > 0) {
    const frac = low.match(/(\d{1,3})\s*\/\s*(\d{1,3})/);
    const pctMatch = low.match(/(\d{1,3})\s*%/);
    const pct = frac
      ? Math.round((parseInt(frac[1], 10) / Math.max(1, parseInt(frac[2], 10))) * 100)
      : pctMatch
        ? Math.min(100, Math.max(0, parseInt(pctMatch[1], 10)))
        : null;
    if (pct !== null) {
      const target =
        findBestFuzzyMatch(low, snap.papers, (p) => `${p.paperName} ${SUBJECT_META[p.subject].name}`, 0.4) ??
        snap.papers[snap.papers.length - 1];
      return makeMsg({
        title: 'Update Paper Score',
        text: `Update "${target.paperName}" combined score from ${target.combinedPercent}% to ${pct}%?`,
        buttons: [
          {
            id: 'pp-edit',
            label: `Set Score to ${pct}%`,
            tone: 'primary',
            action: {
              type: 'edit-paper',
              paperId: target.id,
              patch: { combinedPercent: pct },
              label: target.paperName,
            },
          },
        ],
        nextContext: { lastPaperId: target.id, lastActionLabel: target.paperName },
      });
    }
  }

  // ---- N. ADJUST MANUAL GOAL PROGRESS ----
  if (/\b(?:add|bump|increase|subtract|decrease)\s+(\d+)\b.*\bgoal\b|\bgoal\b.*\b(?:by|\+)\s*(\d+)\b/i.test(low) && snap.goals.length > 0) {
    const numMatch = low.match(/\b(\d+)\b/);
    const deltaBase = numMatch ? parseInt(numMatch[1], 10) : 1;
    const delta = /\b(?:subtract|decrease|minus|remove)\b/i.test(low) ? -deltaBase : deltaBase;
    const target = findBestFuzzyMatch(low, snap.goals, (g) => g.title, 0.35) ?? snap.goals[0];
    return makeMsg({
      title: 'Adjust Goal Progress',
      text: `Change "${target.title}" progress by ${delta >= 0 ? '+' : ''}${delta}?`,
      buttons: [
        {
          id: 'gl-adj',
          label: `${delta >= 0 ? '+' : ''}${delta} on ${target.title}`,
          tone: 'primary',
          action: { type: 'adjust-goal-manual', goalId: target.id, delta, title: target.title },
        },
      ],
      nextContext: { lastGoalId: target.id, lastActionLabel: target.title },
    });
  }

  // ---- O. CLEAR DAILY LOGS ----
  if (/\b(?:clear|reset|wipe|delete)\b.*\b(?:daily\s+logs?|completion\s+logs?|completions?|logs?)\b/i.test(low)) {
    const scope: 'today' | 'week' | 'all' = /\ball\b/i.test(low)
      ? 'all'
      : /\bweek\b/i.test(low)
        ? 'week'
        : 'today';
    const label = scope === 'all' ? 'All Daily Logs' : scope === 'week' ? "This Week's Logs" : "Today's Logs";
    return makeMsg({
      title: `Clear ${label}`,
      text: `Reset completion history for ${label.toLowerCase()}? (You can Undo anytime.)`,
      buttons: [
        {
          id: 'lg-clr',
          label: `Clear ${label}`,
          tone: 'danger',
          action: { type: 'clear-daily-logs', scope, dateISO: todayISO },
        },
      ],
    });
  }

  // ---- P. WEALTH: RESERVE TRANSFER & REFRESH FX ----
  if (/\b(?:transfer|move|send|allocate|put)\b.*\breserve\b|\breserve\s+[\d$]/i.test(low) && !/\bhour|min|session\b/i.test(low)) {
    const amountUsd = parseLocalMoneyUsd(low, snap);
    if (amountUsd) {
      return makeMsg({
        title: 'Transfer to Sovereign Reserve',
        text: `Move ${fmtMoney(amountUsd, snap)} from Liquid Cash into your protected Sovereign Reserve?`,
        buttons: [
          {
            id: 'res-xfer',
            label: `Reserve ${fmtMoney(amountUsd, snap)}`,
            tone: 'primary',
            action: { type: 'transfer-to-reserve', amountUsd },
          },
        ],
      });
    }
  }

  if (/\b(?:refresh|update|sync|fetch)\b.*\b(?:exchange\s+rate|rate|usd\s*to\s*lkr|lkr\s*rate)\b/i.test(low)) {
    return makeMsg({
      title: 'Refresh USD / LKR Rate',
      text: 'Fetch the latest USD to LKR exchange rate and update all prices across the app?',
      buttons: [
        {
          id: 'fx-ref',
          label: 'Refresh Exchange Rate',
          tone: 'primary',
          action: { type: 'refresh-fx' },
        },
      ],
    });
  }

  // ---- Q. WEALTH: BUY / SELL / WISHLIST / FEATURE VEHICLES & LUXURY ----
  if (/\b(?:buy|purchase|acquire)\b/i.test(low) && !/\bcharge|pass|scroll|hourglass|ring|crest|frame|artifact|relic|helix|crown|laurel|halo|wings|chronometer|flask|astrolabe\b/i.test(low)) {
    const query = low.replace(/\b(?:buy|purchase|acquire|me|a|an|the|new)\b/gi, '').trim();
    const veh = findBestFuzzyMatch(
      query,
      DEALERSHIP_VEHICLES,
      (v) => `${v.brand} ${v.model} ${v.category} ${v.year}`,
      0.55,
    );
    const lux = findBestFuzzyMatch(
      query,
      LUXURY_MARKETPLACE_ITEMS,
      (i) => `${i.brand} ${i.name} ${i.category} ${i.subcategory}`,
      0.55,
    );
    const vehScore = veh ? fuzzyScore(query, `${veh.brand} ${veh.model} ${veh.category}`) : 0;
    const luxScore = lux ? fuzzyScore(query, `${lux.brand} ${lux.name} ${lux.category}`) : 0;
    if (veh && vehScore >= luxScore) {
      const canAfford = (snap.wealth?.liquidCashUsd ?? 0) >= veh.priceUsd;
      return makeMsg({
        title: `${veh.brand} ${veh.model}`,
        text: `${canAfford ? 'Purchase' : 'You need more Liquid Cash to buy'} the ${veh.year} ${veh.brand} ${veh.model} for ${fmtMoney(veh.priceUsd, snap)}?`,
        stats: [
          { label: 'Price', value: fmtMoney(veh.priceUsd, snap), accent: canAfford ? 'emerald' : 'rose' },
          { label: 'Liquid Cash', value: fmtMoney(snap.wealth?.liquidCashUsd ?? 0, snap), accent: 'blue' },
        ],
        buttons: [
          {
            id: 'buy-veh',
            label: `Buy ${veh.model}`,
            tone: canAfford ? 'primary' : 'neutral',
            action: { type: 'buy-asset', kind: 'vehicle', catalogId: veh.id, label: `${veh.brand} ${veh.model}` },
          },
          {
            id: 'wl-veh',
            label: 'Toggle Wishlist',
            tone: 'neutral',
            action: { type: 'toggle-wishlist', catalogId: veh.id, label: `${veh.brand} ${veh.model}` },
          },
        ],
      });
    }
    if (lux) {
      const canAfford = (snap.wealth?.liquidCashUsd ?? 0) >= lux.priceUsd;
      return makeMsg({
        title: lux.name,
        text: `${canAfford ? 'Acquire' : 'You need more Liquid Cash for'} ${lux.brand} ${lux.name} (${fmtMoney(lux.priceUsd, snap)})?`,
        stats: [
          { label: 'Price', value: fmtMoney(lux.priceUsd, snap), accent: canAfford ? 'emerald' : 'rose' },
          { label: 'Liquid Cash', value: fmtMoney(snap.wealth?.liquidCashUsd ?? 0, snap), accent: 'blue' },
        ],
        buttons: [
          {
            id: 'buy-lux',
            label: `Buy ${lux.name}`,
            tone: canAfford ? 'primary' : 'neutral',
            action: { type: 'buy-asset', kind: 'luxury', catalogId: lux.id, label: lux.name },
          },
          {
            id: 'wl-lux',
            label: 'Toggle Wishlist',
            tone: 'neutral',
            action: { type: 'toggle-wishlist', catalogId: lux.id, label: lux.name },
          },
        ],
      });
    }
  }

  if (/\bsell\b/i.test(low) && snap.wealth?.ownedAssets.length) {
    const query = low.replace(/\b(?:sell|my|the|asset|car|vehicle)\b/gi, '').trim();
    const target = findBestFuzzyMatch(query, snap.wealth.ownedAssets, (a) => `${a.brand} ${a.name}`, 0.4) ?? snap.wealth.ownedAssets[0];
    return makeMsg({
      title: `Sell ${target.name}`,
      text: `Sell your owned "${target.name}" and deposit proceeds into Liquid Cash?`,
      buttons: [
        {
          id: 'sell-as',
          label: `Sell ${target.name}`,
          tone: 'danger',
          action: { type: 'sell-asset', instanceId: target.instanceId, label: target.name },
        },
      ],
    });
  }

  if (/\b(?:feature|showcase)\b/i.test(low) && snap.wealth?.ownedAssets.length) {
    const target = findBestFuzzyMatch(low, snap.wealth.ownedAssets, (a) => `${a.brand} ${a.name}`, 0.4) ?? snap.wealth.ownedAssets[0];
    return makeMsg({
      title: 'Feature Asset',
      text: `Set "${target.name}" as your featured portfolio asset?`,
      buttons: [
        {
          id: 'feat-as',
          label: `Feature ${target.name}`,
          tone: 'primary',
          action: { type: 'set-featured-asset', instanceId: target.instanceId, label: target.name },
        },
      ],
    });
  }

  if (/\b(?:my\s+garage|my\s+portfolio|owned\s+assets|list\s+my\s+cars)\b/i.test(low)) {
    const owned = snap.wealth?.ownedAssets ?? [];
    return makeMsg({
      title: `Portfolio & Garage (${owned.length})`,
      text: owned.length === 0 ? "You don't own any vehicles or luxury assets yet. Try \"buy Honda Fit\" or open the Wealth Hub." : 'Your owned assets:',
      bullets: owned.slice(0, 8).map((a) => `${a.name} · paid ${fmtMoney(a.purchasePriceUsd, snap)}`),
      buttons: [{ id: 'go-wlth', label: 'Open Wealth Hub', tone: 'primary', action: { type: 'navigate', overlay: 'wealth' } }],
    });
  }

  // ---- R. ABILITIES, CHARGES, OVERTIME / FOCUS RUSH & HOURGLASS ----
  if (/\b(?:use|activate|ignite)\b.*\b(?:hourglass|overtime\s+pass)\b/i.test(low)) {
    const charges = snap.progression.hourglassCharges ?? 0;
    return makeMsg({
      title: 'Executive Overtime Pass',
      text: charges > 0 ? `Ignite 1 Overtime Pass (${charges} owned) for 90m of 2× study income & focus lock?` : 'You have 0 Overtime Passes left. Stock one first!',
      buttons: charges > 0
        ? [{ id: 'hg-use', label: 'Ignite Overtime Pass', tone: 'primary', action: { type: 'use-scholar-hourglass' } }]
        : [{ id: 'hg-buy', label: 'Buy Overtime Pass', tone: 'primary', action: { type: 'buy-cosmetic', kind: 'gear', id: 'scholar_hourglass', label: 'Executive Overtime Pass' } }],
    });
  }

  if (/\b(?:activate|start|use)\b.*\b(?:focus\s+rush|2x\s+overtime|overtime\s+mode)\b/i.test(low)) {
    return makeMsg({
      title: 'Activate 2× Overtime',
      text: 'Activate Focus Rush (2× cash payouts + Focus Lock) for 60 minutes?',
      buttons: [{ id: 'fr-act', label: 'Activate Focus Rush', tone: 'primary', action: { type: 'activate-focus-rush' } }],
    });
  }

  if (/\b(?:buy|stock)\b.*\b(?:streak\s+shield\s+charge|overtime\s+charge|focus\s+rush\s+charge|pardon\s+scroll|waiver|hourglass|overtime\s+pass)\b/i.test(low)) {
    if (/\b(?:pardon|waiver)\b/i.test(low)) {
      return makeMsg({
        title: 'Buy Pardon Scroll',
        text: `Stock +1 Fine Waiver / Pardon Scroll for ${fmtMoney(WEALTH_GEAR_COSTS_USD.pardon_scroll, snap)}?`,
        buttons: [{ id: 'buy-ps', label: 'Stock Pardon Scroll', tone: 'primary', action: { type: 'buy-cosmetic', kind: 'gear', id: 'pardon_scroll', label: 'Pardon Scroll' } }],
      });
    }
    if (/\b(?:hourglass|overtime\s+pass)\b/i.test(low)) {
      return makeMsg({
        title: 'Buy Overtime Pass',
        text: `Stock +1 Scholar Hourglass / Overtime Pass for ${fmtMoney(WEALTH_GEAR_COSTS_USD.scholar_hourglass, snap)}?`,
        buttons: [{ id: 'buy-hg', label: 'Stock Overtime Pass', tone: 'primary', action: { type: 'buy-cosmetic', kind: 'gear', id: 'scholar_hourglass', label: 'Scholar Hourglass' } }],
      });
    }
    const abilityId: 'streak_shield' | 'focus_rush' = /streak/i.test(low) ? 'streak_shield' : 'focus_rush';
    return makeMsg({
      title: 'Buy Ability Charge',
      text: `Buy +1 ${abilityId === 'streak_shield' ? 'Streak Insurance' : '2× Overtime'} charge?`,
      buttons: [{ id: 'buy-chg', label: 'Buy +1 Charge', tone: 'primary', action: { type: 'buy-ability-charge', abilityId, label: WEALTH_ABILITY_LABELS[abilityId].name } }],
    });
  }

  if (/\bunlock\b/i.test(low) && /\b(?:ability|gap\s+filler|focus\s+rush|streak\s+shield|soundscapes|radar|readiness)\b/i.test(low)) {
    const abilityEntries = Object.entries(WEALTH_ABILITY_LABELS) as Array<[AbilityId, { name: string }]>;
    const found = findBestFuzzyMatch(low, abilityEntries, ([, v]) => v.name, 0.42);
    if (found) {
      const [abilityId, spec] = found;
      const cost = WEALTH_ABILITY_COSTS_USD[abilityId];
      return makeMsg({
        title: `Unlock ${spec.name}`,
        text: `Unlock "${spec.name}" for ${fmtMoney(cost, snap)}?`,
        buttons: [{ id: 'ab-unl', label: `Unlock ${spec.name}`, tone: 'primary', action: { type: 'unlock-ability', abilityId, label: spec.name } }],
      });
    }
  }

  // ---- S. COSMETICS: RING SKINS, CREST FRAMES, VAULT ARTIFACTS ----
  if (/\b(?:buy|unlock|equip|wear|use)\b/i.test(low) && /\b(?:ring|skin|crest|frame|halo|laurel|wings|artifact|relic|helix|chronometer|flask|astrolabe|crown)\b/i.test(low)) {
    const ring = findBestFuzzyMatch(low, RING_SKINS, (r) => `${r.name} ${r.id} ring`, 0.55);
    const crest = findBestFuzzyMatch(low, CREST_FRAMES, (c) => `${c.name} ${c.id} crest frame`, 0.55);
    const art = findBestFuzzyMatch(low, VAULT_ARTIFACTS, (a) => `${a.name} ${a.id} ${a.category}`, 0.55);
    const gear = findBestFuzzyMatch(low, TACTICAL_GEAR, (g) => g.name, 0.55);
    const isEquipOnly = /\bequip|wear\b/i.test(low) && !/\bbuy|unlock\b/i.test(low);

    if (ring && /\bring|cryo|solar|prism|accent\b/i.test(low)) {
      return makeMsg({
        title: ring.name,
        text: `${isEquipOnly ? 'Equip' : 'Unlock & equip'} the "${ring.name}" progress ring?`,
        buttons: [
          {
            id: 'cos-ring',
            label: isEquipOnly ? `Equip ${ring.name}` : `Buy/Equip ${ring.name}`,
            tone: 'primary',
            action: isEquipOnly
              ? { type: 'equip-cosmetic', kind: 'ring', id: ring.id as RingSkinId, label: ring.name }
              : { type: 'buy-cosmetic', kind: 'ring', id: ring.id, label: ring.name },
          },
        ],
      });
    }
    if (crest && /\bcrest|frame|halo|laurel|wings\b/i.test(low)) {
      return makeMsg({
        title: crest.name,
        text: `${isEquipOnly ? 'Equip' : 'Unlock & equip'} the "${crest.name}" crest frame?`,
        buttons: [
          {
            id: 'cos-crest',
            label: isEquipOnly ? `Equip ${crest.name}` : `Buy/Equip ${crest.name}`,
            tone: 'primary',
            action: isEquipOnly
              ? { type: 'equip-cosmetic', kind: 'crest', id: crest.id as CrestFrameId, label: crest.name }
              : { type: 'buy-cosmetic', kind: 'crest', id: crest.id, label: crest.name },
          },
        ],
      });
    }
    if (art) {
      return makeMsg({
        title: art.name,
        text: `${isEquipOnly ? 'Equip' : 'Unlock & equip'} the "${art.name}" vault relic?`,
        buttons: [
          {
            id: 'cos-art',
            label: isEquipOnly ? `Equip ${art.name}` : `Buy/Equip ${art.name}`,
            tone: 'primary',
            action: isEquipOnly
              ? { type: 'equip-cosmetic', kind: 'artifact', id: art.id as VaultArtifactId, label: art.name }
              : { type: 'buy-cosmetic', kind: 'artifact', id: art.id, label: art.name },
          },
        ],
      });
    }
    if (gear) {
      return makeMsg({
        title: gear.name,
        text: `Buy +1 ${gear.name}?`,
        buttons: [{ id: 'cos-gear', label: `Buy ${gear.name}`, tone: 'primary', action: { type: 'buy-cosmetic', kind: 'gear', id: gear.id, label: gear.name } }],
      });
    }
  }

  // ---- T. ADJUST XP / CRYSTALS ----
  if (/\b(?:add|give|grant|subtract|remove)\s+\d+\s*(?:xp|crystals?)\b/i.test(low)) {
    const m = low.match(/\b(add|give|grant|subtract|remove)\s+(\d+)\s*(xp|crystals?)\b/i);
    if (m) {
      const sign = /subtract|remove/i.test(m[1]) ? -1 : 1;
      const amt = parseInt(m[2], 10) * sign;
      const isXp = /xp/i.test(m[3]);
      return makeMsg({
        title: isXp ? 'Adjust XP' : 'Adjust Crystals',
        text: `${amt >= 0 ? 'Add' : 'Subtract'} ${Math.abs(amt)} ${isXp ? 'XP' : 'Crystals'}?`,
        buttons: [
          {
            id: 'xp-adj',
            label: `${amt >= 0 ? '+' : ''}${amt} ${isXp ? 'XP' : 'Crystals'}`,
            tone: amt >= 0 ? 'primary' : 'danger',
            action: {
              type: 'adjust-xp-crystals',
              xpDelta: isXp ? amt : 0,
              crystalsDelta: isXp ? 0 : amt,
              note: `Kavindi adjusted ${isXp ? 'XP' : 'Crystals'}`,
            },
          },
        ],
      });
    }
  }

  // ---- U. APPEARANCE: CALM BACKDROP & GLASS TRANSPARENCY ----
  if (/\bcalm\s+backdrop\b/i.test(low)) {
    const enable = !/\boff|disable|hide|turn\s+off\b/i.test(low);
    return makeMsg({
      title: 'Calm Backdrop',
      text: `Turn Calm Backdrop ${enable ? 'ON' : 'OFF'}?`,
      buttons: [
        {
          id: 'cb-tog',
          label: `Calm Backdrop ${enable ? 'ON' : 'OFF'}`,
          tone: 'primary',
          action: { type: 'set-calm-backdrop', enabled: enable },
        },
      ],
    });
  }

  if (/\b(?:glass|transparency|blur)\b/i.test(low) && /\d{1,3}/.test(low)) {
    const m = low.match(/\b(\d{1,3})\b/);
    const val = m ? Math.max(0, Math.min(100, parseInt(m[1], 10))) : 55;
    return makeMsg({
      title: 'Glass Transparency',
      text: `Set Liquid-Glass transparency to ${val}%?`,
      buttons: [
        {
          id: 'gt-set',
          label: `Set Glass to ${val}%`,
          tone: 'primary',
          action: { type: 'set-glass-transparency', value: val },
        },
      ],
    });
  }

  // ---- V. OPEN ABILITIES / PERMISSIONS ----
  if (/\bopen\s+(?:abilities|upgrades|shop|relics)\b/i.test(low)) {
    return makeMsg({
      title: 'Abilities & Upgrades',
      text: 'Opening Abilities & Shop.',
      buttons: [{ id: 'op-ab', label: 'Open Abilities', tone: 'primary', action: { type: 'navigate', overlay: 'abilities' } }],
    });
  }
  if (/\bopen\s+permissions\b/i.test(low)) {
    return makeMsg({
      title: 'Permissions',
      text: 'Opening Permissions & Lock settings.',
      buttons: [{ id: 'op-pm', label: 'Open Permissions', tone: 'primary', action: { type: 'navigate', overlay: 'permissions' } }],
    });
  }

  return null;
}
