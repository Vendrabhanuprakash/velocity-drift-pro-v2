import type { DroneId } from '../types/racing';

export interface HorizonRegionSpec {
  id: 'urban' | 'industrial' | 'desert' | 'mountain' | 'future';
  name: string;
  startM: number;
  endM: number;
  skyHex: number;
  fogHex: number;
  groundHex: number;
  accentHex: number;
  roadHex: number;
  propKind: 'building' | 'tank' | 'mesa' | 'pine' | 'pylon';
}

export const HORIZON_REGIONS: HorizonRegionSpec[] = [
  {
    id: 'urban',
    name: 'Urban Outskirts',
    startM: 0,
    endM: 1200,
    skyHex: 0x6ea8e0,
    fogHex: 0xbdd8f0,
    groundHex: 0x4b5563,
    accentHex: 0x38bdf8,
    roadHex: 0x262930,
    propKind: 'building',
  },
  {
    id: 'industrial',
    name: 'Industrial Highway',
    startM: 1200,
    endM: 2600,
    skyHex: 0x5c7288,
    fogHex: 0x9aa9b8,
    groundHex: 0x3f4348,
    accentHex: 0xf59e0b,
    roadHex: 0x23252a,
    propKind: 'tank',
  },
  {
    id: 'desert',
    name: 'Desert Freight Route',
    startM: 2600,
    endM: 4200,
    skyHex: 0xd08963,
    fogHex: 0xe3b896,
    groundHex: 0xc28a5b,
    accentHex: 0xf97316,
    roadHex: 0x2d2b29,
    propKind: 'mesa',
  },
  {
    id: 'mountain',
    name: 'Mountain Expressway',
    startM: 4200,
    endM: 6000,
    skyHex: 0x5b8fc4,
    fogHex: 0xaec9e4,
    groundHex: 0x49614a,
    accentHex: 0x22c55e,
    roadHex: 0x272a30,
    propKind: 'pine',
  },
  {
    id: 'future',
    name: 'Elevated Future Highway',
    startM: 6000,
    endM: Infinity,
    skyHex: 0x162447,
    fogHex: 0x1f3159,
    groundHex: 0x121926,
    accentHex: 0x22d3ee,
    roadHex: 0x19202e,
    propKind: 'pylon',
  },
];

export interface DroneSpec {
  id: DroneId;
  name: string;
  cost: number;
  ability: string;
  colorHex: string;
  nitroRecoveryBonus: number; // fraction
  creditBonus: number; // fraction
  nearMissRadiusBonus: number; // meters
}

export const HORIZON_DRONES: DroneSpec[] = [
  {
    id: 'none',
    name: 'No Drone',
    cost: 0,
    ability: 'Standard chassis loadout',
    colorHex: '#64748b',
    nitroRecoveryBonus: 0,
    creditBonus: 0,
    nearMissRadiusBonus: 0,
  },
  {
    id: 'scout',
    name: 'Aegis Scout',
    cost: 400,
    ability: '+18% Near-Miss Credits & wide scan',
    colorHex: '#38bdf8',
    nitroRecoveryBonus: 0.05,
    creditBonus: 0.18,
    nearMissRadiusBonus: 0.65,
  },
  {
    id: 'slipstream',
    name: 'Draft Wing',
    cost: 850,
    ability: '+28% Passive Boost Recovery',
    colorHex: '#f59e0b',
    nitroRecoveryBonus: 0.28,
    creditBonus: 0.08,
    nearMissRadiusBonus: 0.2,
  },
  {
    id: 'magnet',
    name: 'Pulse Collector',
    cost: 1400,
    ability: '+25% Checkpoint & Overtake Credits',
    colorHex: '#a855f7',
    nitroRecoveryBonus: 0.15,
    creditBonus: 0.25,
    nearMissRadiusBonus: 0.45,
  },
];

export function getDroneSpec(id?: DroneId): DroneSpec {
  if (!id) return HORIZON_DRONES[0];
  return HORIZON_DRONES.find((d) => d.id === id) ?? HORIZON_DRONES[0];
}

export function getHorizonRegionAtDistance(distanceM: number): HorizonRegionSpec {
  const d = Math.max(0, distanceM);
  for (const r of HORIZON_REGIONS) {
    if (d >= r.startM && d < r.endM) return r;
  }
  return HORIZON_REGIONS[HORIZON_REGIONS.length - 1];
}

export const HORIZON_CHECKPOINT_INTERVAL_M = 500;
export const HORIZON_CHUNK_LENGTH_M = 60;
export const HORIZON_VISIBLE_CHUNKS = 10;

export interface HorizonChunkDescriptor {
  index: number;
  startZ: number;
  distanceM: number;
  curveOffset: number;
  region: HorizonRegionSpec;
  hasArch: boolean;
  seed: number;
}

/**
 * Deterministic bounded chunk generator for Horizon Highway so endless runs
 * reuse fixed geometry pools with zero memory growth.
 */
export function describeHorizonChunk(chunkIndex: number): HorizonChunkDescriptor {
  const idx = Math.max(0, Math.floor(chunkIndex));
  const distanceM = idx * HORIZON_CHUNK_LENGTH_M;
  const region = getHorizonRegionAtDistance(distanceM);
  // Deterministic pseudo-random seed
  const seed = Math.abs(Math.sin(idx * 12.9898 + 78.233) * 43758.5453) % 1;
  // Gentle bounded curve offset keeps highway readable without snapping
  const curveOffset = Math.sin(idx * 0.22) * 14 + Math.cos(idx * 0.09) * 8;
  const hasArch = idx > 0 && distanceM % HORIZON_CHECKPOINT_INTERVAL_M < HORIZON_CHUNK_LENGTH_M;
  return {
    index: idx,
    startZ: -idx * HORIZON_CHUNK_LENGTH_M,
    distanceM,
    curveOffset,
    region,
    hasArch,
    seed,
  };
}

export function computeNextCheckpointM(distanceM: number): number {
  const safe = Math.max(0, distanceM);
  return (Math.floor(safe / HORIZON_CHECKPOINT_INTERVAL_M) + 1) * HORIZON_CHECKPOINT_INTERVAL_M;
}
