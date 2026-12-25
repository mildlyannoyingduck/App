import { Info } from 'lucide-react';
import { memo, ReactNode, TouchEvent, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { haptics } from '../utils/haptics';
import { acquireOverlayActive, isAndroidWebViewRuntime } from '../utils/transparency';

interface RollingNumberProps {
  value: number;
  durationMs?: number;
  suffix?: string;
  format?: (val: number) => string;
  formatKey?: string | number;
  className?: string;
}

/**
 * Zero-rerender requestAnimationFrame counter.
 * Mutates leaf span textContent directly so heavy dashboards never re-render per frame.
 */
export const RollingNumber = memo(function RollingNumber({
  value,
  durationMs = 460,
  suffix = '',
  format,
  formatKey,
  className = '',
}: RollingNumberProps) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const currentRef = useRef<number>(value);
  const formatRef = useRef(format);
  formatRef.current = format;

  const renderVal = (n: number) =>
    formatRef.current ? formatRef.current(n) : `${n}${suffix}`;

  useEffect(() => {
    const el = spanRef.current;
    if (!el) {
      currentRef.current = value;
      return;
    }

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || Math.abs(value - currentRef.current) < 0.5) {
      currentRef.current = value;
      el.textContent = renderVal(value);
      return;
    }

    const from = currentRef.current;
    const delta = value - from;
    const start = performance.now();
    let rafId: number | null = null;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 4);
      const next = from + delta * eased;
      currentRef.current = next;
      if (spanRef.current) {
        spanRef.current.textContent = renderVal(Math.round(next));
      }
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        currentRef.current = value;
        if (spanRef.current) {
          spanRef.current.textContent = renderVal(value);
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [value, durationMs, suffix, formatKey]);

  return (
    <span ref={spanRef} className={className}>
      {renderVal(Math.round(currentRef.current))}
    </span>
  );
});

interface LiquidSwitchProps {
  checked: boolean;
  onToggle: () => void;
  ariaLabel?: string;
  activeColorClass?: string;
}

/**
 * Pure GPU-Composited Water-Bead Toggle Switch:
 * Bead elongates smoothly along the travel axis during transition, then settles round.
 */
export const LiquidSwitch = memo(function LiquidSwitch({
  checked,
  onToggle,
  ariaLabel,
  activeColorClass = 'bg-blue-600 shadow-[0_0_14px_rgba(37,99,235,0.4)] dark:bg-sky-400 dark:shadow-[0_0_16px_rgba(56,189,248,0.45)]',
}: LiquidSwitchProps) {
  const [stretching, setStretching] = useState(false);
  const firstMountRef = useRef(true);

  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return;
    }
    setStretching(true);
    const t = window.setTimeout(() => setStretching(false), 185);
    return () => window.clearTimeout(t);
  }, [checked]);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => {
        haptics.tick();
        onToggle();
      }}
      className={`tactile-press relative flex h-7 w-[52px] shrink-0 items-center rounded-full border p-1 transition-colors duration-250 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 shadow-[inset_0_2px_5px_rgba(7,20,43,0.28)] ${
        checked
          ? `border-white/80 ${activeColorClass}`
          : 'border-white/60 bg-blue-400/20 dark:border-sky-300/28 dark:bg-sky-400/18'
      }`}
    >
      <span
        style={{
          transform: `${checked ? 'translate3d(22px, 0, 0)' : 'translate3d(0, 0, 0)'} ${
            stretching ? 'scale(1.12, 0.94)' : 'scale(1, 1)'
          }`,
          transition: 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative h-5 w-5 rounded-full bg-gradient-to-b from-white via-sky-50 to-sky-100 shadow-[0_3px_10px_rgba(7,20,43,0.34),inset_0_1.5px_0_rgba(255,255,255,1),inset_0_-1.5px_2px_rgba(59,130,246,0.28)] will-change-transform"
      >
        <span className="absolute left-1 top-1 h-1.5 w-2 rounded-full bg-white/95" />
      </span>
    </button>
  );
});

export interface LiquidSegmentedOption<T extends string> {
  id: T;
  label: string;
}

interface LiquidSegmentedControlProps<T extends string> {
  options: LiquidSegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  size?: 'sm' | 'md';
  activeClassName?: string;
}

/**
 * Fluid gliding-droplet segmented control (GPU translate3d + droplet elongation + shimmer)
 */
