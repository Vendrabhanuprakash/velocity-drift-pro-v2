import { CarCustomization, CarId, PaintFinishId, RimFinishId, SpoilerStyleId, UnderglowId } from '../types/racing';

export interface CarModelSpec {
  id: CarId;
  name: string;
  carClass: string;
  subtitle: string;
  cost: number;
  baseStats: {
    topSpeed: number;
    driftGrip: number;
    nitroBoost: number;
  };
  topSpeedKmh: number;
  accelMultiplier: number;
  driftGripMultiplier: number;
  nitroDrainMultiplier: number;
}

export const CAR_ROSTER: CarModelSpec[] = [
  {
    id: 'veloce_s7',
    name: 'Veloce S7 GT',
    carClass: 'Widebody GT',
    subtitle: 'Midnight widebody · aero track coupe',
    cost: 0,
    baseStats: { topSpeed: 80, driftGrip: 72, nitroBoost: 74 },
    topSpeedKmh: 262,
    accelMultiplier: 1.0,
    driftGripMultiplier: 1.0,
    nitroDrainMultiplier: 1.0,
  },
  {
    id: 'vortex_r35',
    name: 'Vortex R35',
    carClass: 'JDM Street',
    subtitle: 'Widebody quad-tail drift legend',
    cost: 800,
    baseStats: { topSpeed: 76, driftGrip: 84, nitroBoost: 78 },
    topSpeedKmh: 254,
    accelMultiplier: 1.04,
    driftGripMultiplier: 1.14,
    nitroDrainMultiplier: 0.94,
  },
  {
    id: 'apex_gt9',
    name: 'Apex GT-9',
    carClass: 'Track Coupe',
    subtitle: 'Rear-engine fastback precision',
    cost: 1600,
    baseStats: { topSpeed: 83, driftGrip: 80, nitroBoost: 80 },
    topSpeedKmh: 268,
    accelMultiplier: 1.06,
    driftGripMultiplier: 1.08,
    nitroDrainMultiplier: 0.92,
  },
  {
    id: 'titan_v8',
    name: 'Titan V8',
    carClass: 'Muscle Coupe',
    subtitle: 'Long-hood V8 straight-line beast',
    cost: 2400,
    baseStats: { topSpeed: 88, driftGrip: 70, nitroBoost: 86 },
    topSpeedKmh: 280,
    accelMultiplier: 1.09,
    driftGripMultiplier: 0.95,
    nitroDrainMultiplier: 0.85,
  },
  {
    id: 'sakura_rz',
    name: 'Sakura RZ',
    carClass: 'JDM GT Coupe',
    subtitle: 'Rounded 90s twin-turbo arch-wing icon',
    cost: 3200,
    baseStats: { topSpeed: 86, driftGrip: 86, nitroBoost: 88 },
    topSpeedKmh: 274,
    accelMultiplier: 1.10,
    driftGripMultiplier: 1.16,
    nitroDrainMultiplier: 0.84,
  },
  {
    id: 'stallion_500',
    name: 'Stallion 500',
    carClass: 'Muscle GT',
    subtitle: 'Twin-striped fastback V8 powerhouse',
    cost: 4000,
    baseStats: { topSpeed: 92, driftGrip: 78, nitroBoost: 92 },
    topSpeedKmh: 286,
    accelMultiplier: 1.13,
    driftGripMultiplier: 1.04,
    nitroDrainMultiplier: 0.78,
  },
  {
    id: 'vector_tr',
    name: 'Vector TR',
    carClass: 'Hot Hatch',
    subtitle: 'Track-bred turbo hatch with red aero',
    cost: 4800,
    baseStats: { topSpeed: 84, driftGrip: 94, nitroBoost: 86 },
    topSpeedKmh: 266,
    accelMultiplier: 1.16,
    driftGripMultiplier: 1.24,
    nitroDrainMultiplier: 0.82,
  },
  {
    id: 'solstice_rf',
    name: 'Solstice RF',
    carClass: 'Targa Roadster',
    subtitle: 'Lightweight razor-sharp drift coupe',
    cost: 5600,
    baseStats: { topSpeed: 82, driftGrip: 98, nitroBoost: 90 },
    topSpeedKmh: 260,
    accelMultiplier: 1.17,
    driftGripMultiplier: 1.32,
    nitroDrainMultiplier: 0.76,
  },
];

