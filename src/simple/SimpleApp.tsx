import { Moon, Sun } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CrystalHomeIcon,
  CrystalShieldIcon,
  CrystalTimetableIcon,
} from '../components/CrystalIcons';
import { PermissionsSheet } from '../components/PermissionsSheet';
import {
  fetchNativePermissions,
  normalizePermissionStatus,
  subscribeNativePermissionsChanged,
} from '../native/thisWeekBridge';
import type { NativePermissionStatus } from '../types';
import { SimpleHome } from './SimpleHome';
import { SimplePhoneLockModal } from './SimplePhoneLockModal';
import { SimpleSlotModal } from './SimpleSlotModal';
import { SimpleTimetable } from './SimpleTimetable';
import {
  loadSimpleLogs,
  loadSimpleManualLockUntil,
  loadSimpleSlots,
  loadSimpleThemeDark,
  saveSimpleLogs,
  saveSimpleManualLockUntil,
  saveSimpleSlots,
  saveSimpleThemeDark,
} from './storage';
import {
  SimpleDayLog,
  SimpleDayOfWeek,
  SimpleSlot,
  SimpleTabId,
} from './types';
import {
  computeSimpleLockInfo,
  getDayOfWeek,
  getTodayISO,
  isSlotDoneOnDate,
  syncSimpleNativePhoneLock,
  triggerHaptic,
} from './utils';

