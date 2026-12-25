import { useSyncExternalStore } from 'react';
import { CurrencyDisplayMode, ExchangeRateState } from '../types';

const FX_CACHE_KEY = 'thisweek_fx_usd_lkr_v1';
const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000;

interface CachedFxPayload {
  usdToLkr: number;
  sourceLabel: string;
  fetchedAtMs: number;
}

export function loadCachedExchangeRate(): ExchangeRateState {
  if (typeof window === 'undefined') {
    return {
      usdToLkr: null,
      sourceLabel: 'Unavailable',
      fetchedAtMs: null,
      status: 'offline',
    };
  }
  try {
    const raw = window.localStorage.getItem(FX_CACHE_KEY);
    if (!raw) {
      return {
        usdToLkr: null,
        sourceLabel: 'Not yet fetched',
        fetchedAtMs: null,
        status: 'offline',
      };
    }
    const parsed = JSON.parse(raw) as Partial<CachedFxPayload>;
    if (
      typeof parsed.usdToLkr === 'number' &&
      Number.isFinite(parsed.usdToLkr) &&
      parsed.usdToLkr > 10 &&
      typeof parsed.fetchedAtMs === 'number'
    ) {
      return {
        usdToLkr: parsed.usdToLkr,
        sourceLabel: parsed.sourceLabel || 'Cached FX Feed',
        fetchedAtMs: parsed.fetchedAtMs,
        status: 'cached',
      };
    }
  } catch {
    // Ignore malformed cache
  }
  return {
    usdToLkr: null,
    sourceLabel: 'Not yet fetched',
    fetchedAtMs: null,
    status: 'offline',
  };
}

function saveCachedExchangeRate(payload: CachedFxPayload): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FX_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors
  }
}

export function isExchangeRateStale(state: ExchangeRateState, nowMs = Date.now()): boolean {
  if (!state.fetchedAtMs || state.usdToLkr === null) return true;
  return nowMs - state.fetchedAtMs > STALE_THRESHOLD_MS;
}

async function fetchWithTimeout(url: string, timeoutMs = 6500): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Fetches the real USD -> LKR mid-market exchange rate from public live FX endpoints.
 * Never fabricates a fallback rate: falls back strictly to cached real rate if offline.
 */
export async function fetchLatestUsdLkrRate(): Promise<ExchangeRateState> {
  const cached = loadCachedExchangeRate();
  const nowMs = Date.now();

  // Primary endpoint: Open ExchangeRate API (no key, CORS-enabled, daily mid-market feed)
  try {
    const res = await fetchWithTimeout('https://open.er-api.com/v6/latest/USD');
    if (res.ok) {
      const json = (await res.json()) as {
        result?: string;
        rates?: Record<string, number>;
      };
      const lkr = json?.rates?.LKR;
      if (typeof lkr === 'number' && Number.isFinite(lkr) && lkr > 10) {
        const rounded = Math.round(lkr * 100) / 100;
        const payload: CachedFxPayload = {
          usdToLkr: rounded,
          sourceLabel: 'ExchangeRate-API (open.er-api.com)',
          fetchedAtMs: nowMs,
        };
        saveCachedExchangeRate(payload);
        return {
          ...payload,
          status: 'live',
        };
      }
    }
  } catch {
    // Fall through to backup live FX endpoint
  }

  // Backup endpoint: Fawaz Ahmed public currency CDN
  try {
    const res = await fetchWithTimeout(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
    );
    if (res.ok) {
      const json = (await res.json()) as {
        usd?: Record<string, number>;
      };
      const lkr = json?.usd?.lkr;
      if (typeof lkr === 'number' && Number.isFinite(lkr) && lkr > 10) {
        const rounded = Math.round(lkr * 100) / 100;
        const payload: CachedFxPayload = {
          usdToLkr: rounded,
          sourceLabel: 'Currency-API CDN (USD/LKR)',
          fetchedAtMs: nowMs,
        };
        saveCachedExchangeRate(payload);
        return {
          ...payload,
          status: 'live',
        };
      }
    }
  } catch {
    // Offline or network blocked
  }

  // Tertiary endpoint: exchangerate-api v4 free JSON feed
  try {
    const res = await fetchWithTimeout('https://api.exchangerate-api.com/v4/latest/USD');
    if (res.ok) {
      const json = (await res.json()) as {
        rates?: Record<string, number>;
      };
      const lkr = json?.rates?.LKR;
      if (typeof lkr === 'number' && Number.isFinite(lkr) && lkr > 10) {
        const rounded = Math.round(lkr * 100) / 100;
        const payload: CachedFxPayload = {
          usdToLkr: rounded,
          sourceLabel: 'ExchangeRate-API v4 (USD/LKR)',
          fetchedAtMs: nowMs,
        };
        saveCachedExchangeRate(payload);
        return {
          ...payload,
          status: 'live',
        };
      }
    }
  } catch {
    // Offline or network blocked
  }

  if (cached.usdToLkr !== null) {
    return {
      ...cached,
      status: 'cached',
      errorMessage: 'Offline — showing last verified exchange rate.',
    };
  }

  return {
    usdToLkr: null,
    sourceLabel: 'Offline (No cached FX rate)',
    fetchedAtMs: null,
    status: 'offline',
    errorMessage: 'Connect to fetch live USD/LKR rate.',
  };
}