export function getCarSpec(id?: CarId): CarModelSpec {
  if (!id) return CAR_ROSTER[0];
  return CAR_ROSTER.find((c) => c.id === id) ?? CAR_ROSTER[0];
}

export interface PaintFinishSpec {
  id: PaintFinishId;
  name: string;
  hex: string;
  swatchHex: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  envMapIntensity: number;
  cost: number;
}

export interface StatBonus {
  topSpeed: number;
  driftGrip: number;
  nitroBoost: number;
}

export interface SpoilerStyleSpec {
  id: SpoilerStyleId;
  name: string;
  subtitle: string;
  cost: number;
  stats: StatBonus;
}

export interface RimFinishSpec {
  id: RimFinishId;
  name: string;
  hex: string;
  swatchHex: string;
  metalness: number;
  roughness: number;
  cost: number;
  stats: StatBonus;
}

export interface UnderglowSpec {
  id: UnderglowId;
  name: string;
  hex: string;
  swatchHex: string;
  cost: number;
}

export const PAINT_FINISHES: PaintFinishSpec[] = [
  {
    id: 'liquid_silver',
    name: 'Liquid Silver',
    hex: '#c8d0d8',
    swatchHex: '#d5dde5',
    metalness: 0.92,
    roughness: 0.18,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.55,
    cost: 0,
  },
  {
    id: 'midnight_blue',
    name: 'Midnight Blue',
    hex: '#102b5c',
    swatchHex: '#1d4ed8',
    metalness: 0.88,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.9,
    cost: 0,
  },
  {
    id: 'crimson_pearl',
    name: 'Crimson Pearl',
    hex: '#7a0f18',
    swatchHex: '#c41c2c',
    metalness: 0.88,
    roughness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.55,
    cost: 0,
  },
  {
    id: 'emerald_carbon',
    name: 'Emerald Carbon',
    hex: '#0d3f2f',
    swatchHex: '#147a58',
    metalness: 0.9,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.6,
    cost: 0,
  },
  {
    id: 'solar_gold',
    name: 'Solar Gold',
    hex: '#a67c16',
    swatchHex: '#eab308',
    metalness: 0.94,
    roughness: 0.18,
    clearcoat: 0.95,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.65,
    cost: 0,
  },
  {
    id: 'obsidian_stealth',
    name: 'Obsidian Stealth',
    hex: '#16191e',
    swatchHex: '#2c313b',
    metalness: 0.45,
    roughness: 0.48,
    clearcoat: 0.15,
    clearcoatRoughness: 0.35,
    envMapIntensity: 1.0,
    cost: 0,
  },
  {
    id: 'glacier_white',
    name: 'Glacier White',
    hex: '#e4e9f0',
    swatchHex: '#f1f5f9',
    metalness: 0.35,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.35,
    cost: 0,
  },
  {
    id: 'sunset_orange',
    name: 'Sunset Orange',
    hex: '#b83c0c',
    swatchHex: '#f97316',
    metalness: 0.82,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.5,
    cost: 0,
  },
  {
    id: 'cyber_violet',
    name: 'Cyber Violet',
    hex: '#3b1668',
    swatchHex: '#8b5cf6',
    metalness: 0.92,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.65,
    cost: 0,
  },
];

export const SPOILER_STYLES: SpoilerStyleSpec[] = [
  {
    id: 'gt_wing',
    name: 'Active GT Wing',
    subtitle: 'Sculpted low-drag airfoil',
    cost: 0,
    stats: { topSpeed: 6, driftGrip: 4, nitroBoost: 4 },
  },
  {
    id: 'ducktail',
    name: 'Carbon Ducktail',
    subtitle: 'Swept integrated aero lip',
    cost: 220,
    stats: { topSpeed: 14, driftGrip: 8, nitroBoost: 10 },
  },
  {
    id: 'twin_pylon',
    name: 'Twin-Pylon Track',
    subtitle: 'High-downforce endurance wing',
    cost: 380,
    stats: { topSpeed: 9, driftGrip: 18, nitroBoost: 14 },
  },
];

