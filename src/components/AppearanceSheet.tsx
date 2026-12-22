import {
  Check,
  Copy,
  Download,
  Droplets,
  HardDriveDownload,
  Lock,
  Palette,
  Share2,
  ShieldCheck,
  Sparkles,
  SunMoon,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { ChangeEvent, memo, useRef, useState } from 'react';
import {
  exportNativeBackupFile,
  isNativeAndroidApp,
  shareNativeBackup,
} from '../native/thisWeekBridge';
import {
  AppearanceStudioConfig,
  CompletionFxMode,
  LeagueId,
  ProgressionState,
} from '../types';
import { haptics } from '../utils/haptics';
import {
  ACCENT_PRESETS,
  AURORA_THEMES,
  CREST_FRAMES,
  DEFAULT_STUDIO_CONFIG,
  getLeagueSpec,
  isLeagueAtLeast,
  PARTICLE_MODES,
  resolveEffectiveStudio,
  RING_SKINS,
  SUBJECT_PALETTES,
} from '../utils/progressionEngine';
import { DEFAULT_KIND_ICONS } from '../data/previewData';
import { CUSTOM_KIND_PRESETS, CustomGlyphIcon } from './CrystalIcons';
import { CrystalSheet, InfoTip, LiquidSegmentedControl, LiquidSwitch } from './FluidControls';
import { LeagueCrest } from './LeagueCrest';
import {
  CHECKED_TREATMENT_OPTIONS,
  CHECKLIST_STYLE_OPTIONS,
} from './SeriesSessionPrimitives';
import { VaultObjectArt } from './VaultObjectArt';

interface AppearanceSheetProps {
  open: boolean;
  transparency: number;
  onChangeTransparency: (val: number) => void;
  calmBackdrop: boolean;
  onToggleCalmBackdrop: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  currentLeague: LeagueId;
  progression?: ProgressionState;
  studio: AppearanceStudioConfig;
  onChangeStudio: (next: AppearanceStudioConfig) => void;
  missingPermCount: number;
  onOpenPermissions: () => void;
  onExportBackupJson: () => string;
  onImportBackupJson: (rawJson: string) => { ok: boolean; message: string };
  onClose: () => void;
}

const TRANSPARENCY_PRESETS = [
  { val: 0, label: '0% Solid' },
  { val: 40, label: '40% Soft' },
  { val: 72, label: '72% Frost' },
  { val: 100, label: '100% Clear' },
];

export const AppearanceSheet = memo(function AppearanceSheet({
  open,
  transparency,
  onChangeTransparency,
  calmBackdrop,
  onToggleCalmBackdrop,
  isDark,
  onToggleTheme,
  currentLeague,
  progression,
  studio,
  onChangeStudio,
  missingPermCount,
  onOpenPermissions,
  onExportBackupJson,
  onImportBackupJson,
  onClose,
}: AppearanceSheetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [section, setSection] = useState<'studio' | 'backup'>('studio');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [backupStatus, setBackupStatus] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const leagueSpec = getLeagueSpec(currentLeague);
  const effectiveStudio = resolveEffectiveStudio(studio, currentLeague, progression);
  const activeAccent =
    ACCENT_PRESETS.find((a) => a.id === effectiveStudio.accentPreset) ?? ACCENT_PRESETS[0];
  const activeRing = RING_SKINS.find((r) => r.id === effectiveStudio.ringSkin) ?? RING_SKINS[0];
  const activeAurora =
    AURORA_THEMES.find((a) => a.id === effectiveStudio.auroraTheme) ?? AURORA_THEMES[0];
  const previewOrb1 =
    effectiveStudio.auroraTheme === 'custom'
      ? (effectiveStudio.customOrb1Hex ?? activeAurora.orb1)
      : activeAurora.orb1;
  const previewOrb2 =
    effectiveStudio.auroraTheme === 'custom'
      ? (effectiveStudio.customOrb2Hex ?? activeAurora.orb2)
      : activeAurora.orb2;
  const previewBg =
    effectiveStudio.auroraTheme === 'custom'
      ? isDark
        ? (effectiveStudio.customBgHex ?? activeAurora.darkBg)
        : activeAurora.lightBg
      : isDark
        ? activeAurora.darkBg
        : activeAurora.lightBg;
  const previewRingStops =
    effectiveStudio.ringSkin === 'classic'
      ? { stop1: activeAccent.primaryHex, stop2: activeAccent.secondaryHex }
      : { stop1: activeRing.stop1, stop2: activeRing.stop3 };

  const handleSaveBackupFile = async () => {
    haptics.success();
    const json = onExportBackupJson();
    const todayStamp = new Date().toISOString().slice(0, 10);
    const fileName = `ThisWeek-Backup-${todayStamp}.json`;

    if (isNativeAndroidApp()) {
      const nativeRes = await exportNativeBackupFile(fileName, json);
      if (nativeRes?.ok) {
        setBackupStatus({
          tone: 'ok',
          text: `Saved to ${nativeRes.savedPath ?? 'Downloads/ThisWeek/' + fileName}`,
        });
        return;
      }
    }

    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupStatus({
        tone: 'ok',
        text: `Downloaded ${fileName}`,
      });
    } catch {
      setBackupStatus({
        tone: 'err',
        text: 'File download blocked here — use Share or Copy Code below.',
      });
    }
  };

  const handleShareBackup = async () => {
    haptics.tap();
    const json = onExportBackupJson();
    const todayStamp = new Date().toISOString().slice(0, 10);
    const ok = await shareNativeBackup(`ThisWeek-Backup-${todayStamp}.json`, json);
    if (ok) {
      setBackupStatus({ tone: 'ok', text: 'Opened system Share / Save sheet.' });
    } else {
      setBackupStatus({
        tone: 'err',
        text: 'Share unavailable — use Save .json or Copy Code.',
      });
    }
  };

  const handleCopyCode = async () => {
    haptics.tick();
    try {
      const json = onExportBackupJson();
      await navigator.clipboard.writeText(json);
      setCopiedCode(true);
      setBackupStatus({
        tone: 'ok',
        text: 'Backup JSON copied to clipboard.',
      });
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setBackupStatus({
        tone: 'err',
        text: 'Clipboard unavailable — use Save .json or Share instead.',
      });
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const res = onImportBackupJson(content);
      if (res.ok) haptics.success();
      setBackupStatus({ tone: res.ok ? 'ok' : 'err', text: res.message });
    };
    reader.onerror = () => {
      setBackupStatus({ tone: 'err', text: 'Could not read that backup file.' });
    };
    reader.readAsText(file);
  };

  const handlePasteRestore = () => {
    const res = onImportBackupJson(pasteText.trim());
    if (res.ok) {
      haptics.success();
      setPasteText('');
      setPasteOpen(false);
    }
    setBackupStatus({ tone: res.ok ? 'ok' : 'err', text: res.message });
  };

  return (
    <CrystalSheet
      open={open}
      onClose={onClose}
      zIndexClass="z-[70]"
      maxWidthClass="max-w-lg"
      scrimClassName="bg-transparent sm:bg-[#061A4A]/10"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={`text-xs font-semibold ${leagueSpec.textClass}`}>
            {leagueSpec.name} Studio · Progression Cosmetics &amp; Real Saves
          </p>
          <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-[#07142B] dark:text-white">
            Appearance &amp; Backup
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close appearance and backup"
          className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full text-[#07142B] dark:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Appearance vs Backup Tabs */}
      <LiquidSegmentedControl
        options={[
          { id: 'studio', label: 'Appearance' },
          { id: 'backup', label: 'Backup' },
        ]}
        value={section}
        onChange={(val) => setSection(val)}
        size="md"
        className="mt-3"
      />

      {section === 'studio' ? (
        <div className="mt-3 space-y-3">
          {/* Live Studio Preview Card */}
          <div
            className="ios-glass-hero relative overflow-hidden rounded-[26px] p-3.5"
            style={{
              backgroundImage: `radial-gradient(circle at 12% 18%, ${previewOrb1} 0%, transparent 55%), radial-gradient(circle at 88% 82%, ${previewOrb2} 0%, transparent 55%)`,
              backgroundColor:
                effectiveStudio.auroraTheme !== 'sapphire' ? previewBg : undefined,
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 48 48" className="h-full w-full -rotate-90" aria-hidden="true">
                    <defs>
                      <linearGradient id="studioPrevRing" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor={previewRingStops.stop1} />
                        <stop offset="100%" stopColor={previewRingStops.stop2} />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="24"
                      cy="24"
                      r="19"
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity="0.16"
                      strokeWidth="4.5"
                    />
                    <circle
                      cx="24"
                      cy="24"
                      r="19"
                      fill="none"
                      stroke="url(#studioPrevRing)"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray={119.4}
                      strokeDashoffset={26}
                    />
                  </svg>
                  <span className="tabular-nums absolute text-[10px] font-extrabold text-[#07142B] dark:text-white">
                    78%
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <LeagueCrest
                      league={currentLeague}
                      frame={effectiveStudio.crestFrame}
                      size="xs"
                    />
                    <span className="truncate text-xs font-extrabold text-[#07142B] dark:text-white">
                      Kithnuka
                    </span>
                    {progression?.equippedArtifact && (
                      <VaultObjectArt artifactId={progression.equippedArtifact} size="xs" />
                    )}
                    {(effectiveStudio.customTitle ?? '').trim() && (
                      <span className="studio-accent-text truncate text-[10.5px] font-bold">
                        · {(effectiveStudio.customTitle ?? '').trim()}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span className="ios-glass-subj-bio rounded-full px-2.5 py-0.5 text-[9.5px] font-bold text-emerald-800 dark:text-emerald-200">
                      Bio · Palette Preview
                    </span>
                  </div>
                </div>
              </div>

              <span className="studio-accent-bg shrink-0 rounded-full px-3 py-1.5 text-[10px] font-bold text-white">
                {activeAccent.label}
              </span>
            </div>
          </div>

          {/* 0–100% Transparency Slider */}
          <div className="ios-glass-control rounded-[24px] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#07142B] dark:text-white">
                <Droplets className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
                <span>Card Transparency</span>
              </span>
              <span className="tabular-nums text-sm font-bold text-blue-700 dark:text-cyan-300">
                {transparency}%
              </span>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <span className="text-[10px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
                Solid
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={transparency}
                aria-label="Adjust card transparency"
                onInput={(e) => onChangeTransparency(Number((e.target as HTMLInputElement).value))}
                onChange={(e) => onChangeTransparency(Number(e.target.value))}
                className="h-3 w-full cursor-pointer accent-blue-600 dark:accent-cyan-400"
              />
              <span className="text-[10px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
                Clear
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-4 gap-1.5">
              {TRANSPARENCY_PRESETS.map((p) => (
                <button
                  key={p.val}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    onChangeTransparency(p.val);
                  }}
                  className={`min-h-[34px] rounded-full px-2 text-[10.5px] font-semibold ${
                    Math.abs(transparency - p.val) <= 2
                      ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                      : 'bg-blue-500/12 text-[#0B234A]/80 dark:text-sky-100/85'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tier 1+: Accent Glows + Custom Greeting Title (Silver+) */}
          <div className="ios-glass-control rounded-[24px] p-4">
            <p className="text-xs font-semibold text-[#07142B] dark:text-white">
              Accent Glows
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ACCENT_PRESETS.map((acc) => {
                const unlocked = isLeagueAtLeast(currentLeague, acc.requiredLeague);
                const selected = studio.accentPreset === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => {
                      haptics.tick();
                      onChangeStudio({ ...studio, accentPreset: acc.id });
                    }}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold transition-colors disabled:opacity-45 ${
                      selected
                        ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                        : 'ios-glass-tile text-[#07142B] dark:text-sky-100'
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${acc.swatchClass}`} />
                    <span>{acc.label}</span>
                    {!unlocked && <Lock className="h-3 w-3 opacity-75" />}
                  </button>
                );
              })}
            </div>

            {/* Silver+: Custom Scholar Title */}
            <div className="mt-3 border-t border-blue-950/10 pt-3 dark:border-white/10">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-[#07142B] dark:text-white">
                  Custom Dashboard Title
                </label>
                {!isLeagueAtLeast(currentLeague, 'silver') && (
                  <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-300">
                    Unlocks at Silver
                  </span>
                )}
              </div>
              <input
                type="text"
                disabled={!isLeagueAtLeast(currentLeague, 'silver')}
                value={studio.customTitle ?? ''}
                onChange={(e) => onChangeStudio({ ...studio, customTitle: e.target.value })}
                placeholder={isLeagueAtLeast(currentLeague, 'silver') ? 'e.g. BioScholar, Rank #1' : 'Reach Silver Scholar to customize'}
                className="ios-glass-tile mt-1.5 min-h-[36px] w-full rounded-full px-3.5 text-xs text-[#07142B] placeholder:text-[#0B234A]/45 focus:outline-none disabled:opacity-50 dark:text-white dark:placeholder:text-sky-200/45"
              />
            </div>
          </div>

          {/* Gold+: Subject Glow Palettes */}
          <div className="ios-glass-control rounded-[24px] p-4">
            <p className="text-xs font-semibold text-[#07142B] dark:text-white">
              Subject Card Glows (Gold+)
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {SUBJECT_PALETTES.map((pal) => {
                const unlocked = isLeagueAtLeast(currentLeague, pal.requiredLeague);
                const selected = studio.subjectPalette === pal.id;
                return (
                  <button
                    key={pal.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => {
                      haptics.tick();
                      onChangeStudio({ ...studio, subjectPalette: pal.id });
                    }}
                    className={`rounded-[18px] p-2.5 text-left transition-colors disabled:opacity-45 ${
                      selected
                        ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                        : 'ios-glass-tile text-[#07142B] dark:text-sky-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold">{pal.label}</span>
                      {!unlocked && <Lock className="h-3 w-3 opacity-75" />}
                    </div>
                    <p className="mt-0.5 truncate text-[9.5px] opacity-80">{pal.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Platinum+: Aurora Atmosphere Engine */}
          <div className="ios-glass-control rounded-[24px] p-4">
            <p className="text-xs font-semibold text-[#07142B] dark:text-white">
              Aurora Atmosphere Presets (Platinum → Apex)
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {AURORA_THEMES.map((aur) => {
                const unlocked = isLeagueAtLeast(currentLeague, aur.requiredLeague);
                const selected = studio.auroraTheme === aur.id;
                return (
                  <button
                    key={aur.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => {
                      haptics.tick();
                      onChangeStudio({ ...studio, auroraTheme: aur.id });
                    }}
                    className={`flex items-center justify-between gap-2 rounded-[18px] px-3 py-2 text-left text-[11px] font-semibold transition-colors disabled:opacity-45 ${
                      selected
                        ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                        : 'ios-glass-tile text-[#07142B] dark:text-sky-100'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/50"
                        style={{
                          background: `linear-gradient(135deg, ${aur.orb1}, ${aur.orb2})`,
                        }}
                      />
                      <span className="truncate">{aur.label}</span>
                    </span>
                    {!unlocked && <Lock className="h-3 w-3 shrink-0 opacity-75" />}
                  </button>
                );
              })}
            </div>

            {/* Apex Custom Theme Forge Color Pickers */}
            {studio.auroraTheme === 'custom' && isLeagueAtLeast(currentLeague, 'apex') && (
              <div className="mt-3 grid grid-cols-4 gap-2 border-t border-blue-950/10 pt-3 dark:border-white/10">
                {(
                  [
                    { key: 'customBgHex', label: 'Backdrop' },
                    { key: 'customOrb1Hex', label: 'Orb 1' },
                    { key: 'customOrb2Hex', label: 'Orb 2' },
                    { key: 'customRimHex', label: 'Rim' },
                  ] as const
                ).map((item) => (
                  <label key={item.key} className="flex flex-col items-center gap-1 text-[10px] font-semibold">
                    <input
                      type="color"
                      value={studio[item.key] ?? DEFAULT_STUDIO_CONFIG[item.key]}
                      onChange={(e) =>
                        onChangeStudio({ ...studio, [item.key]: e.target.value })
                      }
                      className="h-8 w-full cursor-pointer rounded-full border border-white/40 bg-transparent"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Diamond & Apex Crazy Visual FX */}
          <div className="ios-glass-control rounded-[24px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex items-center gap-1.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07142B] dark:text-white">
                  <Sparkles className="h-3.5 w-3.5 text-cyan-500" />
                  <span>Prism Card Rims</span>
                </p>
                <InfoTip
                  title="Prism Card Rims"
                  text={
                    isLeagueAtLeast(currentLeague, 'diamond')
                      ? 'Adds holographic edge refraction around liquid-glass cards.'
                      : 'Unlocks at Diamond Sovereign league.'
                  }
                />
              </div>
              <LiquidSwitch
                checked={studio.prismBorders && isLeagueAtLeast(currentLeague, 'diamond')}
                onToggle={() => {
                  if (!isLeagueAtLeast(currentLeague, 'diamond')) return;
                  onChangeStudio({ ...studio, prismBorders: !studio.prismBorders });
                }}
                ariaLabel="Toggle iridescent prism rims"
              />
            </div>

            <div className="border-t border-blue-950/10 pt-2.5 dark:border-white/10">
              <p className="text-[11px] font-semibold text-[#07142B] dark:text-white">
                Live Atmosphere Particles (Diamond → Apex)
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {PARTICLE_MODES.map((pm) => {
                  const unlocked = isLeagueAtLeast(currentLeague, pm.requiredLeague);
                  const selected = studio.liveParticles === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => {
                        haptics.tick();
                        onChangeStudio({ ...studio, liveParticles: pm.id });
                      }}
                      className={`inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 text-[11px] font-semibold disabled:opacity-45 ${
                        selected
                          ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                          : 'ios-glass-tile text-[#07142B] dark:text-sky-100'
                      }`}
                    >
                      <span>{pm.label}</span>
                      {!unlocked && <Lock className="h-3 w-3 opacity-75" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-blue-950/10 pt-2.5 dark:border-white/10">
              <p className="text-[11px] font-semibold text-[#07142B] dark:text-white">
                Completion FX (Diamond+)
              </p>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'ripple', label: 'Ripple' },
                    { id: 'burst', label: 'Crystal Burst' },
                    { id: 'aurora', label: 'Aurora Flash' },
                  ] as Array<{ id: CompletionFxMode; label: string }>
                ).map((fx) => {
                  const unlocked =
                    fx.id === 'ripple' || isLeagueAtLeast(currentLeague, 'diamond');
                  return (
                    <button
                      key={fx.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => {
                        haptics.tick();
                        onChangeStudio({ ...studio, completionFx: fx.id });
                      }}
                      className={`min-h-[32px] rounded-full text-[11px] font-semibold disabled:opacity-45 ${
                        studio.completionFx === fx.id
                          ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                          : 'ios-glass-tile text-[#07142B] dark:text-sky-100'
                      }`}
                    >
                      {fx.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Scholar Vault Cosmetics: Ring Skins & Crest Frames */}
          <div className="ios-glass-control rounded-[24px] p-4 space-y-3">
            <div>
              <p className="text-xs font-semibold text-[#07142B] dark:text-white">
                Home Progress Ring Skin (Unlock in Wealth Centre)
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {RING_SKINS.map((ring) => {
                  const owned =
                    ring.id === 'classic' || Boolean(progression?.ownedRingSkins?.[ring.id]);
                  const selected = effectiveStudio.ringSkin === ring.id;
                  return (
                    <button
                      key={ring.id}
                      type="button"
                      disabled={!owned}
                      onClick={() => {
                        haptics.tick();
                        onChangeStudio({ ...studio, ringSkin: ring.id });
                      }}
                      className={`flex items-center justify-between gap-1.5 rounded-[16px] px-3 py-2 text-left text-[11px] font-semibold disabled:opacity-45 ${
                        selected
                          ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                          : 'ios-glass-tile text-[#07142B] dark:text-sky-100'
                      }`}
                    >
                      <span className="truncate">{ring.name}</span>
                      {!owned && <Lock className="h-3 w-3 shrink-0 opacity-75" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-blue-950/10 pt-2.5 dark:border-white/10">
              <p className="text-xs font-semibold text-[#07142B] dark:text-white">
                Tier Crest Frame (Unlock in Wealth Centre)
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {CREST_FRAMES.map((frame) => {
                  const owned =
                    frame.id === 'none' || Boolean(progression?.ownedCrestFrames?.[frame.id]);
                  const selected = effectiveStudio.crestFrame === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      disabled={!owned}
                      onClick={() => {
                        haptics.tick();
                        onChangeStudio({ ...studio, crestFrame: frame.id });
                      }}
                      className={`flex items-center justify-between gap-1.5 rounded-[16px] px-3 py-2 text-left text-[11px] font-semibold disabled:opacity-45 ${
                        selected
                          ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                          : 'ios-glass-tile text-[#07142B] dark:text-sky-100'
                      }`}
                    >
                      <span className="truncate">{frame.name}</span>
                      {!owned && <Lock className="h-3 w-3 shrink-0 opacity-75" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* A07 60fps & Night Mode */}
          <div className="ios-glass-control flex items-center justify-between gap-3 rounded-[22px] px-4 py-3">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07142B] dark:text-white">
                <Zap className="h-3.5 w-3.5 text-emerald-500" />
                <span>A07 Max 60fps Mode</span>
              </p>
              <InfoTip
                title="A07 Max 60fps Mode"
                text="Cuts heavy frosted blur and orb drift for crisp 60fps scrolling while keeping GPU particles live."
              />
            </div>
            <LiquidSwitch
              checked={calmBackdrop}
              onToggle={onToggleCalmBackdrop}
              ariaLabel="Toggle A07 Max 60fps Mode"
              activeColorClass="bg-emerald-500 shadow-[0_0_14px_rgba(16,185,129,0.4)]"
            />
          </div>

          <div className="ios-glass-control flex items-center justify-between gap-3 rounded-[22px] px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07142B] dark:text-white">
                <SunMoon className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                <span>Night Arctic Mode</span>
              </p>
            </div>
            <LiquidSwitch
              checked={isDark}
              onToggle={onToggleTheme}
              ariaLabel="Toggle Night Arctic Mode"
            />
          </div>

          {/* Session & Series Studio (#30-#36) */}
          <div className="ios-glass-control space-y-3 rounded-[24px] p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07142B] dark:text-white">
                <Palette className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                <span>Session &amp; Series Studio</span>
              </p>
              <span className="rounded-full bg-blue-500/12 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:text-cyan-300">
                v6.0.0
              </span>
            </div>

            {/* Density Mode (#35) */}
            <div>
              <p className="text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                Session Card Density
              </p>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(['compact', 'comfortable', 'detailed'] as const).map((dens) => (
                  <button
                    key={dens}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      onChangeStudio({ ...studio, sessionDensity: dens });
                    }}
                    className={`min-h-[32px] rounded-full text-[11px] font-semibold capitalize ${
                      (studio.sessionDensity ?? 'comfortable') === dens
                        ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                        : 'ios-glass-tile text-[#07142B] dark:text-sky-100'
                    }`}
                  >
                    {dens}
                  </button>
                ))}
              </div>
            </div>

            {/* Block Element Toggles (#35) */}
            <div className="space-y-2 border-t border-blue-950/10 pt-2.5 dark:border-white/10">
              {(
                [
                  { key: 'showBreakIntervals', label: 'Break Interval Stripes', def: true },
                  { key: 'showTransitBuffers', label: 'Commute Transit Buffers', def: true },
                  { key: 'showSeriesRailOnBlocks', label: 'Series S# Indicator', def: true },
                  { key: 'showAutoLockBadge', label: 'Auto-Lock Shield Badge', def: true },
                  { key: 'showChecklistBarOnBlocks', label: 'Checklist Progress Bars', def: true },
                  { key: 'showGhostDeadlineSlots', label: 'Timetable Ghost Deadline Slots', def: true },
                  { key: 'subjectColorWash', label: 'Subject Color Wash', def: false },
                ] as const
              ).map((item) => {
                const checked = studio[item.key] ?? item.def;
                return (
                  <div key={item.key} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#07142B] dark:text-sky-100">
                      <span>{item.label}</span>
                      {item.key === 'subjectColorWash' && (
                        <InfoTip
                          title="Subject Color Wash"
                          text="Adds a richer full-card gradient tint so Biology, Physics, and Chemistry stand out faster at a glance."
                        />
                      )}
                    </span>
                    <LiquidSwitch
                      checked={checked}
                      onToggle={() => onChangeStudio({ ...studio, [item.key]: !checked })}
                      ariaLabel={`Toggle ${item.label}`}
                    />
                  </div>
                );
              })}
            </div>

            {/* Default Ring Style & Checklist Style (#30, #31) */}
            <div className="space-y-2 border-t border-blue-950/10 pt-2.5 dark:border-white/10">
              <p className="text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                Default Series Ring Style
              </p>
              <div className="grid grid-cols-4 gap-1">
                {(['donut', 'segmented', 'bar', 'ticks'] as const).map((rs) => (
                  <button
                    key={rs}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      onChangeStudio({ ...studio, defaultRingStyle: rs });
                    }}
                    className={`min-h-[30px] rounded-full text-[10.5px] font-semibold capitalize ${
                      (studio.defaultRingStyle ?? 'donut') === rs
                        ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                        : 'ios-glass-tile'
                    }`}
                  >
                    {rs}
                  </button>
                ))}
              </div>

              <p className="pt-1 text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                Default Checklist Glyph &amp; Done Treatment
              </p>
              <div className="grid grid-cols-4 gap-1">
                {CHECKLIST_STYLE_OPTIONS.map((cs) => (
                  <button
                    key={cs.id}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      onChangeStudio({ ...studio, defaultChecklistStyle: cs.id });
                    }}
                    className={`min-h-[30px] rounded-full text-[10.5px] font-semibold ${
                      (studio.defaultChecklistStyle ?? 'circle') === cs.id
                        ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                        : 'ios-glass-tile'
                    }`}
                  >
                    {cs.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {CHECKED_TREATMENT_OPTIONS.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      onChangeStudio({ ...studio, defaultCheckedTreatment: tr.id });
                    }}
                    className={`min-h-[30px] rounded-full text-[10.5px] font-semibold ${
                      (studio.defaultCheckedTreatment ?? 'strike') === tr.id
                        ? 'bg-emerald-600 text-white'
                        : 'ios-glass-tile'
                    }`}
                  >
                    {tr.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Kind Icon Swapper (#34) */}
            <div className="border-t border-blue-950/10 pt-2.5 dark:border-white/10">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                  Kind Icon Library
                </p>
                {studio.kindIcons && (
                  <button
                    type="button"
                    onClick={() => onChangeStudio({ ...studio, kindIcons: undefined })}
                    className="text-[10px] font-semibold text-orange-600 dark:text-orange-300"
                  >
                    Reset Icons
                  </button>
                )}
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(
                  [
                    { kind: 'live', label: 'Live', def: DEFAULT_KIND_ICONS.live },
                    { kind: 'recording', label: 'Rec', def: DEFAULT_KIND_ICONS.recording },
                    { kind: 'discussion', label: 'Discuss', def: DEFAULT_KIND_ICONS.discussion },
                    { kind: 'study', label: 'Study', def: DEFAULT_KIND_ICONS.study },
                    { kind: 'revision', label: 'Revise', def: DEFAULT_KIND_ICONS.revision },
                    { kind: 'questions', label: 'Qs', def: DEFAULT_KIND_ICONS.questions },
                  ] as const
                ).map((item) => {
                  const cur = studio.kindIcons?.[item.kind] ?? item.def;
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        const idx = CUSTOM_KIND_PRESETS.findIndex((p) => p.id === cur);
                        const nextPreset = CUSTOM_KIND_PRESETS[(idx + 1) % CUSTOM_KIND_PRESETS.length];
                        onChangeStudio({
                          ...studio,
                          kindIcons: {
                            ...(studio.kindIcons ?? {}),
                            [item.kind]: nextPreset.id,
                          },
                        });
                      }}
                      className="ios-glass-tile tactile-press flex items-center justify-between gap-1.5 rounded-full px-2.5 py-1.5 text-[10.5px] font-semibold"
                    >
                      <span>{item.label}</span>
                      <CustomGlyphIcon
                        glyph={cur}
                        fallbackKind={item.kind}
                        className="h-4.5 w-4.5"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {/* Real Save Backup Vault */}
          <div className="ios-glass-control rounded-[24px] p-4">
            <div className="flex items-center gap-1.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07142B] dark:text-white">
                <HardDriveDownload className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
                <span>File Save &amp; Restore</span>
              </p>
              <InfoTip
                title="Backup & Restore"
                text="Saves your timetable, wealth ledger, upgrades, tasks, missed queue, and paper reviews to Downloads/ThisWeek/ on Android. Restoring older V1–V7 backups converts legacy XP & Crystals automatically."
              />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">

              <button
                type="button"
                onClick={() => void handleSaveBackupFile()}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-blue-600 px-3 text-xs font-semibold text-white shadow-sm transition-transform active:scale-95 dark:bg-blue-500"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Save .json File</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  fileInputRef.current?.click();
                }}
                className="ios-glass-tile inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#07142B] transition-transform active:scale-95 dark:text-white"
              >
                <Upload className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                <span>Load .json File</span>
              </button>

              <button
                type="button"
                onClick={() => void handleShareBackup()}
                className="ios-glass-tile inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full px-3 text-[11px] font-semibold text-[#0B234A] transition-transform active:scale-95 dark:text-sky-100"
              >
                <Share2 className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                <span>Share Backup</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="ios-glass-tile inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full px-3 text-[11px] font-semibold text-[#0B234A] transition-transform active:scale-95 dark:text-sky-100"
              >
                {copiedCode ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                )}
                <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                haptics.tick();
                setPasteOpen((v) => !v);
              }}
              className="ios-glass-tile mt-2 min-h-[36px] w-full rounded-full text-[11px] font-semibold text-[#0B234A] dark:text-sky-100"
            >
              {pasteOpen ? 'Hide Paste Restore Box' : 'Paste Backup Code Instead'}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />

            {pasteOpen && (
              <div className="mt-2.5 space-y-2">
                <textarea
                  rows={3}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="Paste your This Week backup JSON code here..."
                  className="ios-glass-tile w-full rounded-[18px] px-3 py-2 text-[11px] text-[#07142B] placeholder:text-[#0B234A]/45 focus:outline-none dark:text-white dark:placeholder:text-sky-200/45"
                />
                <button
                  type="button"
                  disabled={!pasteText.trim()}
                  onClick={handlePasteRestore}
                  className="min-h-[38px] w-full rounded-full bg-emerald-600 text-xs font-semibold text-white shadow-sm disabled:opacity-45"
                >
                  Restore Pasted Backup
                </button>
              </div>
            )}

            {backupStatus && (
              <p
                className={`mt-2.5 rounded-full px-3 py-1.5 text-center text-[11px] font-semibold ${
                  backupStatus.tone === 'ok'
                    ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                    : 'bg-orange-500/18 text-orange-700 dark:text-orange-300'
                }`}
              >
                {backupStatus.text}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onClose();
              onOpenPermissions();
            }}
            className="ios-glass-control flex min-h-[46px] w-full items-center justify-between rounded-full px-4 text-xs font-semibold"
          >
            <span className="inline-flex items-center gap-2 text-[#07142B] dark:text-white">
              <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
              <span>Phone Lock &amp; Alarm Permissions</span>
            </span>
            <span
              className={
                missingPermCount > 0
                  ? 'text-orange-600 dark:text-orange-300'
                  : 'text-emerald-600 dark:text-emerald-300'
              }
            >
              {missingPermCount > 0 ? `${missingPermCount} Missing` : 'All Set'}
            </span>
          </button>
        </div>
      )}
    </CrystalSheet>
  );
});