let _activeCurrencyMode: CurrencyDisplayMode = 'usd';
let _activeUsdToLkr: number | null = null;
let _currencyVersion = 'usd::null';
const _currencyListeners = new Set<() => void>();

export function setGlobalCurrencyConfig(
  mode: CurrencyDisplayMode,
  rate: number | null,
  notify = true,
): void {
  const nextVer = `${mode}::${rate ?? 'null'}`;
  if (_activeCurrencyMode === mode && _activeUsdToLkr === rate && _currencyVersion === nextVer) {
    return;
  }
  _activeCurrencyMode = mode;
  _activeUsdToLkr = rate;
  _currencyVersion = nextVer;
  if (notify) {
    for (const listener of _currencyListeners) {
      listener();
    }
  }
}

export function getGlobalCurrencyConfig(): { mode: CurrencyDisplayMode; rate: number | null } {
  return { mode: _activeCurrencyMode, rate: _activeUsdToLkr };
}

function subscribeCurrencyConfig(listener: () => void): () => void {
  _currencyListeners.add(listener);
  return () => {
    _currencyListeners.delete(listener);
  };
}

function getCurrencyVersionSnapshot(): string {
  return _currencyVersion;
}

/**
 * React hook subscribing any memoized component to global USD/LKR/DUAL currency switches.
 */
export function useCurrencySync(): string {
  return useSyncExternalStore(
    subscribeCurrencyConfig,
    getCurrencyVersionSnapshot,
    getCurrencyVersionSnapshot,
  );
}

export function formatUsdRawFull(amountUsd: number, signed = false): string {
  const safe = Math.round(Number.isFinite(amountUsd) ? amountUsd : 0);
  const absFormatted = '$' + Math.abs(safe).toLocaleString('en-US');
  if (safe < 0) return `-${absFormatted}`;
  if (signed && safe > 0) return `+${absFormatted}`;
  return absFormatted;
}

export function formatUsdRawCompact(amountUsd: number, signed = false): string {
  const safe = Number.isFinite(amountUsd) ? amountUsd : 0;
  const abs = Math.abs(safe);
  const prefix = safe < 0 ? '-' : signed && safe > 0 ? '+' : '';
  if (abs >= 1_000_000_000) {
    const val = abs / 1_000_000_000;
    return `${prefix}$${val >= 10 ? val.toFixed(1) : val.toFixed(2).replace(/\.00$/, '')}B`;
  }
  if (abs >= 1_000_000) {
    const val = abs / 1_000_000;
    return `${prefix}$${val >= 10 ? val.toFixed(1).replace(/\.0$/, '') : val.toFixed(2).replace(/\.00$/, '')}M`;
  }
  if (abs >= 10_000) {
    const val = abs / 1_000;
    return `${prefix}$${val >= 100 ? Math.round(val) : val.toFixed(1).replace(/\.0$/, '')}K`;
  }
  return `${prefix}$${Math.round(abs).toLocaleString('en-US')}`;
}

