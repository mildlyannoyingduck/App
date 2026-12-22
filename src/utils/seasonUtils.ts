import { SeriesSeason, StudyTask, TimetableSlot } from '../types';

export interface SeasonSlotLabelInfo {
  season: SeriesSeason;
  seasonNumber: number;
  seasonSessionIndex: number;
  seasonSessionCount: number;
}

export function getSortedSeasons(task?: StudyTask | null): SeriesSeason[] {
  if (!task?.seasons || task.seasons.length === 0) return [];
  return [...task.seasons].sort((a, b) => a.order - b.order);
}

export function buildDefaultSeasons(
  count: number,
  defaultUnitId?: string,
  baseTs: number = Date.now(),
): SeriesSeason[] {
  const safeCount = Math.max(1, Math.round(count) || 1);
  return Array.from({ length: safeCount }, (_, idx) => ({
    id: `season-${baseTs}-${idx + 1}-${Math.random().toString(36).slice(2, 5)}`,
    title: `Season ${idx + 1}`,
    unitId: defaultUnitId || undefined,
    order: idx + 1,
  }));
}

/**
 * Computes per-season 1-based session numbers (Session 1, Session 2, ...)
 * resetting cleanly inside each season. Never uses "episode" naming.
 */
export function buildSeasonSlotLabelMap(
  task?: StudyTask | null,
  linkedSlots?: TimetableSlot[],
): Map<string, SeasonSlotLabelInfo> {
  const map = new Map<string, SeasonSlotLabelInfo>();
  const seasons = getSortedSeasons(task);
  if (!task || seasons.length === 0 || !linkedSlots || linkedSlots.length === 0) {
    return map;
  }

  const seasonIndexMap = new Map<string, { season: SeriesSeason; num: number }>();
  seasons.forEach((season, i) => {
    seasonIndexMap.set(season.id, { season, num: i + 1 });
  });

  const sortedSlots = [...linkedSlots].sort(
    (a, b) => (a.seriesOrder ?? a.seriesDayIndex ?? 999) - (b.seriesOrder ?? b.seriesDayIndex ?? 999),
  );

  const slotsBySeason = new Map<string, TimetableSlot[]>();
  for (const slot of sortedSlots) {
    if (!slot.seasonId || !seasonIndexMap.has(slot.seasonId)) continue;
    const list = slotsBySeason.get(slot.seasonId) ?? [];
    list.push(slot);
    slotsBySeason.set(slot.seasonId, list);
  }

  slotsBySeason.forEach((seasonSlots, seasonId) => {
    const meta = seasonIndexMap.get(seasonId);
    if (!meta) return;
    seasonSlots.forEach((slot, idx) => {
      map.set(slot.id, {
        season: meta.season,
        seasonNumber: meta.num,
        seasonSessionIndex: idx + 1,
        seasonSessionCount: seasonSlots.length,
      });
    });
  });

  return map;
}

export function formatSeasonSessionShort(info: SeasonSlotLabelInfo): string {
  return `S${info.seasonNumber} · Session ${info.seasonSessionIndex}`;
}

export function formatSeasonSessionCompact(info: SeasonSlotLabelInfo): string {
  return `S${info.seasonNumber} · ${info.seasonSessionIndex}`;
}

export function formatSeasonSessionFull(info: SeasonSlotLabelInfo): string {
  return `${info.season.title} · Session ${info.seasonSessionIndex}`;
}
