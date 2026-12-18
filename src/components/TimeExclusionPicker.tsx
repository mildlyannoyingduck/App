import { Clock, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { TimeExclusionWindow } from '../types';
import { haptics } from '../utils/haptics';
import { formatTime12h } from '../utils/timeUtils';
import { GlassTimePicker } from './GlassTimePicker';

interface TimeExclusionPreset {
  id: string;
  label: string;
  rangeHint: string;
  startTime: string;
  endTime: string;
}

const EXCLUSION_PRESETS: TimeExclusionPreset[] = [
  { id: 'sleep', label: 'Sleep', rangeHint: '12–6a', startTime: '00:00', endTime: '06:00' },
  { id: 'morning', label: 'Morning', rangeHint: '6a–12p', startTime: '06:00', endTime: '12:00' },
  { id: 'afternoon', label: 'Afternoon', rangeHint: '12–6p', startTime: '12:00', endTime: '18:00' },
  { id: 'evening', label: 'Evening', rangeHint: '6–10p', startTime: '18:00', endTime: '22:00' },
  { id: 'late', label: 'Late Night', rangeHint: '10p–12a', startTime: '22:00', endTime: '00:00' },
];

interface TimeExclusionPickerProps {
  value: TimeExclusionWindow[];
  onChange: (next: TimeExclusionWindow[]) => void;
  title?: string;
}

export function TimeExclusionPicker({
  value,
  onChange,
  title = 'Exclude Times · Tap to block from suggestions',
}: TimeExclusionPickerProps) {
  const [customOpen, setCustomOpen] = useState(false);
  const [customStart, setCustomStart] = useState('14:00');
  const [customEnd, setCustomEnd] = useState('16:00');
  const [clockSide, setClockSide] = useState<'start' | 'end' | null>(null);

  const togglePreset = (preset: TimeExclusionPreset) => {
    haptics.tick();
    const exists = value.some(
      (w) => w.startTime === preset.startTime && w.endTime === preset.endTime,
    );
    if (exists) {
      onChange(
        value.filter(
          (w) => !(w.startTime === preset.startTime && w.endTime === preset.endTime),
        ),
      );
    } else {
      onChange([
        ...value,
        {
          id: `preset-${preset.id}-${Date.now()}`,
          label: preset.label,
          startTime: preset.startTime,
          endTime: preset.endTime,
        },
      ]);
    }
  };

  const handleAddCustom = () => {
    if (customStart === customEnd) return;
    const dup = value.some(
      (w) => w.startTime === customStart && w.endTime === customEnd,
    );
    if (dup) {
      setCustomOpen(false);
      return;
    }
    haptics.success();
    onChange([
      ...value,
      {
        id: `custom-${Date.now()}`,
        startTime: customStart,
        endTime: customEnd,
      },
    ]);
    setCustomOpen(false);
  };

  const customWindows = value.filter(
    (w) => !EXCLUSION_PRESETS.some((p) => p.startTime === w.startTime && p.endTime === w.endTime),
  );

  return (
    <div className="ios-glass-control rounded-[20px] p-2.5">
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-[10.5px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
          {title}
        </span>
        <div className="flex items-center gap-2">
          {value.length > 0 && (
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                onChange([]);
              }}
              className="text-[10.5px] font-semibold text-blue-600 dark:text-cyan-300"
            >
              Clear ({value.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              haptics.tick();
              setCustomOpen((v) => !v);
            }}
            className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors ${
              customOpen
                ? 'bg-blue-600 text-white dark:bg-blue-500'
                : 'bg-blue-500/12 text-blue-700 dark:bg-cyan-400/15 dark:text-cyan-200'
            }`}
          >
            <Plus className="h-2.5 w-2.5" />
            <span>Custom</span>
          </button>
        </div>
      </div>

      {/* 5 Quick Window Presets */}
      <div className="mt-1.5 flex flex-wrap gap-1">
        {EXCLUSION_PRESETS.map((preset) => {
          const active = value.some(
            (w) => w.startTime === preset.startTime && w.endTime === preset.endTime,
          );
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => togglePreset(preset)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition-all ${
                active
                  ? 'border-rose-500/50 bg-rose-500/18 text-rose-800 line-through dark:border-rose-400/50 dark:text-rose-200'
                  : 'ios-glass-tile border-transparent text-[#0B234A]/80 dark:text-sky-100/85'
              }`}
            >
              <span>{preset.label}</span>
              <span className="tabular-nums text-[9.5px] opacity-70">{preset.rangeHint}</span>
            </button>
          );
        })}
      </div>

      {/* Custom Time Window Builder */}
      {customOpen && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-2xl border border-blue-500/25 bg-blue-500/8 p-2 dark:border-cyan-400/25 dark:bg-cyan-950/30">
          <button
            type="button"
            onClick={() => setClockSide('start')}
            className="ios-glass-tile inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold text-[#07142B] dark:text-white"
          >
            <Clock className="h-3 w-3 text-blue-600 dark:text-cyan-300" />
            <span className="tabular-nums">{formatTime12h(customStart)}</span>
          </button>
          <span className="text-[10.5px] font-bold text-[#0B234A]/60 dark:text-sky-200/65">to</span>
          <button
            type="button"
            onClick={() => setClockSide('end')}
            className="ios-glass-tile inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold text-[#07142B] dark:text-white"
          >
            <Clock className="h-3 w-3 text-blue-600 dark:text-cyan-300" />
            <span className="tabular-nums">{formatTime12h(customEnd)}</span>
          </button>
          <button
            type="button"
            disabled={customStart === customEnd}
            onClick={handleAddCustom}
            className="ml-auto rounded-full bg-rose-600 px-3 py-1 text-[10.5px] font-bold text-white shadow-sm disabled:opacity-40"
          >
            Block Window
          </button>
        </div>
      )}

      {/* Custom Blocked Ranges List */}
      {customWindows.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {customWindows.map((w) => (
            <span
              key={w.id}
              className="inline-flex items-center gap-1 rounded-full border border-rose-500/45 bg-rose-500/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-rose-800 dark:text-rose-200"
            >
              <span className="tabular-nums">
                {formatTime12h(w.startTime)} – {formatTime12h(w.endTime)}
              </span>
              <button
                type="button"
                aria-label={`Remove excluded window ${w.startTime} to ${w.endTime}`}
                onClick={() => {
                  haptics.tick();
                  onChange(value.filter((item) => item.id !== w.id));
                }}
                className="inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-rose-500/25"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {clockSide && (
        <GlassTimePicker
          open={true}
          zIndexClass="z-[98]"
          label={clockSide === 'start' ? 'Exclude From' : 'Exclude Until'}
          value={clockSide === 'start' ? customStart : customEnd}
          onChange={(nextVal) => {
            if (clockSide === 'start') setCustomStart(nextVal);
            else setCustomEnd(nextVal);
          }}
          onClose={() => setClockSide(null)}
        />
      )}
    </div>
  );
}