export function formatLkrFull(amountUsd: number, rate: number | null, signed = false): string {
  if (rate === null || !Number.isFinite(rate) || rate <= 0) {
    return 'LKR unavailable (offline)';
  }
  const safe = Math.round((Number.isFinite(amountUsd) ? amountUsd : 0) * rate);
  const absFormatted = 'Rs. ' + Math.abs(safe).toLocaleString('en-US');
  if (safe < 0) return `-${absFormatted}`;
  if (signed && safe > 0) return `+${absFormatted}`;
  return absFormatted;
}

export function formatLkrCompact(amountUsd: number, rate: number | null, signed = false): string {
  if (rate === null || !Number.isFinite(rate) || rate <= 0) {
    return 'Rs. —';
  }
  const safe = (Number.isFinite(amountUsd) ? amountUsd : 0) * rate;
  const abs = Math.abs(safe);
  const prefix = safe < 0 ? '-' : signed && safe > 0 ? '+' : '';
  if (abs >= 1_000_000_000) {
    return `${prefix}Rs. ${(abs / 1_000_000_000).toFixed(2).replace(/\.00$/, '')}B`;
  }
  if (abs >= 1_000_000) {
    return `${prefix}Rs. ${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (abs >= 1_000) {
    return `${prefix}Rs. ${Math.round(abs / 1_000).toLocaleString('en-US')}K`;
  }
  return `${prefix}Rs. ${Math.round(abs).toLocaleString('en-US')}`;
}

export function formatCurrencyByMode(
  amountUsd: number,
  mode: CurrencyDisplayMode,
  rate: number | null,
  options?: { compact?: boolean; signed?: boolean },
): { primary: string; secondary: string | null } {
  const compact = options?.compact ?? false;
  const signed = options?.signed ?? false;
  const usdStr = compact
    ? formatUsdRawCompact(amountUsd, signed)
    : formatUsdRawFull(amountUsd, signed);
  const lkrStr = compact
    ? formatLkrCompact(amountUsd, rate, signed)
    : formatLkrFull(amountUsd, rate, signed);

  if (mode === 'usd') {
    return { primary: usdStr, secondary: null };
  }
  if (mode === 'lkr') {
    return {
      primary: rate !== null ? lkrStr : usdStr,
      secondary: rate === null ? 'USD fallback · fetch FX online for LKR' : null,
    };
  }
  return {
    primary: usdStr,
    secondary: lkrStr,
  };
}

export function formatCurrency(
  amountUsd: number,
  options?: {
    mode?: CurrencyDisplayMode;
    rate?: number | null;
    compact?: boolean;
    signed?: boolean;
  },
): string {
  const mode = options?.mode ?? _activeCurrencyMode;
  const rate = options?.rate !== undefined ? options.rate : _activeUsdToLkr;
  const { primary, secondary } = formatCurrencyByMode(amountUsd, mode, rate, {
    compact: options?.compact,
    signed: options?.signed,
  });
  if (mode === 'dual' && secondary) {
    return `${primary} (${secondary})`;
  }
  return primary;
}

export function formatUsdFull(amountUsd: number, signed = false, forceUsd = false): string {
  if (forceUsd || _activeCurrencyMode === 'usd') {
    return formatUsdRawFull(amountUsd, signed);
  }
  return formatCurrency(amountUsd, {
    mode: _activeCurrencyMode,
    rate: _activeUsdToLkr,
    compact: false,
    signed,
  });
}

export function formatUsdCompact(amountUsd: number, signed = false, forceUsd = false): string {
  if (forceUsd || _activeCurrencyMode === 'usd') {
    return formatUsdRawCompact(amountUsd, signed);
  }
  return formatCurrency(amountUsd, {
    mode: _activeCurrencyMode,
    rate: _activeUsdToLkr,
    compact: true,
    signed,
  });
}

export function formatFxTimestamp(fetchedAtMs: number | null): string {
  if (!fetchedAtMs) return 'Never synced';
  const d = new Date(fetchedAtMs);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