export const RIM_FINISHES: RimFinishSpec[] = [
  {
    id: 'gunmetal',
    name: 'Gunmetal',
    hex: '#222428',
    swatchHex: '#3f4550',
    metalness: 0.88,
    roughness: 0.26,
    cost: 0,
    stats: { topSpeed: 3, driftGrip: 4, nitroBoost: 2 },
  },
  {
    id: 'satin_gold',
    name: 'Satin Gold',
    hex: '#9c7c38',
    swatchHex: '#d4af37',
    metalness: 0.92,
    roughness: 0.24,
    cost: 180,
    stats: { topSpeed: 7, driftGrip: 8, nitroBoost: 6 },
  },
  {
    id: 'chrome',
    name: 'Chrome',
    hex: '#d5dbe3',
    swatchHex: '#e2e8f0',
    metalness: 0.98,
    roughness: 0.08,
    cost: 260,
    stats: { topSpeed: 10, driftGrip: 11, nitroBoost: 12 },
  },
];

export const UNDERGLOW_COLORS: UnderglowSpec[] = [
  {
    id: 'none',
    name: 'None',
    hex: '#000000',
    swatchHex: '#1e293b',
    cost: 0,
  },
  {
    id: 'electric_cyan',
    name: 'Electric Cyan',
    hex: '#06b6d4',
    swatchHex: '#22d3ee',
    cost: 160,
  },
  {
    id: 'solar_gold',
    name: 'Solar Gold',
    hex: '#f59e0b',
    swatchHex: '#fbbf24',
    cost: 220,
  },
  {
    id: 'crimson_pulse',
    name: 'Crimson Pulse',
    hex: '#ef4444',
    swatchHex: '#f87171',
    cost: 260,
  },
  {
    id: 'cyber_violet',
    name: 'Cyber Violet',
    hex: '#a855f7',
    swatchHex: '#c084fc',
    cost: 320,
  },
];

export const DEFAULT_CUSTOMIZATION: CarCustomization = {
  carId: 'veloce_s7',
  paintId: 'liquid_silver',
  spoilerId: 'gt_wing',
  rimId: 'gunmetal',
  underglowId: 'none',
};

export function getPaintFinish(id: PaintFinishId): PaintFinishSpec {
  return PAINT_FINISHES.find((p) => p.id === id) ?? PAINT_FINISHES[0];
}

export function getSpoilerStyle(id: SpoilerStyleId): SpoilerStyleSpec {
  return SPOILER_STYLES.find((s) => s.id === id) ?? SPOILER_STYLES[0];
}

export function getRimFinish(id: RimFinishId): RimFinishSpec {
  return RIM_FINISHES.find((r) => r.id === id) ?? RIM_FINISHES[0];
}

export function getUnderglowSpec(id?: UnderglowId): UnderglowSpec {
  if (!id) return UNDERGLOW_COLORS[0];
  return UNDERGLOW_COLORS.find((u) => u.id === id) ?? UNDERGLOW_COLORS[0];
}

export function computeCarStats(
  spoilerId: SpoilerStyleId,
  rimId: RimFinishId,
  carId: CarId = 'veloce_s7'
): {
  topSpeed: number;
  driftGrip: number;
  nitroBoost: number;
} {
  const c = getCarSpec(carId).baseStats;
  const s = getSpoilerStyle(spoilerId).stats;
  const r = getRimFinish(rimId).stats;
  return {
    topSpeed: Math.min(100, c.topSpeed + Math.round((s.topSpeed + r.topSpeed) * 0.55)),
    driftGrip: Math.min(100, c.driftGrip + Math.round((s.driftGrip + r.driftGrip) * 0.55)),
    nitroBoost: Math.min(100, c.nitroBoost + Math.round((s.nitroBoost + r.nitroBoost) * 0.55)),
  };
}
