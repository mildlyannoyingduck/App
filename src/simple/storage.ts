import { SimpleDayLog, SimpleSlot } from './types';

/** Completely isolated storage keys — never touches the main app's data. */
const SIMPLE_KEYS = {
  slots: 'studylock_simple_slots_v1',
  logs: 'studylock_simple_logs_v1',
  theme: 'studylock_simple_theme_dark_v1',
  manualLockUntil: 'studylock_simple_manual_lock_until_v1',
};

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    return parsed === null || parsed === undefined ? fallback : (parsed as T);
  } catch {
    return fallback;
  }
}

function writeJSON<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

export function loadSimpleSlots(): SimpleSlot[] {
  const arr = readJSON<unknown>(SIMPLE_KEYS.slots, []);
  if (!Array.isArray(arr)) return [];
  return arr.filter(
    (item): item is SimpleSlot =>
      Boolean(
        item &&
          typeof item === 'object' &&
          typeof (item as SimpleSlot).id === 'string' &&
          typeof (item as SimpleSlot).title === 'string',
      ),
  );
}

export function saveSimpleSlots(slots: SimpleSlot[]): void {
  writeJSON(SIMPLE_KEYS.slots, slots);
}

export function loadSimpleLogs(): Record<string, SimpleDayLog> {
  const obj = readJSON<unknown>(SIMPLE_KEYS.logs, {});
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const out: Record<string, SimpleDayLog> = {};
  for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const ids = (val as SimpleDayLog).completedSlotIds;
      out[key] = {
        completedSlotIds: Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [],
      };
    }
  }
  return out;
}

export function saveSimpleLogs(logs: Record<string, SimpleDayLog>): void {
  writeJSON(SIMPLE_KEYS.logs, logs);
}

export function loadSimpleThemeDark(): boolean {
  const val = readJSON<unknown>(SIMPLE_KEYS.theme, true);
  return typeof val === 'boolean' ? val : true;
}

export function saveSimpleThemeDark(isDark: boolean): void {
  writeJSON(SIMPLE_KEYS.theme, isDark);
}

export function loadSimpleManualLockUntil(): number {
  const val = readJSON<unknown>(SIMPLE_KEYS.manualLockUntil, 0);
  return typeof val === 'number' && Number.isFinite(val) ? val : 0;
}

export function saveSimpleManualLockUntil(ms: number): void {
  writeJSON(SIMPLE_KEYS.manualLockUntil, ms);
}
