import { Check, Inbox, RotateCcw } from 'lucide-react';
import { ReactNode, useRef, useState } from 'react';
import { haptics } from '../utils/haptics';

interface SwipeableSessionRowProps {
  children: ReactNode;
  isDone?: boolean;
  onSwipeComplete?: () => void;
  onSwipeQueue?: () => void;
  disabled?: boolean;
  className?: string;
}

const SWIPE_THRESHOLD = 68;
const MAX_PULL = 104;

export function SwipeableSessionRow({
  children,
  isDone = false,
  onSwipeComplete,
  onSwipeQueue,
  disabled = false,
  className = '',
}: SwipeableSessionRowProps) {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    pointerId: number;
    lockedAxis: 'x' | 'y' | null;
    triggeredTick: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const canSwipeRight = Boolean(!disabled && onSwipeComplete);
  const canSwipeLeft = Boolean(!disabled && onSwipeQueue);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (disabled || (!canSwipeRight && !canSwipeLeft)) return;
    const t = e.touches[0];
    if (!t) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('input, textarea, select, [data-no-swipe="true"]')) return;
    dragRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      pointerId: -1,
      lockedAxis: null,
      triggeredTick: false,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - st.startX;
    const dy = t.clientY - st.startY;

    if (!st.lockedAxis) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        st.lockedAxis = 'y';
        return;
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        st.lockedAxis = 'x';
        setDragging(true);
      } else {
        return;
      }
    }

    if (st.lockedAxis !== 'x') return;
    if (dx > 0 && !canSwipeRight) return;
    if (dx < 0 && !canSwipeLeft) return;

    const clamped =
      Math.sign(dx) * Math.min(MAX_PULL, Math.abs(dx) <= 72 ? Math.abs(dx) : 72 + (Math.abs(dx) - 72) * 0.35);
    setOffsetX(clamped);

    if (!st.triggeredTick && Math.abs(clamped) >= SWIPE_THRESHOLD) {
      st.triggeredTick = true;
      haptics.tick();
    } else if (st.triggeredTick && Math.abs(clamped) < SWIPE_THRESHOLD) {
      st.triggeredTick = false;
    }
  };

  const finishSwipe = () => {
    const st = dragRef.current;
    dragRef.current = null;
    if (!st || st.lockedAxis !== 'x') {
      setDragging(false);
      if (offsetX !== 0) setOffsetX(0);
      return;
    }

    const finalX = offsetX;
    setDragging(false);
    setOffsetX(0);

    if (Math.abs(finalX) > 16) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 220);
    }

    if (finalX >= SWIPE_THRESHOLD && onSwipeComplete) {
      haptics.success();
      onSwipeComplete();
    } else if (finalX <= -SWIPE_THRESHOLD && onSwipeQueue) {
      haptics.tap();
      onSwipeQueue();
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const revealOpacity = Math.min(1, Math.abs(offsetX) / (SWIPE_THRESHOLD * 0.85));
  const isRightActive = offsetX > 6;
  const isLeftActive = offsetX < -6;

  return (
    <div
      data-no-tab-swipe="true"
      className={`relative overflow-hidden rounded-[26px] touch-pan-y ${className}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={finishSwipe}
      onTouchCancel={finishSwipe}
      onClickCapture={handleClickCapture}
    >
      {/* Revealed action backdrop */}
      {isRightActive && (
        <div
          style={{ opacity: revealOpacity }}
          className={`pointer-events-none absolute inset-0 flex items-center justify-start rounded-[26px] px-5 ${
            isDone
              ? 'bg-gradient-to-r from-sky-500/85 to-blue-500/70 text-white'
              : 'bg-gradient-to-r from-emerald-500/90 to-teal-500/75 text-white'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide">
            {isDone ? <RotateCcw className="h-4 w-4" /> : <Check className="h-4 w-4 stroke-[3]" />}
            <span>{isDone ? 'Undo' : 'Done'}</span>
          </span>
        </div>
      )}

      {isLeftActive && (
        <div
          style={{ opacity: revealOpacity }}
          className="pointer-events-none absolute inset-0 flex items-center justify-end rounded-[26px] bg-gradient-to-l from-amber-500/90 to-orange-500/75 px-5 text-white"
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide">
            <span>Queue</span>
            <Inbox className="h-4 w-4" />
          </span>
        </div>
      )}

      <div
        style={{
          transform: offsetX !== 0 ? `translate3d(${offsetX.toFixed(1)}px, 0, 0)` : undefined,
          transition: dragging ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: dragging || offsetX !== 0 ? 'transform' : undefined,
        }}
      >
        {children}
      </div>
    </div>
  );
}
