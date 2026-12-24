import { CarCustomization, PaintFinishId, RimFinishId, SpoilerStyleId } from '../types/racing';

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

export interface SpoilerStyleSpec {
  id: SpoilerStyleId;
  name: string;
  subtitle: string;
  cost: number;
}

export interface RimFinishSpec {
  id: RimFinishId;
  name: string;
  hex: string;
  swatchHex: string;
  metalness: number;
  roughness: number;
  cost: number;
}

export const PAINT_FINISHES: PaintFinishSpec[] = [
  {
    id: 'midnight_blue',
    name: 'Midnight Blue',
    hex: '#162642',
    swatchHex: '#1f3b6b',
    metalness: 0.92,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.6,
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
    cost: 180,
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
    cost: 240,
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
    cost: 320,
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
    cost: 360,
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
    cost: 280,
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
    cost: 420,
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
    cost: 500,
  },
];

export const SPOILER_STYLES: SpoilerStyleSpec[] = [
  {
    id: 'gt_wing',
    name: 'Active GT Wing',
    subtitle: 'Sculpted low-drag airfoil',
    cost: 0,
  },
  {
    id: 'ducktail',
    name: 'Carbon Ducktail',
    subtitle: 'Swept integrated aero lip',
    cost: 220,
  },
  {
    id: 'twin_pylon',
    name: 'Twin-Pylon Track',
    subtitle: 'High-downforce endurance wing',
    cost: 380,
  },
];

export const RIM_FINISHES: RimFinishSpec[] = [
  {
    id: 'gunmetal',
    name: 'Gunmetal',
    hex: '#2f333a',
    swatchHex: '#4b5563',
    metalness: 0.86,
    roughness: 0.28,
    cost: 0,
  },
  {
    id: 'satin_gold',
    name: 'Satin Gold',
    hex: '#9c7c38',
    swatchHex: '#d4af37',
    metalness: 0.92,
    roughness: 0.24,
    cost: 180,
  },
  {
    id: 'chrome',
    name: 'Chrome',
    hex: '#d5dbe3',
    swatchHex: '#e2e8f0',
    metalness: 0.98,
    roughness: 0.08,
    cost: 260,
  },
];

export const DEFAULT_CUSTOMIZATION: CarCustomization = {
  paintId: 'midnight_blue',
  spoilerId: 'gt_wing',
  rimId: 'gunmetal',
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
