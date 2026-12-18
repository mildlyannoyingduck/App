import { Check, Flame, ShieldCheck, Sparkles, Volume2, Zap } from 'lucide-react';
import {
  AbilityId,
  AppearanceStudioConfig,
  CrestFrameId,
  CurrencyDisplayMode,
  ProgressionState,
  RingSkinId,
  VaultArtifactId,
  WealthState,
} from '../../types';
import { formatUsdFull } from '../../utils/exchangeRate';
import { haptics } from '../../utils/haptics';
import {
  ABILITIES,
  CREST_FRAMES,
  RING_SKINS,
  TACTICAL_GEAR,
  VAULT_ARTIFACTS,
} from '../../utils/progressionEngine';
import {
  getCosmeticPriceUsd,
  WEALTH_ABILITY_COSTS_USD,
  WEALTH_ABILITY_LABELS,
  WEALTH_GEAR_COSTS_USD,
} from '../../utils/wealthEngine';
import { WealthAmount } from './WealthCharts';

interface WealthCosmeticsAbilitiesSectionProps {
  wealth: WealthState;
  progression: ProgressionState;
  studio: AppearanceStudioConfig;
  mode: CurrencyDisplayMode;
  usdToLkr: number | null;
  onUnlockAbility: (abilityId: AbilityId) => void;
  onBuyCharge: (abilityId: 'streak_shield' | 'focus_rush') => void;
  onActivateOvertime: (mins: 60 | 90) => void;
  onBuyGear: (gearId: 'pardon_scroll' | 'scholar_hourglass') => void;
  onUseHourglass: () => void;
  onBuyArtifact: (artifactId: VaultArtifactId) => void;
  onEquipArtifact: (artifactId: VaultArtifactId | null) => void;
  onBuyRingSkin: (ringSkinId: RingSkinId) => void;
  onEquipRingSkin: (ringSkinId: RingSkinId) => void;
  onBuyCrestFrame: (frameId: CrestFrameId) => void;
  onEquipCrestFrame: (frameId: CrestFrameId) => void;
  onOpenAppearance: () => void;
}