export default function SimpleApp() {
  const [activeTab, setActiveTab] = useState<SimpleTabId>('home');
  const [isDark, setIsDark] = useState<boolean>(() => loadSimpleThemeDark());
  const [slots, setSlots] = useState<SimpleSlot[]>(() => loadSimpleSlots());
  const [logs, setLogs] = useState<Record<string, SimpleDayLog>>(() => loadSimpleLogs());
  const [manualLockUntil, setManualLockUntil] = useState<number>(() =>
    loadSimpleManualLockUntil(),
  );
  const [now, setNow] = useState<Date>(() => new Date());

  const [phoneLockOpen, setPhoneLockOpen] = useState(false);
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const [nativePerms, setNativePerms] = useState<NativePermissionStatus>(() =>
    normalizePermissionStatus(null, false),
  );
  const [slotModalState, setSlotModalState] = useState<{
    open: boolean;
    editingSlot: SimpleSlot | null;
    defaultDay?: SimpleDayOfWeek;
    defaultDateISO?: string;
    defaultStartTime?: string;
  }>({
    open: false,
    editingSlot: null,
  });

  // Sync theme class
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    document.body?.classList.toggle('dark', isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';
    saveSimpleThemeDark(isDark);
  }, [isDark]);

  // Persist slots, logs, manual lock
  useEffect(() => {
    saveSimpleSlots(slots);
  }, [slots]);

  useEffect(() => {
    saveSimpleLogs(logs);
  }, [logs]);

  useEffect(() => {
    saveSimpleManualLockUntil(manualLockUntil);
  }, [manualLockUntil]);

  // Fetch and subscribe to native lock/alarm permissions (exact parity with main app)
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
      if (document.hidden) return;
      fetchNativePermissions()
        .then((status) => {
          if (active) setNativePerms(status);
        })
        .catch(() => {
          // Ignore bridge errors on resume
        });
    };

    window.addEventListener('focus', handleResume);
    window.addEventListener('pageshow', handleResume);
    document.addEventListener('visibilitychange', handleResume);

    let unsubNative: () => void = () => {};
    try {
      unsubNative = subscribeNativePermissionsChanged((status) => {
        if (active) setNativePerms(status);
      });
    } catch {
      unsubNative = () => {};
    }

    return () => {
      active = false;
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('pageshow', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
      try {
        unsubNative();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  // Sync native phone lock whenever schedule or timer changes
  useEffect(() => {
    syncSimpleNativePhoneLock(slots, manualLockUntil);
  }, [slots, manualLockUntil]);

  // Keep live clock & lock timer updated every 15 seconds
  useEffect(() => {
    const tick = () => {
      const current = new Date();
      setNow(current);
      if (manualLockUntil > 0 && manualLockUntil <= current.getTime()) {
        setManualLockUntil(0);
      }
    };
    const timer = window.setInterval(tick, 15000);
    const onVisible = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [manualLockUntil]);

  const lockInfo = useMemo(
    () => computeSimpleLockInfo(slots, manualLockUntil, now),
    [slots, manualLockUntil, now],
  );

  const missingPermCount = useMemo(() => {
    if (!nativePerms.isNativeAndroid) {
      return nativePerms.notifications ? 0 : 1;
    }
    let count = 0;
    if (!nativePerms.notifications) count += 1;
    if (!nativePerms.usageAccess) count += 1;
    if (!nativePerms.overlayAccess) count += 1;
    if (!nativePerms.batteryUnrestricted) count += 1;
    return count;
  }, [nativePerms]);

  const handleSaveSlot = useCallback((nextSlot: SimpleSlot) => {
    setSlots((prev) => {
      const exists = prev.some((s) => s.id === nextSlot.id);
      if (exists) {
        return prev.map((s) => (s.id === nextSlot.id ? nextSlot : s));
      }
      return [...prev, nextSlot];
    });
  }, []);

  const handleDeleteSlot = useCallback((slotId: string) => {
    setSlots((prev) => prev.filter((s) => s.id !== slotId));
  }, []);

  const handleToggleSlotLock = useCallback((slotId: string) => {
    setSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, autoBlock: !s.autoBlock } : s)),
    );
  }, []);

  const handleToggleDone = useCallback((slotId: string, dateISO: string) => {
    setLogs((prev) => {
      const currentIds = prev[dateISO]?.completedSlotIds ?? [];
      const has = currentIds.includes(slotId);
      const nextIds = has
        ? currentIds.filter((id) => id !== slotId)
        : [...currentIds, slotId];
      return {
        ...prev,
        [dateISO]: { completedSlotIds: nextIds },
      };
    });
  }, []);

  const handleOpenAddSlot = useCallback(
    (day?: SimpleDayOfWeek, dateISO?: string, startTime = '18:00') => {
      setSlotModalState({
        open: true,
        editingSlot: null,
        defaultDay: day ?? getDayOfWeek(now),
        defaultDateISO: dateISO ?? getTodayISO(now),
        defaultStartTime: startTime,
      });
    },
    [now],
  );

  const handleOpenEditSlot = useCallback((slot: SimpleSlot, dateISO: string) => {
    setSlotModalState({
      open: true,
      editingSlot: slot,
      defaultDay: slot.day,
      defaultDateISO: dateISO,
      defaultStartTime: slot.startTime,
    });
  }, []);

  const handleStartManualLock = useCallback((minutes: number) => {
    const until = Date.now() + minutes * 60_000;
    setManualLockUntil(until);
    setNow(new Date());
  }, []);

  const handleStopManualLock = useCallback(() => {
    setManualLockUntil(0);
    setNow(new Date());
  }, []);

  const activeIdx = activeTab === 'home' ? 0 : 1;

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-[#DCE8FA] text-[#07142B] transition-colors duration-300 dark:bg-[#020614] dark:text-white">
      {/* Ambient Liquid-Glass Backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute -left-24 -top-24 h-80 w-80 rounded-full opacity-55 blur-3xl dark:opacity-30"
          style={{
            background: 'radial-gradient(circle, #38BDF8 0%, rgba(56,189,248,0) 70%)',
          }}
        />
        <div
          className="absolute -right-24 top-1/3 h-80 w-80 rounded-full opacity-45 blur-3xl dark:opacity-25"
          style={{
            background: 'radial-gradient(circle, #10B981 0%, rgba(16,185,129,0) 70%)',
          }}
        />
        <div
          className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full opacity-40 blur-3xl dark:opacity-25"
          style={{
            background: 'radial-gradient(circle, #6366F1 0%, rgba(99,102,241,0) 70%)',
          }}
        />
      </div>

      <div className="relative z-10">
        {/* Clean Liquid-Glass Top Bar */}
        <header className="ios-glass-topbar sticky top-0 z-40 w-full">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3.5 sm:h-[60px] sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-black text-white sm:h-9 sm:w-9"
                style={{
                  background: 'linear-gradient(142deg, #10B981 0%, #0EA5E9 52%, #6366F1 100%)',
                  boxShadow:
                    '0 6px 16px rgba(14,165,233,0.30), inset 0 2px 0 rgba(255,255,255,0.72)',
                }}
              >
                SL
              </span>
              <span className="font-brand truncate text-[16px] font-bold tracking-tight sm:text-[18px]">
                StudyLock
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tick');
                  setPhoneLockOpen(true);
                }}
                className={`tactile-press inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold sm:h-9 ${
                  lockInfo.active
                    ? 'border-emerald-200/85 bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 text-white shadow-[0_6px_18px_rgba(16,185,129,0.34)]'
                    : 'border-white/80 bg-white/50 text-[#07142B] dark:border-sky-200/26 dark:bg-white/[0.09] dark:text-sky-50'
                }`}
              >
                <CrystalShieldIcon
                  active={lockInfo.active}
                  className={`h-4 w-4 shrink-0 ${
                    lockInfo.active ? 'text-white' : 'text-sky-600 dark:text-cyan-300'
                  }`}
                />
                <span>{lockInfo.active ? 'Locked' : 'Phone Lock'}</span>
                {missingPermCount > 0 && !lockInfo.active && (
                  <span
                    aria-label="Permissions needed"
                    className="h-1.5 w-1.5 rounded-full bg-amber-500"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tick');
                  setIsDark((d) => !d);
                }}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="tactile-press inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/80 bg-white/50 text-[#07142B] dark:border-sky-200/26 dark:bg-white/[0.09] dark:text-sky-50 sm:h-9 sm:w-9"
              >
                {isDark ? (
                  <Sun className="h-4 w-4 text-amber-300" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main>
          {activeTab === 'home' ? (
            <SimpleHome
              now={now}
              slots={slots}
              logs={logs}
              lockInfo={lockInfo}
              missingPermissionsCount={missingPermCount}
              onToggleDone={handleToggleDone}
              onToggleSlotLock={handleToggleSlotLock}
              onAddSlot={() => handleOpenAddSlot()}
              onEditSlot={handleOpenEditSlot}
              onOpenPhoneLock={() => setPhoneLockOpen(true)}
              onOpenPermissions={() => setPermissionsOpen(true)}
              onGoToTimetable={() => setActiveTab('timetable')}
            />
          ) : (
            <SimpleTimetable
              now={now}
              slots={slots}
              logs={logs}
              onAddSlotAt={handleOpenAddSlot}
              onEditSlot={handleOpenEditSlot}
              onToggleDone={handleToggleDone}
            />
          )}
        </main>

        {/* Clean 2-Tab Liquid-Glass Bottom Navigation */}
        <div className="pointer-events-none fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 z-40">
          <nav
            aria-label="Primary navigation"
            className="ios-glass-dock ios-glass-prism-rim pointer-events-auto relative mx-auto grid h-[64px] max-w-[300px] grid-cols-2 items-center rounded-full px-1.5 py-1 sm:h-[68px]"
          >
            <div
              aria-hidden="true"
              style={{
                transform: `translate3d(${activeIdx * 100}%, 0, 0)`,
                transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                width: 'calc((100% - 12px) / 2)',
              }}
              className="pointer-events-none absolute bottom-1.5 left-1.5 top-1.5 px-0.5"
            >
              <div className="relative flex h-full w-full flex-col items-center overflow-hidden rounded-full border border-white bg-gradient-to-b from-white via-sky-50/88 to-cyan-100/72 shadow-[0_10px_24px_rgba(14,165,233,0.28)] dark:border-cyan-200/65 dark:from-cyan-300/46 dark:via-sky-400/26 dark:to-indigo-400/24">
                <span
                  className="relative z-10 mt-[3px] h-[2.5px] w-9 rounded-full"
                  style={{
                    background: 'linear-gradient(90deg, #10B981 0%, #22D3EE 52%, #818CF8 100%)',
                    boxShadow: '0 0 10px rgba(34,211,238,0.78)',
                  }}
                />
              </div>
            </div>

            {(
              [
                { id: 'home', label: 'Home', Icon: CrystalHomeIcon },
                { id: 'timetable', label: 'Timetable', Icon: CrystalTimetableIcon },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    if (activeTab !== id) {
                      triggerHaptic('tick');
                      setActiveTab(id);
                      window.scrollTo({ top: 0, behavior: 'auto' });
                    }
                  }}
                  className={`tactile-press relative z-10 flex h-full flex-col items-center justify-center gap-0.5 rounded-full pt-1 transition-colors ${
                    active
                      ? 'text-[#07142B] dark:text-white'
                      : 'text-[#0B234A]/68 dark:text-sky-100/70'
                  }`}
                >
                  <Icon
                    active={active}
                    className={`h-[20px] w-[20px] transition-transform ${
                      active ? '-translate-y-[1.5px] scale-[1.10]' : 'scale-95 opacity-80'
                    }`}
                  />
                  <span className={`text-[10.5px] ${active ? 'font-bold' : 'font-medium opacity-75'}`}>
                    {label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Add / Edit Slot Modal */}
      <SimpleSlotModal
        open={slotModalState.open}
        editingSlot={slotModalState.editingSlot}
        defaultDay={slotModalState.defaultDay}
        defaultDateISO={slotModalState.defaultDateISO}
        defaultStartTime={slotModalState.defaultStartTime}
        isDoneForDate={
          slotModalState.editingSlot
            ? isSlotDoneOnDate(
                logs,
                slotModalState.defaultDateISO ?? getTodayISO(now),
                slotModalState.editingSlot.id,
              )
            : false
        }
        onSave={handleSaveSlot}
        onDelete={handleDeleteSlot}
        onToggleDone={handleToggleDone}
        onClose={() => setSlotModalState((s) => ({ ...s, open: false }))}
      />

      {/* Phone Lock Modal */}
      <SimplePhoneLockModal
        open={phoneLockOpen}
        lockInfo={lockInfo}
        missingPermissionsCount={missingPermCount}
        onStartManualLock={handleStartManualLock}
        onStopManualLock={handleStopManualLock}
        onOpenPermissions={() => setPermissionsOpen(true)}
        onClose={() => setPhoneLockOpen(false)}
      />

      {/* Native Android / Browser Permissions Sheet (exact match to main app) */}
      <PermissionsSheet
        open={permissionsOpen}
        initialStatus={nativePerms}
        onStatusUpdated={setNativePerms}
        onClose={() => setPermissionsOpen(false)}
        appName="StudyLock"
      />
    </div>
  );
}
