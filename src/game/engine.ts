import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { gsap } from 'gsap';

import {
  CameraMode,
  CarCustomization,
  CarId,
  CarUpgrades,
  ControlLayout,
  DroneId,
  GameMode,
  GarageFocusPart,
  GraphicsQuality,
  HudTelemetry,
  InputState,
  LapCountOption,
  LevelId,
  LevelTheme,
  MinimapRacerPoint,
  RacePhase,
  RacerConfig,
  ScreenTagProjection,
  ShowroomPreset,
  TimeOfDay,
} from '../types/racing';
import { createProceduralTextures, ProceduralTextures } from './textures';
import { getCarSpec, getPaintFinish } from './garage';
import { computeUpgradeMultipliers, DEFAULT_UPGRADES } from './missions';
import { LEVELS } from './levels';
import { RacingTrack } from './track';
import { createSupercar, SupercarRig } from './supercar';
import { createRosterCar } from './carRosterModels';
import { preloadRacingDriver } from './racingDriver';
import { EffectsSystem } from './particles';
import { RacingAudioEngine } from './audio';
import { createSkyDome } from './sky';
import { DRIFT_EVENT_DURATION_MS, ProfessionalDriftScorer } from './driftSystem';
import {
  getFoundryDriftEvent,
  type FoundryDriftEventId,
  type FoundryDriftSectionId,
} from './foundryDriftPark/layout';
import {
  computeNextCheckpointM,
  getDroneSpec,
  HORIZON_CHECKPOINT_INTERVAL_M,
} from './horizonHighway';
import {
  buildTrafficVehicleMesh,
  createSharedTrafficAssets,
  type TrafficVehicleKind,
} from './trafficModels';
import {
  FOUNDRY_PROPS,
  FOUNDRY_SPAWNS,
  FOUNDRY_TRUCK_COUNT,
  FOUNDRY_YARD_HALF_X,
  FOUNDRY_YARD_HALF_Z,
  queryFoundrySurface,
  resolveFoundrySolidCollisions,
  sampleFoundryTruck,
  type FoundrySector,
} from './stuntArena/arena';
import { FoundryCombo } from './stuntArena/scoring';

export const RACER_CONFIGS: RacerConfig[] = [
  {
    id: 'player',
    name: 'YOU',
    isPlayer: true,
    colorHex: '#162642',
    accentHex: '#38bdf8',
    hasRacingStripes: false,
    topSpeedKmh: 298,
    accelMultiplier: 1.0,
    laneBias: 0,
  },
  {
    id: 'ai-red',
    name: 'V. Rossi',
    isPlayer: false,
    colorHex: '#dc2626',
    accentHex: '#fecaca',
    hasRacingStripes: false,
    topSpeedKmh: 292,
    accelMultiplier: 0.99,
    laneBias: -2.4,
  },
  {
    id: 'ai-yellow',
    name: 'K. Sato',
    isPlayer: false,
    colorHex: '#eab308',
    accentHex: '#fef08a',
    hasRacingStripes: false,
    topSpeedKmh: 288,
    accelMultiplier: 0.97,
    laneBias: 2.6,
  },
  {
    id: 'ai-green',
    name: 'L. Vance',
    isPlayer: false,
    colorHex: '#10b981',
    accentHex: '#a7f3d0',
    hasRacingStripes: false,
    topSpeedKmh: 284,
    accelMultiplier: 0.95,
    laneBias: -3.2,
  },
  {
    id: 'ai-black',
    name: 'M. Kurosawa',
    isPlayer: false,
    colorHex: '#18181b',
    accentHex: '#94a3b8',
    hasRacingStripes: false,
    topSpeedKmh: 295,
    accelMultiplier: 1.01,
    laneBias: 1.5,
  },
  {
    id: 'ai-orange',
    name: 'A. Moreau',
    isPlayer: false,
    colorHex: '#f97316',
    accentHex: '#fed7aa',
    hasRacingStripes: false,
    topSpeedKmh: 281,
    accelMultiplier: 0.94,
    laneBias: 3.4,
  },
];

interface RacerState {
  config: RacerConfig;
  rig: SupercarRig;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number; // m/s
  steerAngle: number;
  steerHoldTime: number;
  driftAngle: number;
  isDrifting: boolean;
  driftScore: number;
  nitro: number; // 0..100
  isBoosting: boolean;
  isOffTrack: boolean;
  respawnTimer: number;
  invulnTimer: number;
  wheelSpin: number;
  sampleIdx: number;
  lapProgress: number; // 0..1
  passedMidpoint: boolean;
  lap: number; // 1..totalLaps
  totalProgress: number; // lap + lapProgress
  rank: number;
  lapStartTimeMs: number;
  bestLapMs: number | null;
  finishTimeMs: number | null;
  pitchTilt: number;
  rollTilt: number;
  skidAccum: number;
  dustAccum: number;
  exhaustAccum: number;
  aiOverTakeOffset: number;
  aiNitroCooldown: number;
  prevSkidValid: boolean;
  prevSkidLX: number;
  prevSkidLY: number;
  prevSkidLZ: number;
  prevSkidRX: number;
  prevSkidRY: number;
  prevSkidRZ: number;
  prevSkidLNx: number;
  prevSkidLNz: number;
  prevSkidRNx: number;
  prevSkidRNz: number;
  skidUvL: number;
  skidUvR: number;
  vy: number;
  isAirborne: boolean;
  wasOnRamp: boolean;
  lastRampSlope: number;
  airTime: number;
  airScore: number;
  bestDriftCombo: number;
  currentCombo: number;
  comboDecayTimer: number;
  ringsCollected: number;
  padBoostTimer: number;
  padCooldown: number;
}

const ARENA_DURATION_MS = 120000;
const TRICK_DURATION_MS = 90000;
const TRICK_TARGET_SCORE = 8500;
const COMBO_DECAY_SECONDS = 3.5;
const MAX_COMBO = 10;
const GRAVITY_ASCEND = 16.5;
const GRAVITY_DESCEND = 23.0;
const MAX_SKID_SEGMENTS = 1400;
const MAX_DRIFT_SMOKE = 240;

interface TrafficCar {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  sampleIdx: number;
  laneOffset: number;
  dir: 1 | -1;
  arenaAngle: number;
  arenaRadius: number;
  nearMissAwarded: boolean;
  hitCooldown: number;
}

interface DriftSmokeSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  sizeStart: number;
  sizeEnd: number;
  baseAlpha: number;
  rot: number;
  rotSpeed: number;
}

