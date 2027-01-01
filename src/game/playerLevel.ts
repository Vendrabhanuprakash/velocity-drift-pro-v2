import type { GameSaveData } from '../playgama';

export interface PlayerLevelInfo {
  level: number;
  totalXp: number;
  currentXp: number;
  nextLevelXp: number;
  progress: number;
  isPursuitUnlocked: boolean;
  isExpertUnlocked: boolean;
  isExtremeUnlocked: boolean;
}

export const PURSUIT_UNLOCK_LEVEL = 10;
export const EXPERT_UNLOCK_LEVEL = 4;
export const EXTREME_UNLOCK_LEVEL = 7;

/** Cumulative XP required to reach a given level (starts at Lv. 1 = 0 XP). */
function xpThresholdForLevel(level: number): number {
  if (level <= 1) return 0;
  let total = 0;
  for (let l = 1; l < level; l++) {
    total += 320 + (l - 1) * 140;
  }
  return total;
}

/**
 * Deterministic player level & XP progression computed purely from real saved data.
 * Never fabricates arbitrary numbers.
 */
export function computePlayerLevel(save: GameSaveData): PlayerLevelInfo {
  const carsBonus = Math.max(0, (save.unlockedCars?.length ?? 1) - 1) * 350;
  const levelsBonus = Math.max(0, (save.unlockedLevels?.length ?? 7) - 7) * 300;
  const scoreXp = Math.floor(Math.max(0, save.bestScore ?? 0) / 10);
  const comboXp = Math.max(0, save.bestDriftCombo ?? 0) * 90;
  const airXp = Math.floor(Math.max(0, save.bestAirScore ?? 0) / 12);
  const starsXp = (save.collectedStarIds?.length ?? 0) * 110;
  const missionsXp = (save.missionIndex ?? 0) * 260;
  const streakXp = Math.max(0, save.dailyStreak ?? 0) * 90;
  const trafficXp = Math.floor(Math.max(0, save.trafficBestDistanceM ?? 0) / 25) * 12;
  const horizonXp = Math.floor(Math.max(0, save.horizonBestDistanceM ?? 0) / 60) * 15;

  const u = save.upgrades;
  const upgradeSum =
    (u?.engine ?? 0) +
    (u?.tires ?? 0) +
    (u?.handling ?? 0) +
    (u?.nitro ?? 0) +
    (u?.durability ?? 0) +
    (u?.recovery ?? 0);
  const upgradeXp = upgradeSum * 120;

  let medalXp = 0;
  if (save.driftChallengeMedals) {
    for (const medal of Object.values(save.driftChallengeMedals)) {
      if (medal === 'gold') medalXp += 480;
      else if (medal === 'silver') medalXp += 260;
      else if (medal === 'bronze') medalXp += 140;
    }
  }

  const totalXp =
    scoreXp +
    carsBonus +
    levelsBonus +
    comboXp +
    airXp +
    starsXp +
    missionsXp +
    streakXp +
    trafficXp +
    horizonXp +
    upgradeXp +
    medalXp;

  let level = 1;
  while (level < 99 && totalXp >= xpThresholdForLevel(level + 1)) {
    level++;
  }
  const floor = xpThresholdForLevel(level);
  const ceil = xpThresholdForLevel(level + 1);
  const span = Math.max(1, ceil - floor);
  const currentXp = Math.max(0, totalXp - floor);

  return {
    level,
    totalXp,
    currentXp,
    nextLevelXp: span,
    progress: Math.min(1, currentXp / span),
    isPursuitUnlocked: level >= PURSUIT_UNLOCK_LEVEL,
    isExpertUnlocked: level >= EXPERT_UNLOCK_LEVEL,
    isExtremeUnlocked: level >= EXTREME_UNLOCK_LEVEL,
  };
}