export function WealthCosmeticsAbilitiesSection({
  wealth,
  progression,
  studio,
  mode,
  usdToLkr,
  onUnlockAbility,
  onBuyCharge,
  onActivateOvertime,
  onBuyGear,
  onUseHourglass,
  onBuyArtifact,
  onEquipArtifact,
  onBuyRingSkin,
  onEquipRingSkin,
  onBuyCrestFrame,
  onEquipCrestFrame,
  onOpenAppearance,
}: WealthCosmeticsAbilitiesSectionProps) {
  const rushActive = (progression.focusRushUntilMs ?? 0) > Date.now();

  return (
    <div className="min-w-0 w-full space-y-4 sm:space-y-5">
      {/* Executive Capabilities */}
      <div className="ios-glass ios-glass-prism-rim min-w-0 w-full overflow-hidden rounded-[30px] p-3.5 sm:p-5">
        <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="font-brand min-w-0 truncate text-base font-bold text-[#07142B] dark:text-white">
              Executive Capabilities & Focus Gear
            </h2>
            <p className="break-words text-xs font-medium text-[#0B234A]/70 dark:text-sky-200/75">
              Acquire study utilities with virtual cash — zero interference with your study views.
            </p>
          </div>
          <div className="shrink-0 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            Cash: <WealthAmount amountUsd={wealth.liquidCashUsd} mode={mode} usdToLkr={usdToLkr} inline />
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          {ABILITIES.map((ab) => {
            const unlocked = Boolean(progression.unlockedAbilities?.[ab.id]);
            const meta = WEALTH_ABILITY_LABELS[ab.id];
            const costUsd = WEALTH_ABILITY_COSTS_USD[ab.id];
            const canAfford = wealth.liquidCashUsd >= costUsd;
            const chargeCostUsd = Math.round(costUsd * 0.45);

            return (
              <div
                key={ab.id}
                className="ios-glass-tile flex min-w-0 w-full flex-col justify-between overflow-hidden rounded-[22px] p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {ab.id === 'focus_rush' ? (
                        <Zap className="h-4 w-4 shrink-0 text-amber-500" />
                      ) : ab.id === 'focus_soundscapes' ? (
                        <Volume2 className="h-4 w-4 shrink-0 text-cyan-500" />
                      ) : (
                        <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600 dark:text-cyan-300" />
                      )}
                      <h3 className="font-brand min-w-0 truncate text-sm font-bold text-[#07142B] dark:text-white">
                        {meta.name}
                      </h3>
                    </div>
                    {unlocked && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                        <Check className="h-3.5 w-3.5" /> Owned
                      </span>
                    )}
                  </div>
                  <p className="mt-1 break-words text-xs font-semibold text-blue-700 dark:text-cyan-300">
                    {meta.tagline}
                  </p>
                  <p className="mt-1 break-words text-xs text-[#0B234A]/75 dark:text-sky-200/75">
                    {meta.description}
                  </p>
                </div>

                <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-white/35 pt-3 dark:border-sky-300/15">
                  {!unlocked ? (
                    <>
                      <WealthAmount
                        amountUsd={costUsd}
                        mode={mode}
                        usdToLkr={usdToLkr}
                        primaryClassName="font-brand text-sm font-bold text-[#07142B] dark:text-white"
                        secondaryClassName="text-[10px] text-[#0B234A]/65 dark:text-sky-200/65"
                      />
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => {
                          haptics.success();
                          onUnlockAbility(ab.id);
                        }}
                        className="tactile-press rounded-full bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-blue-500 whitespace-nowrap"
                      >
                        Unlock ({formatUsdFull(costUsd)})
                      </button>
                    </>
                  ) : ab.id === 'focus_rush' ? (
                    <div className="flex min-w-0 w-full flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0B234A]/80 dark:text-sky-100/85">
                        Charges: {progression.focusRushCharges} {rushActive ? '· Active' : ''}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={progression.focusRushCharges <= 0 || rushActive}
                          onClick={() => {
                            haptics.success();
                            onActivateOvertime(90);
                          }}
                          className="tactile-press rounded-full bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 disabled:opacity-40 whitespace-nowrap"
                        >
                          Start 90m
                        </button>
                        <button
                          type="button"
                          disabled={wealth.liquidCashUsd < chargeCostUsd}
                          onClick={() => {
                            haptics.tick();
                            onBuyCharge('focus_rush');
                          }}
                          className="ios-glass-control tactile-press rounded-full px-3 py-1.5 text-xs font-semibold text-[#07142B] disabled:opacity-40 dark:text-white whitespace-nowrap"
                        >
                          +1 ({formatUsdFull(chargeCostUsd)})
                        </button>
                      </div>
                    </div>
                  ) : ab.id === 'streak_shield' ? (
                    <div className="flex min-w-0 w-full items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0B234A]/80 dark:text-sky-100/85">
                        Charges stored: {progression.streakShieldCharges}
                      </span>
                      <button
                        type="button"
                        disabled={wealth.liquidCashUsd < chargeCostUsd}
                        onClick={() => {
                          haptics.tick();
                          onBuyCharge('streak_shield');
                        }}
                        className="ios-glass-control tactile-press rounded-full px-3 py-1.5 text-xs font-semibold text-[#07142B] disabled:opacity-40 dark:text-white whitespace-nowrap"
                      >
                        Buy +1 ({formatUsdFull(chargeCostUsd)})
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      Active across your study workspace
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tactical Reserve Consumables */}
      <div className="ios-glass ios-glass-prism-rim min-w-0 w-full overflow-hidden rounded-[30px] p-3.5 sm:p-5">
        <h3 className="font-brand mb-3 text-sm font-bold text-[#07142B] dark:text-white">
          Consumable Waivers & Boosters
        </h3>
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          {TACTICAL_GEAR.map((g) => {
            const costUsd = WEALTH_GEAR_COSTS_USD[g.id];
            const charges =
              g.id === 'pardon_scroll'
                ? progression.pardonScrollCharges ?? 0
                : progression.hourglassCharges ?? 0;
            const label = g.id === 'pardon_scroll' ? 'Fine Waiver Pass' : 'Executive Hourglass';

            return (
              <div
                key={g.id}
                className="ios-glass-tile flex min-w-0 w-full flex-col justify-between overflow-hidden rounded-[22px] p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <span className="font-brand flex min-w-0 items-center gap-1.5 text-sm font-bold text-[#07142B] dark:text-white">
                      <Flame className="h-4 w-4 shrink-0 text-amber-500" />
                      <span className="truncate">{label}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-xs font-bold text-blue-600 dark:text-cyan-300">
                      {charges} / {g.maxCharges}
                    </span>
                  </div>
                  <p className="mt-1 break-words text-xs text-[#0B234A]/75 dark:text-sky-200/75">{g.description}</p>
                </div>

                <div className="mt-3 flex min-w-0 flex-wrap items-center justify-end gap-2 border-t border-white/35 pt-3 dark:border-sky-300/15">
                  {g.id === 'scholar_hourglass' && charges > 0 && !rushActive && (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.success();
                        onUseHourglass();
                      }}
                      className="tactile-press rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 whitespace-nowrap"
                    >
                      Ignite Now
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={charges >= g.maxCharges || wealth.liquidCashUsd < costUsd}
                    onClick={() => {
                      haptics.success();
                      onBuyGear(g.id);
                    }}
                    className="tactile-press rounded-full bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-blue-500 whitespace-nowrap"
                  >
                    {charges >= g.maxCharges ? 'At Max Capacity' : `Buy (${formatUsdFull(costUsd)})`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Ring Skins, Crest Frames & Vault Artifacts */}
      <div className="ios-glass ios-glass-prism-rim min-w-0 w-full overflow-hidden rounded-[30px] p-3.5 sm:p-5">
        <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-blue-600 dark:text-cyan-300" />
            <h3 className="font-brand min-w-0 truncate text-sm font-bold text-[#07142B] dark:text-white">
              Cosmetics, Ring Skins & Desk Relics
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.tick();
              onOpenAppearance();
            }}
            className="shrink-0 text-xs font-semibold text-blue-600 hover:underline dark:text-cyan-300 whitespace-nowrap"
          >
            Open Appearance Studio
          </button>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
          {/* Ring Skins */}
          <div className="ios-glass-tile space-y-2 rounded-[22px] p-3.5">
            <div className="font-brand text-xs font-bold text-[#07142B] dark:text-white">
              Progress Ring Skins
            </div>
            {RING_SKINS.map((skin) => {
              const owned = skin.id === 'classic' || Boolean(progression.ownedRingSkins?.[skin.id]);
              const equipped = (studio.ringSkin ?? 'classic') === skin.id;
              const priceUsd = getCosmeticPriceUsd(skin.costCrystals);
              return (
                <div key={skin.id} className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3 py-1.5 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[#07142B] dark:text-white">{skin.name}</div>
                  </div>
                  {owned ? (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        onEquipRingSkin(skin.id);
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${
                        equipped
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-blue-600/12 text-[#07142B] dark:bg-white/10 dark:text-white'
                      }`}
                    >
                      {equipped ? 'Equipped' : 'Equip'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={wealth.liquidCashUsd < priceUsd}
                      onClick={() => {
                        haptics.success();
                        onBuyRingSkin(skin.id);
                      }}
                      className="rounded-full bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40 dark:bg-blue-500 whitespace-nowrap"
                    >
                      {formatUsdFull(priceUsd)}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Crest Frames */}
          <div className="ios-glass-tile space-y-2 rounded-[22px] p-3.5">
            <div className="font-brand text-xs font-bold text-[#07142B] dark:text-white">
              Emblem Crest Frames
            </div>
            {CREST_FRAMES.map((frame) => {
              const owned = frame.id === 'none' || Boolean(progression.ownedCrestFrames?.[frame.id]);
              const equipped = (studio.crestFrame ?? 'none') === frame.id;
              const priceUsd = getCosmeticPriceUsd(frame.costCrystals);
              return (
                <div key={frame.id} className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3 py-1.5 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[#07142B] dark:text-white">{frame.name}</div>
                  </div>
                  {owned ? (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        onEquipCrestFrame(frame.id);
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${
                        equipped
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-blue-600/12 text-[#07142B] dark:bg-white/10 dark:text-white'
                      }`}
                    >
                      {equipped ? 'Equipped' : 'Equip'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={wealth.liquidCashUsd < priceUsd}
                      onClick={() => {
                        haptics.success();
                        onBuyCrestFrame(frame.id);
                      }}
                      className="rounded-full bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40 dark:bg-blue-500 whitespace-nowrap"
                    >
                      {formatUsdFull(priceUsd)}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desk Relics */}
          <div className="ios-glass-tile space-y-2 rounded-[22px] p-3.5">
            <div className="font-brand text-xs font-bold text-[#07142B] dark:text-white">
              Desk Relics
            </div>
            {VAULT_ARTIFACTS.map((art) => {
              const owned = Boolean(progression.ownedArtifacts?.[art.id]);
              const equipped = progression.equippedArtifact === art.id;
              const priceUsd = getCosmeticPriceUsd(art.costCrystals);
              return (
                <div key={art.id} className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3 py-1.5 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[#07142B] dark:text-white">{art.name}</div>
                  </div>
                  {owned ? (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        onEquipArtifact(equipped ? null : art.id);
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${
                        equipped
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-blue-600/12 text-[#07142B] dark:bg-white/10 dark:text-white'
                      }`}
                    >
                      {equipped ? 'Active' : 'Display'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={wealth.liquidCashUsd < priceUsd}
                      onClick={() => {
                        haptics.success();
                        onBuyArtifact(art.id);
                      }}
                      className="rounded-full bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40 dark:bg-blue-500 whitespace-nowrap"
                    >
                      {formatUsdFull(priceUsd)}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
