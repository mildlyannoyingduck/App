import { Lock, ShieldCheck, Unlock, X } from 'lucide-react';
import { memo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { SimpleLockInfo } from './types';
import { triggerHaptic } from './utils';

interface SimplePhoneLockModalProps {
  open: boolean;
  lockInfo: SimpleLockInfo;
  onStartManualLock: (minutes: number) => void;
  onStopManualLock: () => void;
  onClose: () => void;
}

const LOCK_DURATIONS = [
  { label: '30 mins', mins: 30 },
  { label: '1 hour', mins: 60 },
  { label: '2 hours', mins: 120 },
];

export const SimplePhoneLockModal = memo(function SimplePhoneLockModal({
  open,
  lockInfo,
  onStartManualLock,
  onStopManualLock,
  onClose,
}: SimplePhoneLockModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Phone Lock"
      className="fixed inset-0 z-[90] flex items-end justify-center bg-[#020817]/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="ios-glass-modal w-full max-w-md rounded-t-[30px] p-5 text-[#07142B] shadow-2xl dark:text-white sm:rounded-[30px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-blue-700 dark:text-cyan-300">
              Stay focused
            </p>
            <h2 className="mt-0.5 text-lg font-bold tracking-tight">
              Phone Lock
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="ios-glass-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Status Card */}
        <div
          className={`mt-4 rounded-[24px] p-4 ${
            lockInfo.active
              ? 'ios-glass-hero border-emerald-400/55 dark:border-emerald-400/40'
              : 'ios-glass-tile'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                lockInfo.active
                  ? 'bg-emerald-500 text-white shadow-[0_8px_20px_rgba(16,185,129,0.35)]'
                  : 'bg-sky-500/15 text-sky-700 dark:bg-cyan-400/18 dark:text-cyan-200'
              }`}
            >
              {lockInfo.active ? (
                <ShieldCheck className="h-6 w-6" />
              ) : (
                <Lock className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold">
                {lockInfo.active
                  ? `Locked until ${lockInfo.untilTimeLabel}`
                  : 'Phone is unlocked'}
              </h3>
              <p className="mt-0.5 truncate text-xs text-[#0B234A]/72 dark:text-sky-200/75">
                {lockInfo.active
                  ? lockInfo.title
                  : 'Slots with Lock On block distracting apps automatically.'}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {LOCK_DURATIONS.map((opt) => (
              <button
                key={opt.mins}
                type="button"
                onClick={() => {
                  triggerHaptic('success');
                  onStartManualLock(opt.mins);
                }}
                className="tactile-press min-h-[42px] rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 text-xs font-bold text-white shadow-sm"
              >
                {opt.label}
              </button>
            ))}
          </div>

          {lockInfo.active && lockInfo.source === 'manual' && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tick');
                onStopManualLock();
              }}
              className="tactile-press mt-2.5 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full border border-rose-400/45 bg-rose-500/12 text-xs font-bold text-rose-700 dark:text-rose-200"
            >
              <Unlock className="h-3.5 w-3.5" />
              <span>Stop Manual Lock</span>
            </button>
          )}
        </div>

        <p className="mt-3.5 px-1 text-[11px] leading-relaxed text-[#0B234A]/68 dark:text-sky-200/70">
          Essential apps like Phone, Contacts, Calculator, Settings, and this study app always stay available during a lock.
        </p>
      </div>
    </div>,
    document.body,
  );
});
