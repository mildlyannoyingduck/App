import {
  CheckCircle2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { memo, useState } from 'react';
import { SAMSUNG_A07_ALLOWLIST } from '../native/thisWeekBridge';
import {
  ActiveLockInfo,
  ProgressionState,
  SoundscapePresetId,
} from '../types';
import { haptics } from '../utils/haptics';
import {
  isAbilityActive,
  isFocusRushActive,
} from '../utils/progressionEngine';
import { soundscapeEngine } from '../utils/soundscapes';
import pkg from '../../package.json';
import { CrystalSheet, InfoTip } from './FluidControls';

interface FocusRushSheetProps {
  open: boolean;
  activeLock: ActiveLockInfo;
  progression: ProgressionState;
  missingPermissionsCount: number;
  onStartManualLock: (durationMinutes: number) => void;
  onActivateFocusRush: (durationMinutes: 60 | 90) => void;
  onOpenPermissions: () => void;
  onClose: () => void;
}

const SOUNDSCAPES: Array<{ id: SoundscapePresetId; label: string; desc: string }> = [
  { id: 'rain', label: 'Rain on Glass', desc: 'Filtered soft rainfall' },
  { id: 'hum', label: '40Hz Sapphire Hum', desc: 'Deep focus resonance' },
  { id: 'ocean', label: 'Arctic Wave', desc: 'Calm low-pass tide' },
];

export const FocusRushSheet = memo(function FocusRushSheet({
  open,
  activeLock,
  progression,
  missingPermissionsCount,
  onStartManualLock,
  onActivateFocusRush,
  onOpenPermissions,
  onClose,
}: FocusRushSheetProps) {
  const [activeAudio, setActiveAudio] = useState<SoundscapePresetId | null>(() =>
    soundscapeEngine.getActivePreset(),
  );

  const nowMs = Date.now();
  const rushUnlocked = isAbilityActive(progression, 'focus_rush');
  const rushLive = isFocusRushActive(progression, nowMs);
  const soundscapesUnlocked = isAbilityActive(progression, 'focus_soundscapes');

  const rushMinsLeft = rushLive
    ? Math.max(1, Math.ceil(((progression.focusRushUntilMs ?? 0) - nowMs) / 60000))
    : 0;
  const rushCharges = progression.focusRushCharges ?? 0;

  return (
    <CrystalSheet open={open} onClose={onClose} zIndexClass="z-[72]" maxWidthClass="max-w-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-blue-700 dark:text-cyan-300">
            Focus Shield
          </p>
          <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-[#07142B] dark:text-white">
            Focus Lock
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close focus hub"
          className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full text-[#07142B] dark:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {missingPermissionsCount > 0 && (
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onClose();
            onOpenPermissions();
          }}
          className="mt-3 flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[20px] border border-amber-400/70 bg-amber-500/18 px-3.5 py-2 text-left text-xs font-semibold text-amber-900 transition-transform active:scale-[0.98] dark:text-amber-100"
        >
          <span className="inline-flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
            <span>
              {missingPermissionsCount} Lock / Alarm {missingPermissionsCount === 1 ? 'Permission' : 'Permissions'} Needed
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-amber-500 px-2.5 py-0.5 text-[10.5px] font-bold text-white">
            Grant →
          </span>
        </button>
      )}

      {/* Live Status Banner */}
      <div className="ios-glass-hero mt-3.5 rounded-[24px] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {activeLock.active ? (
              <ShieldCheck className="h-5 w-5 text-emerald-500" />
            ) : (
              <Lock className="h-5 w-5 text-blue-600 dark:text-cyan-300" />
            )}
            <div>
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-bold text-[#07142B] dark:text-white">
                  {activeLock.active
                    ? `Lock Active until ${activeLock.untilTimeLabel}`
                    : 'App Blocker Ready'}
                </p>
                {!activeLock.active && (
                  <InfoTip
                    title="Allowed During Lock"
                    text={`Keeps Dialer, Contacts, Calculator, and This Week unlocked (${SAMSUNG_A07_ALLOWLIST.length} essential packages).`}
                  />
                )}
              </div>
              {activeLock.active && (
                <p className="text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                  {activeLock.reason}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {[30, 60, 120].map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => {
                haptics.success();
                onStartManualLock(mins);
              }}
              className="min-h-[38px] rounded-full bg-blue-600 text-xs font-semibold text-white shadow-sm transition-transform active:scale-95 dark:bg-blue-500"
            >
              Lock {mins}m
            </button>
          ))}
        </div>
      </div>

      {/* Ability #2: 2x Overtime Mode */}
      <div className="ios-glass-control mt-3 rounded-[24px] p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#07142B] dark:text-white">
            <Zap className="h-4 w-4 text-cyan-500" />
            <span>2× Overtime Mode</span>
            <InfoTip
              title="2× Overtime Mode"
              text="Locks distractions and doubles all study cash payouts during the overtime window."
            />
          </span>
          <span className="tabular-nums text-[11px] font-semibold text-blue-700 dark:text-cyan-300">
            {rushLive
              ? `ACTIVE · ${rushMinsLeft}m left`
              : rushUnlocked
                ? `${rushCharges} charges`
                : 'Unlock in Upgrades'}
          </span>
        </div>

        {rushUnlocked ? (
          <div className="mt-3 grid grid-cols-2 gap-2">
            {([60, 90] as const).map((mins) => (
              <button
                key={mins}
                type="button"
                disabled={rushCharges <= 0 && !rushLive}
                onClick={() => {
                  haptics.success();
                  onActivateFocusRush(mins);
                }}
                className="min-h-[40px] rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 text-xs font-semibold text-white shadow-sm transition-transform active:scale-95 disabled:opacity-45"
              >
                {rushLive ? `Extend +${mins}m` : `Start ${mins}m (2× Cash)`}
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-[11px] font-medium text-amber-700 dark:text-amber-300">
            Unlock 2× Overtime Mode inside Wealth Centre → Upgrades.
          </p>
        )}
      </div>

      {/* Ability #5: Offline Focus Soundscapes */}
      <div className="ios-glass-control mt-3 rounded-[24px] p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#07142B] dark:text-white">
            <Volume2 className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
            <span>Ambient Focus Soundscapes</span>
          </span>
          {activeAudio && (
            <button
              type="button"
              onClick={() => {
                soundscapeEngine.stop();
                setActiveAudio(null);
              }}
              className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-1 text-[10px] font-semibold text-rose-700 dark:text-rose-300"
            >
              <VolumeX className="h-3 w-3" />
              Stop
            </button>
          )}
        </div>

        {soundscapesUnlocked ? (
          <div className="mt-2.5 grid grid-cols-3 gap-1.5">
            {SOUNDSCAPES.map((snd) => {
              const playing = activeAudio === snd.id;
              return (
                <button
                  key={snd.id}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    soundscapeEngine.play(snd.id);
                    setActiveAudio(soundscapeEngine.getActivePreset());
                  }}
                  className={`rounded-[18px] p-2.5 text-left transition-colors ${
                    playing
                      ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                      : 'ios-glass-tile text-[#07142B] dark:text-sky-100'
                  }`}
                >
                  <p className="truncate text-[11px] font-bold">{snd.label}</p>
                  <p className="truncate text-[9.5px] opacity-80">{snd.desc}</p>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="mt-1.5 text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
            Unlock in Wealth Centre → Upgrades.
          </p>
        )}
      </div>

      {/* Permissions Check Shortcut */}
      <button
        type="button"
        onClick={() => {
          haptics.tap();
          onClose();
          onOpenPermissions();
        }}
        className="ios-glass-control mt-3 flex min-h-[44px] w-full items-center justify-between rounded-full px-4 text-xs font-semibold"
      >
        <span className="inline-flex items-center gap-2 text-[#07142B] dark:text-white">
          {missingPermissionsCount > 0 ? (
            <ShieldAlert className="h-4 w-4 text-orange-500" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          )}
          <span>Android Lock &amp; Alarm Permissions</span>
        </span>
        <span
          className={
            missingPermissionsCount > 0
              ? 'text-orange-600 dark:text-orange-300'
              : 'text-emerald-600 dark:text-emerald-300'
          }
        >
          {missingPermissionsCount > 0 ? `${missingPermissionsCount} Needed` : 'Ready'}
        </span>
      </button>

      <p className="mt-3 text-center text-[10.5px] font-medium tracking-wide text-[#0B234A]/45 tabular-nums dark:text-sky-200/40">
        This Week · v{pkg.version}
      </p>
    </CrystalSheet>
  );
});
