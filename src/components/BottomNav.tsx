import {
  ComponentType,
  memo,
  PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { TabId } from '../types';
import { haptics } from '../utils/haptics';
import {
  CrystalHomeIcon,
  CrystalMissedIcon,
  CrystalPapersIcon,
  CrystalPlannerIcon,
  CrystalTimetableIcon,
} from './CrystalIcons';

interface BottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  badges?: Partial<Record<TabId, number>>;
}

const NAV_ITEMS: {
  id: TabId;
  label: string;
  icon: ComponentType<{ active?: boolean; className?: string }>;
}[] = [
  { id: 'day', label: 'Home', icon: CrystalHomeIcon },
  { id: 'timetable', label: 'Timetable', icon: CrystalTimetableIcon },
  { id: 'planner', label: 'Series', icon: CrystalPlannerIcon },
  { id: 'missed', label: 'Missed', icon: CrystalMissedIcon },
  { id: 'papers', label: 'Papers', icon: CrystalPapersIcon },
];

export const BottomNav = memo(function BottomNav({
  activeTab,
  onSelectTab,
  badges = {},
}: BottomNavProps) {
  const activeIdx = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === activeTab),
  );

  const navRef = useRef<HTMLElement>(null);
  const capsuleRef = useRef<HTMLDivElement>(null);
  const prevIdxRef = useRef<number>(activeIdx);
  const scrubRef = useRef<{
    active: boolean;
    startX: number;
    scrubbing: boolean;
    lastHoverIdx: number;
  }>({ active: false, startX: 0, scrubbing: false, lastHoverIdx: activeIdx });

  const [glidePulse, setGlidePulse] = useState(0);
  const [stretching, setStretching] = useState(false);

  // Morphing water-droplet elongation whenever active tab changes
  useEffect(() => {
    if (prevIdxRef.current === activeIdx) return;
    prevIdxRef.current = activeIdx;
    setStretching(true);
    setGlidePulse((p) => p + 1);
    const t = window.setTimeout(() => setStretching(false), 210);
    return () => window.clearTimeout(t);
  }, [activeIdx]);

  const idxFromClientX = (clientX: number): number => {
    const nav = navRef.current;
    if (!nav) return activeIdx;
    const rect = nav.getBoundingClientRect();
    const innerLeft = rect.left + 6;
    const innerWidth = Math.max(1, rect.width - 12);
    const ratio = Math.max(0, Math.min(0.9999, (clientX - innerLeft) / innerWidth));
    return Math.min(NAV_ITEMS.length - 1, Math.floor(ratio * NAV_ITEMS.length));
  };

  const handleNavPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    scrubRef.current = {
      active: true,
      startX: e.clientX,
      scrubbing: false,
      lastHoverIdx: activeIdx,
    };
  };

  const handleNavPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const st = scrubRef.current;
    if (!st.active) return;
    const dx = e.clientX - st.startX;
    if (!st.scrubbing) {
      if (Math.abs(dx) < 10) return;
      st.scrubbing = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
      if (capsuleRef.current) {
        capsuleRef.current.style.transition = 'transform 45ms linear';
      }
    }

    const nav = navRef.current;
    if (!nav || !capsuleRef.current) return;
    const rect = nav.getBoundingClientRect();
    const innerLeft = rect.left + 6;
    const innerWidth = Math.max(1, rect.width - 12);
    const colWidth = innerWidth / NAV_ITEMS.length;
    const rawSlotFloat = (e.clientX - innerLeft - colWidth * 0.5) / Math.max(1, colWidth);
    const clampedPct = Math.max(0, Math.min(NAV_ITEMS.length - 1, rawSlotFloat)) * 100;
    capsuleRef.current.style.transform = `translate3d(${clampedPct.toFixed(2)}%, 0, 0) scale(1.12, 0.90)`;

    const hoverIdx = idxFromClientX(e.clientX);
    if (hoverIdx !== st.lastHoverIdx) {
      st.lastHoverIdx = hoverIdx;
      const nextItem = NAV_ITEMS[hoverIdx];
      if (nextItem && nextItem.id !== activeTab) {
        haptics.tick();
        onSelectTab(nextItem.id);
      }
    }
  };

  const endScrub = () => {
    const st = scrubRef.current;
    if (!st.active) return;
    const wasScrubbing = st.scrubbing;
    scrubRef.current.active = false;
    scrubRef.current.scrubbing = false;
    if (capsuleRef.current) {
      capsuleRef.current.style.transition = '';
      if (wasScrubbing) {
        capsuleRef.current.style.transform = `translate3d(${activeIdx * 100}%, 0, 0) scale(1, 1)`;
      }
    }
  };

  return (
    <div className="pointer-events-none fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 z-40">
      <nav
        ref={navRef}
        aria-label="Primary navigation"
        onPointerDown={handleNavPointerDown}
        onPointerMove={handleNavPointerMove}
        onPointerUp={endScrub}
        onPointerCancel={endScrub}
        className="ios-glass-dock ios-glass-prism-rim pointer-events-auto relative mx-auto grid h-[64px] max-w-xl touch-pan-y select-none grid-cols-5 items-center rounded-full px-1.5 py-1 sm:h-[68px]"
      >
        {/* Dynamic Morphing Refractive Liquid Droplet Capsule */}
        <div
          ref={capsuleRef}
          aria-hidden="true"
          style={{
            transform: stretching
              ? `translate3d(${activeIdx * 100}%, 0, 0) scale(1.22, 0.88)`
              : `translate3d(${activeIdx * 100}%, 0, 0) scale(1, 1)`,
            transition:
              'transform 400ms cubic-bezier(0.26, 1.32, 0.44, 1)',
          }}
          className="pointer-events-none absolute bottom-1.5 left-1.5 top-1.5 w-[calc((100%-12px)/5)] px-0.5 will-change-transform"
        >
          <div
            className="relative flex h-full w-full flex-col items-center overflow-hidden rounded-full border border-white/95 bg-gradient-to-b from-white/95 via-cyan-50/76 to-emerald-50/52 shadow-[inset_0_2.5px_0_rgba(255,255,255,1),inset_0_-2.5px_4px_rgba(14,165,233,0.16)] dark:border-cyan-300/60 dark:from-cyan-400/38 dark:via-sky-500/26 dark:to-emerald-500/20 dark:shadow-[inset_0_2.5px_0_rgba(224,247,254,0.58),inset_0_-2.5px_4px_rgba(16,185,129,0.22)]"
            style={{ boxShadow: '0 10px 26px var(--studio-accent-glow)' }}
          >
            <span className="pointer-events-none absolute inset-x-1.5 top-0.5 h-1/2 rounded-full bg-gradient-to-b from-white/55 to-transparent dark:from-white/18" />
            {/* Gliding water specular highlight on every tab switch */}
            {glidePulse > 0 && (
              <span
                key={glidePulse}
                className="animate-droplet-glint pointer-events-none absolute inset-y-0 left-0 w-2/3 bg-gradient-to-r from-transparent via-white/75 to-transparent dark:via-cyan-200/50"
              />
            )}
            {/* Tri-Science Prism Accent Filament along top capsule arc */}
            <span
              className="relative z-10 mt-[3px] h-[3px] w-9 rounded-full"
              style={{
                background: 'linear-gradient(90deg, #10B981 0%, #22D3EE 52%, #F59E0B 100%)',
                boxShadow: '0 0 10px rgba(34, 211, 238, 0.72)',
              }}
            />
          </div>
        </div>

        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          const badgeCount = badges[id] ?? 0;

          return (
            <button
              key={id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => {
                if (activeTab !== id) {
                  haptics.tick();
                  onSelectTab(id);
                }
              }}
              className={`tactile-press relative z-10 flex h-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 pt-1 transition-colors duration-200 ${
                isActive
                  ? 'text-[#07142B] dark:text-white'
                  : 'text-[#0B234A]/68 hover:bg-white/25 hover:text-[#07142B] dark:text-sky-100/72 dark:hover:bg-white/8 dark:hover:text-white'
              }`}
            >
              <span
                style={{
                  transition: 'transform 380ms cubic-bezier(0.32, 1.44, 0.56, 1), opacity 200ms ease',
                }}
                className={`relative flex items-center justify-center ${
                  isActive ? '-translate-y-[2.5px] scale-[1.15]' : 'scale-95 opacity-80'
                }`}
              >
                <Icon active={isActive} className="h-[20px] w-[20px]" />
                {badgeCount > 0 && (
                  <span
                    className={`tabular-nums absolute -right-2.5 -top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full px-1 text-[8px] font-bold text-white shadow-sm ${
                      id === 'missed'
                        ? 'bg-amber-500'
                        : id === 'papers'
                          ? 'bg-sky-600'
                          : 'bg-emerald-600'
                    }`}
                  >
                    {badgeCount > 9 ? '9+' : badgeCount}
                  </span>
                )}
              </span>

              <span
                className={`max-w-full truncate text-[10px] tracking-tight whitespace-nowrap transition-opacity duration-200 sm:text-[10.5px] ${
                  isActive ? 'font-bold opacity-100' : 'font-medium opacity-75'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
});
