import type { CarUpgrades, DriftMedal, UpgradeKey } from '../types/racing';
import { DRIFT_TRACK_MEDALS, evaluateProDriftMedal } from './driftSystem';

export interface MissionSpec {
  id: string;
  label: string;
  target: number;
  unit: string;
  rewardCredits: number;
}

export const SEQUENTIAL_MISSIONS: MissionSpec[] = [
  { id: 'drift_300m', label: 'Drift 300m', target: 300, unit: 'm', rewardCredits: 220 },
  { id: 'speed_280', label: 'Hit 250 KM/H', target: 250, unit: 'km/h', rewardCredits: 240 },
  { id: 'near_miss_3', label: '3 Traffic Near-Misses', target: 3, unit: '', rewardCredits: 320 },
  { id: 'air_time_2', label: '2.0s Mega Ramp Air Time', target: 2.0, unit: 's', rewardCredits: 350 },
  { id: 'win_race', label: 'Win a Race (1st Place)', target: 1, unit: '', rewardCredits: 500 },
];

export function getMissionByIndex(index: number): MissionSpec | null {
  if (index < 0 || index >= SEQUENTIAL_MISSIONS.length) return null;
  return SEQUENTIAL_MISSIONS[index];
}

export function getTodayKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekKey(date: Date = new Date()): string {
  const tmp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((tmp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getDailyCrateReward(streak: number): number {
  const dayIndex = Math.max(1, Math.min(7, streak));
  return 100 + dayIndex * 60;
}

export interface DailyObjectiveSpec {
  id: 'near_miss' | 'drift_m' | 'distance_m' | 'drift_score';
  label: string;
  target: number;
  unit: string;
  rewardCredits: number;
}

export const DAILY_OBJECTIVES: DailyObjectiveSpec[] = [
  { id: 'near_miss', label: 'Score 5 Traffic Near-Misses', target: 5, unit: '', rewardCredits: 260 },
  { id: 'drift_m', label: 'Drift 450m in one run', target: 450, unit: 'm', rewardCredits: 280 },
  { id: 'distance_m', label: 'Drive 2,000m across modes', target: 2000, unit: 'm', rewardCredits: 250 },
  { id: 'drift_score', label: 'Earn 2,500 Drift Score', target: 2500, unit: 'pts', rewardCredits: 300 },
];

export function getDailyObjectiveForDate(dayKey: string = getTodayKey()): DailyObjectiveSpec {
  let hash = 0;
  for (let i = 0; i < dayKey.length; i++) {
    hash = (hash * 31 + dayKey.charCodeAt(i)) >>> 0;
  }
  return DAILY_OBJECTIVES[hash % DAILY_OBJECTIVES.length];
}

export const WEEKLY_CHALLENGES: DailyObjectiveSpec[] = [
  { id: 'distance_m', label: 'Cover 10,000m this week', target: 10000, unit: 'm', rewardCredits: 750 },
  { id: 'drift_score', label: 'Earn 12,000 Drift Score', target: 12000, unit: 'pts', rewardCredits: 800 },
  { id: 'near_miss', label: 'Score 20 Traffic Near-Misses', target: 20, unit: '', rewardCredits: 700 },
];

export function getWeeklyChallengeForWeek(weekKey: string = getWeekKey()): DailyObjectiveSpec {
  let hash = 0;
  for (let i = 0; i < weekKey.length; i++) {
    hash = (hash * 37 + weekKey.charCodeAt(i)) >>> 0;
  }
  return WEEKLY_CHALLENGES[hash % WEEKLY_CHALLENGES.length];
}

export const DRIFT_CHALLENGE_TARGETS = DRIFT_TRACK_MEDALS;

export function evaluateDriftMedal(levelId: number, score: number): DriftMedal {
  return evaluateProDriftMedal(levelId, score);
}

export function getMedalRank(medal: DriftMedal): number {
  if (medal === 'gold') return 3;
  if (medal === 'silver') return 2;
  if (medal === 'bronze') return 1;
  return 0;
}

export function pickBetterMedal(a: DriftMedal, b: DriftMedal): DriftMedal {
  return getMedalRank(b) > getMedalRank(a) ? b : a;
}

export interface UpgradeSpec {
  key: UpgradeKey;
  label: string;
  subtitle: string;
  maxLevel: number;
  costs: [number, number, number];
}

export const DEFAULT_UPGRADES: CarUpgrades = {
  engine: 0,
  tires: 0,
  handling: 0,
  nitro: 0,
  durability: 0,
  recovery: 0,
};

export const UPGRADE_SPECS: UpgradeSpec[] = [
  {
    key: 'engine',
    label: 'Engine',
    subtitle: '+Top Speed & Accel',
    maxLevel: 3,
    costs: [180, 420, 820],
  },
  {
    key: 'tires',
    label: 'Tires',
    subtitle: '+Drift Control & Grip',
    maxLevel: 3,
    costs: [160, 380, 760],
  },
  {
    key: 'handling',
    label: 'Handling',
    subtitle: '+Cornering Stability',
    maxLevel: 3,
    costs: [150, 350, 700],
  },
  {
    key: 'nitro',
    label: 'Nitro Tank',
    subtitle: '+Boost Efficiency',
    maxLevel: 3,
    costs: [170, 400, 780],
  },
  {
    key: 'durability',
    label: 'Durability',
    subtitle: '+Chassis Strength',
    maxLevel: 3,
    costs: [190, 440, 860],
  },
  {
    key: 'recovery',
    label: 'Energy Recovery',
    subtitle: '+Passive Boost Regen',
    maxLevel: 3,
    costs: [180, 410, 800],
  },
];

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number | null {
  const spec = UPGRADE_SPECS.find((u) => u.key === key);
  if (!spec) return null;
  if (currentLevel < 0 || currentLevel >= spec.maxLevel) return null;
  return spec.costs[currentLevel];
}

export function computeUpgradeMultipliers(upgrades: CarUpgrades): {
  topSpeedMult: number;
  accelMult: number;
  gripMult: number;
  turnMult: number;
  nitroDrainMult: number;
  maxDamageStage: number;
  passiveNitroRegen: number;
} {
  const clampLvl = (n: number | undefined) =>
    Math.max(0, Math.min(3, Math.floor(typeof n === 'number' && Number.isFinite(n) ? n : 0)));
  const e = clampLvl(upgrades.engine);
  const t = clampLvl(upgrades.tires);
  const h = clampLvl(upgrades.handling);
  const n = clampLvl(upgrades.nitro);
  const d = clampLvl(upgrades.durability);
  const r = clampLvl(upgrades.recovery);
  return {
    topSpeedMult: 1 + e * 0.035,
    accelMult: 1 + e * 0.05,
    gripMult: 1 + t * 0.06,
    turnMult: 1 + h * 0.05,
    nitroDrainMult: 1 - n * 0.08,
    maxDamageStage: 3 + d,
    passiveNitroRegen: r * 2.2,
  };
}