// Pre-allocated scratch math helpers (zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class RacingEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private sunTarget: THREE.Object3D;
  private environmentMap: THREE.Texture | null = null;
  private skyDome: THREE.Mesh | null = null;
  private textures: ProceduralTextures;
  private track: RacingTrack;
  private effects: EffectsSystem;
  public readonly audio = new RacingAudioEngine();

  // Continuous feathered tire skid ribbon trail buffer (hugs road surface cleanly)
  private skidRibbonGeo: THREE.BufferGeometry;
  private skidRibbonMat: THREE.MeshBasicMaterial;
  private skidRibbonMesh: THREE.Mesh;
  private skidPositions: Float32Array;
  private skidUvs: Float32Array;
  private skidCursor = 0;

  // Soft organic multi-layered drift & exhaust smoke billboard pool (opacity 0.35 -> 0.0)
  private smokeGeo: THREE.PlaneGeometry;
  private smokeMat: THREE.MeshBasicMaterial;
  private smokeMesh: THREE.InstancedMesh;
  private smokeSlots: DriftSmokeSlot[] = [];
  private smokeAlphas: Float32Array;
  private smokeAlphaAttr: THREE.InstancedBufferAttribute;
  private smokeCursor = 0;
  private readonly smokeDummy = new THREE.Object3D();
  private readonly smokeColorTmp = new THREE.Color();
  private readonly sunDirection = new THREE.Vector3(0.55, 0.28, 0.78).normalize();

  private readonly isSoftwareGl: boolean;
  private currentLevelId: LevelId = 1;
  private racers: RacerState[] = [];
  private phase: RacePhase = 'menu';
  private phaseBeforeSystemPause: RacePhase | null = null;
  private systemPaused = false;
  private firstFrameNotified = false;
  private cameraMode: CameraMode = 'chase';
  private gameMode: GameMode = 'race';
  private timeOfDay: TimeOfDay = 'day';
  private startWithFullNitro = false;
  private audioMuted = false;
  private userAudioMuted = false;
  private systemAudioMuted = false;
  private maxPixelRatio = 1.5;
  private graphicsQuality: GraphicsQuality = 'high';
  private physicsAccumulator = 0;
  private orbitYaw = 0.65;
  private orbitPitch = 0.32;
  private orbitDist = 8.5;
  private orbitDragPointerId: number | null = null;
  private orbitLastX = 0;
  private orbitLastY = 0;

  private countdownTimer = 3.0;
  private lastCountdownBeep = 4;
  private raceElapsedMs = 0;

  private slowMoPunchTimer = 0;
  private manualSlowMo = false;
  private driftHoldTimer = 0;
  private driftBoostTimer = 0;
  private driftDistanceM = 0;
  private distanceDrivenM = 0;
  private airSpinAccum = 0;
  private airSpinVel = 0;
  private airSpinsAwarded = 0;
  private airFlipAccum = 0;
  private airFlipVel = 0;
  private airFlipsAwarded = 0;
  private playerGroundY = 0;
  private nearMissCount = 0;
  private nearMissScore = 0;
  private steeringSensitivity = 1.0;
  private reducedShake = false;
  private controlLayout: ControlLayout = 'casual';
  private touchAutoAccelEnabled = false;
  private upgrades: CarUpgrades = { ...DEFAULT_UPGRADES };
  private autoScaleWindowSec = 0;
  private autoScaleFrames = 0;
  private autoScaledQuality = false;
  private autoScaleAppliedOnce = false;
  private firstInputFired = false;
  private firstDriftFired = false;
  private firstNearMissFired = false;
  private firstNitroFired = false;
  private damageStage: 0 | 1 | 2 | 3 = 0;
  private maxDamageStage = 3;
  private passiveNitroRegen = 0;
  private reviveUsed = false;
  private showReviveCard = false;
  private damageSmokeAccum = 0;
  private totalLaps: LapCountOption = 3;
  private readonly driftScorer = new ProfessionalDriftScorer();
  private driftAssist = true;
  private foundryDriftEventId: FoundryDriftEventId = 'foundry_grand_prix';
  private foundryDriftSection: FoundryDriftSectionId = 'outer';
  private driftSnap = {
    slipDeg: 0,
    activePoints: 0,
    transitions: 0,
    clipHits: 0,
    zoneValid: false,
    cleanRun: true,
  };
  private lastWallHitMs = -10000;
  private equippedDrone: DroneId = 'none';
  private droneMesh: THREE.Group | null = null;
  private droneDisposables: Array<{ dispose: () => void }> = [];
  private horizonRegionName = 'Urban Outskirts';
  private horizonCheckpointM = HORIZON_CHECKPOINT_INTERVAL_M;
  private lastHorizonCheckpointM = 0;
  private finishLocked = false;
  private celebrationActive = false;
  private celebrationTimer = 0;
  private celebrationBurstTimer = 0;
  private celebrationYaw = 0;
  private celebrationGoldHeavy = false;
  private collectedStarIds = new Set<string>();
  private trafficCars: TrafficCar[] = [];
  private trafficGroup = new THREE.Group();
  private trafficDisposables: Array<{ dispose: () => void }> = [];

  private readonly foundryCombo = new FoundryCombo();
  private foundrySector: FoundrySector = 'yard';
  private foundryBrokenProps = new Set<number>();
  private foundryNearTrucks = new Set<number>();
  private foundryGrounded = 4;
  private foundryRecoverTimer = 0;
  private foundryTruckHitCooldown = 0;
  private foundryLastSurfaceId: string | undefined;
  private foundryDriftTick = 0;

  private input: InputState = {
    accelerate: false,
    brake: false,
    steerLeft: false,
    steerRight: false,
    nitro: false,
  };

  private cameraPos = new THREE.Vector3();
  private cameraLookAt = new THREE.Vector3();
  private cameraShake = 0;
  private nitroShake = 0;
  private isNitroShakeActive = false;
  private suspY = 0;
  private suspVy = 0;
  private hitStopTimer = 0;
  private camLookAheadX = 0;
  private camLookAheadY = 0;
  private camLookAheadZ = 0;
  private fovTween: gsap.core.Tween | null = null;
  private nitroShakeTween: gsap.core.Tween | null = null;
  private menuOrbitAngle = 0;
  private menuOrbitRadius = 9.5;
  private garagePreviewActive = false;
  private menuShowroomMode: 'home' | 'garage' | 'modes' = 'home';
  private activePlayerCarId: CarId = 'veloce_s7';
  private playerDriftGripMult = 1.0;
  private playerNitroDrainMult = 1.0;
  private showroomGroup = new THREE.Group();
  private showroomTurntableSpinner = new THREE.Group();
  private showroomHeadlightBounce: THREE.PointLight | null = null;
  private showroomDustPoints: THREE.Points | null = null;
  private showroomGlowMat: THREE.MeshStandardMaterial | null = null;
  private showroomAccentMat: THREE.MeshStandardMaterial | null = null;
  private showroomEnvMap: THREE.Texture | null = null;
  private showroomDisposables: Array<{ dispose: () => void }> = [];
  private garageOrbitYaw = 0.56;
  private garageOrbitPitch = 0.25;
  private garageOrbitDist = 6.95;
  private garageTargetYaw = 0.56;
  private garageTargetPitch = 0.25;
  private garageTargetDist = 6.95;
  private garageCurLookY = 0.66;
  private garageTargetLookY = 0.66;
  private garageCurLookRight = 0.0;
  private garageTargetLookRight = 0.0;
  private garageAutoSpinPausedUntil = 0;
  private garageDragPointerId: number | null = null;
  private garageLastPointerX = 0;
  private garageLastPointerY = 0;
  private currentFov = 56;
  private requestedFov = 56;
  private chaseYaw = Math.PI;
  private chaseDist = 5.2;
  private stuntElapsed = 0;
  private stuntBanner: string | null = null;
  private stuntBannerTimer = 0;

  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private hudThrottleAccum = 0;

  private onTelemetryUpdate: (telemetry: HudTelemetry) => void;
  private onMinimapUpdate: (points: MinimapRacerPoint[]) => void;
  private onTagsUpdate: (tags: ScreenTagProjection[]) => void;
  private onFirstFrame?: () => void;
  private onRaceFrame?: (timestamp: number, active: boolean) => void;
  private onStarCollected?: (starId: string) => void;
  private onQualityAutoScaled?: (preset: GraphicsQuality) => void;
  private onMilestone?: (kind: 'first_input' | 'first_drift' | 'first_near_miss' | 'first_nitro') => void;
  private lastBumpSoundMs = -Infinity;

  constructor(
    container: HTMLElement,
    callbacks: {
      onTelemetry: (t: HudTelemetry) => void;
      onMinimap: (pts: MinimapRacerPoint[]) => void;
      onTags: (tags: ScreenTagProjection[]) => void;
      onFirstFrame?: () => void;
      onRaceFrame?: (timestamp: number, active: boolean) => void;
      onStarCollected?: (starId: string) => void;
      onQualityAutoScaled?: (preset: GraphicsQuality) => void;
      onMilestone?: (kind: 'first_input' | 'first_drift' | 'first_near_miss' | 'first_nitro') => void;
      touchDevice?: boolean;
      initialMuted?: boolean;
      maxPixelRatio?: number;
    }
  ) {
    this.container = container;
    this.onTelemetryUpdate = callbacks.onTelemetry;
    this.onMinimapUpdate = callbacks.onMinimap;
    this.onTagsUpdate = callbacks.onTags;
    this.onFirstFrame = callbacks.onFirstFrame;
    this.onRaceFrame = callbacks.onRaceFrame;
    this.onStarCollected = callbacks.onStarCollected;
    this.onQualityAutoScaled = callbacks.onQualityAutoScaled;
    this.onMilestone = callbacks.onMilestone;
    this.touchAutoAccelEnabled = Boolean(callbacks.touchDevice);
    this.maxPixelRatio = Math.min(callbacks.maxPixelRatio ?? 1.5, 1.5);
    if (callbacks.initialMuted !== undefined) {
      this.systemAudioMuted = callbacks.initialMuted;
      this.audioMuted = callbacks.initialMuted;
      this.audio.setMuted(this.audioMuted);
    }

    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.maxPixelRatio)
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const initialLvl = LEVELS[this.currentLevelId].config;
    const initSky = this.getGoldenHourPalette(initialLvl.theme);
    this.scene.background = new THREE.Color(initSky.fogHex);
    this.scene.fog = new THREE.FogExp2(initSky.fogHex, initSky.fogDensity);
    this.scene.environmentIntensity = 1.0;

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.15, 2200);

    this.updateEnvironment(initSky.zenithHex, initSky.horizonHex);

    // Golden-Hour Coastal Hemisphere Fill + Warm Sun aligned with sky dome glow
    this.hemiLight = new THREE.HemisphereLight(
      initSky.hemiSkyHex,
      initSky.hemiGroundHex,
      1.0
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(initSky.sunHex, 2.0);
    this.sunLight.position.set(
      this.sunDirection.x * 110,
      this.sunDirection.y * 110,
      this.sunDirection.z * 110
    );
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(3072, 3072);
    this.sunLight.shadow.radius = 2.0;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 220;
    const d = 32;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.018;

    this.sunTarget = new THREE.Object3D();
    this.scene.add(this.sunTarget);
    this.sunLight.target = this.sunTarget;
    this.scene.add(this.sunLight);

    // Cool opposing sky rim backlight for metallic body contour separation (tuned stronger in Skyline Foundry)
    this.rimLight = new THREE.DirectionalLight(0xa7d8ff, 0.34);
    this.rimLight.position.set(-70, 42, -90);
    this.scene.add(this.rimLight);

    // Procedural Textures, Circuit Track, Effects & 6 Sculpted Supercars
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.track = new RacingTrack(this.currentLevelId, this.textures);
    this.scene.add(this.track.group);
    this.scene.add(this.trafficGroup);

    this.effects = new EffectsSystem(this.textures);
    this.scene.add(this.effects.group);

    // Continuous Feathered Tire Skid Ribbon Buffer (6 verts / 2 triangles per segment)
    this.skidPositions = new Float32Array(MAX_SKID_SEGMENTS * 6 * 3);
    this.skidUvs = new Float32Array(MAX_SKID_SEGMENTS * 6 * 2);
    this.skidRibbonGeo = new THREE.BufferGeometry();
    const skidPosAttr = new THREE.BufferAttribute(this.skidPositions, 3);
    skidPosAttr.setUsage(THREE.DynamicDrawUsage);
    const skidUvAttr = new THREE.BufferAttribute(this.skidUvs, 2);
    skidUvAttr.setUsage(THREE.DynamicDrawUsage);
    this.skidRibbonGeo.setAttribute('position', skidPosAttr);
    this.skidRibbonGeo.setAttribute('uv', skidUvAttr);
    this.skidRibbonMat = new THREE.MeshBasicMaterial({
      map: this.textures.skidMarkMap,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.skidRibbonMesh = new THREE.Mesh(this.skidRibbonGeo, this.skidRibbonMat);
    this.skidRibbonMesh.frustumCulled = false;
    this.scene.add(this.skidRibbonMesh);

    // Soft Organic Multi-Layered Drift & Exhaust Smoke Pool (smooth fade 0.35 -> 0.0)
    this.smokeGeo = new THREE.PlaneGeometry(1, 1);
    this.smokeAlphas = new Float32Array(MAX_DRIFT_SMOKE);
    this.smokeAlphaAttr = new THREE.InstancedBufferAttribute(this.smokeAlphas, 1);
    this.smokeAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.smokeGeo.setAttribute('aAlpha', this.smokeAlphaAttr);
    this.smokeMat = new THREE.MeshBasicMaterial({
      map: this.textures.smokeParticleMap,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.smokeMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aAlpha;\nvarying float vSmokeAlpha;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSmokeAlpha = aAlpha;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vSmokeAlpha;')
        .replace('#include <dithering_fragment>', 'gl_FragColor.a *= vSmokeAlpha;\n#include <dithering_fragment>');
    };
    this.smokeMesh = new THREE.InstancedMesh(this.smokeGeo, this.smokeMat, MAX_DRIFT_SMOKE);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_DRIFT_SMOKE; i++) {
      this.smokeSlots.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 1,
        sizeStart: 0.6,
        sizeEnd: 2.8,
        baseAlpha: 0.35,
        rot: 0,
        rotSpeed: 0,
      });
      this.smokeAlphas[i] = 0;
      this.smokeMesh.setMatrixAt(i, zeroMat);
      this.smokeMesh.setColorAt(i, new THREE.Color(0xefeae2));
    }
    this.smokeMesh.computeBoundingSphere();
    this.scene.add(this.smokeMesh);

    // Kick off non-blocking shared CC0 rigged driver GLB load once for all 8 cars
    void preloadRacingDriver().catch(() => {});

    for (const cfg of RACER_CONFIGS) {
      const rig = createSupercar(cfg, this.textures, this.isSoftwareGl);
      this.scene.add(rig.root);
      this.racers.push(this.createInitialRacerState(cfg, rig));
    }

    this.resetGridPositions();

    // Post-Processing: EffectComposer + calibrated UnrealBloomPass + OutputPass on real GPUs
    if (!this.isSoftwareGl) {
      const composer = new EffectComposer(this.renderer);
      composer.setSize(width, height);
      composer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, this.maxPixelRatio)
      );
      composer.addPass(new RenderPass(this.scene, this.camera));

      // Calibrated high-threshold bloom pass so headlights & LEDs glow softly with zero blowout
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.20, // strength
        0.24, // radius
        1.25  // threshold
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloomPass;

      this.renderer.compile(this.scene, this.camera);
    }

    this.initShowroom();

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('pointerdown', this.handleGaragePointerDown);
    window.addEventListener('pointermove', this.handleGaragePointerMove);
    window.addEventListener('pointerup', this.handleGaragePointerUp);
    window.addEventListener('pointercancel', this.handleGaragePointerUp);

    this.emitHudSnapshot();
    this.lastTimestamp = performance.now();
    this.tick(this.lastTimestamp);
  }

  private buildShowroomEnvironment(): THREE.Texture {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x1b2136);

    // Warm sunset horizon card vs cool twilight ceiling for rich automotive paint reflections
    const shellGeo = new THREE.SphereGeometry(22, 24, 16);
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 256;
    skyCanvas.height = 128;
    const sCtx = skyCanvas.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0.0, '#16203a');
      grad.addColorStop(0.32, '#3a3054');
      grad.addColorStop(0.50, '#d96b43');
      grad.addColorStop(0.58, '#ffb061');
      grad.addColorStop(0.64, '#242b40');
      grad.addColorStop(1.0, '#0f1522');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 256, 128);
    }
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const shellMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(shellGeo, shellMat));

    const added: Array<{ dispose: () => void }> = [shellGeo, skyTex, shellMat];

    // Elongated overhead cool-blue industrial LED strips for razor-sharp hood/roof highlights
    const stripGeo = new THREE.PlaneGeometry(14, 0.72);
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xbde0ff, side: THREE.DoubleSide });
    added.push(stripGeo, stripMat);
    for (const zOff of [-4.4, -1.9, 1.9, 4.4]) {
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.position.set(0, 6.2, zOff);
      strip.rotation.x = Math.PI / 2;
      envScene.add(strip);
    }

    // Warm orange sunset bounce card on horizon side & crisp cool blue bounce on headlight side
    const horizonGeo = new THREE.PlaneGeometry(16, 4.5);
    const horizonMat = new THREE.MeshBasicMaterial({ color: 0xff8c42, side: THREE.DoubleSide });
    const horizonCard = new THREE.Mesh(horizonGeo, horizonMat);
    horizonCard.position.set(-10.5, 2.2, -9.5);
    horizonCard.lookAt(0, 1.0, 0);
    envScene.add(horizonCard);

    const blueCardGeo = new THREE.PlaneGeometry(8, 3.0);
    const blueCardMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });
    const blueCard = new THREE.Mesh(blueCardGeo, blueCardMat);
    blueCard.position.set(8.5, 1.4, 9.0);
    blueCard.lookAt(0, 0.6, 0);
    envScene.add(blueCard);

    const amberStripGeo = new THREE.PlaneGeometry(6.5, 0.9);
    const amberStripMat = new THREE.MeshBasicMaterial({ color: 0xffaa2b, side: THREE.DoubleSide });
    const amberCard = new THREE.Mesh(amberStripGeo, amberStripMat);
    amberCard.position.set(-9.5, 2.8, 3.5);
    amberCard.lookAt(0, 1.0, 0);
    envScene.add(amberCard);
    added.push(horizonGeo, horizonMat, blueCardGeo, blueCardMat, amberStripGeo, amberStripMat);

    let tex: THREE.Texture;
    try {
      tex = pmrem.fromScene(envScene, 0.025).texture;
    } finally {
      pmrem.dispose();
      for (const d of added) d.dispose();
    }
    return tex;
  }

  private initShowroom(): void {
    this.showroomGroup.visible = false;
    this.showroomGroup.name = 'showroomStage';
    this.showroomEnvMap = this.buildShowroomEnvironment();

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // 1. Wet industrial concrete floor texture (albedo + puddle roughness map)
    const floorCanvas = document.createElement('canvas');
    floorCanvas.width = 512;
    floorCanvas.height = 512;
    const fCtx = floorCanvas.getContext('2d');
    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = 512;
    roughCanvas.height = 512;
    const rCtx = roughCanvas.getContext('2d');
    if (fCtx && rCtx) {
      fCtx.fillStyle = '#191d26';
      fCtx.fillRect(0, 0, 512, 512);
      // Base semi-rough damp concrete
      rCtx.fillStyle = '#9c9c9c';
      rCtx.fillRect(0, 0, 512, 512);

      // Concrete trowel variation & grit
      for (let i = 0; i < 1800; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const r = 1 + Math.random() * 5;
        const lum = 18 + Math.floor(Math.random() * 20);
        fCtx.fillStyle = `rgba(${lum}, ${lum + 3}, ${lum + 9}, 0.24)`;
        fCtx.beginPath();
        fCtx.arc(x, y, r, 0, Math.PI * 2);
        fCtx.fill();
        const rVal = 110 + Math.floor(Math.random() * 90);
        rCtx.fillStyle = `rgba(${rVal}, ${rVal}, ${rVal}, 0.22)`;
        rCtx.beginPath();
        rCtx.arc(x, y, r * 1.3, 0, Math.PI * 2);
        rCtx.fill();
      }

      // Expansive mirror-wet puddles catching sunset orange & cool blue headlights
      const puddles: Array<[number, number, number, number]> = [
        [256, 290, 145, 92],
        [150, 195, 115, 70],
        [372, 235, 128, 76],
        [220, 415, 130, 62],
        [330, 135, 100, 58],
        [110, 355, 85, 52],
      ];
      for (const [px, py, rx, ry] of puddles) {
        fCtx.save();
        fCtx.translate(px, py);
        fCtx.scale(1, ry / rx);
        const pAlb = fCtx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
        pAlb.addColorStop(0, 'rgba(8, 10, 16, 0.58)');
        pAlb.addColorStop(0.7, 'rgba(10, 13, 20, 0.34)');
        pAlb.addColorStop(1, 'rgba(10, 13, 20, 0)');
        fCtx.fillStyle = pAlb;
        fCtx.beginPath();
        fCtx.arc(0, 0, rx, 0, Math.PI * 2);
        fCtx.fill();
        fCtx.restore();

        rCtx.save();
        rCtx.translate(px, py);
        rCtx.scale(1, ry / rx);
        const pR = rCtx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
        pR.addColorStop(0, 'rgba(10, 10, 10, 0.96)');
        pR.addColorStop(0.68, 'rgba(24, 24, 24, 0.85)');
        pR.addColorStop(1, 'rgba(130, 130, 130, 0)');
        rCtx.fillStyle = pR;
        rCtx.beginPath();
        rCtx.arc(0, 0, rx, 0, Math.PI * 2);
        rCtx.fill();
        rCtx.restore();
      }

      // Crisp concrete slab expansion joints
      fCtx.strokeStyle = 'rgba(10, 12, 18, 0.55)';
      fCtx.lineWidth = 2;
      for (const pos of [128, 256, 384]) {
        fCtx.beginPath();
        fCtx.moveTo(pos, 0);
        fCtx.lineTo(pos, 512);
        fCtx.stroke();
        fCtx.beginPath();
        fCtx.moveTo(0, pos);
        fCtx.lineTo(512, pos);
        fCtx.stroke();
      }
    }
    const floorTex = new THREE.CanvasTexture(floorCanvas);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(3, 3);
    floorTex.anisotropy = maxAniso;

    const floorRoughTex = new THREE.CanvasTexture(roughCanvas);
    floorRoughTex.wrapS = THREE.RepeatWrapping;
    floorRoughTex.wrapT = THREE.RepeatWrapping;
    floorRoughTex.repeat.set(3, 3);
    floorRoughTex.anisotropy = maxAniso;

    // Large wet industrial rooftop concrete floor (y = -0.02 so car sits directly on wet concrete)
    const floorGeo = new THREE.CircleGeometry(28, 72);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b4252,
      map: floorTex,
      roughnessMap: floorRoughTex,
      metalness: 0.42,
      roughness: 0.72,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.55,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.03;
    floorMesh.receiveShadow = true;
    this.showroomGroup.add(floorMesh);

    // 2. Curved City Skyline at Sunset Panorama Backdrop (1024x512 CanvasTexture)
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 1024;
    skyCanvas.height = 512;
    const sCtx = skyCanvas.getContext('2d');
    if (sCtx) {
      // Sunset sky gradient: deep indigo-violet -> dusty mauve -> warm tangerine -> golden peach horizon
      const skyGrad = sCtx.createLinearGradient(0, 0, 0, 512);
      skyGrad.addColorStop(0.0, '#181a30');
      skyGrad.addColorStop(0.24, '#362a4b');
      skyGrad.addColorStop(0.46, '#7b435b');
      skyGrad.addColorStop(0.64, '#d16b47');
      skyGrad.addColorStop(0.76, '#f6a855');
      skyGrad.addColorStop(0.84, '#35263d');
      skyGrad.addColorStop(1.0, '#10131e');
      sCtx.fillStyle = skyGrad;
      sCtx.fillRect(0, 0, 1024, 512);

      // Soft warm glowing sunset cloud streaks across upper sky
      for (let i = 0; i < 26; i++) {
        const cx = (i * 97 + 40) % 1024;
        const cy = 65 + ((i * 53) % 210);
        const cw = 120 + (i % 5) * 65;
        const ch = 12 + (i % 3) * 14;
        const cGrad = sCtx.createRadialGradient(cx, cy, 4, cx, cy, cw * 0.55);
        cGrad.addColorStop(0, cy > 180 ? 'rgba(255, 166, 94, 0.36)' : 'rgba(235, 128, 112, 0.24)');
        cGrad.addColorStop(1, 'rgba(120, 62, 88, 0)');
        sCtx.save();
        sCtx.translate(cx, cy);
        sCtx.scale(1, ch / (cw * 0.55));
        sCtx.fillStyle = cGrad;
        sCtx.beginPath();
        sCtx.arc(0, 0, cw * 0.55, 0, Math.PI * 2);
        sCtx.fill();
        sCtx.restore();
      }

      // Soft sun glow behind skyline horizon
      const sunX = 560;
      const sunY = 330;
      const sunGlow = sCtx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 260);
      sunGlow.addColorStop(0, 'rgba(255, 226, 168, 0.72)');
      sunGlow.addColorStop(0.28, 'rgba(255, 148, 72, 0.38)');
      sunGlow.addColorStop(0.65, 'rgba(220, 92, 68, 0.12)');
      sunGlow.addColorStop(1, 'rgba(40, 26, 48, 0)');
      sCtx.fillStyle = sunGlow;
      sCtx.fillRect(0, 0, 1024, 512);

      // Distant mountain ridge silhouettes
      sCtx.fillStyle = '#2d263e';
      sCtx.beginPath();
      sCtx.moveTo(0, 420);
      for (let x = 0; x <= 1024; x += 24) {
        const ridge =
          Math.sin(x * 0.008) * 34 +
          Math.sin(x * 0.021 + 1.4) * 18 +
          Math.cos(x * 0.004) * 20;
        sCtx.lineTo(x, 352 - Math.abs(ridge));
      }
      sCtx.lineTo(1024, 420);
      sCtx.closePath();
      sCtx.fill();

      // Far misty skyscraper layer
      sCtx.fillStyle = '#242338';
      for (let x = 0; x < 1024; x += 18) {
        const seed = Math.abs(Math.sin(x * 12.9898) * 43758.5453) % 1;
        const h = 36 + seed * 108;
        const w = 10 + (seed * 16);
        sCtx.fillRect(x, 396 - h, w, h + 18);
      }

      // Mid/Foreground crisp city skyline towers with glowing windows & amber rim highlights
      for (let i = 0; i < 64; i++) {
        const x = (i * 17.5 - 10) % 1030;
        const s1 = Math.abs(Math.sin((i + 1) * 78.233) * 43758.5453) % 1;
        const s2 = Math.abs(Math.sin((i + 3) * 19.13) * 19191.23) % 1;
        const isHeroTower = i === 18 || i === 29 || i === 42 || i === 51;
        const w = isHeroTower ? 28 + s1 * 14 : 14 + s1 * 22;
        const h = isHeroTower ? 132 + s2 * 76 : 42 + s2 * 96;
        const topY = 412 - h;

        sCtx.fillStyle = i % 2 === 0 ? '#181a2a' : '#1f2134';
        sCtx.fillRect(x, topY, w, h + 30);

        // Warm sunset edge light along right/top of taller towers
        sCtx.fillStyle = 'rgba(255, 166, 98, 0.25)';
        sCtx.fillRect(x + w - 2, topY, 2, h);

        // Subtle spire on hero skyscrapers
        if (isHeroTower) {
          sCtx.fillStyle = '#1d1f32';
          sCtx.fillRect(x + w * 0.45, topY - 26, 2.5, 26);
          sCtx.fillStyle = '#ff6b4a';
          sCtx.fillRect(x + w * 0.45 - 1, topY - 28, 4.5, 3);
        }

        // Tiny glowing window clusters
        for (let wy = topY + 6; wy < 402; wy += 7) {
          for (let wx = x + 3; wx < x + w - 4; wx += 5) {
            const lit = Math.abs(Math.sin(wx * 3.17 + wy * 7.31)) % 1;
            if (lit > 0.62) {
              sCtx.fillStyle = lit > 0.87 ? 'rgba(255, 208, 126, 0.72)' : 'rgba(130, 198, 255, 0.42)';
              sCtx.fillRect(wx, wy, 2.2, 2.8);
            }
          }
        }
      }

      // Soft dusk horizon mist band tying city into rooftop edge
      const mist = sCtx.createLinearGradient(0, 345, 0, 465);
      mist.addColorStop(0, 'rgba(244, 152, 86, 0)');
      mist.addColorStop(0.55, 'rgba(196, 114, 92, 0.28)');
      mist.addColorStop(1, 'rgba(14, 16, 26, 0.92)');
      sCtx.fillStyle = mist;
      sCtx.fillRect(0, 345, 1024, 125);
    }

    const skyDomeTex = new THREE.CanvasTexture(skyCanvas);
    skyDomeTex.colorSpace = THREE.SRGBColorSpace;
    skyDomeTex.wrapS = THREE.RepeatWrapping;
    skyDomeTex.wrapT = THREE.ClampToEdgeWrapping;
    skyDomeTex.anisotropy = maxAniso;

    const panoramaGeo = new THREE.CylinderGeometry(36, 36, 26, 64, 1, true);
    const panoramaMat = new THREE.MeshBasicMaterial({
      map: skyDomeTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const panoramaMesh = new THREE.Mesh(panoramaGeo, panoramaMat);
    panoramaMesh.position.y = 6.2;
    panoramaMesh.rotation.y = Math.PI * 0.78;
    this.showroomGroup.add(panoramaMesh);

    // 3. Industrial Steel Gantry, Rooftop Parapet & Left Bay Wall
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x202633,
      metalness: 0.76,
      roughness: 0.44,
      envMapIntensity: 0.85,
    });
    const steelTrimMat = new THREE.MeshStandardMaterial({
      color: 0x455064,
      metalness: 0.84,
      roughness: 0.34,
      envMapIntensity: 0.95,
    });
    const darkConcreteMat = new THREE.MeshStandardMaterial({
      color: 0x252b38,
      metalness: 0.14,
      roughness: 0.82,
      envMapIntensity: 0.45,
    });

    // Subtle open-terrace parapet curb curving along far back horizon edge (keeps skyline fully open)
    const parapetGeo = new THREE.TorusGeometry(13.8, 0.24, 6, 48, Math.PI * 1.45);
    parapetGeo.rotateX(Math.PI / 2);
    const parapet = new THREE.Mesh(parapetGeo, darkConcreteMat);
    parapet.position.y = 0.22;
    parapet.rotation.z = Math.PI * 0.28;
    this.showroomGroup.add(parapet);

    // Industrial steel gantry framing the rear-left bay (echoing Image 2 composition)
    const columnGeo = new THREE.BoxGeometry(0.46, 8.8, 0.46);
    const trussLongGeo = new THREE.BoxGeometry(11.8, 0.42, 0.38);
    const trussCrossGeo = new THREE.BoxGeometry(0.32, 0.32, 6.2);
    const colPositions: Array<[number, number]> = [
      [-6.8, -5.6],
      [-2.2, -7.8],
      [-8.4, -1.0],
      [-7.2, 3.6],
    ];
    for (const [cx, cz] of colPositions) {
      const col = new THREE.Mesh(columnGeo, steelMat);
      col.position.set(cx, 4.35, cz);
      this.showroomGroup.add(col);
      // Cross flange cap near base
      const footing = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.32, 0.76), steelTrimMat);
      footing.position.set(cx, 0.14, cz);
      this.showroomGroup.add(footing);
    }
    const rearBeam = new THREE.Mesh(trussLongGeo, steelMat);
    rearBeam.position.set(-4.6, 8.2, -6.2);
    rearBeam.rotation.y = 0.42;
    const lowerCrossBeam = new THREE.Mesh(trussLongGeo, steelTrimMat);
    lowerCrossBeam.position.set(-4.6, 6.1, -6.2);
    lowerCrossBeam.rotation.y = 0.42;
    this.showroomGroup.add(rearBeam, lowerCrossBeam);

    for (let i = 0; i < 3; i++) {
      const cross = new THREE.Mesh(trussCrossGeo, steelMat);
      cross.position.set(-6.9 + i * 2.1, 7.6, -2.5 - i * 1.4);
      cross.rotation.y = 0.42;
      this.showroomGroup.add(cross);
    }

    // Diagonal brace beam on left gantry
    const braceGeo = new THREE.BoxGeometry(0.14, 5.2, 0.14);
    const braceA = new THREE.Mesh(braceGeo, steelTrimMat);
    braceA.position.set(-7.6, 4.8, -3.2);
    braceA.rotation.x = 0.58;
    const braceB = new THREE.Mesh(braceGeo, steelTrimMat);
    braceB.position.set(-4.5, 6.9, -6.7);
    braceB.rotation.z = 0.62;
    this.showroomGroup.add(braceA, braceB);

    // Partial concrete back-left bay wall with cool blue & warm amber overhead tube lights
    const bayWallGeo = new THREE.BoxGeometry(0.45, 7.4, 8.8);
    const bayWall = new THREE.Mesh(bayWallGeo, darkConcreteMat);
    bayWall.position.set(-8.6, 3.65, -2.2);
    bayWall.rotation.y = 0.25;
    this.showroomGroup.add(bayWall);

    // Hanging crimson-slate motorsport banner on rear-left gantry column
    const bannerCanvas = document.createElement('canvas');
    bannerCanvas.width = 128;
    bannerCanvas.height = 256;
    const bCtx = bannerCanvas.getContext('2d');
    if (bCtx) {
      const bg = bCtx.createLinearGradient(0, 0, 0, 256);
      bg.addColorStop(0, '#5a1e2e');
      bg.addColorStop(0.55, '#8c2b36');
      bg.addColorStop(1, '#261826');
      bCtx.fillStyle = bg;
      bCtx.fillRect(0, 0, 128, 256);
      bCtx.fillStyle = '#ffbe0b';
      bCtx.fillRect(10, 0, 8, 256);
      bCtx.fillStyle = 'rgba(255,255,255,0.88)';
      bCtx.font = 'bold 28px sans-serif';
      bCtx.textAlign = 'center';
      bCtx.fillText('VDP', 68, 92);
      bCtx.font = 'bold 14px sans-serif';
      bCtx.fillStyle = 'rgba(255,190,11,0.92)';
      bCtx.fillText('SERIES', 68, 118);
      bCtx.strokeStyle = 'rgba(255,255,255,0.28)';
      bCtx.lineWidth = 3;
      bCtx.beginPath();
      bCtx.moveTo(28, 152);
      bCtx.lineTo(106, 152);
      bCtx.stroke();
    }
    const bannerTex = new THREE.CanvasTexture(bannerCanvas);
    bannerTex.colorSpace = THREE.SRGBColorSpace;
    const bannerGeo = new THREE.PlaneGeometry(1.15, 2.35);
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      roughness: 0.72,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const bannerMesh = new THREE.Mesh(bannerGeo, bannerMat);
    bannerMesh.position.set(-2.2, 5.1, -7.2);
    bannerMesh.rotation.y = 0.35;
    this.showroomGroup.add(bannerMesh);

    // 4. Glowing Warm Orange Industrial Chevron Sign (>>) matching Image 2 left-mid backdrop
    const chevCanvas = document.createElement('canvas');
    chevCanvas.width = 512;
    chevCanvas.height = 192;
    const cCtx = chevCanvas.getContext('2d');
    if (cCtx) {
      cCtx.clearRect(0, 0, 512, 192);
      const drawChev = (ox: number) => {
        const g = cCtx.createLinearGradient(ox, 0, ox + 170, 0);
        g.addColorStop(0, '#ff8010');
        g.addColorStop(0.55, '#ffb428');
        g.addColorStop(1, '#ffe078');
        cCtx.fillStyle = g;
        cCtx.beginPath();
        cCtx.moveTo(ox, 18);
        cCtx.lineTo(ox + 72, 18);
        cCtx.lineTo(ox + 150, 96);
        cCtx.lineTo(ox + 72, 174);
        cCtx.lineTo(ox, 174);
        cCtx.lineTo(ox + 78, 96);
        cCtx.closePath();
        cCtx.fill();
      };
      drawChev(24);
      drawChev(240);
    }
    const chevTex = new THREE.CanvasTexture(chevCanvas);
    chevTex.colorSpace = THREE.SRGBColorSpace;
    const chevGeo = new THREE.PlaneGeometry(4.4, 1.55);
    const chevMat = new THREE.MeshBasicMaterial({
      map: chevTex,
      transparent: true,
      color: new THREE.Color(1.85, 1.15, 0.45),
      toneMapped: false,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const chevSign = new THREE.Mesh(chevGeo, chevMat);
    chevSign.position.set(-6.15, 1.95, -4.15);
    chevSign.rotation.y = 0.72;
    this.showroomGroup.add(chevSign);

    // Industrial neon tube strips (warm amber + cool ice-blue gantry accents)
    const warmOrangeNeonMat = new THREE.MeshStandardMaterial({
      color: 0xffc069,
      emissive: 0xff7a18,
      emissiveIntensity: 1.85,
      roughness: 0.18,
      toneMapped: false,
    });
    const coolBlueNeonMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.65,
      roughness: 0.18,
      toneMapped: false,
    });
    this.showroomAccentMat = warmOrangeNeonMat;

    const stripGeo = new THREE.BoxGeometry(2.6, 0.08, 0.09);
    const amberStripA = new THREE.Mesh(stripGeo, warmOrangeNeonMat);
    amberStripA.position.set(-5.8, 5.9, -5.4);
    amberStripA.rotation.y = 0.42;
    const amberStripB = new THREE.Mesh(stripGeo, warmOrangeNeonMat);
    amberStripB.position.set(-4.2, 0.42, -7.8);
    amberStripB.rotation.y = 0.35;
    const blueStripA = new THREE.Mesh(stripGeo, coolBlueNeonMat);
    blueStripA.position.set(-7.1, 6.8, -1.8);
    blueStripA.rotation.y = 1.25;
    const blueStripB = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.07, 0.09), coolBlueNeonMat);
    blueStripB.position.set(-3.1, 7.6, -6.4);
    blueStripB.rotation.y = 0.42;
    this.showroomGroup.add(amberStripA, amberStripB, blueStripA, blueStripB);

    // 5. Sleek flush circular turntable rim & ticks (minimal, non-intrusive on wet rooftop)
    this.showroomTurntableSpinner.clear();
    const innerSteelGeo = new THREE.RingGeometry(3.28, 3.36, 72);
    innerSteelGeo.rotateX(-Math.PI / 2);
    const innerSteelMat = new THREE.MeshStandardMaterial({
      color: 0x6b7a90,
      metalness: 0.85,
      roughness: 0.32,
      transparent: true,
      opacity: 0.48,
    });
    const innerSteel = new THREE.Mesh(innerSteelGeo, innerSteelMat);
    innerSteel.position.y = -0.015;
    this.showroomTurntableSpinner.add(innerSteel);

    const ledRingGeo = new THREE.TorusGeometry(3.96, 0.024, 10, 96);
    ledRingGeo.rotateX(Math.PI / 2);
    const ledRingMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.85,
      roughness: 0.22,
      toneMapped: false,
    });
    const ledRing = new THREE.Mesh(ledRingGeo, ledRingMat);
    ledRing.position.y = -0.012;
    this.showroomGlowMat = ledRingMat;
    this.showroomTurntableSpinner.add(ledRing);

    const tickGeo = new THREE.BoxGeometry(0.036, 0.008, 0.24);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const isMajor = i % 6 === 0;
      const tick = new THREE.Mesh(tickGeo, isMajor ? warmOrangeNeonMat : steelTrimMat);
      tick.position.set(Math.sin(a) * 3.62, -0.014, Math.cos(a) * 3.62);
      tick.rotation.y = a;
      this.showroomTurntableSpinner.add(tick);
    }
    this.showroomGroup.add(this.showroomTurntableSpinner);

    // 6. Subtle floating dusk haze / dust particles drifting around the rooftop bay
    const dustCount = 120;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const rad = 2.0 + Math.sqrt(Math.random()) * 9.5;
      const ang = Math.random() * Math.PI * 2;
      dustPositions[i * 3] = Math.cos(ang) * rad;
      dustPositions[i * 3 + 1] = 0.25 + Math.random() * 4.8;
      dustPositions[i * 3 + 2] = Math.sin(ang) * rad;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustCanvas = document.createElement('canvas');
    dustCanvas.width = 32;
    dustCanvas.height = 32;
    const dCtx = dustCanvas.getContext('2d');
    if (dCtx) {
      const dGrad = dCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
      dGrad.addColorStop(0, 'rgba(255, 198, 138, 0.72)');
      dGrad.addColorStop(0.5, 'rgba(186, 148, 128, 0.24)');
      dGrad.addColorStop(1, 'rgba(148, 163, 184, 0)');
      dCtx.fillStyle = dGrad;
      dCtx.fillRect(0, 0, 32, 32);
    }
    const dustTex = new THREE.CanvasTexture(dustCanvas);
    dustTex.colorSpace = THREE.SRGBColorSpace;
    const dustMat = new THREE.PointsMaterial({
      size: 0.095,
      map: dustTex,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.showroomDustPoints = new THREE.Points(dustGeo, dustMat);
    this.showroomGroup.add(this.showroomDustPoints);

    // 7. Cinematic Sunset + Cool Blue Automotive Lighting Rig
    // Cool ice-blue front 3/4 key sculpting hood creases and dark metallic paint
    const keySpot = new THREE.SpotLight(0xd8ecff, 34, 34, Math.PI * 0.34, 0.85, 1.8);
    keySpot.position.set(6.4, 5.8, 7.6);
    const keyTarget = new THREE.Object3D();
    keyTarget.position.set(0, 0.65, 0);
    keySpot.target = keyTarget;
    this.showroomGroup.add(keySpot, keyTarget);

    // Warm sunset orange rim light grazing car roof, rear fender, and side vents
    const sunsetRim = new THREE.DirectionalLight(0xff8c42, 2.15);
    sunsetRim.position.set(-7.5, 4.2, -6.5);
    const rimTarget = new THREE.Object3D();
    rimTarget.position.set(0, 0.55, 0);
    sunsetRim.target = rimTarget;
    this.showroomGroup.add(sunsetRim, rimTarget);

    // Warm orange bounce pool from the glowing chevron sign onto the wet left floor
    const chevronGlow = new THREE.PointLight(0xff8c32, 16, 16, 1.8);
    chevronGlow.position.set(-4.8, 1.45, -2.8);
    this.showroomGroup.add(chevronGlow);

    // Subtle secondary warm fill on right flank separating tires/splitter from dusk floor
    const warmSideFill = new THREE.PointLight(0xffb470, 3.8, 18, 2.0);
    warmSideFill.position.set(6.8, 2.2, -3.2);
    this.showroomGroup.add(warmSideFill);

    // Dramatic cool-blue headlight reflection splash on wet floor ahead of car nose
    this.showroomHeadlightBounce = new THREE.PointLight(0x38bdf8, 12.5, 12.5, 1.8);
    this.showroomHeadlightBounce.position.set(0, 0.42, 4.4);
    this.showroomGroup.add(this.showroomHeadlightBounce);

    // Subtle overhead cool gantry fill for elongated metallic roof reflections
    if (!this.isSoftwareGl) {
      const overheadSoftbox = new THREE.RectAreaLight(0xcfe4ff, 1.2, 9.6, 2.4);
      overheadSoftbox.position.set(0, 6.2, 0.5);
      overheadSoftbox.lookAt(0, 0, 0);
      this.showroomGroup.add(overheadSoftbox);
    }

    this.scene.add(this.showroomGroup);
    this.showroomDisposables.push(
      floorTex,
      floorRoughTex,
      floorGeo,
      floorMat,
      skyDomeTex,
      panoramaGeo,
      panoramaMat,
      steelMat,
      steelTrimMat,
      darkConcreteMat,
      parapetGeo,
      columnGeo,
      trussLongGeo,
      trussCrossGeo,
      braceGeo,
      bayWallGeo,
      bannerTex,
      bannerGeo,
      bannerMat,
      chevTex,
      chevGeo,
      chevMat,
      warmOrangeNeonMat,
      coolBlueNeonMat,
      stripGeo,
      innerSteelGeo,
      innerSteelMat,
      ledRingGeo,
      ledRingMat,
      tickGeo,
      dustGeo,
      dustTex,
      dustMat
    );
  }

  private applyGarageSceneState(active: boolean): void {
    const showSunsetBay = this.phase === 'menu';
    this.showroomGroup.visible = showSunsetBay;
    this.track.group.visible = !showSunsetBay;
    if (this.skyDome) this.skyDome.visible = !showSunsetBay;
    this.effects.group.visible = !showSunsetBay;
    this.skidRibbonMesh.visible = !showSunsetBay;
    this.smokeMesh.visible = !showSunsetBay;
    this.trafficGroup.visible = !showSunsetBay;

    const soloMode =
      this.track.isArena ||
      this.track.isAdventure ||
      this.gameMode === 'time_trial' ||
      this.gameMode === 'drift' ||
      this.gameMode === 'adventure' ||
      this.gameMode === 'trick' ||
      this.gameMode === 'traffic' ||
      this.gameMode === 'free_drive';
    this.racers.forEach((r, idx) => {
      r.rig.root.visible = idx === 0 || (!showSunsetBay && !soloMode);
    });

    if (showSunsetBay) {
      this.scene.background = new THREE.Color(0x181c2e);
      this.scene.fog = new THREE.FogExp2(0x1d1f30, 0.0085);
      if (this.showroomEnvMap) {
        this.scene.environment = this.showroomEnvMap;
      }
      this.scene.environmentIntensity = 0.92;
      this.hemiLight.color.setHex(0xb8c8e8);
      this.hemiLight.groundColor.setHex(0x281e2a);
      this.hemiLight.intensity = 0.65;
      this.sunLight.intensity = 0.0;
      this.rimLight.intensity = 0.0;
      this.renderer.toneMappingExposure = 1.08;
      if (this.bloomPass) {
        this.bloomPass.threshold = 1.08;
        this.bloomPass.strength = 0.28;
        this.bloomPass.radius = 0.30;
      }
      // Keep dramatic cool-blue headlights ON in Homepage & Garage showcase
      this.racers[0]?.rig.setNightMode(true);
    } else {
      this.racers[0]?.rig.setNightMode(this.timeOfDay === 'night');
      void active;
      const lvl = LEVELS[this.currentLevelId].config;
      const isArena = lvl.theme === 'arena';
      const skyPal = this.getGoldenHourPalette(lvl.theme);
      const isNight = this.timeOfDay === 'night';
      if (this.environmentMap) {
        this.scene.environment = this.environmentMap;
      }
      this.scene.environmentIntensity = 1.0;
      if (this.bloomPass) {
        this.bloomPass.threshold = isNight ? 1.38 : 1.25;
        this.bloomPass.strength = isNight ? 0.18 : 0.20;
        this.bloomPass.radius = isNight ? 0.22 : 0.24;
      }
      if (isNight) {
        this.scene.background = new THREE.Color(0x0c1322);
        this.scene.fog = new THREE.FogExp2(0x0c1322, skyPal.fogDensity * 1.15);
        this.hemiLight.color.setHex(0x3a4f7a);
        this.hemiLight.groundColor.setHex(0x0f172a);
        this.hemiLight.intensity = 0.52;
        this.sunLight.color.setHex(0x9cb8f0);
        this.sunLight.intensity = 0.72;
        this.rimLight.color.setHex(isArena ? 0x38bdf8 : 0x60a5fa);
        this.rimLight.intensity = isArena ? 0.56 : 0.36;
        this.renderer.toneMappingExposure = 1.05;
      } else {
        this.scene.background = new THREE.Color(skyPal.fogHex);
        this.scene.fog = new THREE.FogExp2(skyPal.fogHex, skyPal.fogDensity);
        this.hemiLight.color.setHex(skyPal.hemiSkyHex);
        this.hemiLight.groundColor.setHex(skyPal.hemiGroundHex);
        this.hemiLight.intensity = isArena ? 0.95 : 1.0;
        this.sunLight.color.setHex(skyPal.sunHex);
        this.sunLight.intensity = isArena ? 2.05 : 2.0;
        this.rimLight.color.setHex(isArena ? 0x7dd3fc : 0xa7d8ff);
        this.rimLight.intensity = isArena ? 0.58 : 0.34;
        this.renderer.toneMappingExposure = isArena ? 0.98 : 0.95;
      }
    }
  }

  private handleGaragePointerDown = (e: PointerEvent): void => {
    if (this.phase === 'menu') {
      if (this.garageDragPointerId !== null) return;
      this.garageDragPointerId = e.pointerId;
      this.garageLastPointerX = e.clientX;
      this.garageLastPointerY = e.clientY;
      this.garageAutoSpinPausedUntil = performance.now() + 4000;
      return;
    }
    if (this.cameraMode === 'orbit' && this.phase === 'racing') {
      if (this.orbitDragPointerId !== null) return;
      this.orbitDragPointerId = e.pointerId;
      this.orbitLastX = e.clientX;
      this.orbitLastY = e.clientY;
    }
  };

  private handleGaragePointerMove = (e: PointerEvent): void => {
    if (this.orbitDragPointerId === e.pointerId) {
      if (this.cameraMode !== 'orbit' || this.phase !== 'racing') {
        this.orbitDragPointerId = null;
        return;
      }
      const dx = e.clientX - this.orbitLastX;
      const dy = e.clientY - this.orbitLastY;
      this.orbitLastX = e.clientX;
      this.orbitLastY = e.clientY;
      this.orbitYaw -= dx * 0.008;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, 0.08, 1.15);
      return;
    }
    if (this.garageDragPointerId !== e.pointerId) return;
    if (this.phase !== 'menu') {
      this.garageDragPointerId = null;
      return;
    }
    const dx = e.clientX - this.garageLastPointerX;
    const dy = e.clientY - this.garageLastPointerY;
    this.garageLastPointerX = e.clientX;
    this.garageLastPointerY = e.clientY;

    this.garageTargetYaw -= dx * 0.0085;
    this.garageTargetPitch = THREE.MathUtils.clamp(this.garageTargetPitch + dy * 0.005, 0.06, 0.72);
    this.garageAutoSpinPausedUntil = performance.now() + 4000;
  };

  private handleGaragePointerUp = (e: PointerEvent): void => {
    if (this.garageDragPointerId === e.pointerId) {
      this.garageDragPointerId = null;
    }
    if (this.orbitDragPointerId === e.pointerId) {
      this.orbitDragPointerId = null;
    }
  };

  private getGoldenHourPalette(theme: LevelTheme) {
    if (theme === 'arena') {
      return {
        zenithHex: 0x4573a6,
        horizonHex: 0xdfcbb6,
        fogHex: 0xd0beac,
        fogDensity: 0.00145,
        sunHex: 0xffd7a4,
        hemiSkyHex: 0x8fc3ff,
        hemiGroundHex: 0x454a54,
      };
    }
    if (theme === 'drift_foundry') {
      // Natural overcast daylight — matte industrial atmosphere with soft contrast
      return {
        zenithHex: 0x8f9aa6,
        horizonHex: 0xc9cfd6,
        fogHex: 0xc4cad0,
        fogDensity: 0.0014,
        sunHex: 0xebeef2,
        hemiSkyHex: 0xbac3cd,
        hemiGroundHex: 0x5c6064,
      };
    }
    if (theme === 'neon_docks') {
      return {
        zenithHex: 0x162447,
        horizonHex: 0x354d75,
        fogHex: 0x20314f,
        fogDensity: 0.0021,
        sunHex: 0x7dd3fc,
        hemiSkyHex: 0x38bdf8,
        hemiGroundHex: 0x1e293b,
      };
    }
    if (theme === 'serpent') {
      return {
        zenithHex: 0x4b79ab,
        horizonHex: 0xdde6ee,
        fogHex: 0xcfdbe5,
        fogDensity: 0.0026,
        sunHex: 0xffe9c7,
        hemiSkyHex: 0x99c2e8,
        hemiGroundHex: 0x4f5a4f,
      };
    }
    if (theme === 'desert_drift') {
      return {
        zenithHex: 0x7a93b8,
        horizonHex: 0xebd1b0,
        fogHex: 0xdec29d,
        fogDensity: 0.0022,
        sunHex: 0xffd9a0,
        hemiSkyHex: 0xb8cfe8,
        hemiGroundHex: 0x806346,
      };
    }
    if (theme === 'horizon') {
      return {
        zenithHex: 0x5592cf,
        horizonHex: 0xd5e6f5,
        fogHex: 0xbdd8f0,
        fogDensity: 0.0022,
        sunHex: 0xfff1d6,
        hemiSkyHex: 0xa7d8ff,
        hemiGroundHex: 0x4b5563,
      };
    }
    if (theme === 'canyon') {
      return {
        zenithHex: 0x6b89b0,
        horizonHex: 0xe6cdb5,
        fogHex: 0xdcc5b0,
        fogDensity: 0.0040,
        sunHex: 0xffd7a6,
        hemiSkyHex: 0xa4c0e0,
        hemiGroundHex: 0x6f5b48,
      };
    }
    if (theme === 'alpine') {
      return {
        zenithHex: 0x5886b6,
        horizonHex: 0xe4dcd0,
        fogHex: 0xd8d2c8,
        fogDensity: 0.0042,
        sunHex: 0xffe8c6,
        hemiSkyHex: 0x95badf,
        hemiGroundHex: 0x5f6158,
      };
    }
    return {
      zenithHex: 0x5c89b8,
      horizonHex: 0xe6d8c3,
      fogHex: 0xdcd4c6,
      fogDensity: 0.0045,
      sunHex: 0xffe4bc,
      hemiSkyHex: 0x8fb6de,
      hemiGroundHex: 0x615c4e,
    };
  }

  private updateEnvironment(skyColor: number, horizonColor: number, isNight = false): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const environmentScene = new THREE.Scene();
    const envSky = createSkyDome(skyColor, horizonColor, isNight ? 0x090f1d : 0x605e55, 100, this.sunDirection, isNight);
    environmentScene.add(envSky);

    // Add a warm coastal sun disc (or cool moon disc at night) + sky fill panel into PMREM
    const sunDiscGeo = new THREE.CircleGeometry(12, 24);
    const sunDiscMat = new THREE.MeshBasicMaterial({
      color: isNight ? 0xcad8ff : 0xfff0d4,
      side: THREE.DoubleSide,
    });
    const sunDisc = new THREE.Mesh(sunDiscGeo, sunDiscMat);
    sunDisc.position.copy(this.sunDirection).multiplyScalar(78);
    sunDisc.lookAt(0, 0, 0);
    environmentScene.add(sunDisc);

    const fillPanelGeo = new THREE.PlaneGeometry(76, 18);
    const fillPanelMat = new THREE.MeshBasicMaterial({
      color: isNight ? 0x1e2c4a : 0xd9e4f0,
      side: THREE.DoubleSide,
    });
    const fillPanel = new THREE.Mesh(fillPanelGeo, fillPanelMat);
    fillPanel.position.set(-40, 26, -42);
    fillPanel.lookAt(0, 0, 0);
    environmentScene.add(fillPanel);

    try {
      const nextEnvironment = pmrem.fromScene(environmentScene, 0.025).texture;
      this.scene.environment = nextEnvironment;
      this.environmentMap?.dispose();
      this.environmentMap = nextEnvironment;
    } finally {
      pmrem.dispose();
      envSky.geometry.dispose();
      if (Array.isArray(envSky.material)) {
        for (const material of envSky.material) material.dispose();
      } else {
        envSky.material.dispose();
      }
      sunDiscGeo.dispose();
      sunDiscMat.dispose();
      fillPanelGeo.dispose();
      fillPanelMat.dispose();
    }

    // Update visible sky dome matched seamlessly to scene FogExp2 horizon
    if (this.skyDome) {
      this.scene.remove(this.skyDome);
      this.skyDome.geometry.dispose();
      if (Array.isArray(this.skyDome.material)) {
        for (const material of this.skyDome.material) material.dispose();
      } else {
        this.skyDome.material.dispose();
      }
    }
    this.skyDome = createSkyDome(
      skyColor,
      horizonColor,
      isNight ? 0x0c1322 : horizonColor,
      1650,
      this.sunDirection,
      isNight
    );
    this.scene.add(this.skyDome);
  }

  private createInitialRacerState(config: RacerConfig, rig: SupercarRig): RacerState {
    return {
      config,
      rig,
      x: 0,
      y: 0,
      z: 0,
      heading: Math.PI,
      speed: 0,
      steerAngle: 0,
      steerHoldTime: 0,
      driftAngle: 0,
      isDrifting: false,
      driftScore: 0,
      nitro: 65,
      isBoosting: false,
      isOffTrack: false,
      respawnTimer: 0,
      invulnTimer: 0,
      wheelSpin: 0,
      sampleIdx: 0,
      lapProgress: 0,
      passedMidpoint: false,
      lap: 1,
      totalProgress: 1,
      rank: 1,
      lapStartTimeMs: 0,
      bestLapMs: null,
      finishTimeMs: null,
      pitchTilt: 0,
      rollTilt: 0,
      skidAccum: 0,
      dustAccum: 0,
      exhaustAccum: 0,
      aiOverTakeOffset: 0,
      aiNitroCooldown: 2 + Math.random() * 4,
      prevSkidValid: false,
      prevSkidLX: 0,
      prevSkidLY: 0,
      prevSkidLZ: 0,
      prevSkidRX: 0,
      prevSkidRY: 0,
      prevSkidRZ: 0,
      prevSkidLNx: 0.21,
      prevSkidLNz: 0,
      prevSkidRNx: 0.21,
      prevSkidRNz: 0,
      skidUvL: 0,
      skidUvR: 0,
      vy: 0,
      isAirborne: false,
      wasOnRamp: false,
      lastRampSlope: 0,
      airTime: 0,
      airScore: 0,
      bestDriftCombo: 0,
      currentCombo: 1,
      comboDecayTimer: 0,
      ringsCollected: 0,
      padBoostTimer: 0,
      padCooldown: 0,
    };
  }

  public applyCustomization(customization: CarCustomization): void {
    const player = this.racers[0];
    if (!player) return;

    const targetCarId: CarId = customization.carId ?? this.activePlayerCarId;
    const carSpec = getCarSpec(targetCarId);

    if (targetCarId !== this.activePlayerCarId) {
      const oldRig = player.rig;
      const oldPos = oldRig.root.position.clone();
      const oldRot = oldRig.root.rotation.clone();
      const oldVisible = oldRig.root.visible;

      const nextRig =
        targetCarId === 'veloce_s7'
          ? createSupercar(player.config, this.textures, this.isSoftwareGl)
          : createRosterCar(targetCarId, player.config, this.textures);

      nextRig.root.position.copy(oldPos);
      nextRig.root.rotation.copy(oldRot);
      nextRig.root.visible = oldVisible;
      this.scene.add(nextRig.root);
      this.scene.remove(oldRig.root);
      oldRig.dispose();

      player.rig = nextRig;
      this.activePlayerCarId = targetCarId;
      nextRig.setNightMode(this.timeOfDay === 'night');
      nextRig.setCockpitMode(this.cameraMode === 'cockpit');
    }

    const mults = computeUpgradeMultipliers(this.upgrades);
    player.config.topSpeedKmh = carSpec.topSpeedKmh * mults.topSpeedMult;
    player.config.accelMultiplier = carSpec.accelMultiplier * mults.accelMult;
    this.playerDriftGripMult = carSpec.driftGripMultiplier * mults.gripMult;
    this.playerNitroDrainMult = carSpec.nitroDrainMultiplier * mults.nitroDrainMult;
    this.maxDamageStage = mults.maxDamageStage;
    this.passiveNitroRegen = mults.passiveNitroRegen;

    player.rig.setCustomization(customization);
    const paint = getPaintFinish(customization.paintId);
    player.config.colorHex = paint.swatchHex;
  }

  public setUpgrades(upgrades: CarUpgrades): void {
    this.upgrades = { ...upgrades };
    const player = this.racers[0];
    if (!player) return;
    const carSpec = getCarSpec(this.activePlayerCarId);
    const mults = computeUpgradeMultipliers(this.upgrades);
    player.config.topSpeedKmh = carSpec.topSpeedKmh * mults.topSpeedMult;
    player.config.accelMultiplier = carSpec.accelMultiplier * mults.accelMult;
    this.playerDriftGripMult = carSpec.driftGripMultiplier * mults.gripMult;
    this.playerNitroDrainMult = carSpec.nitroDrainMultiplier * mults.nitroDrainMult;
    this.maxDamageStage = mults.maxDamageStage;
    this.passiveNitroRegen = mults.passiveNitroRegen;
  }

  public setTotalLaps(laps: LapCountOption): void {
    this.totalLaps = laps === 1 || laps === 5 ? laps : 3;
    this.emitHudSnapshot();
  }

  public setDriftAssist(enabled: boolean): void {
    this.driftAssist = Boolean(enabled);
    this.emitHudSnapshot();
  }

  public setEquippedDrone(droneId: DroneId): void {
    this.equippedDrone = droneId;
    this.rebuildDroneMesh();
    this.emitHudSnapshot();
  }

  public repairVehicle(): void {
    this.damageStage = 0;
    this.showReviveCard = false;
    const player = this.racers[0];
    if (player) {
      player.invulnTimer = Math.max(player.invulnTimer, 1.0);
    }
    this.audio.playBeep(true);
    this.showStuntBanner('VEHICLE REPAIRED', 1.2);
    this.emitHudSnapshot();
  }

  private rebuildDroneMesh(): void {
    if (this.droneMesh) {
      this.scene.remove(this.droneMesh);
      this.droneMesh = null;
    }
    for (const d of this.droneDisposables) d.dispose();
    this.droneDisposables = [];

    if (this.equippedDrone === 'none') return;
    const spec = getDroneSpec(this.equippedDrone);
    const group = new THREE.Group();
    const coreGeo = new THREE.OctahedronGeometry(0.32, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.72,
      roughness: 0.25,
    });
    const ringGeo = new THREE.TorusGeometry(0.46, 0.055, 8, 24);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: spec.colorHex,
      emissive: spec.colorHex,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    group.add(core, ring);
    group.visible = this.track.isAdventure && !this.garagePreviewActive;
    this.scene.add(group);
    this.droneMesh = group;
    this.droneDisposables.push(coreGeo, coreMat, ringGeo, ringMat);
  }

  public setSteeringSensitivity(value: number): void {
    this.steeringSensitivity = THREE.MathUtils.clamp(Number.isFinite(value) ? value : 1.0, 0.6, 1.5);
  }

  public setReducedShake(enabled: boolean): void {
    this.reducedShake = Boolean(enabled);
  }

  public setControlLayout(layout: ControlLayout): void {
    this.controlLayout = layout === 'advanced' ? 'advanced' : 'casual';
  }

  public setShowroomMode(mode: 'home' | 'garage' | 'modes'): void {
    this.menuShowroomMode = mode;
    const isPortrait = this.camera.aspect < 1.15;
    if (mode === 'home') {
      // Hero front-3/4 angle positioned slightly left-of-center overlooking the sunset skyline
      this.garageTargetYaw = 0.52;
      this.garageTargetPitch = 0.13;
      this.garageTargetDist = isPortrait ? 6.9 : 5.95;
      this.garageTargetLookY = isPortrait ? 0.42 : 0.62;
      this.garageTargetLookRight = isPortrait ? 0 : 1.05;
      this.garageAutoSpinPausedUntil = 0;
    } else if (mode === 'modes') {
      this.garageTargetYaw = 0.72;
      this.garageTargetPitch = 0.19;
      this.garageTargetDist = isPortrait ? 7.9 : 7.4;
      this.garageTargetLookY = 0.7;
      this.garageTargetLookRight = 0;
    } else {
      this.setGarageFocus('hero');
    }
    this.applyGarageSceneState(mode === 'garage');
  }

  public setGaragePreview(active: boolean): void {
    const changed = this.garagePreviewActive !== active;
    this.garagePreviewActive = active;
    this.menuShowroomMode = active ? 'garage' : 'home';
    this.applyGarageSceneState(active);

    if (active && changed) {
      this.garageDragPointerId = null;
      this.setGarageFocus('hero');
      const player = this.racers[0];
      if (player) {
        this.showroomGroup.position.set(player.x, player.y + 0.16, player.z);
        this.showroomGroup.rotation.y = player.heading;
      }
    } else if (!active && changed) {
      this.garageDragPointerId = null;
      const isPortrait = this.camera.aspect < 1.15;
      this.garageTargetYaw = 0.52;
      this.garageTargetPitch = 0.13;
      this.garageTargetDist = isPortrait ? 6.9 : 5.95;
      this.garageTargetLookY = isPortrait ? 0.42 : 0.62;
      this.garageTargetLookRight = isPortrait ? 0 : 1.05;
    }
  }

  public setGarageFocus(part: GarageFocusPart): void {
    this.garageAutoSpinPausedUntil = performance.now() + 4500;
    const isPortrait = this.camera.aspect < 1.15;
    if (part === 'spoiler') {
      // Rear-3/4 angle clearly framing the rear spoiler wing & decklid
      this.garageTargetYaw = Math.PI - 0.56;
      this.garageTargetPitch = 0.26;
      this.garageTargetDist = isPortrait ? 6.8 : 6.1;
      this.garageTargetLookY = isPortrait ? 0.55 : 0.82;
      this.garageTargetLookRight = isPortrait ? 0 : 0.78;
    } else if (part === 'rim') {
      // Low side wheel close-up showing forged rim finish, caliper & tire clearly
      this.garageTargetYaw = Math.PI * 0.5 + 0.14;
      this.garageTargetPitch = 0.09;
      this.garageTargetDist = isPortrait ? 4.6 : 3.9;
      this.garageTargetLookY = isPortrait ? 0.28 : 0.42;
      this.garageTargetLookRight = isPortrait ? 0 : 0.58;
    } else if (part === 'underglow') {
      // Low dramatic Front-3/4 view highlighting the diffused ground halo & under-sill LED strips
      this.garageTargetYaw = 0.78;
      this.garageTargetPitch = 0.12;
      this.garageTargetDist = isPortrait ? 6.9 : 6.15;
      this.garageTargetLookY = isPortrait ? 0.30 : 0.44;
      this.garageTargetLookRight = isPortrait ? 0 : 0.78;
    } else {
      // 'hero' / 'paint': clean Front-3/4 elevated (~32° off front-right, ~18% pulled back) framing car + showroom
      this.garageTargetYaw = 0.56;
      this.garageTargetPitch = 0.25;
      this.garageTargetDist = isPortrait ? 7.75 : 6.95;
      this.garageTargetLookY = isPortrait ? 0.42 : 0.66;
      this.garageTargetLookRight = isPortrait ? 0 : 0.88;
    }
  }

  /**
   * Automatic bounding-box camera framing for all Showroom inspection angles
   * (3/4, Front, Rear, Side, Top) so every vehicle silhouette remains fully visible.
   */
  public setShowroomCameraPreset(preset: ShowroomPreset): void {
    this.garageAutoSpinPausedUntil = performance.now() + 8000;
    const player = this.racers[0];
    const isPortrait = this.camera.aspect < 1.15;
    let radius = 2.65;
    if (player) {
      const box = new THREE.Box3().setFromObject(player.rig.bodyGroup);
      const size = new THREE.Vector3();
      box.getSize(size);
      radius = Math.max(2.1, Math.hypot(size.x, size.y, size.z) * 0.52);
    }
    const baseDist = radius * (isPortrait ? 2.85 : 2.35);
    this.garageTargetLookRight = 0;
    this.garageTargetLookY = isPortrait ? 0.42 : 0.58;

    if (preset === 'front') {
      this.garageTargetYaw = 0.0;
      this.garageTargetPitch = 0.14;
      this.garageTargetDist = baseDist * 0.92;
    } else if (preset === 'rear') {
      this.garageTargetYaw = Math.PI;
      this.garageTargetPitch = 0.18;
      this.garageTargetDist = baseDist * 0.96;
    } else if (preset === 'side') {
      this.garageTargetYaw = Math.PI * 0.5;
      this.garageTargetPitch = 0.1;
      this.garageTargetDist = baseDist * 1.04;
    } else if (preset === 'top') {
      this.garageTargetYaw = 0.0;
      this.garageTargetPitch = 1.32;
      this.garageTargetDist = baseDist * 1.24;
      this.garageTargetLookY = 0.2;
    } else {
      this.garageTargetYaw = 0.58;
      this.garageTargetPitch = 0.24;
      this.garageTargetDist = baseDist * 1.02;
    }
  }

  public setGraphicsQuality(preset: GraphicsQuality): void {
    this.graphicsQuality = preset;
    const dpr = window.devicePixelRatio || 1;
    if (preset === 'low') {
      this.maxPixelRatio = 1.0;
      this.renderer.shadowMap.enabled = false;
      if (this.bloomPass) this.bloomPass.enabled = false;
    } else if (preset === 'medium') {
      this.maxPixelRatio = 1.25;
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      if (this.bloomPass) {
        this.bloomPass.enabled = false;
      }
    } else if (preset === 'high') {
      this.maxPixelRatio = 1.6;
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.sunLight.shadow.mapSize.set(3072, 3072);
      if (this.bloomPass) {
        this.bloomPass.enabled = !this.isSoftwareGl;
        this.bloomPass.strength = 0.20;
      }
    } else {
      this.maxPixelRatio = Math.min(2.0, dpr);
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.sunLight.shadow.mapSize.set(3072, 3072);
      if (this.bloomPass) {
        this.bloomPass.enabled = !this.isSoftwareGl;
        this.bloomPass.strength = 0.24;
      }
    }
    this.sunLight.shadow.map?.dispose();
    this.sunLight.shadow.map = null;
    this.handleResize();
    this.emitHudSnapshot();
  }

  public getFoundryMinimapTrucks(): Array<{ x: number; z: number; yaw: number }> {
    if (!this.track.isArena) return [];
    const list: Array<{ x: number; z: number; yaw: number }> = [];
    for (let i = 0; i < FOUNDRY_TRUCK_COUNT; i++) {
      list.push(sampleFoundryTruck(i, this.stuntElapsed));
    }
    return list;
  }

  public finishStuntSession(): void {
    this.finishCurrentRun();
  }

  public finishCurrentRun(): void {
    if (this.finishLocked || this.phase !== 'racing') return;
    this.finishLocked = true;
    this.showReviveCard = false;
    this.manualSlowMo = false;
    this.slowMoPunchTimer = 0;
    this.phase = 'finished';
    if (this.gameMode === 'drift') {
      const { total } = this.driftScorer.finalizeWithCleanBonus();
      this.racers[0].driftScore = total;
    }
    const player = this.racers[0];
    player.finishTimeMs = this.raceElapsedMs;

    const soloMode =
      this.track.isArena ||
      this.track.isAdventure ||
      this.gameMode === 'time_trial' ||
      this.gameMode === 'drift' ||
      this.gameMode === 'adventure' ||
      this.gameMode === 'trick' ||
      this.gameMode === 'traffic' ||
      this.gameMode === 'free_drive';
    const tier: 'victory' | 'podium' | 'finish' = soloMode
      ? this.gameMode === 'drift' && player.driftScore < 1500
        ? 'podium'
        : 'victory'
      : player.rank === 1
        ? 'victory'
        : player.rank <= 3
          ? 'podium'
          : 'finish';

    this.celebrationActive = true;
    this.celebrationTimer = 0;
    this.celebrationBurstTimer = 0;
    this.celebrationYaw = player.heading + 0.52;
    this.celebrationGoldHeavy = tier === 'victory';
    this.audio.playFinishFanfare(tier);

    // Immediate finish-line confetti cannons & aerial fireworks flanking the car
    const rightX = Math.cos(player.heading);
    const rightZ = -Math.sin(player.heading);
    const fwdX = Math.sin(player.heading);
    const fwdZ = Math.cos(player.heading);
    this.effects.spawnCelebrationConfetti(
      player.x + rightX * 3.4,
      player.y + 0.8,
      player.z + rightZ * 3.4,
      46,
      this.celebrationGoldHeavy
    );
    this.effects.spawnCelebrationConfetti(
      player.x - rightX * 3.4,
      player.y + 0.8,
      player.z - rightZ * 3.4,
      46,
      this.celebrationGoldHeavy
    );
    this.effects.spawnFireworkBurst(
      player.x + fwdX * 9 + rightX * 5.5,
      player.y + 6.5,
      player.z + fwdZ * 9 + rightZ * 5.5,
      0xffbe0b,
      26
    );
    this.effects.spawnFireworkBurst(
      player.x + fwdX * 9 - rightX * 5.5,
      player.y + 7.2,
      player.z + fwdZ * 9 - rightZ * 5.5,
      tier === 'victory' ? 0x00b8d9 : 0xf0f2f5,
      24
    );

    this.emitHudSnapshot();
  }

  public setTimeOfDay(timeOfDay: TimeOfDay): void {
    if (this.timeOfDay === timeOfDay) return;
    this.timeOfDay = timeOfDay;
    this.applyTimeOfDayLighting();
    this.emitHudSnapshot();
  }

  public setGameMode(mode: GameMode): void {
    if (this.gameMode === mode) return;
    const prevWasTrick = this.gameMode === 'trick';
    const nextIsTrick = mode === 'trick';
    this.gameMode = mode;
    const isCircuit = this.currentLevelId === 1 || this.currentLevelId === 2 || this.currentLevelId === 3;
    if (isCircuit && prevWasTrick !== nextIsTrick) {
      this.rebuildTrackForCurrentMode();
    } else if (this.phase === 'menu') {
      this.resetGridPositions();
    }
    this.emitHudSnapshot();
  }

  private rebuildTrackForCurrentMode(): void {
    this.scene.remove(this.track.group);
    this.track.dispose();
    this.track = new RacingTrack(this.currentLevelId, this.textures, this.gameMode);
    this.track.applyCollectedStars(this.collectedStarIds);
    this.scene.add(this.track.group);
    this.applyTimeOfDayLighting();
    this.resetGridPositions();
    this.updateProjections();
  }

  public setStartWithFullNitro(enabled: boolean): void {
    this.startWithFullNitro = enabled;
  }

  public syncCollectedStars(ids: string[]): void {
    this.collectedStarIds = new Set(ids);
    this.track.applyCollectedStars(this.collectedStarIds);
  }

  public playGarageRev(): void {
    this.audio.unlock();
    this.audio.playRevPreview();
  }

  public playBoltOnClick(part?: 'car' | 'paint' | 'spoiler' | 'rim' | 'underglow'): void {
    this.audio.unlock();
    this.audio.playBoltOnClick();
    if (part) {
      this.racers[0]?.rig.triggerPartPop?.(part === 'car' ? 'paint' : part);
    }
  }

  public setManualSlowMo(active: boolean): void {
    const player = this.racers[0];
    if (active && this.phase === 'racing' && (player.isAirborne || player.isDrifting)) {
      this.manualSlowMo = true;
    } else if (!active) {
      this.manualSlowMo = false;
    }
  }

  public respawnFoundrySector(sector?: FoundrySector): void {
    if (!this.track.isArena) return;
    const targetSector: FoundrySector = sector ?? this.foundrySector;
    const spawn = FOUNDRY_SPAWNS[targetSector];
    const player = this.racers[0];
    this.foundrySector = targetSector;
    this.foundryRecoverTimer = 0;
    this.foundryTruckHitCooldown = 0;
    this.foundryBrokenProps.clear();
    this.foundryNearTrucks.clear();
    this.foundryLastSurfaceId = undefined;
    this.foundryDriftTick = 0;
    this.foundryGrounded = 4;
    this.foundryCombo.resetRun();

    player.x = spawn.x;
    player.y = spawn.y;
    player.z = spawn.z;
    player.heading = spawn.yaw;
    player.vy = 0;
    player.speed = 0;
    player.nitro = 100;
    player.isAirborne = false;
    player.airTime = 0;
    player.wasOnRamp = false;
    player.driftAngle = 0;
    player.isDrifting = false;
    player.pitchTilt = 0;
    player.rollTilt = 0;
    player.isOffTrack = false;
    player.respawnTimer = 0;
    player.invulnTimer = 0.85;
    player.prevSkidValid = false;
    this.airSpinAccum = 0;
    this.airSpinVel = 0;
    this.airFlipAccum = 0;
    this.airFlipVel = 0;
    this.airSpinsAwarded = 0;
    this.airFlipsAwarded = 0;
    this.suspY = 0;
    this.suspVy = 0;
    this.hitStopTimer = 0;
    this.camLookAheadX = 0;
    this.camLookAheadY = 0;
    this.camLookAheadZ = 0;
    this.syncCarTransform(player, 0);
    this.showStuntBanner(
      targetSector === 'sky'
        ? 'SKY FOUNDRY'
        : targetSector === 'mid'
          ? 'SUSPENDED CATWALKS'
          : 'TRAFFIC YARD',
      1.15
    );
    this.emitHudSnapshot();
  }

  public setFoundryDriftEvent(eventId: FoundryDriftEventId): void {
    this.foundryDriftEventId = eventId;
    const spec = getFoundryDriftEvent(eventId);
    this.foundryDriftSection = spec.spawnSection;
    if (this.track.foundryDriftLayout && this.phase === 'menu') {
      this.resetGridPositions();
    }
    this.emitHudSnapshot();
  }

  public respawnFoundryDriftSection(section: FoundryDriftSectionId): void {
    const layout = this.track.foundryDriftLayout;
    if (!layout) return;
    const player = this.racers[0];
    const pose = layout.getRespawnPose(section);
    this.foundryDriftSection = section;
    player.x = pose.x;
    player.y = pose.y;
    player.z = pose.z;
    player.heading = pose.heading;
    player.speed = 0;
    player.vy = 0;
    player.driftAngle = 0;
    player.isDrifting = false;
    player.pitchTilt = 0;
    player.rollTilt = 0;
    player.isAirborne = false;
    player.wasOnRamp = false;
    player.isOffTrack = false;
    player.respawnTimer = 0;
    player.invulnTimer = 1.0;
    player.prevSkidValid = false;
    this.suspY = 0;
    this.suspVy = 0;
    this.hitStopTimer = 0;
    this.camLookAheadX = 0;
    this.camLookAheadY = 0;
    this.camLookAheadZ = 0;
    this.syncCarTransform(player, 0);
    this.showStuntBanner(pose.label.toUpperCase(), 1.0);
    this.emitHudSnapshot();
  }

  public triggerInstantReset(): void {
    if (this.phase !== 'racing') return;
    if (this.track.foundryDriftLayout) {
      this.respawnFoundryDriftSection(this.foundryDriftSection);
      return;
    }
    if (this.track.isArena) {
      this.respawnFoundrySector(this.foundrySector);
      return;
    }
    const player = this.racers[0];
    const s = this.track.getSampleByIndex(player.sampleIdx);
    player.x = s.point.x;
    player.y = s.point.y;
    player.z = s.point.z;
    player.heading = s.heading;
    player.vy = 0;
    player.isAirborne = false;
    player.airTime = 0;
    player.wasOnRamp = false;
    player.driftAngle = 0;
    player.pitchTilt = 0;
    player.rollTilt = 0;
    player.isOffTrack = false;
    player.respawnTimer = 0;
    player.invulnTimer = 1.1;
    player.prevSkidValid = false;
    player.speed = Math.max(16, player.speed * 0.55);
    this.airSpinAccum = 0;
    this.airSpinVel = 0;
    this.airFlipAccum = 0;
    this.airFlipVel = 0;
    this.airSpinsAwarded = 0;
    this.airFlipsAwarded = 0;
    this.suspY = 0;
    this.suspVy = 0;
    this.hitStopTimer = 0;
    this.camLookAheadX = 0;
    this.camLookAheadY = 0;
    this.camLookAheadZ = 0;
    this.showStuntBanner('RESET!', 0.9);
    this.emitHudSnapshot();
  }

  public reviveAndRepair(): void {
    if (this.reviveUsed) return;
    const player = this.racers[0];
    this.reviveUsed = true;
    this.showReviveCard = false;
    this.damageStage = 0;
    player.respawnTimer = 0;
    player.invulnTimer = 2.0;
    player.comboDecayTimer = COMBO_DECAY_SECONDS;
    player.speed = Math.max(26, player.speed * 0.85);
    player.nitro = Math.min(100, player.nitro + 35);
    if (!this.track.isArena) {
      const s = this.track.getSampleByIndex(player.sampleIdx);
      player.x = s.point.x;
      player.y = s.point.y;
      player.z = s.point.z;
      player.heading = s.heading;
    }
    player.rig.root.visible = true;
    this.showStuntBanner('REPAIRED · COMBO SAVED!', 1.8);
    this.audio.playBeep(true);
    this.emitHudSnapshot();
  }

  public dismissReviveCard(): void {
    this.showReviveCard = false;
    if (this.damageStage >= 3) {
      this.finishCurrentRun();
    } else {
      this.emitHudSnapshot();
    }
  }

  private applyTimeOfDayLighting(): void {
    const lvl = LEVELS[this.currentLevelId].config;
    const skyPal = this.getGoldenHourPalette(lvl.theme);
    const isNight = this.timeOfDay === 'night';

    // Always rebuild the cached outdoor environment map cleanly
    if (isNight) {
      this.updateEnvironment(0x060b18, 0x152238, true);
    } else {
      this.updateEnvironment(skyPal.zenithHex, skyPal.horizonHex, false);
    }

    if (this.garagePreviewActive && this.phase === 'menu') {
      // Keep textured dark slate luxury showroom intact when toggling Day/Night inside Garage
      this.scene.background = new THREE.Color(0x10151e);
      this.scene.fog = new THREE.FogExp2(0x10151e, 0.011);
      if (this.showroomEnvMap) this.scene.environment = this.showroomEnvMap;
      if (this.skyDome) this.skyDome.visible = false;
      this.scene.environmentIntensity = 0.72;
      this.hemiLight.color.setHex(0x9fb2cc);
      this.hemiLight.groundColor.setHex(0x222c3c);
      this.hemiLight.intensity = 0.58;
      this.sunLight.intensity = 0.0;
      this.rimLight.intensity = 0.0;
      this.renderer.toneMappingExposure = 1.05;
      if (this.bloomPass) {
        this.bloomPass.threshold = 1.20;
        this.bloomPass.strength = 0.20;
        this.bloomPass.radius = 0.24;
      }
    } else if (isNight) {
      if (this.bloomPass) {
        this.bloomPass.threshold = 1.38;
        this.bloomPass.strength = 0.18;
        this.bloomPass.radius = 0.22;
      }
      const isArena = lvl.theme === 'arena';
      this.scene.background = new THREE.Color(0x0c1322);
      this.scene.fog = new THREE.FogExp2(0x0c1322, skyPal.fogDensity * 1.15);
      this.hemiLight.color.setHex(0x3a4f7a);
      this.hemiLight.groundColor.setHex(0x0f172a);
      this.hemiLight.intensity = 0.52;
      this.sunLight.color.setHex(0x9cb8f0);
      this.sunLight.intensity = 0.72;
      this.rimLight.color.setHex(isArena ? 0x38bdf8 : 0x60a5fa);
      this.rimLight.intensity = isArena ? 0.56 : 0.36;
      this.renderer.toneMappingExposure = 1.05;
    } else {
      if (this.bloomPass) {
        this.bloomPass.threshold = 1.25;
        this.bloomPass.strength = 0.20;
        this.bloomPass.radius = 0.24;
      }
      const isArena = lvl.theme === 'arena';
      this.scene.background = new THREE.Color(skyPal.fogHex);
      this.scene.fog = new THREE.FogExp2(skyPal.fogHex, skyPal.fogDensity);
      this.hemiLight.color.setHex(skyPal.hemiSkyHex);
      this.hemiLight.groundColor.setHex(skyPal.hemiGroundHex);
      this.hemiLight.intensity = isArena ? 0.95 : 1.0;
      this.sunLight.color.setHex(skyPal.sunHex);
      this.sunLight.intensity = isArena ? 2.05 : 2.0;
      this.rimLight.color.setHex(isArena ? 0x7dd3fc : 0xa7d8ff);
      this.rimLight.intensity = isArena ? 0.58 : 0.34;
      this.renderer.toneMappingExposure = isArena ? 0.98 : 0.95;
    }

    this.track.setNightMode(isNight);
    for (const r of this.racers) {
      r.rig.setNightMode(isNight);
    }
  }

  private clearTraffic(): void {
    for (const car of this.trafficCars) {
      this.trafficGroup.remove(car.mesh);
    }
    this.trafficCars = [];
    for (const d of this.trafficDisposables) {
      d.dispose();
    }
    this.trafficDisposables = [];
  }

  private spawnTraffic(): void {
    this.clearTraffic();
    const needsTraffic =
      this.gameMode === 'traffic' ||
      this.gameMode === 'free_drive' ||
      this.gameMode === 'adventure' ||
      this.track.isAdventure;
    if (!needsTraffic || this.gameMode === 'drift') return;

    const count = this.track.isAdventure ? 10 : this.gameMode === 'free_drive' ? 8 : 13;
    const assets = createSharedTrafficAssets(this.timeOfDay === 'night');
    this.trafficDisposables.push(...assets.disposables);

    const kinds: TrafficVehicleKind[] = ['sedan', 'suv', 'van', 'box_truck', 'pickup'];
    const palette = [0xe2e8f0, 0x94a3b8, 0x3b82f6, 0xef4444, 0x10b981, 0xf59e0b, 0x475569, 0xdbeafe];
    const N = this.track.samples.length;
    const sf = this.track.startFinishSampleIdx;

    for (let i = 0; i < count; i++) {
      const kind = kinds[i % kinds.length];
      const built = buildTrafficVehicleMesh(kind, palette[i % palette.length], assets);
      const carGroup = built.group;
      this.trafficDisposables.push(...built.disposables);

      const dir: 1 | -1 = this.track.isAdventure ? 1 : i % 3 === 0 ? -1 : 1;
      const laneOptions = [-7.6, -2.5, 2.5, 7.6];
      const laneOffset = this.track.isAdventure
        ? laneOptions[i % laneOptions.length]
        : dir === 1
          ? Math.min(3.4, this.track.roadHalfWidth * 0.44)
          : -Math.min(3.4, this.track.roadHalfWidth * 0.44);
      const speed = kind === 'box_truck' ? 14 + (i % 3) * 2.5 : 16 + (i % 5) * 3.6;
      const sampleIdx = (sf + 28 + Math.floor((i / count) * (N - 50))) % N;
      const arenaAngle = (i / count) * Math.PI * 2;
      const arenaRadius = 72 + (i % 2) * 34;

      let x = 0;
      let y = 0;
      let z = 0;
      let heading = 0;
      if (this.track.isAdventure) {
        x = laneOffset;
        y = 0;
        z = -55 - i * 42;
        heading = Math.PI;
      } else if (this.track.isArena) {
        x = Math.cos(arenaAngle) * arenaRadius;
        z = Math.sin(arenaAngle) * arenaRadius;
        heading = Math.atan2(-Math.sin(arenaAngle), Math.cos(arenaAngle));
      } else {
        const s = this.track.getSampleByIndex(sampleIdx);
        x = s.point.x + s.right.x * laneOffset;
        y = s.point.y;
        z = s.point.z + s.right.z * laneOffset;
        heading = dir === 1 ? s.heading : normalizeAngle(s.heading + Math.PI);
      }

      carGroup.position.set(x, y, z);
      carGroup.rotation.y = heading;
      this.trafficGroup.add(carGroup);
      this.trafficCars.push({
        mesh: carGroup,
        x,
        y,
        z,
        heading,
        speed,
        sampleIdx,
        laneOffset,
        dir,
        arenaAngle,
        arenaRadius,
        nearMissAwarded: false,
        hitCooldown: 0,
      });
    }
  }

  private updateTraffic(dt: number): void {
    if (this.trafficCars.length === 0) return;
    const player = this.racers[0];
    const playerSpeedKmh = player.speed * 3.6;
    const N = this.track.samples.length;
    const metersPerSample = Math.max(0.5, this.track.totalLength / Math.max(1, N));

    for (let i = 0; i < this.trafficCars.length; i++) {
      const tc = this.trafficCars[i];
      if (tc.hitCooldown > 0) tc.hitCooldown = Math.max(0, tc.hitCooldown - dt);

      if (this.track.isAdventure) {
        tc.z -= tc.speed * dt;
        // Recycle traffic cleanly ahead of the player on endless Horizon Highway
        if (tc.z > player.z + 45) {
          tc.z = player.z - 340 - (i % 4) * 32;
          const lanes = [-7.6, -2.5, 2.5, 7.6];
          tc.laneOffset = lanes[(i + Math.floor(-player.z * 0.05)) % lanes.length];
          tc.x = tc.laneOffset;
          tc.nearMissAwarded = false;
        }
        tc.heading = Math.PI;
      } else if (this.track.isArena) {
        tc.arenaAngle += (tc.speed / tc.arenaRadius) * dt * tc.dir;
        tc.x = Math.cos(tc.arenaAngle) * tc.arenaRadius;
        tc.z = Math.sin(tc.arenaAngle) * tc.arenaRadius;
        tc.y = 0;
        tc.heading = tc.dir === 1
          ? Math.atan2(-Math.sin(tc.arenaAngle), Math.cos(tc.arenaAngle))
          : Math.atan2(Math.sin(tc.arenaAngle), -Math.cos(tc.arenaAngle));
      } else {
        const deltaIdx = (tc.speed * dt) / metersPerSample;
        tc.sampleIdx = (tc.sampleIdx + deltaIdx * tc.dir + N) % N;
        const s = this.track.getSampleByIndex(Math.floor(tc.sampleIdx));
        tc.x = s.point.x + s.right.x * tc.laneOffset;
        tc.y = s.point.y;
        tc.z = s.point.z + s.right.z * tc.laneOffset;
        tc.heading = tc.dir === 1 ? s.heading : normalizeAngle(s.heading + Math.PI);
      }
      tc.mesh.position.set(tc.x, tc.y, tc.z);
      tc.mesh.rotation.y = tc.heading;

      if (this.phase !== 'racing' || player.isAirborne) continue;

      const dx = tc.x - player.x;
      const dz = tc.z - player.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 14) {
        tc.nearMissAwarded = false;
        continue;
      }

      // Solid traffic collision
      if (dist < 2.25 && tc.hitCooldown <= 0 && player.invulnTimer <= 0) {
        tc.hitCooldown = 1.1;
        tc.nearMissAwarded = true;
        player.speed *= 0.48;
        player.currentCombo = 1;
        player.comboDecayTimer = 0;
        this.cameraShake = Math.max(this.cameraShake, 0.72);
        this.effects.spawnCrashSparks((player.x + tc.x) * 0.5, player.y + 0.5, (player.z + tc.z) * 0.5, 22);
        this.audio.playImpact();
        this.applyDamageHit();
        continue;
      }

      // High-speed Near-Miss detection!
      const nearMissRadius = this.track.isAdventure && this.equippedDrone === 'magnet' ? 5.2 : 4.4;
      if (
        !tc.nearMissAwarded &&
        dist >= 2.25 &&
        dist < nearMissRadius &&
        playerSpeedKmh > 100 &&
        tc.hitCooldown <= 0
      ) {
        const fwdDot = dx * Math.sin(player.heading) + dz * Math.cos(player.heading);
        if (Math.abs(fwdDot) < 2.6) {
          tc.nearMissAwarded = true;
          this.nearMissCount++;
          if (!this.firstNearMissFired) {
            this.firstNearMissFired = true;
            this.onMilestone?.('first_near_miss');
          }
          player.currentCombo = Math.min(MAX_COMBO, player.currentCombo + 1);
          player.bestDriftCombo = Math.max(player.bestDriftCombo, player.currentCombo);
          player.comboDecayTimer = COMBO_DECAY_SECONDS;
          const pts = 100 * player.currentCombo;
          this.nearMissScore += pts;
          player.nitro = Math.min(100, player.nitro + 12);
          this.audio.playNearMissPing(player.currentCombo);
          const ultraClose = dist < 3.05;
          if (ultraClose) {
            this.slowMoPunchTimer = 0.35;
          }
          this.showStuntBanner(
            ultraClose
              ? `RAZOR NEAR MISS x${player.currentCombo} · +${pts}`
              : `NEAR MISS x${player.currentCombo} · +${pts}`,
            1.35
          );
        }
      }
    }
  }

  private applyDamageHit(): void {
    if (this.gameMode !== 'traffic' && this.gameMode !== 'adventure' && !this.track.isArena) return;
    // Non-blocking compact HUD damage indicator: never interrupt active driving with a center popup!
    const next = Math.min(this.maxDamageStage, this.damageStage + 1);
    this.damageStage = Math.min(3, next) as 0 | 1 | 2 | 3;
    this.showReviveCard = false;
    if (next >= this.maxDamageStage) {
      this.showStuntBanner('HEAVY DAMAGE · REPAIR IN PAUSE', 2.0);
    }
    this.emitHudSnapshot();
  }

  private showStuntBanner(text: string, duration = 2.0): void {
    this.stuntBanner = text;
    this.stuntBannerTimer = duration;
  }

  public getTrackOutline(): {
    points: Array<{ x: number; z: number }>;
    extraPaths?: Array<Array<{ x: number; z: number }>>;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    finishLine: { x: number; z: number; heading: number };
  } {
    const sf = this.track.getSampleByIndex(this.track.startFinishSampleIdx);
    return {
      points: this.track.minimapPoints,
      extraPaths: this.track.foundryDriftLayout?.getMinimapPaths(),
      bounds: this.track.bounds,
      finishLine: { x: sf.point.x, z: sf.point.z, heading: sf.heading },
    };
  }

  public resetGridPositions(): void {
    const totalSamples = this.track.samples.length;
    const sfIdx = this.track.startFinishSampleIdx;

    if (this.track.isAdventure) {
      this.horizonRegionName = 'Urban Outskirts';
      this.horizonCheckpointM = HORIZON_CHECKPOINT_INTERVAL_M;
      this.lastHorizonCheckpointM = 0;
      this.track.updateHorizon(0);
      this.racers.forEach((r, idx) => {
        r.sampleIdx = 0;
        r.x = 0;
        r.z = 0;
        r.y = 0;
        r.vy = 0;
        r.heading = Math.PI; // forward along -Z
        r.speed = 0;
        r.steerAngle = 0;
        r.steerHoldTime = 0;
        r.driftAngle = 0;
        r.isDrifting = false;
        r.driftScore = 0;
        r.nitro = 100;
        r.isBoosting = false;
        r.isOffTrack = false;
        r.respawnTimer = 0;
        r.invulnTimer = 0;
        r.lap = 1;
        r.lapProgress = 0;
        r.passedMidpoint = false;
        r.totalProgress = 1;
        r.rank = 1;
        r.lapStartTimeMs = 0;
        r.bestLapMs = null;
        r.finishTimeMs = null;
        r.pitchTilt = 0;
        r.rollTilt = 0;
        r.prevSkidValid = false;
        r.isAirborne = false;
        r.wasOnRamp = false;
        r.lastRampSlope = 0;
        r.airTime = 0;
        r.airScore = 0;
        r.bestDriftCombo = 0;
        r.currentCombo = 1;
        r.comboDecayTimer = 0;
        r.ringsCollected = 0;
        r.padBoostTimer = 0;
        r.padCooldown = 0;
        r.rig.root.visible = idx === 0;
        this.syncCarTransform(r, 0);
      });
    } else if (this.track.isArena) {
      const yardSpawn = FOUNDRY_SPAWNS.yard;
      this.foundrySector = 'yard';
      this.foundryBrokenProps.clear();
      this.foundryNearTrucks.clear();
      this.foundryGrounded = 4;
      this.foundryRecoverTimer = 0;
      this.foundryTruckHitCooldown = 0;
      this.foundryLastSurfaceId = undefined;
      this.foundryDriftTick = 0;
      this.foundryCombo.resetAll();

      this.racers.forEach((r, idx) => {
        r.sampleIdx = 0;
        r.x = yardSpawn.x;
        r.z = yardSpawn.z;
        r.y = yardSpawn.y;
        r.vy = 0;
        r.heading = yardSpawn.yaw; // face North through the gateway arch toward the 5 truck loops & 3-tier arena
        r.speed = 0;
        r.steerAngle = 0;
        r.steerHoldTime = 0;
        r.driftAngle = 0;
        r.isDrifting = false;
        r.driftScore = 0;
        r.nitro = 100;
        r.isBoosting = false;
        r.isOffTrack = false;
        r.respawnTimer = 0;
        r.invulnTimer = 0;
        r.lap = 1;
        r.lapProgress = 0;
        r.passedMidpoint = false;
        r.totalProgress = 1;
        r.rank = 1;
        r.lapStartTimeMs = 0;
        r.bestLapMs = null;
        r.finishTimeMs = null;
        r.pitchTilt = 0;
        r.rollTilt = 0;
        r.prevSkidValid = false;
        r.isAirborne = false;
        r.wasOnRamp = false;
        r.lastRampSlope = 0;
        r.airTime = 0;
        r.airScore = 0;
        r.bestDriftCombo = 0;
        r.currentCombo = 1;
        r.comboDecayTimer = 0;
        r.ringsCollected = 0;
        r.padBoostTimer = 0;
        r.padCooldown = 0;
        r.rig.root.visible = idx === 0; // solo open stunt playground
        this.syncCarTransform(r, 0);
      });
    } else if (this.track.foundryDriftLayout) {
      const eventSpec = getFoundryDriftEvent(this.foundryDriftEventId);
      const pose = this.track.foundryDriftLayout.getRespawnPose(eventSpec.spawnSection);
      this.foundryDriftSection = eventSpec.spawnSection;
      this.racers.forEach((r, idx) => {
        r.sampleIdx = 0;
        r.x = pose.x;
        r.y = pose.y;
        r.z = pose.z;
        r.heading = pose.heading;
        r.vy = 0;
        r.speed = 0;
        r.steerAngle = 0;
        r.steerHoldTime = 0;
        r.driftAngle = 0;
        r.isDrifting = false;
        r.driftScore = 0;
        r.nitro = 100;
        r.isBoosting = false;
        r.isOffTrack = false;
        r.respawnTimer = 0;
        r.invulnTimer = 0;
        r.lap = 1;
        r.lapProgress = 0;
        r.passedMidpoint = false;
        r.totalProgress = 1;
        r.rank = 1;
        r.lapStartTimeMs = 0;
        r.bestLapMs = null;
        r.finishTimeMs = null;
        r.pitchTilt = 0;
        r.rollTilt = 0;
        r.prevSkidValid = false;
        r.isAirborne = false;
        r.wasOnRamp = false;
        r.lastRampSlope = 0;
        r.airTime = 0;
        r.airScore = 0;
        r.bestDriftCombo = 0;
        r.currentCombo = 1;
        r.comboDecayTimer = 0;
        r.ringsCollected = 0;
        r.padBoostTimer = 0;
        r.padCooldown = 0;
        r.rig.root.visible = idx === 0;
        this.syncCarTransform(r, 0);
      });
    } else {
      // Place 5 AI racers ahead of Player (P6) on a 2-column staggered starting grid
      const gridOrder = [
        this.racers[1], // P1 Red
        this.racers[4], // P2 Black
        this.racers[2], // P3 Yellow
        this.racers[3], // P4 Green
        this.racers[5], // P5 Orange
        this.racers[0], // P6 Player (Blue)
      ];

      gridOrder.forEach((r, slot) => {
        const backSamples = 4 + Math.floor(slot / 2) * 5;
        const sIdx = (sfIdx - backSamples + totalSamples) % totalSamples;
        const sample = this.track.getSampleByIndex(sIdx);
        const lat = slot % 2 === 0 ? -2.8 : 2.8;

        r.sampleIdx = sIdx;
        r.x = sample.point.x + sample.right.x * lat;
        r.z = sample.point.z + sample.right.z * lat;
        r.y = sample.point.y;
        r.vy = 0;
        r.heading = sample.heading;
        r.speed = 0;
        r.steerAngle = 0;
        r.steerHoldTime = 0;
        r.driftAngle = 0;
        r.isDrifting = false;
        r.driftScore = 0;
        r.nitro = 75;
        r.isBoosting = false;
        r.isOffTrack = false;
        r.respawnTimer = 0;
        r.invulnTimer = 0;
        r.lap = 1;
        r.lapProgress = -(backSamples / totalSamples);
        r.passedMidpoint = false;
        r.totalProgress = 1 + r.lapProgress;
        r.rank = slot + 1;
        r.lapStartTimeMs = 0;
        r.bestLapMs = null;
        r.finishTimeMs = null;
        r.pitchTilt = 0;
        r.rollTilt = 0;
        r.prevSkidValid = false;
        r.isAirborne = false;
        r.wasOnRamp = false;
        r.lastRampSlope = 0;
        r.airTime = 0;
        r.airScore = 0;
        r.bestDriftCombo = 0;
        r.currentCombo = 1;
        r.comboDecayTimer = 0;
        r.ringsCollected = 0;
        r.padBoostTimer = 0;
        r.padCooldown = 0;
        r.rig.root.visible = true;
        this.syncCarTransform(r, 0);
      });
    }

    this.effects.clearSkidMarks();
    this.clearSkidRibbons();
    this.stuntBanner = null;
    this.stuntBannerTimer = 0;
    this.raceElapsedMs = 0;
    this.countdownTimer = 3.0;
    this.lastCountdownBeep = 4;

    this.slowMoPunchTimer = 0;
    this.manualSlowMo = false;
    this.driftHoldTimer = 0;
    this.driftBoostTimer = 0;
    this.driftDistanceM = 0;
    this.distanceDrivenM = 0;
    this.airSpinAccum = 0;
    this.airSpinVel = 0;
    this.airSpinsAwarded = 0;
    this.airFlipAccum = 0;
    this.airFlipVel = 0;
    this.airFlipsAwarded = 0;
    this.suspY = 0;
    this.suspVy = 0;
    this.hitStopTimer = 0;
    this.camLookAheadX = 0;
    this.camLookAheadY = 0;
    this.camLookAheadZ = 0;
    this.nearMissCount = 0;
    this.nearMissScore = 0;
    this.damageStage = 0;
    this.reviveUsed = false;
    this.showReviveCard = false;
    this.finishLocked = false;
    this.celebrationActive = false;
    this.celebrationTimer = 0;
    this.celebrationBurstTimer = 0;
    this.celebrationGoldHeavy = false;
    this.effects.clearCelebration();
    this.driftScorer.reset();
    this.driftSnap = {
      slipDeg: 0,
      activePoints: 0,
      transitions: 0,
      clipHits: 0,
      zoneValid: false,
      cleanRun: true,
    };

    this.garagePreviewActive = false;
    this.garageDragPointerId = null;
    this.applyGarageSceneState(false);

    const soloMode =
      this.track.isArena ||
      this.track.isAdventure ||
      this.gameMode === 'time_trial' ||
      this.gameMode === 'drift' ||
      this.gameMode === 'adventure' ||
      this.gameMode === 'trick' ||
      this.gameMode === 'traffic' ||
      this.gameMode === 'free_drive';
    this.racers.forEach((r, idx) => {
      r.rig.root.visible = idx === 0 || !soloMode;
    });
    if (this.droneMesh) {
      this.droneMesh.visible = this.track.isAdventure && !this.garagePreviewActive;
    }

    const player = this.racers[0];
    if (this.startWithFullNitro) {
      player.nitro = 100;
    }
    const backX = Math.sin(player.heading);
    const backZ = Math.cos(player.heading);
    this.chaseYaw = player.heading;
    this.chaseDist = 5.2;
    this.cameraPos.set(player.x - backX * 5.2, player.y + 2.1, player.z - backZ * 5.2);
    this.cameraLookAt.set(player.x + backX * 8.0, player.y + 1.1, player.z + backZ * 8.0);
    this.spawnTraffic();
  }

  public setLevel(levelId: LevelId, modeOverride?: GameMode): void {
    const nextMode = modeOverride ?? this.gameMode;
    const modeChanged = nextMode !== this.gameMode;
    this.gameMode = nextMode;

    if (this.currentLevelId === levelId && this.track && !modeChanged) {
      this.resetGridPositions();
      this.emitHudSnapshot();
      return;
    }
    this.currentLevelId = levelId;

    this.scene.remove(this.track.group);
    this.track.dispose();
    this.track = new RacingTrack(levelId, this.textures, this.gameMode);
    this.track.applyCollectedStars(this.collectedStarIds);
    this.scene.add(this.track.group);

    this.applyTimeOfDayLighting();
    this.resetGridPositions();
    this.emitHudSnapshot();
    this.updateProjections();
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    this.phaseBeforeSystemPause = null;
    this.garagePreviewActive = false;
    this.garageDragPointerId = null;
    this.applyGarageSceneState(false);
    this.resetGridPositions();
    this.audio.updateTelemetry(0, 0, false, false, false, false);
    this.emitHudSnapshot();
  }

  public startRace(levelId?: LevelId): void {
    this.audio.unlock();
    this.phaseBeforeSystemPause = null;
    if (levelId !== undefined && levelId !== this.currentLevelId) {
      this.setLevel(levelId);
    } else {
      this.resetGridPositions();
    }
    this.phase = 'countdown';
    this.countdownTimer = 3.0;
    this.lastCountdownBeep = 4;
    this.emitHudSnapshot();
  }

  public togglePause(): void {
    if (this.systemPaused) return;
    if (this.phase === 'racing') {
      this.phase = 'paused';
      this.audio.updateTelemetry(0, 0, false, false, false, false);
      this.emitHudSnapshot();
    } else if (this.phase === 'paused') {
      this.phase = 'racing';
      this.lastTimestamp = performance.now();
      this.emitHudSnapshot();
    }
  }

  public toggleCameraMode(): void {
    const order: CameraMode[] = ['chase', 'hood', 'far', 'overview', 'orbit'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    const player = this.racers[0];
    if (this.cameraMode === 'orbit') {
      this.orbitYaw = player.heading + 0.65;
      this.orbitPitch = 0.34;
    }
    player.rig.setCockpitMode(false);
    this.emitHudSnapshot();
  }

  public setUserMuted(muted: boolean, fromGesture = false): void {
    if (fromGesture && !muted) this.audio.unlock();
    this.userAudioMuted = muted;
    this.audioMuted = this.userAudioMuted || this.systemAudioMuted;
    this.audio.setMuted(this.audioMuted);
    this.emitHudSnapshot();
  }

  public setSystemMuted(muted: boolean): void {
    this.systemAudioMuted = muted;
    this.audioMuted = this.systemAudioMuted || this.userAudioMuted;
    this.audio.setMuted(this.audioMuted);
    this.emitHudSnapshot();
  }

  public pauseFromSystem(): void {
    this.systemPaused = true;
    this.manualSlowMo = false;
    this.input = {
      accelerate: false,
      brake: false,
      steerLeft: false,
      steerRight: false,
      nitro: false,
    };
    this.audio.setMuted(true);
    this.audio.suspend();
    if (this.phase === 'racing' || this.phase === 'countdown') {
      this.phaseBeforeSystemPause = this.phase;
      this.phase = 'paused';
      this.emitHudSnapshot();
    }
  }

  public resumeFromSystem(): void {
    this.systemPaused = false;
    this.lastTimestamp = performance.now();
    this.audio.setMuted(this.audioMuted);
    this.audio.resume();
    if (this.phase === 'paused' && (this.phaseBeforeSystemPause === 'racing' || this.phaseBeforeSystemPause === 'countdown')) {
      this.phase = this.phaseBeforeSystemPause;
      this.phaseBeforeSystemPause = null;
      this.emitHudSnapshot();
    }
  }

  public setInput(partial: Partial<InputState>): void {
    if (this.systemPaused || this.phase === 'paused') return;
    Object.assign(this.input, partial);
    if (partial.accelerate || partial.nitro || partial.brake || partial.steerLeft || partial.steerRight) {
      this.audio.unlock();
      if (!this.firstInputFired && this.phase === 'racing') {
        this.firstInputFired = true;
        this.onMilestone?.('first_input');
      }
    }
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const pixelRatio = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, this.maxPixelRatio);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (now: number): void => {
    if (this.disposed) return;

    this.onRaceFrame?.(now, this.phase === 'racing' && !this.systemPaused && !document.hidden);
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (!this.systemPaused) {
      this.stepSimulation(dt);
    }

    if (this.isSoftwareGl || !this.composer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }

    if (!this.firstFrameNotified) {
      this.firstFrameNotified = true;
      this.onFirstFrame?.();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick(performance.now()));
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private stepSimulation(dt: number): void {
    const player = this.racers[0];
    this.stuntElapsed += dt;
    this.track.updateStunts(dt, this.stuntElapsed);
    if (this.track.isArena) {
      this.track.updateFoundryDynamic(dt, this.stuntElapsed, this.foundryBrokenProps);
    }

    if (this.stuntBannerTimer > 0) {
      this.stuntBannerTimer = Math.max(0, this.stuntBannerTimer - dt);
      if (this.stuntBannerTimer === 0) this.stuntBanner = null;
    }

    if (this.phase === 'menu') {
      // Keep the live 3D sunset industrial garage visible across Home, Play Modes & Garage
      this.showroomGroup.visible = true;
      this.showroomGroup.position.set(player.x, player.y + 0.16, player.z);
      this.showroomGroup.rotation.y = player.heading;
      player.rig.root.position.set(player.x, player.y + 0.16, player.z);
      player.rig.root.rotation.order = 'YXZ';
      player.rig.root.rotation.y = player.heading;
      player.rig.bodyGroup.rotation.set(0, 0, 0);
      // Seat tires flush on turntable plinth (local y = 0, vs road asphalt +0.022)
      player.rig.bodyGroup.position.y = -0.022;
      if (player.rig.wheelMounts && player.rig.wheelBaseYs) {
        for (let i = 0; i < player.rig.wheelMounts.length; i++) {
          player.rig.wheelMounts[i].position.y = player.rig.wheelBaseYs[i];
        }
      }
      player.rig.updateShowcasePop?.(dt);
      if (player.rig.exteriorWheel) {
        player.rig.exteriorWheel.rotation.z = Math.sin(this.stuntElapsed * 0.9) * 0.06;
      }
      player.rig.driver?.update({
        steerAngle: 0,
        longitudinalG: 0,
        lateralG: 0,
        driftFactor: 0,
        elapsedSec: this.stuntElapsed,
        dt,
        isShowroom: true,
      });

      if (this.showroomGlowMat) {
        this.showroomGlowMat.emissiveIntensity = 1.15 + Math.sin(this.stuntElapsed * 2.1) * 0.16;
      }
      if (this.showroomAccentMat) {
        this.showroomAccentMat.emissiveIntensity = 1.48 + Math.cos(this.stuntElapsed * 1.8) * 0.14;
      }
      if (this.showroomHeadlightBounce) {
        this.showroomHeadlightBounce.intensity = 9.0 + Math.sin(this.stuntElapsed * 1.5) * 0.8;
      }
      this.showroomTurntableSpinner.rotation.y += dt * (this.menuShowroomMode === 'garage' ? 0.18 : 0.04);
      if (this.showroomDustPoints) {
        this.showroomDustPoints.rotation.y += dt * 0.035;
        this.showroomDustPoints.position.y = Math.sin(this.stuntElapsed * 0.45) * 0.12;
      }
      if (player.rig.underglowMesh && player.rig.underglowMat && player.rig.hasUnderglow?.()) {
        player.rig.underglowMesh.position.y = 0.016;
        player.rig.underglowMat.opacity = 0.48 + Math.sin(this.stuntElapsed * 2.6) * 0.05;
      }

      // Gentle breathing sway on Homepage vs smooth auto-spin in Garage
      const nowMs = performance.now();
      if (this.garageDragPointerId === null && nowMs > this.garageAutoSpinPausedUntil) {
        if (this.menuShowroomMode === 'garage') {
          this.garageTargetYaw += dt * 0.18;
        } else if (this.menuShowroomMode === 'home') {
          const idleYaw = 0.52 + Math.sin(this.stuntElapsed * 0.24) * 0.11;
          this.garageTargetYaw = THREE.MathUtils.damp(this.garageTargetYaw, idleYaw, 0.9, dt);
        }
      }

      this.garageTargetDist = THREE.MathUtils.clamp(this.garageTargetDist, 3.0, 9.2);
      this.garageTargetPitch = THREE.MathUtils.clamp(this.garageTargetPitch, 0.06, 0.68);

      const isPortrait = this.camera.aspect < 1.15;
      const desiredRightOffset = isPortrait ? 0 : this.garageTargetLookRight;
      this.garageOrbitYaw = THREE.MathUtils.damp(this.garageOrbitYaw, this.garageTargetYaw, 6.2, dt);
      this.garageOrbitPitch = THREE.MathUtils.damp(this.garageOrbitPitch, this.garageTargetPitch, 6.2, dt);
      this.garageOrbitDist = THREE.MathUtils.clamp(
        THREE.MathUtils.damp(this.garageOrbitDist, this.garageTargetDist, 5.8, dt),
        3.0,
        9.2
      );
      this.garageCurLookY = THREE.MathUtils.damp(this.garageCurLookY, this.garageTargetLookY, 5.8, dt);
      this.garageCurLookRight = THREE.MathUtils.damp(this.garageCurLookRight, desiredRightOffset, 5.8, dt);

      const worldYaw = player.heading + this.garageOrbitYaw;
      const cosP = Math.cos(this.garageOrbitPitch);
      const sinP = Math.sin(this.garageOrbitPitch);
      const camX = player.x + Math.sin(worldYaw) * cosP * this.garageOrbitDist;
      const camY = player.y + 0.16 + THREE.MathUtils.clamp(0.68 + sinP * this.garageOrbitDist, 0.48, 6.2);
      const camZ = player.z + Math.cos(worldYaw) * cosP * this.garageOrbitDist;

      const lookBaseX = player.x;
      const lookBaseY = player.y + 0.16 + this.garageCurLookY;
      const lookBaseZ = player.z;
      const toCamX = camX - lookBaseX;
      const toCamZ = camZ - lookBaseZ;
      const lenXZ = Math.max(0.001, Math.hypot(toCamX, toCamZ));
      const rightX = toCamZ / lenXZ;
      const rightZ = -toCamX / lenXZ;

      this.camera.position.set(
        camX + rightX * this.garageCurLookRight * 0.55,
        camY,
        camZ + rightZ * this.garageCurLookRight * 0.55
      );
      this.camera.lookAt(
        lookBaseX + rightX * this.garageCurLookRight,
        lookBaseY,
        lookBaseZ + rightZ * this.garageCurLookRight
      );
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.menuShowroomMode === 'home' ? 42 : 44, 5.8, dt);
      this.camera.updateProjectionMatrix();

      this.sunLight.position.set(
        player.x + this.sunDirection.x * 110,
        player.y + this.sunDirection.y * 110,
        player.z + this.sunDirection.z * 110
      );
      this.sunTarget.position.set(player.x, player.y, player.z);
      if (this.skyDome) this.skyDome.position.set(player.x, 0, player.z);
      this.audio.updateTelemetry(0, 0, false, false, false, false);
      return;
    }

    if (this.phase === 'paused') {
      return;
    }

    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      const ceilVal = Math.max(0, Math.ceil(this.countdownTimer));
      if (ceilVal < this.lastCountdownBeep && ceilVal >= 1) {
        this.lastCountdownBeep = ceilVal;
        this.audio.playBeep(false);
        this.emitHudSnapshot();
      }
      if (this.countdownTimer <= 0) {
        this.phase = 'racing';
        this.audio.playBeep(true);
        this.emitHudSnapshot();
      }
      // Rev engine gently on starting grid if throttle pressed
      const rev = this.input.accelerate ? 0.65 : 0.15;
      this.audio.updateTelemetry(0, rev, false, false, false, true);
      this.updateCamera(dt);
      this.updateProjections();
      return;
    }

    // Micro hit-stop freeze strictly on heavy gameplay impacts (never menus, ads, or paused state)
    if (this.hitStopTimer > 0 && this.phase === 'racing') {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      this.updateCamera(dt * 0.35);
      return;
    }

    if (this.slowMoPunchTimer > 0) {
      this.slowMoPunchTimer = Math.max(0, this.slowMoPunchTimer - dt);
    }
    const timeScale = (this.slowMoPunchTimer > 0 || this.manualSlowMo) && this.phase === 'racing' ? 0.55 : 1.0;
    const simDt = dt * timeScale;

    // Spring-damper vertical suspension response for launches, landings & hard boost squats
    if (this.phase === 'racing') {
      const accelForce = -92 * this.suspY - 13.5 * this.suspVy;
      this.suspVy += accelForce * simDt;
      this.suspY = THREE.MathUtils.clamp(this.suspY + this.suspVy * simDt, -0.085, 0.08);
    }

    if (this.phase === 'racing') {
      this.raceElapsedMs += simDt * 1000;
      // Sustained-FPS dynamic quality downscaling (once per session, real GPUs only)
      if (!this.isSoftwareGl && !this.autoScaleAppliedOnce && this.graphicsQuality !== 'low') {
        this.autoScaleWindowSec += dt;
        this.autoScaleFrames++;
        if (this.autoScaleWindowSec >= 5.0) {
          const avgFps = this.autoScaleFrames / this.autoScaleWindowSec;
          this.autoScaleWindowSec = 0;
          this.autoScaleFrames = 0;
          if (avgFps < 28) {
            const nextPreset: GraphicsQuality =
              this.graphicsQuality === 'ultra'
                ? 'high'
                : this.graphicsQuality === 'high'
                  ? 'medium'
                  : 'low';
            this.autoScaleAppliedOnce = true;
            this.autoScaledQuality = true;
            this.setGraphicsQuality(nextPreset);
            this.onQualityAutoScaled?.(nextPreset);
          }
        }
      }
      if (this.gameMode === 'trick' && this.raceElapsedMs >= TRICK_DURATION_MS) {
        this.finishCurrentRun();
        return;
      }
      if (this.gameMode === 'drift') {
        const eventDur = this.track.foundryDriftLayout
          ? getFoundryDriftEvent(this.foundryDriftEventId).durationMs
          : DRIFT_EVENT_DURATION_MS;
        if (eventDur > 0 && this.raceElapsedMs >= eventDur) {
          this.finishCurrentRun();
          return;
        }
      }
      if (this.track.isArena && this.gameMode === 'race' && this.raceElapsedMs >= ARENA_DURATION_MS) {
        this.finishCurrentRun();
        return;
      }
      // Horizon Highway: recycle bounded road chunk pool, tint fog smoothly by region & award 500m checkpoints
      if (this.track.isAdventure) {
        const reg = this.track.updateHorizon(player.z);
        if (reg && reg.name !== this.horizonRegionName) {
          this.horizonRegionName = reg.name;
          this.showStuntBanner(reg.name.toUpperCase(), 1.8);
          if (this.timeOfDay === 'day') {
            this.scene.background = new THREE.Color(reg.fogHex);
            if (this.scene.fog instanceof THREE.FogExp2) {
              this.scene.fog.color.setHex(reg.fogHex);
            }
          }
        }
        const distM = Math.max(0, Math.round(-player.z));
        this.horizonCheckpointM = computeNextCheckpointM(distM);
        const cpIndex = Math.floor(distM / HORIZON_CHECKPOINT_INTERVAL_M);
        if (cpIndex > this.lastHorizonCheckpointM) {
          this.lastHorizonCheckpointM = cpIndex;
          player.nitro = Math.min(100, player.nitro + 30);
          player.airScore += 250;
          this.audio.playStarChime();
          this.showStuntBanner(`CHECKPOINT ${cpIndex * HORIZON_CHECKPOINT_INTERVAL_M}M · +250`, 1.6);
        }
        if (this.droneMesh) {
          this.droneMesh.visible = true;
          this.droneMesh.position.set(
            player.x + Math.sin(this.stuntElapsed * 1.4) * 2.2 + 2.4,
            player.y + 2.7 + Math.sin(this.stuntElapsed * 3.1) * 0.28,
            player.z - 1.2
          );
          this.droneMesh.rotation.y += simDt * 2.2;
        }
      } else if (this.droneMesh) {
        this.droneMesh.visible = false;
      }
    }

    const soloMode =
      this.track.isArena ||
      this.track.isAdventure ||
      this.gameMode === 'time_trial' ||
      this.gameMode === 'drift' ||
      this.gameMode === 'adventure' ||
      this.gameMode === 'trick' ||
      this.gameMode === 'traffic' ||
      this.gameMode === 'free_drive';

    // Celebratory post-finish bursts & smooth coast to a stop
    if (this.phase === 'finished' && this.celebrationActive) {
      this.celebrationTimer += dt;
      this.celebrationBurstTimer += dt;
      this.celebrationYaw = normalizeAngle(this.celebrationYaw + dt * 0.36);

      if (this.celebrationTimer <= 8.5 && this.celebrationBurstTimer >= 0.85) {
        this.celebrationBurstTimer = 0;
        const angle = this.celebrationYaw + (Math.random() - 0.5) * 1.4;
        const radius = 5.5 + Math.random() * 5.0;
        const bx = player.x + Math.sin(angle) * radius;
        const bz = player.z + Math.cos(angle) * radius;
        const colors = this.celebrationGoldHeavy
          ? [0xffbe0b, 0xffd147, 0x00b8d9, 0xf0f2f5]
          : [0x00b8d9, 0xf0f2f5, 0x22c55e, 0xffbe0b];
        const col = colors[Math.floor(Math.random() * colors.length)];
        this.effects.spawnFireworkBurst(bx, player.y + 5.2 + Math.random() * 3.8, bz, col, 22);
        this.effects.spawnCelebrationConfetti(
          player.x + (Math.random() - 0.5) * 5.5,
          player.y + 1.0,
          player.z + (Math.random() - 0.5) * 5.5,
          30,
          this.celebrationGoldHeavy
        );
      }

      // Smooth celebratory roll-out deceleration on finish straight
      if (Math.abs(player.speed) > 0.25 && !player.isAirborne) {
        player.speed = THREE.MathUtils.damp(player.speed, 0, 1.5, dt);
        player.isBoosting = this.celebrationTimer < 0.7;
        player.isDrifting = false;
        const nextX = player.x + Math.sin(player.heading) * player.speed * dt;
        const nextZ = player.z + Math.cos(player.heading) * player.speed * dt;
        if (!this.track.isArena && !this.track.isAdventure) {
          const info = this.track.getTrackInfoAt(nextX, nextZ, player.sampleIdx);
          if (Math.abs(info.signedOffset) < this.track.roadHalfWidth - 1.2) {
            player.x = nextX;
            player.z = nextZ;
            player.y = info.surfaceY;
            player.sampleIdx = info.sampleIdx;
          } else {
            player.speed *= 0.85;
          }
        } else {
          player.x = nextX;
          player.z = nextZ;
        }
      } else {
        player.isBoosting = false;
      }
      // Subtle celebratory exhaust flame/smoke pop on first second
      if (this.celebrationTimer < 0.9 && Math.random() < dt * 8) {
        const backX = -Math.sin(player.heading);
        const backZ = -Math.cos(player.heading);
        this.effects.spawnExhaustSmoke(
          player.x + backX * 2.1,
          player.y + 0.42,
          player.z + backZ * 2.1,
          0,
          0,
          true
        );
      }
    }

    // Fixed-timestep physics accumulator (120Hz) for deterministic, frame-rate-independent handling & jumps
    const FIXED_DT = 1 / 120;
    this.physicsAccumulator = Math.min(this.physicsAccumulator + simDt, FIXED_DT * 4);
    let steps = 0;
    if (soloMode) {
      while (this.physicsAccumulator >= FIXED_DT && steps < 4) {
        if (this.phase === 'racing') {
          this.stepPlayerPhysics(player, FIXED_DT);
        }
        this.physicsAccumulator -= FIXED_DT;
        steps++;
      }
      this.syncCarTransform(player, simDt);
      player.rank = 1;
    } else {
      while (this.physicsAccumulator >= FIXED_DT && steps < 4) {
        for (const r of this.racers) {
          if (r.config.isPlayer && this.phase === 'racing') {
            this.stepPlayerPhysics(r, FIXED_DT);
          } else {
            this.stepAiPhysics(r, FIXED_DT);
          }
        }
        this.physicsAccumulator -= FIXED_DT;
        steps++;
      }
      for (const r of this.racers) {
        this.syncCarTransform(r, simDt);
      }

      // Elastic car-to-car collision separation
      this.resolveCarCollisions();

      // Update standings & rankings
      const sorted = [...this.racers].sort((a, b) => {
        if (a.finishTimeMs !== null && b.finishTimeMs !== null) {
          return a.finishTimeMs - b.finishTimeMs;
        }
        if (a.finishTimeMs !== null) return -1;
        if (b.finishTimeMs !== null) return 1;
        return b.totalProgress - a.totalProgress;
      });
      sorted.forEach((r, idx) => {
        r.rank = idx + 1;
      });
    }

    // Update lightweight AI traffic cars (Traffic Run & Free Drive)
    this.updateTraffic(simDt);

    // Check 12 Hidden Collectible Stars in Arena
    if (this.phase === 'racing' && this.track.collectibleStars.length > 0) {
      for (let i = 0; i < this.track.collectibleStars.length; i++) {
        const star = this.track.collectibleStars[i];
        if (star.collected) continue;
        const d = Math.hypot(player.x - star.x, player.y + 0.9 - star.mesh.position.y, player.z - star.z);
        if (d < 4.2) {
          star.collected = true;
          star.mesh.visible = false;
          this.collectedStarIds.add(star.id);
          this.effects.spawnCrashSparks(star.x, star.y, star.z, 20);
          this.audio.playStarChime();
          this.showStuntBanner(`STAR ${this.collectedStarIds.size}/12 · +150 CR`, 1.9);
          this.onStarCollected?.(star.id);
        }
      }
    }

    // Emit dark engine smoke warning at heavy damage stage >= 2
    if (this.damageStage >= 2 && this.phase === 'racing') {
      this.damageSmokeAccum += dt;
      if (this.damageSmokeAccum >= 0.065) {
        this.damageSmokeAccum = 0;
        const sinH = Math.sin(player.heading);
        const cosH = Math.cos(player.heading);
        this.spawnOrganicSmoke(
          player.x + sinH * 1.45,
          player.y + 0.88,
          player.z + cosH * 1.45,
          (Math.random() - 0.5) * 0.9,
          1.6 + Math.random() * 0.8,
          (Math.random() - 0.5) * 0.9,
          0.45,
          2.2,
          0.75,
          0x1f2937,
          0.42
        );
      }
    }

    // Update particle effects, organic drift smoke & camera
    this.effects.update(simDt, this.camera);
    this.updateDriftSmoke(simDt);
    this.updateCamera(dt);
    this.updateProjections();

    // Move sun shadow frustum & sky dome with player aligned to golden-hour sky sun
    this.sunLight.position.set(
      player.x + this.sunDirection.x * 110,
      player.y + this.sunDirection.y * 110,
      player.z + this.sunDirection.z * 110
    );
    this.sunTarget.position.set(player.x, player.y, player.z);
    if (this.skyDome) this.skyDome.position.set(player.x, 0, player.z);

    // Update Web Audio telemetry
    const maxKmh = player.config.topSpeedKmh;
    const speedKmh = player.speed * 3.6;
    const speedRatio = Math.min(1, speedKmh / maxKmh);
    const { rpmRatio } = this.computeGearAndRpm(speedKmh, player.isBoosting);
    this.audio.updateTelemetry(
      speedRatio,
      rpmRatio,
      player.isDrifting,
      player.isBoosting,
      player.isOffTrack,
      this.phase === 'racing'
    );

    // Throttle React HUD state updates (~25 Hz) to keep render loop silky
    this.hudThrottleAccum += dt;
    if (this.hudThrottleAccum >= 0.04) {
      this.hudThrottleAccum = 0;
      this.emitHudSnapshot();
    }
  }

  private stepPlayerPhysics(r: RacerState, dt: number): void {
    // Handle Respawn countdown (1 second after guardrail hit or far off-track)
    if (r.respawnTimer > 0) {
      r.respawnTimer -= dt;
      r.speed = THREE.MathUtils.damp(r.speed, 0, 5, dt);
      r.isDrifting = false;
      r.isBoosting = false;
      r.x += Math.sin(r.heading) * r.speed * dt;
      r.z += Math.cos(r.heading) * r.speed * dt;
      r.rig.root.visible = Math.floor(r.respawnTimer * 14) % 2 === 0;

      if (r.respawnTimer <= 0) {
        const safeSample = this.track.getSampleByIndex(r.sampleIdx);
        r.x = safeSample.point.x;
        r.z = safeSample.point.z;
        r.y = safeSample.point.y;
        r.heading = safeSample.heading;
        r.speed = 22; // rolling recovery onto track center
        r.driftAngle = 0;
        r.isOffTrack = false;
        r.invulnTimer = 1.2;
        r.rig.root.visible = true;
      }
      return;
    }

    if (r.invulnTimer > 0) {
      r.invulnTimer -= dt;
      r.rig.root.visible = Math.floor(r.invulnTimer * 12) % 2 === 0 || r.invulnTimer < 0.2;
    } else {
      r.rig.root.visible = true;
    }

    // 1. Query closest track point purely for surface detection & lap progress (NEVER locks horizontal position!)
    const trackInfo = this.track.getTrackInfoAt(r.x, r.z, r.sampleIdx);
    if (!this.track.isArena && !this.track.isAdventure) {
      this.updateLapProgress(r, trackInfo.sampleIdx);
    }

    if (r.padCooldown > 0) r.padCooldown = Math.max(0, r.padCooldown - dt);
    if (r.padBoostTimer > 0) r.padBoostTimer = Math.max(0, r.padBoostTimer - dt);
    if (this.driftBoostTimer > 0) this.driftBoostTimer = Math.max(0, this.driftBoostTimer - dt);
    if (r.comboDecayTimer > 0 && !r.isDrifting && !r.isAirborne) {
      r.comboDecayTimer = Math.max(0, r.comboDecayTimer - dt);
      if (r.comboDecayTimer === 0) r.currentCombo = 1;
    }

    if (this.passiveNitroRegen > 0 && !r.isBoosting && !r.isOffTrack) {
      r.nitro = Math.min(100, r.nitro + this.passiveNitroRegen * dt);
    }
    if (this.track.isAdventure && this.equippedDrone === 'slipstream' && !r.isBoosting) {
      r.nitro = Math.min(100, r.nitro + 3.0 * dt);
    }

    if (this.track.isArena) {
      this.foundryCombo.update(dt);
      if (this.foundryTruckHitCooldown > 0) {
        this.foundryTruckHitCooldown = Math.max(0, this.foundryTruckHitCooldown - dt);
      }
      if (this.foundryRecoverTimer > 0) {
        this.foundryRecoverTimer -= dt;
        r.speed = THREE.MathUtils.damp(r.speed, 0, 8, dt);
        if (this.foundryRecoverTimer <= 0) {
          this.respawnFoundrySector('sky');
        }
        return;
      }
    }

    const preBaseRoadY = this.track.isArena || this.track.isAdventure ? 0 : trackInfo.surfaceY;
    const preCeilingY = Math.max(r.y + 1.8, r.y + Math.abs(r.speed) * dt * 1.9);
    const preStunt = this.track.getStuntSurfaceAt(r.x, r.z, preBaseRoadY, preCeilingY);
    const fdpSurface = this.track.foundryDriftLayout
      ? this.track.foundryDriftLayout.querySurface(r.x, r.z)
      : null;
    if (fdpSurface) {
      this.foundryDriftSection = fdpSurface.section;
    }
    r.isOffTrack = fdpSurface
      ? !fdpSurface.onAsphalt
      : !this.track.isArena &&
        !this.track.isAdventure &&
        !r.isAirborne &&
        !r.wasOnRamp &&
        !preStunt.onRamp &&
        trackInfo.dist > this.track.roadHalfWidth;

    let wallRubbingThisStep = false;
    // 2. Arena / Horizon / Foundry Drift Park / Circuit barrier handling
    if (this.track.isAdventure) {
      const limitX = 11.4;
      if (r.x > limitX) {
        r.x = limitX;
        r.heading = normalizeAngle(Math.PI + 0.08);
        r.speed *= 0.92;
        wallRubbingThisStep = true;
      } else if (r.x < -limitX) {
        r.x = -limitX;
        r.heading = normalizeAngle(Math.PI - 0.08);
        r.speed *= 0.92;
        wallRubbingThisStep = true;
      }
    } else if (this.track.foundryDriftLayout) {
      const res = this.track.foundryDriftLayout.resolveBarrierCollision(r.x, r.z, 1.35);
      if (res.hit) {
        r.x = res.x;
        r.z = res.z;
        wallRubbingThisStep = true;
        this.lastWallHitMs = this.raceElapsedMs;
        // Reflect/slide velocity smoothly along barrier tangent without trapping the car
        const vx = Math.sin(r.heading);
        const vz = Math.cos(r.heading);
        const vn = vx * res.nx + vz * res.nz;
        if (vn < 0) {
          const slideX = vx - vn * res.nx * 1.12;
          const slideZ = vz - vn * res.nz * 1.12;
          if (Math.hypot(slideX, slideZ) > 0.01) {
            r.heading = normalizeAngle(Math.atan2(slideX, slideZ));
          }
          r.speed *= Math.max(0.55, 1 + vn * 0.35);
        } else {
          r.speed *= 0.9;
        }
        this.cameraShake = Math.max(this.cameraShake, 0.24);
        this.effects.spawnCrashSparks(r.x, r.y + 0.32, r.z, 10);
        if (this.raceElapsedMs - this.lastBumpSoundMs >= 260 || this.raceElapsedMs < this.lastBumpSoundMs) {
          this.lastBumpSoundMs = this.raceElapsedMs;
          this.audio.playImpact();
        }
      }
    } else if (this.track.isArena) {
      const limitX = FOUNDRY_YARD_HALF_X - 2.3;
      const limitZ = FOUNDRY_YARD_HALF_Z - 2.3;
      let hitWall = false;
      if (r.x > limitX) { r.x = limitX; hitWall = true; r.heading = normalizeAngle(-r.heading); }
      else if (r.x < -limitX) { r.x = -limitX; hitWall = true; r.heading = normalizeAngle(-r.heading); }
      if (r.z > limitZ) { r.z = limitZ; hitWall = true; r.heading = normalizeAngle(Math.PI - r.heading); }
      else if (r.z < -limitZ) { r.z = -limitZ; hitWall = true; r.heading = normalizeAngle(Math.PI - r.heading); }
      if (hitWall) {
        wallRubbingThisStep = true;
        const impactSpeed = Math.abs(r.speed);
        r.speed *= 0.72;
        this.cameraShake = Math.max(this.cameraShake, impactSpeed > 26 ? 0.55 : 0.35);
        r.rig.driver?.triggerImpact(Math.min(1.4, impactSpeed / 26));
        if (impactSpeed > 26) {
          this.hitStopTimer = 0.042;
          this.suspVy -= 1.8;
        }
        this.effects.spawnCrashSparks(r.x, r.y + 0.3, r.z, impactSpeed > 26 ? 20 : 12);
        this.audio.playImpact();
        this.applyDamageHit();
      }
    } else if (r.invulnTimer <= 0 && trackInfo.dist > this.track.respawnDistance) {
      this.effects.spawnCrashSparks(r.x, r.y, r.z, 34);
      this.audio.playImpact();
      this.cameraShake = 0.85;
      this.hitStopTimer = 0.05;
      r.speed *= 0.25;
      r.respawnTimer = 1.0;
      return;
    } else if (r.invulnTimer <= 0 && trackInfo.dist >= this.track.guardrailOffset - 1.15) {
      wallRubbingThisStep = true;
      this.lastWallHitMs = this.raceElapsedMs;
      // Anti-stuck smooth wall sliding with sparks instead of dead-stopping on grazing barrier touches
      const headingErr = normalizeAngle(trackInfo.heading - r.heading);
      const signSide = trackInfo.signedOffset >= 0 ? 1 : -1;
      const safeDist = this.track.guardrailOffset - 1.35;
      r.x = trackInfo.point.x + trackInfo.right.x * (signSide * safeDist);
      r.z = trackInfo.point.z + trackInfo.right.z * (signSide * safeDist);
      if (Math.abs(headingErr) < 1.15) {
        r.heading = normalizeAngle(r.heading + headingErr * 0.42);
        r.speed *= 0.86;
        this.cameraShake = Math.max(this.cameraShake, 0.22);
        this.effects.spawnCrashSparks(r.x, r.y + 0.35, r.z, 8);
        if (this.raceElapsedMs - this.lastBumpSoundMs >= 260 || this.raceElapsedMs < this.lastBumpSoundMs) {
          this.lastBumpSoundMs = this.raceElapsedMs;
          this.audio.playImpact();
        }
      } else {
        this.effects.spawnCrashSparks(r.x, r.y, r.z, 26);
        this.audio.playImpact();
        this.cameraShake = 0.72;
        if (r.speed > 22) this.hitStopTimer = 0.048;
        r.speed *= 0.28;
        r.respawnTimer = 0.9;
        return;
      }
    }

    // 3. True World-Space Steering & Powerslide Drifting
    const rawSteer = (this.input.steerLeft ? 1 : 0) + (this.input.steerRight ? -1 : 0);
    const wantsAutoAccel = this.touchAutoAccelEnabled && this.controlLayout === 'casual' && !this.input.brake;
    const effectiveAccel = this.input.accelerate || wantsAutoAccel;
    r.steerAngle = THREE.MathUtils.damp(r.steerAngle, rawSteer, 11, dt);

    if (Math.abs(rawSteer) > 0.1) {
      r.steerHoldTime += dt;
    } else {
      r.steerHoldTime = 0;
    }

    const baseTopSpeed = (r.config.topSpeedKmh / 3.6) * r.config.accelMultiplier;
    const canBoost =
      (this.input.nitro && r.nitro > 1.5 && !r.isOffTrack) ||
      r.padBoostTimer > 0 ||
      this.driftBoostTimer > 0;
    r.isBoosting = canBoost;
    if (canBoost && !this.firstNitroFired) {
      this.firstNitroFired = true;
      this.onMilestone?.('first_nitro');
    }

    if (
      this.input.nitro &&
      r.nitro > 1.5 &&
      !r.isOffTrack &&
      r.padBoostTimer <= 0 &&
      this.driftBoostTimer <= 0
    ) {
      r.nitro = Math.max(0, r.nitro - 28 * this.playerNitroDrainMult * dt);
    }

    // Off-track reduces top speed by 45%
    let effectiveTopSpeed = baseTopSpeed * (r.isBoosting ? 1.28 : 1.0);
    if (r.padBoostTimer > 0) {
      effectiveTopSpeed = baseTopSpeed * 1.36;
    } else if (this.driftBoostTimer > 0) {
      effectiveTopSpeed = baseTopSpeed * 1.24;
    }
    if (r.isOffTrack) {
      effectiveTopSpeed = baseTopSpeed * 0.55;
    }

    // Acceleration / Braking (preserve full forward momentum cleanly during jumps & stunts)
    if (r.isAirborne) {
      r.speed = THREE.MathUtils.damp(r.speed, Math.max(14, r.speed), 0.03, dt);
    } else if (r.isBoosting) {
      r.speed += (r.padBoostTimer > 0 ? 58 : this.driftBoostTimer > 0 ? 48 : 44) * dt;
    } else if (effectiveAccel) {
      const accelCurve = 32 * (1 - 0.52 * Math.min(1, r.speed / baseTopSpeed));
      r.speed += Math.max(8, accelCurve) * dt;
    } else if (this.input.brake) {
      if (r.speed > 2) {
        r.speed -= 48 * dt;
      } else {
        r.speed = Math.max(-14, r.speed - 18 * dt);
      }
    } else {
      r.speed = THREE.MathUtils.damp(r.speed, 0, r.isOffTrack ? 1.8 : 0.45, dt);
    }

    if (!r.isAirborne) {
      if (r.isOffTrack && r.speed > effectiveTopSpeed) {
        r.speed = THREE.MathUtils.damp(r.speed, effectiveTopSpeed, 3.6, dt);
      }
      r.speed = THREE.MathUtils.clamp(r.speed, -14, effectiveTopSpeed);
    } else {
      // Never hard-slash forward speed during a jump when boost drops or crossing over a shoulder
      r.speed = Math.min(r.speed, baseTopSpeed * 1.4);
    }

    if (r.speed > 0.5) {
      this.distanceDrivenM += r.speed * dt;
    }

    // Powerslide / Drift trigger (grounded only)
    const speedKmh = r.speed * 3.6;
    const minDriftSpeedKmh = this.track.foundryDriftLayout ? 25 : 85;
    const wantsDrift =
      !r.isOffTrack &&
      !r.isAirborne &&
      speedKmh > minDriftSpeedKmh &&
      Math.abs(rawSteer) > 0.25 &&
      (this.input.brake || r.steerHoldTime > 0.34);

    const wasDrifting = r.isDrifting;
    r.isDrifting = wantsDrift;

    if (r.isDrifting) {
      if (!this.firstDriftFired) {
        this.firstDriftFired = true;
        this.onMilestone?.('first_drift');
      }
      this.driftHoldTimer += dt;
      this.driftDistanceM += Math.abs(r.speed) * dt;
      const maxSlip = this.driftAssist && this.gameMode === 'drift' ? 0.56 : 0.64;
      const targetSlip = Math.sign(rawSteer) * THREE.MathUtils.clamp(0.32 + this.driftHoldTimer * 0.14, 0.32, maxSlip);
      r.driftAngle = THREE.MathUtils.damp(r.driftAngle, targetSlip, this.driftAssist ? 7.5 : 6.0, dt);
      r.nitro = Math.min(100, r.nitro + 21 * dt);
      if (this.gameMode !== 'drift') {
        r.driftScore += Math.round(speedKmh * 0.85 * dt * r.currentCombo);
      }
      r.comboDecayTimer = COMBO_DECAY_SECONDS;
      if (this.track.isArena) {
        this.foundryCombo.drift += dt;
        this.foundryDriftTick += dt;
        if (this.foundryDriftTick > 0.65) {
          this.foundryDriftTick = 0;
          this.foundryCombo.add('drift', 65, 'DRIFT');
        }
      }
      if (this.driftHoldTimer >= 2.2 && r.currentCombo < MAX_COMBO) {
        r.currentCombo = Math.min(MAX_COMBO, r.currentCombo + 1);
        this.driftHoldTimer = 1.5; // allow continuous chaining
      }
      r.bestDriftCombo = Math.max(r.bestDriftCombo, r.currentCombo);
    } else if (!r.isAirborne) {
      this.foundryCombo.drift = 0;
      this.foundryDriftTick = 0;
      // Drift Release Mini-Turbo after 1.5s+ slide!
      if (wasDrifting && this.driftHoldTimer >= 1.5 && speedKmh > 70) {
        this.driftBoostTimer = 0.95;
        r.nitro = Math.min(100, r.nitro + 12);
        this.cameraShake = Math.max(this.cameraShake, 0.14);
        this.audio.playBeep(true);
        this.showStuntBanner('DRIFT BOOST!', 1.15);
      }
      this.driftHoldTimer = 0;
      r.driftAngle = THREE.MathUtils.damp(r.driftAngle, 0, 8.5, dt);
    }

    // Professional Drift scoring (anti-farming, clipping points, transitions, clean run bonus)
    if (this.gameMode === 'drift') {
      let clipHit = false;
      for (let ci = 0; ci < this.track.clippingPoints.length; ci++) {
        const cp = this.track.clippingPoints[ci];
        if (Math.hypot(r.x - cp.x, r.z - cp.z) < 6.0) {
          clipHit = true;
          break;
        }
      }
      const prevBanked = this.driftScorer.bankedScore;
      const inScoringZone = fdpSurface
        ? fdpSurface.inScoringZone
        : Math.abs(trackInfo.curvature) > 0.0055 || r.isDrifting;
      const res = this.driftScorer.step({
        dt,
        speedKmh,
        slipAngleRad: r.driftAngle,
        signedDirection: Math.sign(r.driftAngle || r.steerAngle),
        isAirborne: r.isAirborne,
        isOffTrack: fdpSurface ? !fdpSurface.inScoringZone : r.isOffTrack,
        wallContact: wallRubbingThisStep || this.raceElapsedMs - this.lastWallHitMs < 400,
        collisionRecent: false,
        inValidZone: inScoringZone,
        nearClippingPoint: clipHit,
        reverseDriving: r.speed < -0.5,
      });
      r.driftScore = this.driftScorer.totalScore;
      r.currentCombo = Math.max(1, Math.min(MAX_COMBO, this.driftScorer.combo));
      r.bestDriftCombo = Math.max(r.bestDriftCombo, r.currentCombo);
      this.driftSnap = {
        slipDeg: Math.round((Math.abs(r.driftAngle) * 180) / Math.PI),
        activePoints: Math.round(this.driftScorer.activeChainScore),
        transitions: this.driftScorer.transitions,
        clipHits: this.driftScorer.clipHits,
        zoneValid: fdpSurface ? fdpSurface.inScoringZone : Math.abs(trackInfo.curvature) > 0.0055,
        cleanRun: this.driftScorer.isCleanRun,
      };
      const bankedNow = this.driftScorer.bankedScore - prevBanked;
      if (res.event === 'bank' && bankedNow >= 180) {
        this.showStuntBanner(
          fdpSurface
            ? `CHAIN COMPLETED +${Math.round(bankedNow)}`
            : `DRIFT BANKED +${Math.round(bankedNow)}`,
          1.25
        );
      } else if (res.event === 'clip') {
        this.showStuntBanner(fdpSurface ? 'PERFECT CLIPPING +250' : 'CLIPPING POINT +250', 0.95);
      } else if (res.event === 'transition') {
        this.showStuntBanner(fdpSurface ? 'CLEAN TRANSITION +180' : 'TRANSITION +180', 0.95);
      } else if (res.event === 'great_drift') {
        this.showStuntBanner('GREAT DRIFT', 0.85);
      } else if (res.event === 'good_drift') {
        this.showStuntBanner('GOOD DRIFT', 0.75);
      }
    }

    // World-space heading rotation (gentle air steering while jumping)
    const speedFactor = THREE.MathUtils.clamp(Math.abs(r.speed) / 22, 0.15, 1.0);
    const highSpeedTighten = 1.0 - 0.22 * THREE.MathUtils.clamp(r.speed / 85, 0, 1);
    const driftTurnMult = r.isDrifting ? 1.34 * this.playerDriftGripMult : 1.0 + (this.playerDriftGripMult - 1.0) * 0.45;
    const offTrackGrip = r.isOffTrack ? 0.72 : 1.0;
    const airControl = r.isAirborne ? 0.35 : 1.0;
    const reverseSign = r.speed >= -0.5 ? 1 : -1;

    const turnRate =
      1.55 *
      this.steeringSensitivity *
      computeUpgradeMultipliers(this.upgrades).turnMult *
      speedFactor *
      highSpeedTighten *
      driftTurnMult *
      offTrackGrip *
      airControl *
      reverseSign;
    r.heading = normalizeAngle(r.heading + r.steerAngle * turnRate * dt);

    // Beginner steering assist (Level 1 / 2 circuits only; never fight player on Foundry Drift Park)
    const assist = this.track.levelConfig.steeringAssist;
    if (
      !this.track.isArena &&
      !this.track.foundryDriftLayout &&
      assist > 0 &&
      !r.isOffTrack &&
      !r.isAirborne &&
      Math.abs(rawSteer) > 0.1 &&
      r.speed > 12
    ) {
      const headingErr = normalizeAngle(trackInfo.heading - r.heading);
      if (Math.sign(headingErr) === Math.sign(rawSteer)) {
        r.heading = normalizeAngle(r.heading + headingErr * assist * 1.4 * dt);
      }
    }

    // Advance car in pure world-space along its heading vector
    const vx = Math.sin(r.heading) * r.speed;
    const vz = Math.cos(r.heading) * r.speed;
    r.x += vx * dt;
    r.z += vz * dt;

    // Solid obstacle collision push-out (columns, arch footings, containers, poles, ramp under-bodies)
    if (this.track.isArena) {
      const col = resolveFoundrySolidCollisions(r.x, r.y, r.z, 1.45);
      if (col.hit) {
        r.x = col.x;
        r.z = col.z;
        const velDotN = vx * col.nx + vz * col.nz;
        if (velDotN < 0 && Math.abs(r.speed) > 0.5) {
          r.speed *= 0.45;
          if (this.foundryTruckHitCooldown <= 0) {
            this.foundryTruckHitCooldown = 0.28;
            this.cameraShake = Math.max(this.cameraShake, 0.28);
            r.rig.driver?.triggerImpact(0.85);
            this.effects.spawnCrashSparks(r.x, r.y + 0.4, r.z, 10);
            this.audio.playImpact();
          }
        }
      }
    }

    // 4. Stunt Ramps, Elevated Foundry Tiers & Airborne Jump Physics + Controlled Asphalt-Style Stunts
    const baseRoadY = this.track.isArena ? 0 : trackInfo.surfaceY;
    const surfaceCeilingY = Math.max(r.y + 1.8, r.y + Math.abs(r.speed) * dt * 1.9);
    const stunt = this.track.getStuntSurfaceAt(r.x, r.z, baseRoadY, surfaceCeilingY);
    const groundY = stunt.surfaceY;
    this.playerGroundY = groundY;

    // Continuous climb-to-deck seams must not trigger a jump. Only dedicated
    // kickers or a genuine unsupported uphill edge launch the car in this arena.
    const foundryKicker = this.foundryLastSurfaceId === 'gap-kicker' ||
      this.foundryLastSurfaceId === 'mega-kicker';
    const foundryUphill = vx * preStunt.rampDirX + vz * preStunt.rampDirZ > 0;
    const shouldLaunch = !this.track.isArena ||
      (foundryUphill && (foundryKicker || r.y - groundY > 1.35));
    if (!r.isAirborne && r.wasOnRamp && !stunt.onRamp && r.speed > 10 &&
        r.lastRampSlope > 0.08 && shouldLaunch) {
      r.isAirborne = true;
      r.airTime = 0;
      if (this.track.isArena && this.foundryLastSurfaceId === 'gap-kicker' && r.speed > 8) {
        r.speed = THREE.MathUtils.clamp(r.speed, 17, 24);
        r.vy = 5.0;
      } else if (this.track.isArena && this.foundryLastSurfaceId === 'mega-kicker' && r.speed > 8) {
        r.speed = THREE.MathUtils.clamp(r.speed, 26, 32);
        r.vy = 13.5;
      } else if (this.track.isArena) {
        // Bigger launch upward velocity for heroic 2.5s–3.5s Mega Ramp hang time!
        r.vy = THREE.MathUtils.clamp(r.speed * r.lastRampSlope * 1.38, 12.0, 29.0);
      } else {
        // Higher heroic forward jump on circuit stunt ramps (~2.0s hang time)
        r.vy = THREE.MathUtils.clamp(r.speed * r.lastRampSlope * 0.92, 9.0, 17.5);
      }
      this.airSpinAccum = 0;
      this.airSpinVel = 0;
      this.airSpinsAwarded = 0;
      this.airFlipAccum = 0;
      this.airFlipVel = 0;
      this.airFlipsAwarded = 0;
      // Unload suspension spring & fire subtle crest dust/spark burst on launch
      this.suspVy += 1.35;
      this.effects.spawnLandingBurst(r.x, r.y, r.z, 0.55);
      if (this.track.isArena && r.vy > 18.0) {
        this.slowMoPunchTimer = 0.35;
      }
      if (r.comboDecayTimer > 0) {
        r.currentCombo = Math.min(MAX_COMBO, r.currentCombo + 1);
      }
      r.comboDecayTimer = COMBO_DECAY_SECONDS + 0.5;
    }

    const heightAboveGround = Math.max(0, r.y - groundY);

    if (r.isAirborne) {
      r.airTime += dt;
      // Arcade hang-time gravity: lighter while ascending/peaking so jumps float heroically
      const effGravity = r.vy > -3.5 ? GRAVITY_ASCEND : GRAVITY_DESCEND;
      r.vy -= effGravity * dt;
      r.y += r.vy * dt;

      const curHeight = Math.max(0, r.y - groundY);
      const descendingLow = curHeight < 2.0 && r.vy < 0;
      const TWO_PI = Math.PI * 2;

      // Deliberate 360° Spin (Left/Right held while clearly airborne; never accidental wobble on tiny hops)
      const wantsSpin =
        Math.abs(rawSteer) > 0.35 &&
        (this.track.isArena || curHeight > 1.35 || Math.abs(this.airSpinAccum) > 0.25);

      if (wantsSpin && !descendingLow) {
        const targetSpinVel = rawSteer * (this.track.isArena ? 5.2 : 6.2);
        this.airSpinVel = THREE.MathUtils.damp(this.airSpinVel, targetSpinVel, 8.5, dt);
        this.airSpinAccum += this.airSpinVel * dt;
      } else {
        // Gentle angular damping + smart auto-leveling to nearest clean 360° multiple before touchdown
        this.airSpinVel = THREE.MathUtils.damp(this.airSpinVel, 0, descendingLow ? 10.0 : 5.5, dt);
        this.airSpinAccum += this.airSpinVel * dt;
        const fracSpin = this.airSpinAccum / TWO_PI;
        const targetSpinTurn = descendingLow
          ? Math.abs(fracSpin - Math.trunc(fracSpin)) >= 0.38
            ? Math.trunc(fracSpin) + Math.sign(fracSpin)
            : Math.trunc(fracSpin)
          : Math.round(fracSpin);
        const targetSpinAngle = targetSpinTurn * TWO_PI;
        const levelStrength = descendingLow
          ? THREE.MathUtils.lerp(4.5, 14.0, 1 - curHeight / 2.0)
          : 3.5;
        this.airSpinAccum = THREE.MathUtils.damp(this.airSpinAccum, targetSpinAngle, levelStrength, dt);
      }

      const completedSpins = Math.floor((Math.abs(this.airSpinAccum) + 0.35) / TWO_PI);
      if (completedSpins > this.airSpinsAwarded) {
        this.airSpinsAwarded = completedSpins;
        r.currentCombo = Math.min(MAX_COMBO, r.currentCombo + 1);
        const pts = 200 * r.currentCombo;
        r.airScore += pts;
        r.comboDecayTimer = COMBO_DECAY_SECONDS + 0.5;
        this.audio.playStarChime();
        this.showStuntBanner(`360° SPIN x${r.currentCombo} · +${pts}`, 1.7);
      }

      // Deliberate Backflip (Brake/Back held ONLY — NEVER triggered by holding gas!)
      const wantsFlip =
        this.input.brake &&
        (this.track.isArena || r.vy > 1.5 || curHeight > 1.0 || Math.abs(this.airFlipAccum) > 0.2);

      if (wantsFlip && !(descendingLow && curHeight < 0.85)) {
        const targetFlipVel = this.track.isArena ? -5.6 : -6.8;
        this.airFlipVel = THREE.MathUtils.damp(this.airFlipVel, targetFlipVel, 9.0, dt);
        this.airFlipAccum += this.airFlipVel * dt;
      } else {
        // Smooth damping + auto-leveling so car lands rubber-side-down cleanly on all 4 wheels
        this.airFlipVel = THREE.MathUtils.damp(this.airFlipVel, 0, descendingLow ? 11.0 : 5.5, dt);
        this.airFlipAccum += this.airFlipVel * dt;
        const fracFlip = this.airFlipAccum / TWO_PI;
        const targetFlipTurn = descendingLow
          ? Math.abs(fracFlip - Math.trunc(fracFlip)) >= 0.35
            ? Math.trunc(fracFlip) + Math.sign(fracFlip)
            : Math.trunc(fracFlip)
          : Math.round(fracFlip);
        const targetFlipAngle = targetFlipTurn * TWO_PI;
        const levelStrength = descendingLow
          ? THREE.MathUtils.lerp(5.0, 15.0, 1 - curHeight / 2.0)
          : 4.0;
        this.airFlipAccum = THREE.MathUtils.damp(this.airFlipAccum, targetFlipAngle, levelStrength, dt);
      }

      const completedFlips = Math.floor((Math.abs(this.airFlipAccum) + 0.35) / TWO_PI);
      if (completedFlips > this.airFlipsAwarded) {
        this.airFlipsAwarded = completedFlips;
        r.currentCombo = Math.min(MAX_COMBO, r.currentCombo + 1);
        const pts = 300 * r.currentCombo;
        r.airScore += pts;
        r.comboDecayTimer = COMBO_DECAY_SECONDS + 0.5;
        this.audio.playStarChime();
        this.showStuntBanner(`BACKFLIP x${r.currentCombo} · +${pts}`, 1.7);
      }

      if (r.y <= groundY) {
        const impactVy = Math.abs(r.vy);
        r.y = groundY;
        const landedAirTime = r.airTime;
        r.isAirborne = false;
        r.airTime = 0;
        r.vy = 0;
        this.airSpinAccum = 0;
        this.airSpinVel = 0;
        this.airFlipAccum = 0;
        this.airFlipVel = 0;
        this.airSpinsAwarded = 0;
        this.airFlipsAwarded = 0;
        this.manualSlowMo = false;
        const cleanLanding =
          Math.abs(r.pitchTilt) < 0.85 && Math.abs(r.rollTilt) < 0.65 && impactVy < 34;
        if (landedAirTime >= 0.25) {
          const burstIntensity = Math.min(1.6, 0.55 + landedAirTime * 0.45);
          this.suspVy -= Math.min(4.2, 1.4 + impactVy * 0.14);
          r.rig.driver?.triggerImpact(Math.min(1.3, impactVy / 22));
          this.effects.spawnLandingBurst(r.x, r.y, r.z, burstIntensity);
          this.cameraShake = Math.max(this.cameraShake, Math.min(0.42, landedAirTime * 0.18));
        }
        if (landedAirTime >= 0.42) {
          const isBonusDeck = this.track.isArena && stunt.foundrySurface?.kind === 'bonus';
          const baseAirPts = Math.round(landedAirTime * (cleanLanding ? 260 : 100));
          const pts = baseAirPts * r.currentCombo;
          r.airScore += pts;
          if (this.track.isArena) {
            this.foundryCombo.add('air', Math.round(landedAirTime * 100), 'AIR TIME');
            if (cleanLanding) {
              const landingBonus = this.foundryCombo.add(
                'landing',
                isBonusDeck ? 450 : 150,
                isBonusDeck ? 'HIGH DECK ×3' : 'CLEAN LANDING'
              );
              r.airScore += landingBonus;
            }
          }
          r.bestDriftCombo = Math.max(r.bestDriftCombo, r.currentCombo);
          if (cleanLanding) {
            r.nitro = Math.min(100, r.nitro + Math.min(30, 10 + landedAirTime * 10));
          }
          r.comboDecayTimer = COMBO_DECAY_SECONDS + 0.7;
          this.spawnOrganicSmoke(r.x, r.y + 0.15, r.z, 0, 0.8, 0, 1.0, 3.6, 0.55, 0xede6da, 0.32);
          const comboLabel = r.currentCombo > 1 ? ` · COMBO x${r.currentCombo}` : '';
          this.showStuntBanner(
            !cleanLanding
              ? `ROUGH LANDING · +${pts}`
              : isBonusDeck
                ? `HIGH DECK ×3${comboLabel} · +${pts}`
                : `AIR TIME ${landedAirTime.toFixed(1)}s${comboLabel} · +${pts}`,
            2.0
          );
        }
      }
    } else {
      // Smoothly drop airborne when rolling off an elevated deck edge into open air
      if (this.track.isArena && r.y - groundY > 1.35) {
        r.isAirborne = true;
        r.airTime = 0;
        r.vy = 0;
      } else {
        r.y = THREE.MathUtils.damp(r.y, groundY, stunt.onRamp ? 28 : 16, dt);
        r.vy = 0;
      }
    }

    r.wasOnRamp = stunt.onRamp;
    if (stunt.onRamp) {
      r.lastRampSlope = stunt.rampSlope;
    }

    if (this.track.isArena) {
      // Real 4-wheel independent ground contact checks (FL, FR, RL, RR)
      const visualYawW = r.heading + r.driftAngle;
      const sinW = Math.sin(visualYawW);
      const cosW = Math.cos(visualYawW);
      let wheelHits = 0;
      const wheelOffsets: Array<[number, number]> = [
        [-0.86, 1.38],
        [0.86, 1.38],
        [-0.86, -1.32],
        [0.86, -1.32],
      ];
      if (!r.isAirborne) {
        for (const [lx, lz] of wheelOffsets) {
          const wx = r.x + lx * cosW + lz * sinW;
          const wz = r.z - lx * sinW + lz * cosW;
          const wq = queryFoundrySurface(wx, wz, r.y + 1.4);
          if (wq.surface && Math.abs(r.y - wq.h) < 0.78) {
            wheelHits++;
          }
        }
      }
      this.foundryGrounded = r.isAirborne ? 0 : wheelHits;
      this.foundryCombo.air = r.isAirborne ? r.airTime : 0;
      if (stunt.foundrySurface) {
        this.foundryLastSurfaceId = stunt.foundrySurface.id;
        if (!r.isAirborne && stunt.foundrySurface.kind === 'catch') {
          this.foundryCombo.last = 'MAGNETIC RECOVERY';
          this.foundryCombo.cooldown = 2.0;
          this.foundryRecoverTimer = 0.55;
          r.speed = 0;
          this.showStuntBanner('MAGNETIC RECOVERY', 0.9);
          return;
        }
        if (!r.isAirborne) {
          this.foundrySector = stunt.foundrySurface.sector;
        }
      }

      // Check 10 looping yard trucks for solid push-out contact & near misses
      for (let i = 0; i < FOUNDRY_TRUCK_COUNT; i++) {
        const truck = sampleFoundryTruck(i, this.stuntElapsed);
        const dx = r.x - truck.x;
        const dz = r.z - truck.z;
        const cosY = Math.cos(truck.yaw);
        const sinY = Math.sin(truck.yaw);
        const lx = dx * cosY - dz * sinY;
        const lz = dx * sinY + dz * cosY;
        const clampedX = THREE.MathUtils.clamp(lx, -1.35, 1.35);
        const clampedZ = THREE.MathUtils.clamp(lz, -3.4, 3.4);
        const ex = lx - clampedX;
        const ez = lz - clampedZ;
        const dist = Math.hypot(ex, ez);
        if (r.y < 3 && dist < 1.25) {
          // Always physically push car outside the truck body so it NEVER passes through!
          const pushMag = 1.28 - dist;
          const nLocalX = dist > 0.001 ? ex / dist : lx >= 0 ? 1 : -1;
          const nLocalZ = dist > 0.001 ? ez / dist : 0;
          r.x += (nLocalX * cosY + nLocalZ * sinY) * pushMag;
          r.z += (-nLocalX * sinY + nLocalZ * cosY) * pushMag;
          if (this.foundryTruckHitCooldown <= 0 && r.invulnTimer <= 0) {
            r.speed *= -0.3;
            this.foundryTruckHitCooldown = 0.7;
            this.foundryCombo.chain = 0;
            this.foundryCombo.timer = 0;
            this.foundryCombo.last = 'TRAFFIC CONTACT';
            this.foundryCombo.cooldown = 2.0;
            this.foundryNearTrucks.add(i);
            this.cameraShake = Math.max(this.cameraShake, 0.42);
            this.effects.spawnCrashSparks(r.x, r.y + 0.4, r.z, 12);
            this.audio.playImpact();
          }
        } else if (r.y < 3 && dist < 4.2 && r.speed > 7 && !this.foundryNearTrucks.has(i)) {
          this.foundryNearTrucks.add(i);
          const pts = this.foundryCombo.add('nearMiss', 100, 'NEAR MISS');
          this.nearMissCount++;
          if (!this.firstNearMissFired) {
            this.firstNearMissFired = true;
            this.onMilestone?.('first_near_miss');
          }
          this.nearMissScore += pts;
          r.comboDecayTimer = COMBO_DECAY_SECONDS;
          this.audio.playStarChime();
          this.showStuntBanner(`NEAR MISS · +${pts}`, 1.25);
        } else if (dist > 7) {
          this.foundryNearTrucks.delete(i);
        }
      }

      // Check 15 breakable mid-tier cones, barriers, and hazard signs
      for (let i = 0; i < FOUNDRY_PROPS.length; i++) {
        const prop = FOUNDRY_PROPS[i];
        if (
          !this.foundryBrokenProps.has(prop.id) &&
          Math.abs(r.y - prop.y) < 1.6 &&
          Math.hypot(r.x - prop.x, r.z - prop.z) < 1.9 &&
          Math.abs(r.speed) > 3
        ) {
          this.foundryBrokenProps.add(prop.id);
          const pts = this.foundryCombo.add('breakable', 35, 'PROP HIT');
          r.airScore += pts;
          r.speed *= 0.94;
          r.comboDecayTimer = COMBO_DECAY_SECONDS;
          this.effects.spawnCrashSparks(prop.x, prop.y + 0.5, prop.z, 8);
          this.audio.playImpact();
        }
      }
    }

    // 5. Check Nitro Boost Pads
    if (!r.isAirborne && r.padCooldown <= 0) {
      for (let i = 0; i < this.track.nitroPads.length; i++) {
        const pad = this.track.nitroPads[i];
        const dx = r.x - pad.x;
        const dz = r.z - pad.z;
        const along = dx * pad.dirX + dz * pad.dirZ;
        const across = dx * pad.rightX + dz * pad.rightZ;
        if (Math.abs(along) <= pad.halfLength + 1.0 && Math.abs(across) <= pad.halfWidth + 0.8) {
          r.nitro = Math.min(100, r.nitro + 30);
          r.padBoostTimer = 0.85;
          r.padCooldown = 0.7;
          r.speed = Math.max(r.speed, baseTopSpeed * 1.16);
          this.cameraShake = Math.max(this.cameraShake, 0.18);
          this.effects.spawnCrashSparks(r.x, r.y + 0.35, r.z, 10);
          this.audio.playBeep(true);
          if (!this.stuntBanner) this.showStuntBanner('NITRO BOOST PAD!', 1.2);
          break;
        }
      }
    }

    // 6. Check Mid-Air / Track Nitro Rings
    for (let i = 0; i < this.track.nitroRings.length; i++) {
      const ring = this.track.nitroRings[i];
      if (ring.cooldown > 0) continue;
      const dist = Math.hypot(r.x - ring.x, r.y + 0.8 - ring.y, r.z - ring.z);
      if (dist <= ring.radius) {
        ring.cooldown = 4.0;
        r.ringsCollected++;
        r.nitro = Math.min(100, r.nitro + 35);
        r.currentCombo = Math.min(MAX_COMBO, r.currentCombo + 1);
        r.bestDriftCombo = Math.max(r.bestDriftCombo, r.currentCombo);
        r.comboDecayTimer = COMBO_DECAY_SECONDS + 1.0;
        const pts = 500 * r.currentCombo;
        r.airScore += pts;
        if (this.track.isArena) {
          this.foundryCombo.add('ring', 250, 'BOOST RING');
        }
        this.effects.spawnCrashSparks(ring.x, ring.y, ring.z, 18);
        this.audio.playBeep(true);
        this.showStuntBanner(`NITRO RING x${r.currentCombo} · +${pts}`, 1.9);
      }
    }

    // Default forward jump trajectory alignment: subtle 10°–18° nose lift smoothly leveling toward landing
    const airSpeedNorm = THREE.MathUtils.clamp(r.speed / 60, 0.55, 1.0);
    const trajPitch =
      r.vy >= 0
        ? -THREE.MathUtils.lerp(0.175, 0.314, THREE.MathUtils.clamp(r.vy / 12, 0, 1)) * airSpeedNorm
        : THREE.MathUtils.lerp(-0.14, 0.08, THREE.MathUtils.clamp(-r.vy / 14, 0, 1));
    const touchBlend = heightAboveGround < 1.2 ? heightAboveGround / 1.2 : 1.0;

    let targetPitch: number;
    let targetRoll: number;
    if (r.isAirborne) {
      targetPitch = trajPitch * touchBlend;
      targetRoll = 0;
    } else if (this.track.isArena && stunt.foundrySurface) {
      // Exact signed plane alignment across ALL Foundry ramps, banks, kickers, and chutes
      const fs = stunt.foundrySurface;
      const visualYaw = r.heading + r.driftAngle;
      const fwdSlope = fs.sx * Math.sin(visualYaw) + fs.sz * Math.cos(visualYaw);
      const sideSlope = fs.sx * Math.cos(visualYaw) - fs.sz * Math.sin(visualYaw);
      const accelTilt =
        Math.abs(fs.sx) + Math.abs(fs.sz) > 0.01
          ? 0
          : this.input.brake && r.speed > 5
            ? 0.045
            : this.input.accelerate || r.isBoosting
              ? -0.025
              : 0;
      targetPitch = THREE.MathUtils.clamp(-Math.atan(fwdSlope) + accelTilt, -1.05, 1.05);
      targetRoll = THREE.MathUtils.clamp(
        Math.atan(sideSlope) - r.steerAngle * Math.min(1, r.speed / 50) * (r.isDrifting ? 0.085 : 0.05),
        -0.65,
        0.65
      );
    } else {
      targetPitch = stunt.onRamp
        ? THREE.MathUtils.clamp(-Math.atan(stunt.rampSlope) * 0.72, -0.45, 0.45)
        : this.input.brake && r.speed > 5
          ? 0.045
          : this.input.accelerate || r.isBoosting
            ? -0.025
            : 0;
      targetRoll = -r.steerAngle * Math.min(1, r.speed / 50) * (r.isDrifting ? 0.085 : 0.05);
    }
    r.pitchTilt = THREE.MathUtils.damp(r.pitchTilt, targetPitch, r.isAirborne ? 6.5 : 14, dt);
    r.rollTilt = THREE.MathUtils.damp(r.rollTilt, targetRoll, r.isAirborne ? 7.5 : 14, dt);

    // Rear wheel particle emissions & asphalt skid marks (skip when airborne)
    if (!r.isAirborne) {
      this.emitWheelEffects(r, vx, vz, dt);
    } else {
      r.prevSkidValid = false;
    }
  }

  private stepAiPhysics(r: RacerState, dt: number): void {
    const N = this.track.samples.length;
    const trackInfo = this.track.getTrackInfoAt(r.x, r.z, r.sampleIdx);
    this.updateLapProgress(r, trackInfo.sampleIdx);

    // Recovery if an AI ever strays off-track
    if (trackInfo.dist > this.track.guardrailOffset - 1.5) {
      const s = this.track.getSampleByIndex(r.sampleIdx);
      r.x = THREE.MathUtils.damp(r.x, s.point.x, 4, dt);
      r.z = THREE.MathUtils.damp(r.z, s.point.z, 4, dt);
    }

    // Lookahead target on spline + lane bias + dynamic passing offset
    const lookSamples = Math.round(12 + (r.speed / 80) * 14);
    const targetSample = this.track.getSampleByIndex(trackInfo.sampleIdx + lookSamples);
    const apexSample = this.track.getSampleByIndex(trackInfo.sampleIdx + lookSamples + 10);

    // Subtle overtaking avoidance if another car is close ahead
    let desiredOvertakeOffset = 0;
    let nearestAheadSq = 22 * 22;
    let followingSpeed = Infinity;
    for (const other of this.racers) {
      if (other === r) continue;
      const dx = other.x - r.x;
      const dz = other.z - r.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < nearestAheadSq) {
        const fwdDot = dx * Math.sin(r.heading) + dz * Math.cos(r.heading);
        if (fwdDot > 0) {
          const rightDot = dx * Math.cos(r.heading) - dz * Math.sin(r.heading);
          if (Math.abs(rightDot) > 2.8) continue;
          nearestAheadSq = distSq;
          desiredOvertakeOffset = rightDot > 0 ? -4.2 : 4.2;
          const safeGap = 5.5 + r.speed * 0.28;
          followingSpeed = Math.max(0, other.speed + (fwdDot - safeGap) * 1.6);
        }
      }
    }

    r.aiOverTakeOffset = THREE.MathUtils.damp(r.aiOverTakeOffset, desiredOvertakeOffset, 3.5, dt);
    const maxLane = this.track.roadHalfWidth - 3.0;
    const desiredLane = THREE.MathUtils.clamp(r.config.laneBias + r.aiOverTakeOffset, -maxLane, maxLane);
    const tx = targetSample.point.x + targetSample.right.x * desiredLane;
    const tz = targetSample.point.z + targetSample.right.z * desiredLane;

    const desiredHeading = Math.atan2(tx - r.x, tz - r.z);
    const headingErr = normalizeAngle(desiredHeading - r.heading);

    r.steerAngle = THREE.MathUtils.clamp(headingErr * 2.4, -1, 1);
    const turnRate = 2.05 * THREE.MathUtils.clamp(r.speed / 18, 0.25, 1.0);
    r.heading = normalizeAngle(r.heading + r.steerAngle * turnRate * dt);

    // Corner speed modulation based on upcoming curvature & level difficulty
    const upcomingCurv = Math.max(Math.abs(targetSample.curvature), Math.abs(apexSample.curvature));
    const maxBase =
      (r.config.topSpeedKmh / 3.6) * r.config.accelMultiplier * this.track.levelConfig.aiPaceMultiplier;
    const player = this.racers[0];
    const progressDiff = r.totalProgress - player.totalProgress;
    const paceMod = THREE.MathUtils.clamp(1.0 - progressDiff * 0.24, 0.88, 1.06);

    let targetSpeed = maxBase * paceMod * 1.08;
    if (upcomingCurv > 0.022) {
      targetSpeed *= 0.44;
    } else if (upcomingCurv > 0.013) {
      targetSpeed *= 0.68;
    }

    r.aiNitroCooldown -= dt;
    if (upcomingCurv < 0.004 && r.aiNitroCooldown <= 0 && r.nitro > 35 && r.speed > 42) {
      r.isBoosting = true;
      r.nitro = Math.max(0, r.nitro - 25 * dt);
      targetSpeed *= 1.15;
      if (r.nitro < 8) r.aiNitroCooldown = 5.5;
    } else {
      r.isBoosting = false;
      r.nitro = Math.min(100, r.nitro + 6 * dt);
    }

    targetSpeed = Math.min(targetSpeed, followingSpeed);
    if (r.speed < targetSpeed) {
      r.speed += 29 * r.config.accelMultiplier * this.track.levelConfig.aiPaceMultiplier * dt;
    } else {
      r.speed = THREE.MathUtils.damp(r.speed, targetSpeed, 3.2, dt);
    }

    const vx = Math.sin(r.heading) * r.speed;
    const vz = Math.cos(r.heading) * r.speed;
    r.x += vx * dt;
    r.z += vz * dt;
    r.y = THREE.MathUtils.damp(r.y, trackInfo.surfaceY, 16, dt);

    r.isDrifting = upcomingCurv > 0.017 && r.speed > 26 && Math.abs(r.steerAngle) > 0.42;
    const targetSlip = r.isDrifting ? Math.sign(r.steerAngle) * 0.26 : 0;
    r.driftAngle = THREE.MathUtils.damp(r.driftAngle, targetSlip, 6, dt);
    r.rollTilt = THREE.MathUtils.damp(r.rollTilt, -r.steerAngle * 0.055, 8, dt);
    r.pitchTilt = THREE.MathUtils.damp(r.pitchTilt, r.speed < targetSpeed ? -0.02 : 0.025, 8, dt);

    r.isOffTrack = trackInfo.dist > this.track.roadHalfWidth;
    this.emitWheelEffects(r, vx, vz, dt);
    void N;
  }

  private emitWheelEffects(r: RacerState, vx: number, vz: number, dt: number): void {
    const bodyYaw = r.heading + r.driftAngle;
    const sinY = Math.sin(bodyYaw);
    const cosY = Math.cos(bodyYaw);
    // Rear wheels are at local (+0.92, -1.30) and (-0.92, -1.30)
    const rxL = r.x + cosY * 0.92 - sinY * 1.30;
    const rzL = r.z - sinY * 0.92 - cosY * 1.30;
    const rxR = r.x - cosY * 0.92 - sinY * 1.30;
    const rzR = r.z + sinY * 0.92 - cosY * 1.30;

    if (r.isOffTrack && r.speed > 6) {
      r.prevSkidValid = false;
      r.dustAccum += dt;
      if (r.dustAccum >= 0.05) {
        r.dustAccum = 0;
        this.spawnOrganicSmoke(rxL, r.y + 0.16, rzL, vx * 0.15 + (Math.random() - 0.5) * 1.8, 0.9 + Math.random() * 0.7, vz * 0.15 + (Math.random() - 0.5) * 1.8, 0.65, 2.5, 0.68, 0x9e8462, 0.30);
        this.spawnOrganicSmoke(rxR, r.y + 0.16, rzR, vx * 0.15 + (Math.random() - 0.5) * 1.8, 0.9 + Math.random() * 0.7, vz * 0.15 + (Math.random() - 0.5) * 1.8, 0.65, 2.5, 0.68, 0x9e8462, 0.30);
      }
    } else if (r.isDrifting && r.speed > 14 && r.respawnTimer <= 0) {
      // Continuous vertex-welded feathered skid ribbon hugging road surface (asphalt y+0.02 -> ribbon y+0.035)
      const skidY = r.y + 0.035;
      if (r.prevSkidValid) {
        const dL = Math.hypot(rxL - r.prevSkidLX, rzL - r.prevSkidLZ);
        const dR = Math.hypot(rxR - r.prevSkidRX, rzR - r.prevSkidRZ);
        if (dL > 0.16 && dL < 8.0 && dR > 0.16 && dR < 8.0) {
          const halfW = 0.22;
          const lNx = (-(rzL - r.prevSkidLZ) / dL) * halfW;
          const lNz = ((rxL - r.prevSkidLX) / dL) * halfW;
          const rNx = (-(rzR - r.prevSkidRZ) / dR) * halfW;
          const rNz = ((rxR - r.prevSkidRX) / dR) * halfW;

          const vL0 = r.skidUvL;
          const vL1 = vL0 + dL * 0.5;
          r.skidUvL = vL1;
          this.appendSkidRibbonSegment(
            r.prevSkidLX, r.prevSkidLY, r.prevSkidLZ, r.prevSkidLNx, r.prevSkidLNz,
            rxL, skidY, rzL, lNx, lNz, vL0, vL1
          );
          const vR0 = r.skidUvR;
          const vR1 = vR0 + dR * 0.5;
          r.skidUvR = vR1;
          this.appendSkidRibbonSegment(
            r.prevSkidRX, r.prevSkidRY, r.prevSkidRZ, r.prevSkidRNx, r.prevSkidRNz,
            rxR, skidY, rzR, rNx, rNz, vR0, vR1
          );
          r.prevSkidLX = rxL;
          r.prevSkidLY = skidY;
          r.prevSkidLZ = rzL;
          r.prevSkidLNx = lNx;
          r.prevSkidLNz = lNz;
          r.prevSkidRX = rxR;
          r.prevSkidRY = skidY;
          r.prevSkidRZ = rzR;
          r.prevSkidRNx = rNx;
          r.prevSkidRNz = rNz;
        }
      } else {
        const halfW = 0.22;
        const initNx = cosY * halfW;
        const initNz = -sinY * halfW;
        r.prevSkidValid = true;
        r.prevSkidLX = rxL;
        r.prevSkidLY = skidY;
        r.prevSkidLZ = rzL;
        r.prevSkidLNx = initNx;
        r.prevSkidLNz = initNz;
        r.prevSkidRX = rxR;
        r.prevSkidRY = skidY;
        r.prevSkidRZ = rzR;
        r.prevSkidRNx = initNx;
        r.prevSkidRNz = initNz;
      }

      // Soft organic smoke puffs drifting outward from sliding rear tires (opacity 0.35 -> 0.0)
      r.skidAccum += dt;
      if (r.skidAccum >= 0.03) {
        r.skidAccum = 0;
        const outDirX = -cosY * Math.sign(r.driftAngle || 1);
        const outDirZ = sinY * Math.sign(r.driftAngle || 1);
        const driftSpread = 0.8 + Math.random() * 1.1;
        this.spawnOrganicSmoke(
          rxL + (Math.random() - 0.5) * 0.25,
          r.y + 0.14,
          rzL + (Math.random() - 0.5) * 0.25,
          vx * 0.14 + outDirX * driftSpread + (Math.random() - 0.5) * 0.7,
          0.65 + Math.random() * 0.65,
          vz * 0.14 + outDirZ * driftSpread + (Math.random() - 0.5) * 0.7,
          0.68,
          3.1,
          0.78 + Math.random() * 0.28,
          0xeee8df,
          0.35
        );
        this.spawnOrganicSmoke(
          rxR + (Math.random() - 0.5) * 0.25,
          r.y + 0.14,
          rzR + (Math.random() - 0.5) * 0.25,
          vx * 0.14 + outDirX * driftSpread + (Math.random() - 0.5) * 0.7,
          0.65 + Math.random() * 0.65,
          vz * 0.14 + outDirZ * driftSpread + (Math.random() - 0.5) * 0.7,
          0.68,
          3.1,
          0.78 + Math.random() * 0.28,
          0xeee8df,
          0.35
        );
      }
    } else {
      r.prevSkidValid = false;
    }

    // Soft trailing exhaust wisps emitted behind the high-mounted twin central tailpipes
    if (r.isBoosting || r.speed > 10) {
      r.exhaustAccum += dt;
      const emitInterval = r.isBoosting ? 0.025 : 0.08;
      if (r.exhaustAccum >= emitInterval) {
        r.exhaustAccum = 0;
        const exL = r.x + cosY * 0.19 - sinY * 2.30;
        const ezL = r.z - sinY * 0.19 - cosY * 2.30;
        const exR = r.x - cosY * 0.19 - sinY * 2.30;
        const ezR = r.z + sinY * 0.19 - cosY * 2.30;
        if (r.isBoosting) {
          this.spawnOrganicSmoke(exL, r.y + 0.65, ezL, vx * 0.16, 0.35 + Math.random() * 0.3, vz * 0.16, 0.36, 1.3, 0.34, 0x93d5fb, 0.34);
          this.spawnOrganicSmoke(exR, r.y + 0.65, ezR, vx * 0.16, 0.35 + Math.random() * 0.3, vz * 0.16, 0.36, 1.3, 0.34, 0x93d5fb, 0.34);
        } else {
          this.spawnOrganicSmoke(exL, r.y + 0.65, ezL, vx * 0.08, 0.25 + Math.random() * 0.25, vz * 0.08, 0.28, 1.0, 0.48, 0xd8d5cf, 0.16);
          this.spawnOrganicSmoke(exR, r.y + 0.65, ezR, vx * 0.08, 0.25 + Math.random() * 0.25, vz * 0.08, 0.28, 1.0, 0.48, 0xd8d5cf, 0.16);
        }
      }
    }
  }

  private appendSkidRibbonSegment(
    ax: number,
    ay: number,
    az: number,
    aNx: number,
    aNz: number,
    bx: number,
    by: number,
    bz: number,
    bNx: number,
    bNz: number,
    v0: number,
    v1: number
  ): void {
    const base = this.skidCursor * 18;
    const uvBase = this.skidCursor * 12;

    // Connected quad sharing exact outer edge vertices with previous segment (zero gaps or wedges)
    const p = this.skidPositions;
    const uv = this.skidUvs;
    // tri 1: A-L, B-L, A-R
    p[base]      = ax - aNx; p[base + 1]  = ay; p[base + 2]  = az - aNz;
    p[base + 3]  = bx - bNx; p[base + 4]  = by; p[base + 5]  = bz - bNz;
    p[base + 6]  = ax + aNx; p[base + 7]  = ay; p[base + 8]  = az + aNz;
    // tri 2: A-R, B-L, B-R
    p[base + 9]  = ax + aNx; p[base + 10] = ay; p[base + 11] = az + aNz;
    p[base + 12] = bx - bNx; p[base + 13] = by; p[base + 14] = bz - bNz;
    p[base + 15] = bx + bNx; p[base + 16] = by; p[base + 17] = bz + bNz;

    uv[uvBase]      = 0; uv[uvBase + 1]  = v0;
    uv[uvBase + 2]  = 0; uv[uvBase + 3]  = v1;
    uv[uvBase + 4]  = 1; uv[uvBase + 5]  = v0;
    uv[uvBase + 6]  = 1; uv[uvBase + 7]  = v0;
    uv[uvBase + 8]  = 0; uv[uvBase + 9]  = v1;
    uv[uvBase + 10] = 1; uv[uvBase + 11] = v1;

    this.skidCursor = (this.skidCursor + 1) % MAX_SKID_SEGMENTS;
    this.skidRibbonGeo.attributes.position.needsUpdate = true;
    this.skidRibbonGeo.attributes.uv.needsUpdate = true;
  }

  private clearSkidRibbons(): void {
    this.skidPositions.fill(0);
    this.skidUvs.fill(0);
    this.skidCursor = 0;
    this.skidRibbonGeo.attributes.position.needsUpdate = true;
    this.skidRibbonGeo.attributes.uv.needsUpdate = true;
    for (const r of this.racers) {
      r.prevSkidValid = false;
      r.skidUvL = 0;
      r.skidUvR = 0;
    }
  }

  private spawnOrganicSmoke(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    sizeStart: number,
    sizeEnd: number,
    maxAge: number,
    colorHex: number,
    baseAlpha: number
  ): void {
    const idx = this.smokeCursor;
    this.smokeCursor = (this.smokeCursor + 1) % MAX_DRIFT_SMOKE;
    const slot = this.smokeSlots[idx];
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.sizeStart = sizeStart;
    slot.sizeEnd = sizeEnd;
    slot.baseAlpha = baseAlpha;
    slot.rot = Math.random() * Math.PI * 2;
    slot.rotSpeed = (Math.random() - 0.5) * 0.9;
    this.smokeAlphas[idx] = 0;
    this.smokeColorTmp.setHex(colorHex);
    this.smokeMesh.setColorAt(idx, this.smokeColorTmp);
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
  }

  private updateDriftSmoke(dt: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_DRIFT_SMOKE; i++) {
      const s = this.smokeSlots[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        this.smokeAlphas[i] = 0;
        this.smokeDummy.scale.set(0, 0, 0);
        this.smokeDummy.updateMatrix();
        this.smokeMesh.setMatrixAt(i, this.smokeDummy.matrix);
        dirty = true;
        continue;
      }
      const p = s.age / s.maxAge;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vx *= 0.97;
      s.vz *= 0.97;
      s.vy *= 0.96;
      s.rot += s.rotSpeed * dt;

      // Soft organic envelope: rapid gentle bloom to baseAlpha (0.35), smooth quadratic fade to 0.0
      const fadeIn = Math.min(1, p * 5.0);
      const fadeOut = (1 - p) * (1 - p);
      this.smokeAlphas[i] = s.baseAlpha * fadeIn * fadeOut;

      const sz = THREE.MathUtils.lerp(s.sizeStart, s.sizeEnd, 1 - (1 - p) * (1 - p));
      this.smokeDummy.position.set(s.x, s.y, s.z);
      this.smokeDummy.quaternion.copy(this.camera.quaternion);
      this.smokeDummy.rotateZ(s.rot);
      this.smokeDummy.scale.set(sz, sz, sz);
      this.smokeDummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, this.smokeDummy.matrix);
      dirty = true;
    }
    if (dirty) {
      this.smokeMesh.instanceMatrix.needsUpdate = true;
      this.smokeAlphaAttr.needsUpdate = true;
    }
  }

  private resolveCarCollisions(): void {
    for (let i = 0; i < this.racers.length; i++) {
      const a = this.racers[i];
      if (a.respawnTimer > 0) continue;
      for (let j = i + 1; j < this.racers.length; j++) {
        const b = this.racers[j];
        if (b.respawnTimer > 0) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dSq = dx * dx + dz * dz;
        const d = Math.sqrt(dSq);
        const nx = d > 0.001 ? dx / d : Math.sin(a.heading);
        const nz = d > 0.001 ? dz / d : Math.cos(a.heading);
        const extent = (heading: number) => Math.hypot(2.45 * (nx * Math.sin(heading) + nz * Math.cos(heading)), 1.25 * (nx * Math.cos(heading) - nz * Math.sin(heading)));
        const minDist = extent(a.heading) + extent(b.heading);
        if (d < minDist) {
          const overlap = (minDist - d) * 0.5;

          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          // Subtle bump momentum exchange
          a.speed *= 0.96;
          b.speed *= 0.96;
          if (a.config.isPlayer || b.config.isPlayer) {
            this.cameraShake = Math.max(this.cameraShake, 0.28);
            (a.config.isPlayer ? a : b).rig.driver?.triggerImpact(0.55);
            if (this.raceElapsedMs - this.lastBumpSoundMs >= 250 || this.raceElapsedMs < this.lastBumpSoundMs) {
              this.lastBumpSoundMs = this.raceElapsedMs;
              this.audio.playImpact();
            }
            this.effects.spawnCrashSparks((a.x + b.x) * 0.5, a.y + 0.3, (a.z + b.z) * 0.5, 8);
          }
        }
      }
    }
  }

  private updateLapProgress(r: RacerState, newSampleIdx: number): void {
    const N = this.track.samples.length;
    const sf = this.track.startFinishSampleIdx;
    const oldRel = (r.sampleIdx - sf + N) % N;
    const newRel = (newSampleIdx - sf + N) % N;

    if (newRel > N * 0.35 && newRel < N * 0.72) {
      r.passedMidpoint = true;
    }

    // Detect crossing start/finish line forward vs backward
    if (oldRel > N * 0.78 && newRel < N * 0.22) {
      if (r.passedMidpoint) {
        const lapMs = this.raceElapsedMs - r.lapStartTimeMs;
        if (lapMs > 5000 && (r.bestLapMs === null || lapMs < r.bestLapMs)) {
          r.bestLapMs = lapMs;
        }
        r.lapStartTimeMs = this.raceElapsedMs;
        r.passedMidpoint = false;
        r.lap++;
        if (
          r.lap > this.totalLaps &&
          r.finishTimeMs === null &&
          this.gameMode !== 'free_drive' &&
          this.gameMode !== 'trick' &&
          this.gameMode !== 'traffic' &&
          this.gameMode !== 'drift' &&
          this.gameMode !== 'adventure'
        ) {
          r.finishTimeMs = this.raceElapsedMs;
          if (r.config.isPlayer && this.phase === 'racing') {
            this.finishCurrentRun();
          }
        }
      }
    }

    r.sampleIdx = newSampleIdx;
    r.lapProgress = newRel / N;
    if (!r.passedMidpoint && newRel > N * 0.75) {
      r.totalProgress = r.lap - (N - newRel) / N;
    } else {
      r.totalProgress = Math.min(this.totalLaps + 1, r.lap + r.lapProgress);
    }
  }

  private syncCarTransform(r: RacerState, dt: number): void {
    const rig = r.rig;
    rig.root.position.set(r.x, r.y, r.z);
    rig.root.rotation.y = r.heading + r.driftAngle;

    // Off-track bumpy vertical suspension vibration (never jitter mid-air)
    let bumpY = 0;
    if (!r.isAirborne && r.isOffTrack && r.speed > 4) {
      bumpY = Math.sin(performance.now() * 0.048 + r.x) * 0.055;
    }
    const suspOffset = r.config.isPlayer && !r.isAirborne ? this.suspY : 0;
    rig.bodyGroup.position.y = bumpY + suspOffset;
    const stuntFlip = r.config.isPlayer && r.isAirborne ? this.airFlipAccum : 0;
    const stuntSpin = r.config.isPlayer && r.isAirborne ? this.airSpinAccum : 0;
    rig.bodyGroup.rotation.order = 'YXZ';
    rig.bodyGroup.rotation.x = r.pitchTilt + stuntFlip;
    rig.bodyGroup.rotation.z = r.rollTilt;
    rig.root.rotation.order = 'YXZ';
    rig.root.rotation.y = r.heading + r.driftAngle + stuntSpin;

    // Ground the contact shadow & neon underglow on the track below & fade softly with jump altitude
    if (rig.shadowPlane && rig.shadowMat) {
      if (r.config.isPlayer && r.isAirborne) {
        const airH = Math.max(0, r.y - this.playerGroundY);
        rig.shadowPlane.position.y = Math.max(-28, this.playerGroundY - r.y) + 0.032;
        rig.shadowMat.opacity = THREE.MathUtils.clamp(0.78 - airH * 0.075, 0.14, 0.78);
      } else {
        rig.shadowPlane.position.y = 0.028;
        rig.shadowMat.opacity = 0.78;
      }
    }
    if (rig.underglowMesh && rig.underglowMat && rig.hasUnderglow?.()) {
      const baseGlowOp = this.timeOfDay === 'night' ? 0.85 : 0.62;
      if (r.config.isPlayer && r.isAirborne) {
        const airH = Math.max(0, r.y - this.playerGroundY);
        rig.underglowMesh.position.y = Math.max(-28, this.playerGroundY - r.y) + 0.038;
        rig.underglowMat.opacity = THREE.MathUtils.clamp(baseGlowOp - airH * 0.08, 0.08, baseGlowOp);
      } else {
        rig.underglowMesh.position.y = 0.032;
        rig.underglowMat.opacity = baseGlowOp;
      }
    }

    // Keep all 4 tires locked flush on the road/platform while the chassis rolls, dives & compresses
    if (rig.wheelMounts && rig.wheelBaseYs) {
      if (r.isAirborne) {
        for (let i = 0; i < rig.wheelMounts.length; i++) {
          rig.wheelMounts[i].position.y = rig.wheelBaseYs[i];
        }
      } else {
        const sinRoll = Math.sin(r.rollTilt);
        const relPitchDive = THREE.MathUtils.clamp(r.pitchTilt, -0.08, 0.08);
        const sinDive = Math.sin(relPitchDive);
        let maxLiftNeeded = 0;
        for (let i = 0; i < rig.wheelMounts.length; i++) {
          const m = rig.wheelMounts[i];
          const baseY = rig.wheelBaseYs[i];
          // Rotation about +Z adds +x*sin(roll) to Y; rotation about +X adds -z*sin(pitch) to Y
          const localCornerDelta = suspOffset + m.position.x * sinRoll - m.position.z * sinDive;
          const counterY = THREE.MathUtils.clamp(-localCornerDelta, -0.065, 0.095);
          m.position.y = baseY + counterY;
          const remainingSink = -(localCornerDelta + counterY);
          if (remainingSink > maxLiftNeeded) maxLiftNeeded = remainingSink;
        }
        if (maxLiftNeeded > 0) {
          rig.bodyGroup.position.y += maxLiftNeeded;
        }
      }
    }

    // Wheel spin & front steering strictly on inner pivot child groups (all 4 wheel mounts stay attached to carChassis)
    r.wheelSpin += (r.speed / 0.36) * dt;
    for (const w of rig.wheelMeshes) {
      w.rotation.x = r.wheelSpin;
    }
    for (const fp of rig.frontWheelPivots) {
      fp.rotation.y = r.steerAngle * 0.42;
    }

    // Bright crimson LED taillights & brake discs (calibrated cleanly for subtle bloom + night pop)
    const isBraking = r.config.isPlayer ? this.input.brake : r.pitchTilt > 0.015;
    const isNight = this.timeOfDay === 'night';
    rig.taillightMat.emissiveIntensity = isNight ? (isBraking ? 4.4 : 3.4) : isBraking ? 2.8 : 2.2;
    const discGlow = isBraking ? 1.3 : 0;
    for (const dm of rig.brakeDiscMats) {
      dm.emissiveIntensity = discGlow;
    }

    // Soft animated billboard exhaust glow sprites when boosting
    for (let i = 0; i < rig.nitroFlames.length; i++) {
      const sprite = rig.nitroFlames[i];
      sprite.visible = r.isBoosting;
      if (r.isBoosting) {
        const pulse = 0.28 + Math.random() * 0.2;
        sprite.scale.set(pulse * 1.1, pulse * 0.9, 1);
      }
    }

    // Sync exterior steering wheel & realistic rigged driver IK / body motion
    const steerClamped = THREE.MathUtils.clamp(r.steerAngle, -0.85, 0.85);
    if (rig.exteriorWheel) {
      rig.exteriorWheel.rotation.z = -steerClamped * 0.95;
    }
    if (rig.driver && !r.config.isPlayer) {
      rig.driver.update({
        steerAngle: r.steerAngle,
        longitudinalG: THREE.MathUtils.clamp(-r.pitchTilt * 10, -1, 1),
        lateralG: THREE.MathUtils.clamp(r.rollTilt * 10, -1, 1),
        driftFactor: 0,
        elapsedSec: this.stuntElapsed,
        dt,
      });
    } else if (rig.driver && r.config.isPlayer) {
      const longG = r.isBoosting
        ? 1
        : this.input.brake && r.speed > 3
          ? -0.95
          : this.input.accelerate
            ? 0.55
            : 0;
      const latG = THREE.MathUtils.clamp(
        r.steerAngle * Math.min(1, Math.abs(r.speed) / 28) * (r.isDrifting ? 1.1 : 0.75),
        -1,
        1
      );
      rig.driver.update({
        steerAngle: r.steerAngle,
        longitudinalG: longG,
        lateralG: latG,
        driftFactor: r.isDrifting ? 1 : 0,
        elapsedSec: this.stuntElapsed,
        dt,
      });
    }

    // Cockpit interior steering wheel & crisp colored digital dash (with live RPM bar)
    if (r.config.isPlayer && rig.steeringWheel && rig.updateCockpitDash) {
      rig.steeringWheel.rotation.z = -r.steerAngle * 0.72;
      const speedKmh = Math.max(0, r.speed * 3.6);
      const { gear, rpmRatio } = this.computeGearAndRpm(speedKmh, r.isBoosting);
      rig.updateCockpitDash(speedKmh, gear, rpmRatio, r.nitro, r.isBoosting);
    }
  }

  private updateCamera(dt: number): void {
    const player = this.racers[0];
    this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 7, dt);

    const speedKmh = Math.max(0, player.speed * 3.6);
    const speedRatio = THREE.MathUtils.clamp(speedKmh / 300, 0, 1);
    const targetFov =
      this.cameraMode === 'hood' || this.cameraMode === 'cockpit'
        ? 66 + (player.isBoosting ? 12 : speedRatio * 6)
        : this.cameraMode === 'far'
          ? Math.min(76, 58 + speedRatio * 10 + (player.isBoosting ? 7 : 0))
          : Math.min(76, 56 + Math.min(12, (speedKmh / 300) * 12) + (player.isBoosting ? 7 : 0));
    if (Math.abs(targetFov - this.requestedFov) >= 0.3) {
      this.requestedFov = targetFov;
      this.fovTween?.kill();
      this.fovTween = gsap.to(this, {
        currentFov: targetFov,
        duration: player.isBoosting ? 0.24 : 0.38,
        ease: 'power2.out',
        overwrite: true,
      });
    }
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();

    if (player.isBoosting !== this.isNitroShakeActive) {
      this.isNitroShakeActive = player.isBoosting;
      this.nitroShakeTween?.kill();
      this.nitroShakeTween = gsap.to(this, {
        nitroShake: player.isBoosting ? 0.035 : 0,
        duration: 0.16,
        ease: 'sine.out',
        overwrite: true,
      });
    }

    // Off-track bumpy camera shake + crash impact shake (honoring Reduced Shake preference)
    const shakeScale = this.reducedShake ? 0.2 : 1.0;
    const offTrackShake = player.isOffTrack && player.speed > 8 ? 0.08 * Math.min(1, player.speed / 35) : 0;
    const totalShake = (this.cameraShake * 0.35 + offTrackShake) * shakeScale;
    const shakeTime = performance.now() * 0.045;
    const shakeX =
      (totalShake > 0 ? (Math.random() - 0.5) * totalShake : 0) +
      Math.sin(shakeTime) * this.nitroShake * shakeScale;
    const shakeY =
      (totalShake > 0 ? (Math.random() - 0.5) * totalShake : 0) +
      Math.cos(shakeTime * 1.17) * this.nitroShake * 0.7 * shakeScale;

    // Heroic celebratory orbit camera after crossing the finish line
    if (this.phase === 'finished') {
      const orbitDist = 6.2 + Math.min(1.5, this.celebrationTimer * 0.22);
      const orbitHeight = 2.05 + Math.sin(this.celebrationTimer * 0.7) * 0.22;
      _vec3A.set(
        player.x + Math.sin(this.celebrationYaw) * orbitDist,
        player.y + orbitHeight,
        player.z + Math.cos(this.celebrationYaw) * orbitDist
      );
      if (this.track.isArena) {
        _vec3A.x = THREE.MathUtils.clamp(_vec3A.x, -FOUNDRY_YARD_HALF_X + 1.6, FOUNDRY_YARD_HALF_X - 1.6);
        _vec3A.z = THREE.MathUtils.clamp(_vec3A.z, -FOUNDRY_YARD_HALF_Z + 1.6, FOUNDRY_YARD_HALF_Z - 1.6);
      }
      this.cameraPos.lerp(_vec3A, 1 - Math.exp(-3.6 * dt));
      this.camera.position.copy(this.cameraPos);
      this.cameraLookAt.lerp(
        _vec3C.set(player.x, player.y + 0.95, player.z),
        1 - Math.exp(-5.0 * dt)
      );
      this.camera.lookAt(this.cameraLookAt);
      return;
    }

    if (this.cameraMode === 'hood' || this.cameraMode === 'cockpit') {
      // Low crisp hood / bumper speed camera with unobstructed road view
      const bodyYaw = player.heading + player.driftAngle;
      const sinY = Math.sin(bodyYaw);
      const cosY = Math.cos(bodyYaw);

      const eyeX = player.x + sinY * 1.45 + shakeX * 0.3;
      const eyeY = player.y + 0.96 + shakeY * 0.25 + player.rig.bodyGroup.position.y;
      const eyeZ = player.z + cosY * 1.45;

      const lookX = player.x + sinY * 32;
      const lookY = player.y + 0.88 - player.pitchTilt * 4;
      const lookZ = player.z + cosY * 32;

      this.camera.position.set(eyeX, eyeY, eyeZ);
      this.camera.lookAt(lookX, lookY, lookZ);
      return;
    }

    if (this.cameraMode === 'overview') {
      // Sky overview camera keeping player + tier layout + upcoming landing zone visible
      const sinO = Math.sin(player.heading);
      const cosO = Math.cos(player.heading);
      const targetX = player.x - sinO * 26;
      const targetY = player.y + (this.track.isArena ? 38 : 28);
      const targetZ = player.z - cosO * 26;
      this.cameraPos.x = THREE.MathUtils.damp(this.cameraPos.x, targetX, 4.5, dt);
      this.cameraPos.y = THREE.MathUtils.damp(this.cameraPos.y, targetY, 4.5, dt);
      this.cameraPos.z = THREE.MathUtils.damp(this.cameraPos.z, targetZ, 4.5, dt);
      this.camera.position.copy(this.cameraPos);
      this.camera.lookAt(player.x + sinO * 12, player.y + 1.5, player.z + cosO * 12);
      return;
    }

    if (this.cameraMode === 'orbit') {
      // Free-orbit drag inspection camera around the active vehicle
      const cosP = Math.cos(this.orbitPitch);
      _vec3A.set(
        player.x + Math.sin(this.orbitYaw) * cosP * this.orbitDist,
        player.y + 1.1 + Math.sin(this.orbitPitch) * this.orbitDist,
        player.z + Math.cos(this.orbitYaw) * cosP * this.orbitDist
      );
      if (this.track.isArena) {
        _vec3A.x = THREE.MathUtils.clamp(_vec3A.x, -FOUNDRY_YARD_HALF_X + 1.5, FOUNDRY_YARD_HALF_X - 1.5);
        _vec3A.z = THREE.MathUtils.clamp(_vec3A.z, -FOUNDRY_YARD_HALF_Z + 1.5, FOUNDRY_YARD_HALF_Z - 1.5);
        const cq = queryFoundrySurface(_vec3A.x, _vec3A.z, _vec3A.y + 2.0);
        if (cq.surface && _vec3A.y < cq.h + 1.2) _vec3A.y = cq.h + 1.2;
      }
      this.cameraPos.lerp(_vec3A, 1 - Math.exp(-9 * dt));
      this.camera.position.copy(this.cameraPos);
      this.camera.lookAt(player.x, player.y + 0.9, player.z);
      return;
    }

    // Heroic close chase camera ('chase') or elevated cinematic camera ('far')
    const isFar = this.cameraMode === 'far';
    const baseDist = isFar ? 9.6 : 5.2;
    const speedPullback = isFar ? Math.min(1.6, (speedKmh / 300) * 1.6) : Math.min(1.4, (speedKmh / 300) * 1.4);
    const nitroPullback = player.isBoosting ? 0.5 : 0;
    const targetDist = baseDist + speedPullback + nitroPullback;
    const targetYaw = player.heading + player.driftAngle * (isFar ? 0.28 : 0.36);

    // Smooth responsive damping on lateral yaw sway & scalar follow distance (no car runaway!)
    const yawDiff = normalizeAngle(targetYaw - this.chaseYaw);
    this.chaseYaw = normalizeAngle(this.chaseYaw + yawDiff * (1 - Math.exp(-10 * dt)));
    this.chaseDist = THREE.MathUtils.damp(this.chaseDist, targetDist, 6.0, dt);

    const sinC = Math.sin(this.chaseYaw);
    const cosC = Math.cos(this.chaseYaw);
    const rightC = Math.cos(this.chaseYaw);
    const backRightC = -Math.sin(this.chaseYaw);
    const chaseHeight = isFar ? 3.85 : 2.1;

    // Spring-damped lateral & vertical look-ahead for exhilarating cornering & mega-ramp reads
    const steerLat = (player.driftAngle * 2.1 - player.steerAngle * 0.9) * Math.min(1.4, speedRatio * 1.4);
    const desiredLookX = sinC * (8.0 + speedRatio * 2.2) + rightC * steerLat;
    const desiredLookZ = cosC * (8.0 + speedRatio * 2.2) + backRightC * steerLat;
    const desiredLookY = (isFar ? 1.35 : 1.1) + THREE.MathUtils.clamp(player.vy * 0.14 - player.pitchTilt * 2.6, -1.6, 2.2);
    this.camLookAheadX = THREE.MathUtils.damp(this.camLookAheadX, desiredLookX, 7.2, dt);
    this.camLookAheadY = THREE.MathUtils.damp(this.camLookAheadY, desiredLookY, 6.4, dt);
    this.camLookAheadZ = THREE.MathUtils.damp(this.camLookAheadZ, desiredLookZ, 7.2, dt);

    const suspCamY = player.isAirborne ? 0 : this.suspY * 0.45;
    _vec3A.set(player.x - sinC * this.chaseDist, player.y + chaseHeight + suspCamY, player.z - cosC * this.chaseDist);
    // Camera collision avoidance against perimeter walls and elevated decks/ramps
    if (this.track.isArena) {
      _vec3A.x = THREE.MathUtils.clamp(_vec3A.x, -FOUNDRY_YARD_HALF_X + 1.6, FOUNDRY_YARD_HALF_X - 1.6);
      _vec3A.z = THREE.MathUtils.clamp(_vec3A.z, -FOUNDRY_YARD_HALF_Z + 1.6, FOUNDRY_YARD_HALF_Z - 1.6);
      const camSurface = queryFoundrySurface(_vec3A.x, _vec3A.z, Math.max(player.y + 4.0, _vec3A.y + 1.5));
      if (camSurface.surface && _vec3A.y < camSurface.h + 1.5) {
        _vec3A.y = camSurface.h + 1.5;
      }
    } else {
      const trackUnderCam = this.track.getTrackInfoAt(_vec3A.x, _vec3A.z, player.sampleIdx);
      if (_vec3A.y < trackUnderCam.surfaceY + 1.4) {
        _vec3A.y = trackUnderCam.surfaceY + 1.4;
      }
    }

    this.cameraPos.copy(_vec3A);
    this.cameraLookAt.set(
      player.x + this.camLookAheadX,
      player.y + this.camLookAheadY,
      player.z + this.camLookAheadZ
    );

    this.camera.position.set(this.cameraPos.x + shakeX, this.cameraPos.y + shakeY, this.cameraPos.z);
    this.camera.lookAt(this.cameraLookAt);
  }

  private updateProjections(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const player = this.racers[0];

    // 1. Minimap Racer Positions (only player in Arena mode)
    const minimapPts: MinimapRacerPoint[] = (this.track.isArena ? [player] : this.racers).map((r) => ({
      id: r.config.id,
      name: r.config.name,
      x: r.x,
      z: r.z,
      heading: r.heading,
      colorHex: r.config.colorHex,
      isPlayer: r.config.isPlayer,
      rank: r.rank,
    }));
    this.onMinimapUpdate(minimapPts);

    // 2. 3D-to-2D Projected AI Competitor Floating Tags
    const tags: ScreenTagProjection[] = [];
    for (let i = 1; i < this.racers.length; i++) {
      const r = this.racers[i];
      if (this.track.isArena) {
        tags.push({
          id: r.config.id,
          name: r.config.name,
          colorHex: r.config.colorHex,
          rank: r.rank,
          screenX: 0,
          screenY: 0,
          visible: false,
          distance: 999,
        });
        continue;
      }
      const dx = r.x - player.x;
      const dz = r.z - player.z;
      const dist = Math.sqrt(dx * dx + dz * dz);

      _vec3C.set(r.x, r.y + 2.05, r.z);
      _vec3C.project(this.camera);

      const inFront = _vec3C.z >= -1 && _vec3C.z <= 1;
      const sx = (_vec3C.x * 0.5 + 0.5) * width;
      const sy = (-_vec3C.y * 0.5 + 0.5) * height;
      const visible =
        inFront &&
        dist < 145 &&
        sx > 40 &&
        sx < width - 40 &&
        sy > 30 &&
        sy < height - 30;

      tags.push({
        id: r.config.id,
        name: r.config.name,
        colorHex: r.config.colorHex,
        rank: r.rank,
        screenX: sx,
        screenY: sy,
        visible,
        distance: dist,
      });
    }
    this.onTagsUpdate(tags);
  }

  private computeGearAndRpm(speedKmh: number, isBoosting: boolean): { gear: number; rpmRatio: number } {
    const thresholds = [0, 52, 102, 152, 204, 256, 390];
    let gear = 1;
    for (let g = 1; g <= 6; g++) {
      if (speedKmh >= thresholds[g - 1]) gear = g;
    }
    const low = thresholds[gear - 1];
    const high = thresholds[gear];
    const rpmRatio = THREE.MathUtils.clamp((speedKmh - low) / Math.max(1, high - low), 0.18, isBoosting ? 0.99 : 0.95);
    return { gear, rpmRatio };
  }

  private getUpcomingSharpTurn(player: RacerState): 'left' | 'right' | null {
    if (this.track.isArena) return null;
    const N = this.track.samples.length;
    let maxAbsCurv = 0;
    let dir: 'left' | 'right' | null = null;
    for (let step = 8; step <= 48; step += 4) {
      const s = this.track.samples[(player.sampleIdx + step) % N];
      if (Math.abs(s.curvature) > maxAbsCurv) {
        maxAbsCurv = Math.abs(s.curvature);
        dir = s.curvature >= 0 ? 'right' : 'left';
      }
    }
    return maxAbsCurv > 0.0155 && player.speed > 22 ? dir : null;
  }

  private emitHudSnapshot(): void {
    const player = this.racers[0];
    const speedKmh = Math.max(0, Math.round(player.speed * 3.6));
    const { gear, rpmRatio } = this.computeGearAndRpm(speedKmh, player.isBoosting);

    const soloMode =
      this.track.isArena ||
      this.track.isAdventure ||
      this.gameMode === 'time_trial' ||
      this.gameMode === 'drift' ||
      this.gameMode === 'adventure' ||
      this.gameMode === 'trick' ||
      this.gameMode === 'traffic' ||
      this.gameMode === 'free_drive';
    const standings = (soloMode ? [player] : [...this.racers])
      .sort((a, b) => a.rank - b.rank)
      .map((r) => ({
        id: r.config.id,
        name: r.config.name,
        colorHex: r.config.colorHex,
        isPlayer: r.config.isPlayer,
        rank: r.rank,
        lap: Math.min(this.totalLaps, r.lap),
        finishTimeMs: r.finishTimeMs,
      }));

    const foundryEventSpec = this.track.foundryDriftLayout
      ? getFoundryDriftEvent(this.foundryDriftEventId)
      : null;
    const timeRemainingMs =
      this.gameMode === 'trick'
        ? Math.max(0, TRICK_DURATION_MS - this.raceElapsedMs)
        : this.gameMode === 'drift'
          ? foundryEventSpec
            ? foundryEventSpec.durationMs > 0
              ? Math.max(0, foundryEventSpec.durationMs - this.raceElapsedMs)
              : 0
            : Math.max(0, DRIFT_EVENT_DURATION_MS - this.raceElapsedMs)
          : Math.max(0, ARENA_DURATION_MS - this.raceElapsedMs);

    let nextRingAngle: number | null = null;
    let nextRingDist: number | null = null;
    if (this.track.isArena && this.track.nitroRings.length > 0) {
      let bestDist = Infinity;
      let bestDx = 0;
      let bestDz = 0;
      for (let i = 0; i < this.track.nitroRings.length; i++) {
        const ring = this.track.nitroRings[i];
        if (ring.cooldown > 0) continue;
        const dx = ring.x - player.x;
        const dz = ring.z - player.z;
        const d = Math.hypot(dx, dz);
        if (d < bestDist) {
          bestDist = d;
          bestDx = dx;
          bestDz = dz;
        }
      }
      if (bestDist < Infinity) {
        nextRingAngle = normalizeAngle(Math.atan2(bestDx, bestDz) - player.heading);
        nextRingDist = Math.round(bestDist);
      }
    }

    this.onTelemetryUpdate({
      levelId: this.currentLevelId,
      levelName: this.track.levelConfig.name,
      levelDifficulty: this.track.levelConfig.difficulty,
      trackLengthKm: Number((this.track.totalLength / 1000).toFixed(1)),
      speedKmh,
      gear,
      rpmRatio,
      nitro: player.nitro,
      isBoosting: player.isBoosting,
      isDrifting: player.isDrifting,
      driftScore: player.driftScore,
      airScore: player.airScore,
      bestDriftCombo: Math.max(player.bestDriftCombo, player.currentCombo),
      currentCombo: player.currentCombo,
      isAirborne: player.isAirborne,
      airTime: player.airTime,
      ringsCollected: player.ringsCollected,
      stuntBanner: this.stuntBanner,
      isArena: this.track.isArena,
      arenaTimeRemainingMs: timeRemainingMs,
      isOffTrack: player.isOffTrack,
      isRespawning: player.respawnTimer > 0,
      respawnTimer: Math.max(0, player.respawnTimer),
      sharpTurnAlert: this.phase === 'racing' ? this.getUpcomingSharpTurn(player) : null,
      lap: Math.min(this.totalLaps, Math.max(1, player.lap)),
      totalLaps: this.totalLaps,
      position: player.rank,
      totalRacers: soloMode ? 1 : this.racers.length,
      lapTimeMs: Math.max(0, this.raceElapsedMs - player.lapStartTimeMs),
      bestLapMs: player.bestLapMs,
      totalTimeMs: this.raceElapsedMs,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      phase: this.phase,
      cameraMode: this.cameraMode,
      graphicsQuality: this.graphicsQuality,
      autoScaledQuality: this.autoScaledQuality,
      distanceM: this.track.isAdventure ? Math.max(0, Math.round(-player.z)) : Math.round(this.distanceDrivenM),
      audioMuted: this.audioMuted,
      standings,
      gameMode: this.gameMode,
      timeOfDay: this.timeOfDay,
      driftDistanceM: Math.round(this.driftDistanceM),
      nearMissCount: this.nearMissCount,
      nearMissScore: this.nearMissScore,
      comboTimerRatio: THREE.MathUtils.clamp(player.comboDecayTimer / COMBO_DECAY_SECONDS, 0, 1),
      starsCollected: this.collectedStarIds.size,
      totalStars: 12,
      damageStage: this.damageStage,
      maxDamageStage: this.maxDamageStage,
      reviveAvailable: !this.reviveUsed,
      showReviveCard: false,
      slowMoActive: (this.slowMoPunchTimer > 0 || this.manualSlowMo) && this.phase === 'racing',
      trickTargetScore: TRICK_TARGET_SCORE,
      nextRingAngle,
      nextRingDist,
      foundrySector: this.foundrySector,
      foundryGrounded: this.foundryGrounded,
      foundryAltitudeM: Math.max(0, Math.round(player.y)),
      foundryEvent: this.foundryCombo.cooldown > 0 ? this.foundryCombo.last : null,
      foundryDriftSec: Number(this.foundryCombo.drift.toFixed(1)),
      foundryNearMisses: this.foundryCombo.near,
      foundryCleanLandings: this.foundryCombo.landings,
      foundryChain: this.foundryCombo.chain,
      foundryMultiplier: this.foundryCombo.multiplier,
      driftSlipDeg: this.driftSnap.slipDeg,
      driftActivePoints: this.driftSnap.activePoints,
      driftTransitions: this.driftSnap.transitions,
      driftClipHits: this.driftSnap.clipHits,
      driftZoneValid: this.driftSnap.zoneValid,
      driftCleanRun: this.driftSnap.cleanRun,
      driftAssist: this.driftAssist,
      horizonRegion: this.horizonRegionName,
      horizonCheckpointM: this.horizonCheckpointM,
      horizonDrone: this.equippedDrone,
      foundryDriftActive: Boolean(this.track.foundryDriftLayout),
      foundryDriftEvent: this.foundryDriftEventId,
      foundryDriftEventName: foundryEventSpec?.name,
      foundryDriftObjective: foundryEventSpec?.objective,
      foundryDriftSection: this.foundryDriftSection,
      foundryDriftUnlimited: foundryEventSpec ? foundryEventSpec.durationMs === 0 : false,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.fovTween?.kill();
    this.nitroShakeTween?.kill();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handleGaragePointerMove);
    window.removeEventListener('pointerup', this.handleGaragePointerUp);
    window.removeEventListener('pointercancel', this.handleGaragePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handleGaragePointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.audio.dispose();
    for (const d of this.showroomDisposables) d.dispose();
    this.showroomDisposables = [];
    this.showroomEnvMap?.dispose();
    this.showroomEnvMap = null;
    if (this.droneMesh) {
      this.scene.remove(this.droneMesh);
      this.droneMesh = null;
    }
    for (const d of this.droneDisposables) d.dispose();
    this.droneDisposables = [];
    this.clearTraffic();
    this.track.dispose();
    this.effects.dispose();
    this.skidRibbonGeo.dispose();
    this.skidRibbonMat.dispose();
    this.smokeGeo.dispose();
    this.smokeMat.dispose();
    this.textures.dispose();
    for (const r of this.racers) {
      r.rig.dispose();
    }
    this.composer?.dispose();
    if (this.skyDome) {
      this.skyDome.geometry.dispose();
      if (Array.isArray(this.skyDome.material)) {
        for (const material of this.skyDome.material) material.dispose();
      } else {
        this.skyDome.material.dispose();
      }
      this.skyDome = null;
    }
    this.environmentMap?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
