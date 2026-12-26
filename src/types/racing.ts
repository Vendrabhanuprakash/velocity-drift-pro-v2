export type CameraMode = 'chase' | 'cockpit' | 'hood' | 'far';

export type GameMode = 'race' | 'time_trial' | 'trick' | 'traffic' | 'free_drive';

export type TimeOfDay = 'day' | 'night';

export type LanguageCode = 'en' | 'es' | 'pt' | 'ru' | 'tr' | 'de' | 'id';

export interface ActiveMissionState {
  index: number;
  titleKey: string;
  label: string;
  current: number;
  target: number;
  rewardCredits: number;
  completedAll: boolean;
}

export type RacePhase = 'menu' | 'countdown' | 'racing' | 'paused' | 'finished';

export type LevelId = 1 | 2 | 3 | 4;

export type LevelDifficulty = 'Easy' | 'Medium' | 'Hard' | 'Stunt';

export type PaintFinishId =
  | 'liquid_silver'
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

export type UnderglowId =
  | 'none'
  | 'electric_cyan'
  | 'solar_gold'
  | 'crimson_pulse'
  | 'cyber_violet';

export type CarId =
  | 'veloce_s7'
  | 'vortex_r35'
  | 'apex_gt9'
  | 'titan_v8'
  | 'sakura_rz'
  | 'stallion_500'
  | 'vector_tr'
  | 'solstice_rf';

export type GarageFocusPart = 'hero' | 'car' | 'paint' | 'spoiler' | 'rim' | 'underglow';

export interface CarCustomization {
  carId?: CarId;
  paintId: PaintFinishId;
  spoilerId: SpoilerStyleId;
  rimId: RimFinishId;
  underglowId?: UnderglowId;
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
  gameMode: GameMode;
  timeOfDay: TimeOfDay;
  trackLengthKm: number;
  speedKmh: number;
  gear: number;
  rpmRatio: number;
  nitro: number; // 0..100
  isBoosting: boolean;
  isDrifting: boolean;
  driftScore: number;
  driftDistanceM: number;
  airScore: number;
  nearMissCount: number;
  nearMissScore: number;
  bestDriftCombo: number;
  currentCombo: number;
  comboTimerRatio: number; // 0..1 remaining decay bar
  isAirborne: boolean;
  airTime: number;
  ringsCollected: number;
  starsCollected: number;
  totalStars: number;
  damageStage: 0 | 1 | 2 | 3;
  reviveAvailable: boolean;
  showReviveCard: boolean;
  slowMoActive: boolean;
  trickTargetScore: number;
  stuntBanner: string | null;
  isArena: boolean;
  arenaTimeRemainingMs: number;
  isOffTrack: boolean;
  isRespawning: boolean;
  respawnTimer: number;
  nextRingAngle?: number | null; // radians relative to player heading (0 = straight ahead)
  nextRingDist?: number | null;  // meters to nearest ready Nitro ring
  foundrySector?: 'yard' | 'mid' | 'sky';
  foundryGrounded?: number;
  foundryAltitudeM?: number;
  foundryEvent?: string | null;
  foundryDriftSec?: number;
  foundryNearMisses?: number;
  foundryCleanLandings?: number;
  foundryChain?: number;
  foundryMultiplier?: number;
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
