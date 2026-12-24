export type CameraMode = 'chase' | 'cockpit';

export type RacePhase = 'menu' | 'countdown' | 'racing' | 'paused' | 'finished';

export type LevelId = 1 | 2 | 3 | 4;

export type LevelDifficulty = 'Easy' | 'Medium' | 'Hard' | 'Stunt';

export type PaintFinishId =
  | 'midnight_blue'
  | 'crimson_pearl'
  | 'emerald_carbon'
  | 'solar_gold'
  | 'obsidian_stealth'
  | 'glacier_white'
  | 'sunset_orange'
  | 'cyber_violet';

export type SpoilerStyleId = 'gt_wing' | 'ducktail' | 'twin_pylon';

export type RimFinishId = 'gunmetal' | 'satin_gold' | 'chrome';

export interface CarCustomization {
  paintId: PaintFinishId;
  spoilerId: SpoilerStyleId;
  rimId: RimFinishId;
}

export interface LevelConfig {
  id: LevelId;
  name: string;
  difficulty: LevelDifficulty;
  subtitle: string;
  description: string;
  roadHalfWidth: number;
  shoulderHalfWidth: number;
  guardrailOffset: number;
  respawnDistance: number;
  steeringAssist: number; // 0..1 gentle lane-stability assist for beginners
  aiPaceMultiplier: number;
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  sunColorHex: number;
  sunIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  theme: 'coastal' | 'canyon' | 'alpine' | 'arena';
  isArena?: boolean;
}

export interface InputState {
  accelerate: boolean;
  brake: boolean;
  steerLeft: boolean;
  steerRight: boolean;
  nitro: boolean;
}

export interface RacerConfig {
  id: string;
  name: string;
  isPlayer: boolean;
  colorHex: string;
  accentHex: string;
  hasRacingStripes: boolean;
  topSpeedKmh: number;
  accelMultiplier: number;
  laneBias: number;
}

export interface MinimapRacerPoint {
  id: string;
  name: string;
  x: number;
  z: number;
  heading: number;
  colorHex: string;
  isPlayer: boolean;
  rank: number;
}

export interface ScreenTagProjection {
  id: string;
  name: string;
  colorHex: string;
  rank: number;
  screenX: number;
  screenY: number;
  visible: boolean;
  distance: number;
}

export interface HudTelemetry {
  levelId: LevelId;
  levelName: string;
  levelDifficulty: LevelDifficulty;
  trackLengthKm: number;
  speedKmh: number;
  gear: number;
  rpmRatio: number;
  nitro: number; // 0..100
  isBoosting: boolean;
  isDrifting: boolean;
  driftScore: number;
  airScore: number;
  bestDriftCombo: number;
  currentCombo: number;
  isAirborne: boolean;
  airTime: number;
  ringsCollected: number;
  stuntBanner: string | null;
  isArena: boolean;
  arenaTimeRemainingMs: number;
  isOffTrack: boolean;
  isRespawning: boolean;
  respawnTimer: number;
  sharpTurnAlert: 'left' | 'right' | null;
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  lapTimeMs: number;
  bestLapMs: number | null;
  totalTimeMs: number;
  countdownValue: number; // 3, 2, 1, 0 (GO)
  phase: RacePhase;
  cameraMode: CameraMode;
  audioMuted: boolean;
  standings: Array<{
    id: string;
    name: string;
    colorHex: string;
    isPlayer: boolean;
    rank: number;
    lap: number;
    finishTimeMs: number | null;
  }>;
}