export function LiquidSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = '',
  size = 'sm',
  activeClassName = 'bg-blue-600 shadow-sm dark:bg-blue-500',
}: LiquidSegmentedControlProps<T>) {
  const count = Math.max(1, options.length);
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.id === value),
  );

  const prevIdxRef = useRef(activeIdx);
  const [stretching, setStretching] = useState(false);
  const [glintKey, setGlintKey] = useState(0);

  useEffect(() => {
    if (prevIdxRef.current === activeIdx) return;
    prevIdxRef.current = activeIdx;
    setStretching(true);
    setGlintKey((k) => k + 1);
    const t = window.setTimeout(() => setStretching(false), 185);
    return () => window.clearTimeout(t);
  }, [activeIdx]);

  const heightCls = size === 'md' ? 'min-h-[38px] text-xs' : 'min-h-[32px] text-[11.5px]';

  return (
    <div
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      className={`ios-glass-control relative grid items-center rounded-full p-1 ${className}`}
    >
      <div
        aria-hidden="true"
        style={{
          width: `calc((100% - 8px) / ${count})`,
          transform: stretching
            ? `translate3d(${activeIdx * 100}%, 0, 0) scale(1.06, 0.96)`
            : `translate3d(${activeIdx * 100}%, 0, 0) scale(1, 1)`,
          transition: 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className={`pointer-events-none absolute bottom-1 left-1 top-1 overflow-hidden rounded-full shadow-[0_4px_12px_rgba(37,99,235,0.26),inset_0_1px_0_rgba(255,255,255,0.62)] will-change-transform ${activeClassName}`}
      >
        <span className="pointer-events-none absolute inset-x-1 top-0.5 h-1/2 rounded-full bg-gradient-to-b from-white/40 to-transparent" />
        {glintKey > 0 && (
          <span
            key={glintKey}
            className="animate-droplet-glint pointer-events-none absolute inset-y-0 left-0 w-2/3 bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />
        )}
      </div>
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              if (!active) {
                haptics.tick();
                onChange(opt.id);
              }
            }}
            className={`tactile-press relative z-10 flex ${heightCls} items-center justify-center rounded-full px-1.5 font-semibold whitespace-nowrap transition-colors duration-200 sm:px-2.5 ${
              active
                ? 'text-white'
                : 'text-[#0B234A]/75 hover:text-[#07142B] dark:text-sky-200/80 dark:hover:text-white'
            }`}
          >
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface LiquidAccordionProps {
  open: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Smooth CSS-Grid accordion expand/collapse with liquid vertical unfold
 */
export const LiquidAccordion = memo(function LiquidAccordion({
  open,
  children,
  className = '',
}: LiquidAccordionProps) {
  return (
    <div
      aria-hidden={!open}
      className={`liquid-accordion ${open ? 'is-open' : ''} ${className}`}
    >
      <div className="liquid-accordion-inner">{children}</div>
    </div>
  );
});

interface CrystalSheetProps {
  open: boolean;
  onClose: () => void;
  zIndexClass?: string;
  maxWidthClass?: string;
  scrimClassName?: string;
  footer?: ReactNode;
  children: ReactNode;
}

let openSheetLockCount = 0;
let savedBodyOverflow = '';

/**
 * Shared ref-counted body scroll lock across CrystalSheet and fullscreen overlays.
 * Never saves 'hidden' as the restore value so overlapping modals can never strand a locked page.
 */
export function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked || typeof document === 'undefined') return;
    const releaseOverlay = acquireOverlayActive();
    const isWv = isAndroidWebViewRuntime();

    // On Android WebView, toggling body overflow triggers a full-page compositor
    // relayout blink right as sheets animate in. Fixed touch-none scrims +
    // overscroll-contain sheets already prevent background scroll cleanly there.
    if (!isWv) {
      if (openSheetLockCount === 0) {
        const cur = document.body.style.overflow;
        savedBodyOverflow = cur === 'hidden' ? '' : cur;
        document.body.style.overflow = 'hidden';
      }
      openSheetLockCount += 1;
    }

    return () => {
      releaseOverlay();
      if (!isWv) {
        openSheetLockCount = Math.max(0, openSheetLockCount - 1);
        if (openSheetLockCount === 0) {
          document.body.style.overflow = savedBodyOverflow;
        }
      }
    };
  }, [locked]);
}

/**
 * Viewport-Portaled Modal / Bottom Sheet with buoyant liquid spring physics:
 * - Portals into `document.body` so ancestor tab/panel transforms NEVER trap `position: fixed`.
 * - Flex-column `max-h-[86dvh]` layout with internal `overscroll-contain` scroll + optional pinned `footer`.
 */
export function CrystalSheet({
  open,
  onClose,
  zIndexClass = 'z-50',
  maxWidthClass = 'max-w-lg',
  scrimClassName = 'bg-[#040E28]/36 dark:bg-[#020618]/60',
  footer,
  children,
}: CrystalSheetProps) {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const panelRef = useRef<HTMLDivElement>(null);
  const startYRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const deltaYRef = useRef<number>(0);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
      return;
    }
    if (!rendered) return;
    setClosing(true);
    const t = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
    }, 220);
    return () => window.clearTimeout(t);
  }, [open, rendered]);

  const isVisible = rendered || open;
  const isClosing = !open && closing;

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!isVisible || typeof document === 'undefined') return null;

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    startYRef.current = e.touches[0].clientY;
    startTimeRef.current = performance.now();
    deltaYRef.current = 0;
    if (panelRef.current) {
      panelRef.current.style.transition = 'none';
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (startYRef.current === null || e.touches.length !== 1 || !panelRef.current) return;
    const rawDy = e.touches[0].clientY - startYRef.current;
    // Soft rubber-band water resistance when pulling upward
    const dy = rawDy >= 0 ? rawDy : -Math.pow(Math.abs(rawDy), 0.72);
    const stretch = rawDy < 0 ? 1 + Math.min(0.025, Math.abs(rawDy) * 0.0004) : 1;
    deltaYRef.current = rawDy;
    panelRef.current.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0) scale(1, ${stretch.toFixed(4)})`;
  };

  const handleTouchEnd = () => {
    const dy = deltaYRef.current;
    const elapsed = Math.max(1, performance.now() - startTimeRef.current);
    const velocity = dy / elapsed;
    startYRef.current = null;
    deltaYRef.current = 0;
    if (dy > 74 || (dy > 28 && velocity > 0.4)) {
      haptics.tick();
      onCloseRef.current();
      return;
    }
    if (panelRef.current) {
      panelRef.current.style.transition =
        'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)';
      panelRef.current.style.transform = '';
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 ${zIndexClass} flex items-end justify-center overscroll-contain sm:items-center sm:p-4`}
    >
      {/* Sibling scrim layer so modal panel never lives inside an opacity < 1 stacking context */}
      <div
        aria-hidden="true"
        className={`${isClosing ? 'animate-scrim-out pointer-events-none' : 'animate-scrim-in'} fixed inset-0 touch-none backdrop-blur-[6px] ${scrimClassName}`}
        onClick={() => {
          if (!isClosing) {
            haptics.tick();
            onCloseRef.current();
          }
        }}
      />
      <div
        ref={panelRef}
        className={`${isClosing ? 'animate-sheet-out' : 'animate-sheet-in'} ios-glass-modal ios-glass-prism-rim relative z-10 flex max-h-[86dvh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-t-[36px] text-[#07142B] [isolation:isolate] dark:text-white sm:max-h-[88dvh] sm:rounded-[38px]`}
      >
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          className="flex shrink-0 cursor-grab touch-none justify-center pt-2.5 pb-1 active:cursor-grabbing sm:hidden"
        >
          <div className="h-1.5 w-12 rounded-full bg-blue-950/24 shadow-[inset_0_1px_1px_rgba(255,255,255,0.55)] dark:bg-sky-200/40" />
        </div>

        <div
          className={`sheet-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y px-5 pt-2 sm:px-6 sm:pt-5 ${
            footer ? 'pb-4 sm:pb-4' : 'pb-[calc(1.35rem+env(safe-area-inset-bottom))] sm:pb-6'
          }`}
        >
          {children}
        </div>

        {footer && (
          <div className="shrink-0 border-t border-white/35 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] dark:border-sky-300/15 sm:px-6 sm:pb-5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

interface InfoTipProps {
  title: string;
  text: string;
  className?: string;
  size?: 'xs' | 'sm';
  ariaLabel?: string;
}

/**
 * Compact (i) button that opens a crisp centered/bottom glass card on tap.
 * Replaces inline bloat/explanation copy across the app while keeping help 1 tap away.
 */
export const InfoTip = memo(function InfoTip({
  title,
  text,
  className = '',
  size = 'xs',
  ariaLabel,
}: InfoTipProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          haptics.tick();
          setOpen(true);
        }}
        aria-label={ariaLabel || `Info: ${title}`}
        title={title}
        className={`tactile-press inline-flex shrink-0 items-center justify-center rounded-full border border-[#0B234A]/18 bg-white/45 text-[#0B234A]/70 transition-colors hover:bg-white/75 hover:text-[#07142B] dark:border-sky-300/22 dark:bg-white/[0.08] dark:text-sky-200/80 dark:hover:bg-white/[0.14] dark:hover:text-white ${
          size === 'sm' ? 'h-6 w-6' : 'h-[18px] w-[18px]'
        } ${className}`}
      >
        <Info className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-3 w-3'} />
      </button>

      <CrystalSheet
        open={open}
        onClose={() => setOpen(false)}
        zIndexClass="z-[95]"
        maxWidthClass="max-w-xs"
      >
        <div className="space-y-2.5 text-center sm:text-left">
          <div className="flex items-center justify-center gap-2 sm:justify-start">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-blue-700 dark:bg-cyan-400/20 dark:text-cyan-300">
              <Info className="h-3.5 w-3.5" />
            </span>
            <h3 className="text-sm font-extrabold text-[#07142B] dark:text-white">
              {title}
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-[#0B234A]/80 dark:text-sky-100/82">
            {text}
          </p>
          <button
            type="button"
            onClick={() => {
              haptics.tick();
              setOpen(false);
            }}
            className="ios-glass-control tactile-press mt-1 min-h-[38px] w-full rounded-full text-xs font-bold text-[#07142B] dark:text-white"
          >
            Got it
          </button>
        </div>
      </CrystalSheet>
    </>
  );
});
