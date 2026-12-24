import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { gsap } from 'gsap';

import {
  CameraMode,
  CarCustomization,
  HudTelemetry,
  InputState,
  LevelId,
  MinimapRacerPoint,
  RacePhase,
  RacerConfig,
  ScreenTagProjection,
} from '../types/racing';
import { createProceduralTextures, ProceduralTextures } from './textures';
import { getPaintFinish } from './garage';
import { LEVELS } from './levels';
import { RacingTrack } from './track';
import { createSupercar, SupercarRig } from './supercar';
import { EffectsSystem } from './particles';
import { RacingAudioEngine } from './audio';
import { createSkyDome } from './sky';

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

const TOTAL_LAPS = 3;
const ARENA_DURATION_MS = 120000;
const GRAVITY = 26;
const MAX_SKID_SEGMENTS = 1400;
const MAX_DRIFT_SMOKE = 240;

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
  private audioMuted = false;
  private userAudioMuted = false;
  private systemAudioMuted = false;
  private maxPixelRatio = 2;

  private countdownTimer = 3.0;
  private lastCountdownBeep = 4;
  private raceElapsedMs = 0;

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
  private fovTween: gsap.core.Tween | null = null;
  private nitroShakeTween: gsap.core.Tween | null = null;
  private menuOrbitAngle = 0;
  private menuOrbitRadius = 9.5;
  private garagePreviewActive = false;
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
  private lastBumpSoundMs = -Infinity;

  constructor(
    container: HTMLElement,
    callbacks: {
      onTelemetry: (t: HudTelemetry) => void;
      onMinimap: (pts: MinimapRacerPoint[]) => void;
      onTags: (tags: ScreenTagProjection[]) => void;
      onFirstFrame?: () => void;
      onRaceFrame?: (timestamp: number, active: boolean) => void;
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
    this.maxPixelRatio = callbacks.maxPixelRatio ?? 2;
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
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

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
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.radius = 3.0;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 220;
    const d = 32;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;

    this.sunTarget = new THREE.Object3D();
    this.scene.add(this.sunTarget);
    this.sunLight.target = this.sunTarget;
    this.scene.add(this.sunLight);

    // Subtle cool sky rim backlight for metallic body contour separation
    const rimLight = new THREE.DirectionalLight(0xa7d8ff, 0.34);
    rimLight.position.set(-70, 42, -90);
    this.scene.add(rimLight);

    // Procedural Textures, Circuit Track, Effects & 6 Sculpted Supercars
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.track = new RacingTrack(this.currentLevelId, this.textures);
    this.scene.add(this.track.group);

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

      // Subtle bloom pass (threshold 1.15, strength 0.25, radius 0.35) so LED blades glow softly with zero blowout
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.25, // strength
        0.35, // radius
        1.15  // threshold
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloomPass;

      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    this.emitHudSnapshot();
    this.lastTimestamp = performance.now();
    this.tick(this.lastTimestamp);
  }

  private getGoldenHourPalette(theme: 'coastal' | 'canyon' | 'alpine' | 'arena') {
    if (theme === 'arena') {
      return {
        zenithHex: 0x4f84ba,
        horizonHex: 0xe8d4bd,
        fogHex: 0xdccab6,
        fogDensity: 0.0018,
        sunHex: 0xffe6bf,
        hemiSkyHex: 0xa6caf0,
        hemiGroundHex: 0x5c5b58,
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

  private updateEnvironment(skyColor: number, horizonColor: number): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const environmentScene = new THREE.Scene();
    const envSky = createSkyDome(skyColor, horizonColor, 0x605e55, 100, this.sunDirection);
    environmentScene.add(envSky);

    // Add a warm coastal sun disc + crisp horizon sky fill panel into PMREM for silky clearcoat reflections
    const sunDiscGeo = new THREE.CircleGeometry(12, 24);
    const sunDiscMat = new THREE.MeshBasicMaterial({ color: 0xfff0d4, side: THREE.DoubleSide });
    const sunDisc = new THREE.Mesh(sunDiscGeo, sunDiscMat);
    sunDisc.position.copy(this.sunDirection).multiplyScalar(78);
    sunDisc.lookAt(0, 0, 0);
    environmentScene.add(sunDisc);

    const fillPanelGeo = new THREE.PlaneGeometry(76, 18);
    const fillPanelMat = new THREE.MeshBasicMaterial({ color: 0xd9e4f0, side: THREE.DoubleSide });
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

    // Update visible golden-hour sky dome matched seamlessly to scene FogExp2 horizon
    if (this.skyDome) {
      this.scene.remove(this.skyDome);
      this.skyDome.geometry.dispose();
      if (Array.isArray(this.skyDome.material)) {
        for (const material of this.skyDome.material) material.dispose();
      } else {
        this.skyDome.material.dispose();
      }
    }
    this.skyDome = createSkyDome(skyColor, horizonColor, horizonColor, 1650, this.sunDirection);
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
    player.rig.setCustomization(customization);
    const paint = getPaintFinish(customization.paintId);
    player.config.colorHex = paint.swatchHex;
  }

  public setGaragePreview(active: boolean): void {
    this.garagePreviewActive = active;
  }

  public finishStuntSession(): void {
    if (!this.track.isArena || this.phase !== 'racing') return;
    this.phase = 'finished';
    this.racers[0].finishTimeMs = this.raceElapsedMs;
    this.audio.playBeep(true);
    this.emitHudSnapshot();
  }

  private showStuntBanner(text: string, duration = 2.0): void {
    this.stuntBanner = text;
    this.stuntBannerTimer = duration;
  }

  public getTrackOutline(): {
    points: Array<{ x: number; z: number }>;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    finishLine: { x: number; z: number; heading: number };
  } {
    const sf = this.track.getSampleByIndex(this.track.startFinishSampleIdx);
    return {
      points: this.track.minimapPoints,
      bounds: this.track.bounds,
      finishLine: { x: sf.point.x, z: sf.point.z, heading: sf.heading },
    };
  }

  public resetGridPositions(): void {
    const totalSamples = this.track.samples.length;
    const sfIdx = this.track.startFinishSampleIdx;

    if (this.track.isArena) {
      this.racers.forEach((r, idx) => {
        r.sampleIdx = 0;
        r.x = 0;
        r.z = 78;
        r.y = 0;
        r.vy = 0;
        r.heading = Math.PI; // face North straight toward the Hero Mega Ramp & Nitro Rings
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

    const player = this.racers[0];
    const backX = Math.sin(player.heading);
    const backZ = Math.cos(player.heading);
    this.chaseYaw = player.heading;
    this.chaseDist = 5.2;
    this.cameraPos.set(player.x - backX * 5.2, player.y + 2.1, player.z - backZ * 5.2);
    this.cameraLookAt.set(player.x + backX * 8.0, player.y + 1.1, player.z + backZ * 8.0);
  }

  public setLevel(levelId: LevelId): void {
    if (this.currentLevelId === levelId && this.track) {
      this.resetGridPositions();
      this.emitHudSnapshot();
      return;
    }
    this.currentLevelId = levelId;
    const lvl = LEVELS[levelId].config;
    const skyPal = this.getGoldenHourPalette(lvl.theme);

    this.scene.remove(this.track.group);
    this.track.dispose();
    this.track = new RacingTrack(levelId, this.textures);
    this.scene.add(this.track.group);

    this.scene.background = new THREE.Color(skyPal.fogHex);
    this.scene.fog = new THREE.FogExp2(skyPal.fogHex, skyPal.fogDensity);
    this.updateEnvironment(skyPal.zenithHex, skyPal.horizonHex);
    this.hemiLight.color.setHex(skyPal.hemiSkyHex);
    this.hemiLight.groundColor.setHex(skyPal.hemiGroundHex);
    this.hemiLight.intensity = 1.0;
    this.sunLight.color.setHex(skyPal.sunHex);
    this.sunLight.intensity = 2.0;

    this.resetGridPositions();
    this.emitHudSnapshot();
    this.updateProjections();
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    this.phaseBeforeSystemPause = null;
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
    this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
    const player = this.racers[0];
    player.rig.setCockpitMode(this.cameraMode === 'cockpit');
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

    if (this.stuntBannerTimer > 0) {
      this.stuntBannerTimer = Math.max(0, this.stuntBannerTimer - dt);
      if (this.stuntBannerTimer === 0) this.stuntBanner = null;
    }

    if (this.phase === 'menu') {
      this.menuOrbitAngle += dt * (this.garagePreviewActive ? 0.34 : 0.28);
      const targetRadius = this.garagePreviewActive ? 6.4 : 9.5;
      const targetHeight = this.garagePreviewActive ? 2.15 : 3.2;
      this.menuOrbitRadius = THREE.MathUtils.damp(this.menuOrbitRadius, targetRadius, 5, dt);
      const targetX = player.x + Math.sin(this.menuOrbitAngle) * this.menuOrbitRadius;
      const targetZ = player.z + Math.cos(this.menuOrbitAngle) * this.menuOrbitRadius;
      this.camera.position.set(targetX, player.y + targetHeight, targetZ);
      this.camera.lookAt(player.x, player.y + 0.78, player.z);
      this.camera.fov = this.garagePreviewActive ? 48 : 56;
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

    if (this.phase === 'racing') {
      this.raceElapsedMs += dt * 1000;
      if (this.track.isArena && this.raceElapsedMs >= ARENA_DURATION_MS) {
        this.finishStuntSession();
        return;
      }
    }

    // Update racers (in Arena mode, solo player stunt playground)
    if (this.track.isArena) {
      if (this.phase === 'racing') {
        this.stepPlayerPhysics(player, dt);
      }
      this.syncCarTransform(player, dt);
      player.rank = 1;
    } else {
      for (const r of this.racers) {
        if (r.config.isPlayer && this.phase === 'racing') {
          this.stepPlayerPhysics(r, dt);
        } else {
          this.stepAiPhysics(r, dt);
        }
        this.syncCarTransform(r, dt);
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

    // Update particle effects, organic drift smoke & camera
    this.effects.update(dt, this.camera);
    this.updateDriftSmoke(dt);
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
    if (!this.track.isArena) {
      this.updateLapProgress(r, trackInfo.sampleIdx);
    }

    if (r.padCooldown > 0) r.padCooldown = Math.max(0, r.padCooldown - dt);
    if (r.padBoostTimer > 0) r.padBoostTimer = Math.max(0, r.padBoostTimer - dt);
    if (r.comboDecayTimer > 0 && !r.isDrifting && !r.isAirborne) {
      r.comboDecayTimer = Math.max(0, r.comboDecayTimer - dt);
      if (r.comboDecayTimer === 0) r.currentCombo = 1;
    }

    r.isOffTrack = !this.track.isArena && !r.isAirborne && trackInfo.dist > this.track.roadHalfWidth;

    // 2. Arena perimeter bounce rails vs Circuit guardrail respawn
    if (this.track.isArena) {
      const limit = this.track.arenaHalfSize - 2.6;
      let hitWall = false;
      if (r.x > limit) { r.x = limit; hitWall = true; r.heading = normalizeAngle(-r.heading); }
      else if (r.x < -limit) { r.x = -limit; hitWall = true; r.heading = normalizeAngle(-r.heading); }
      if (r.z > limit) { r.z = limit; hitWall = true; r.heading = normalizeAngle(Math.PI - r.heading); }
      else if (r.z < -limit) { r.z = -limit; hitWall = true; r.heading = normalizeAngle(Math.PI - r.heading); }
      if (hitWall) {
        r.speed *= 0.68;
        this.cameraShake = Math.max(this.cameraShake, 0.35);
        this.effects.spawnCrashSparks(r.x, r.y + 0.3, r.z, 12);
        this.audio.playImpact();
      }
    } else if (
      r.invulnTimer <= 0 &&
      (trackInfo.dist >= this.track.guardrailOffset - 1.15 || trackInfo.dist > this.track.respawnDistance)
    ) {
      this.effects.spawnCrashSparks(r.x, r.y, r.z, 34);
      this.audio.playImpact();
      this.cameraShake = 0.85;
      r.speed *= 0.25;
      r.respawnTimer = 1.0;
      return;
    }

    // 3. True World-Space Steering & Powerslide Drifting
    const rawSteer = (this.input.steerLeft ? 1 : 0) + (this.input.steerRight ? -1 : 0);
    r.steerAngle = THREE.MathUtils.damp(r.steerAngle, rawSteer, 11, dt);

    if (Math.abs(rawSteer) > 0.1) {
      r.steerHoldTime += dt;
    } else {
      r.steerHoldTime = 0;
    }

    const baseTopSpeed = (r.config.topSpeedKmh / 3.6) * r.config.accelMultiplier;
    const canBoost = (this.input.nitro && r.nitro > 1.5 && !r.isOffTrack) || r.padBoostTimer > 0;
    r.isBoosting = canBoost;

    if (this.input.nitro && r.nitro > 1.5 && !r.isOffTrack && r.padBoostTimer <= 0) {
      r.nitro = Math.max(0, r.nitro - 28 * dt);
    }

    // Off-track reduces top speed by 45%
    let effectiveTopSpeed = baseTopSpeed * (r.isBoosting ? 1.28 : 1.0);
    if (r.padBoostTimer > 0) {
      effectiveTopSpeed = baseTopSpeed * 1.36;
    }
    if (r.isOffTrack) {
      effectiveTopSpeed = baseTopSpeed * 0.55;
    }

    // Acceleration / Braking (preserve horizontal momentum in mid-air)
    if (r.isAirborne) {
      // slight air drag only
      r.speed = THREE.MathUtils.damp(r.speed, Math.max(12, r.speed), 0.2, dt);
    } else if (r.isBoosting) {
      r.speed += (r.padBoostTimer > 0 ? 58 : 44) * dt;
    } else if (this.input.accelerate) {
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

    if (r.isOffTrack && r.speed > effectiveTopSpeed) {
      r.speed = THREE.MathUtils.damp(r.speed, effectiveTopSpeed, 3.6, dt);
    }
    r.speed = THREE.MathUtils.clamp(r.speed, -14, effectiveTopSpeed);

    // Powerslide / Drift trigger (grounded only)
    const speedKmh = r.speed * 3.6;
    const wantsDrift =
      !r.isOffTrack &&
      !r.isAirborne &&
      speedKmh > 85 &&
      Math.abs(rawSteer) > 0.25 &&
      (this.input.brake || r.steerHoldTime > 0.34);

    r.isDrifting = wantsDrift;

    if (r.isDrifting) {
      const targetSlip = Math.sign(rawSteer) * 0.36;
      r.driftAngle = THREE.MathUtils.damp(r.driftAngle, targetSlip, 6.5, dt);
      r.nitro = Math.min(100, r.nitro + 21 * dt);
      r.driftScore += Math.round(speedKmh * 0.85 * dt * r.currentCombo);
      r.comboDecayTimer = 3.2;
      r.bestDriftCombo = Math.max(r.bestDriftCombo, r.currentCombo);
    } else if (!r.isAirborne) {
      r.driftAngle = THREE.MathUtils.damp(r.driftAngle, 0, 8.5, dt);
    }

    // World-space heading rotation (gentle air steering while jumping)
    const speedFactor = THREE.MathUtils.clamp(Math.abs(r.speed) / 22, 0.15, 1.0);
    const highSpeedTighten = 1.0 - 0.22 * THREE.MathUtils.clamp(r.speed / 85, 0, 1);
    const driftTurnMult = r.isDrifting ? 1.34 : 1.0;
    const offTrackGrip = r.isOffTrack ? 0.72 : 1.0;
    const airControl = r.isAirborne ? 0.35 : 1.0;
    const reverseSign = r.speed >= -0.5 ? 1 : -1;

    const turnRate =
      1.55 * speedFactor * highSpeedTighten * driftTurnMult * offTrackGrip * airControl * reverseSign;
    r.heading = normalizeAngle(r.heading + r.steerAngle * turnRate * dt);

    // Beginner steering assist (Level 1 / 2)
    const assist = this.track.levelConfig.steeringAssist;
    if (!this.track.isArena && assist > 0 && !r.isOffTrack && !r.isAirborne && Math.abs(rawSteer) > 0.1 && r.speed > 12) {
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

    // 4. Stunt Ramps, Banked Bowl & Airborne Jump Physics
    const baseRoadY = this.track.isArena ? 0 : trackInfo.surfaceY;
    const stunt = this.track.getStuntSurfaceAt(r.x, r.z, baseRoadY);
    const groundY = stunt.surfaceY;

    // Launch off ramp crest when leaving a ramp at speed!
    if (!r.isAirborne && r.wasOnRamp && !stunt.onRamp && r.speed > 14 && r.lastRampSlope > 0.08) {
      r.isAirborne = true;
      r.airTime = 0;
      r.vy = THREE.MathUtils.clamp(r.speed * r.lastRampSlope * 1.12, 7.5, 24.5);
      if (r.comboDecayTimer > 0) {
        r.currentCombo = Math.min(5, r.currentCombo + 1);
      }
      r.comboDecayTimer = 4.0;
    }

    if (r.isAirborne) {
      r.airTime += dt;
      r.vy -= GRAVITY * dt;
      r.y += r.vy * dt;

      if (r.y <= groundY) {
        r.y = groundY;
        const landedAirTime = r.airTime;
        r.isAirborne = false;
        r.airTime = 0;
        r.vy = 0;
        if (landedAirTime >= 0.35) {
          const baseAirPts = Math.round(landedAirTime * 260);
          const pts = baseAirPts * r.currentCombo;
          r.airScore += pts;
          r.bestDriftCombo = Math.max(r.bestDriftCombo, r.currentCombo);
          r.nitro = Math.min(100, r.nitro + Math.min(30, 10 + landedAirTime * 10));
          r.comboDecayTimer = 4.2;
          this.cameraShake = Math.max(this.cameraShake, Math.min(0.45, landedAirTime * 0.18));
          this.spawnOrganicSmoke(r.x, r.y + 0.15, r.z, 0, 0.8, 0, 1.0, 3.6, 0.55, 0xede6da, 0.32);
          const comboLabel = r.currentCombo > 1 ? ` · DRIFT x${r.currentCombo}` : '';
          this.showStuntBanner(`AIR TIME ${landedAirTime.toFixed(1)}s${comboLabel} · +${pts}`, 2.1);
        }
      }
    } else {
      r.y = THREE.MathUtils.damp(r.y, groundY, stunt.onRamp ? 28 : 16, dt);
      r.vy = 0;
    }

    r.wasOnRamp = stunt.onRamp;
    if (stunt.onRamp) {
      r.lastRampSlope = stunt.rampSlope;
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
        r.currentCombo = Math.min(5, r.currentCombo + 1);
        r.bestDriftCombo = Math.max(r.bestDriftCombo, r.currentCombo);
        r.comboDecayTimer = 4.5;
        const pts = 500 * r.currentCombo;
        r.airScore += pts;
        this.effects.spawnCrashSparks(ring.x, ring.y, ring.z, 18);
        this.audio.playBeep(true);
        this.showStuntBanner(`NITRO RING x${r.currentCombo} · +${pts}`, 1.9);
      }
    }

    // Chassis pitch & body roll feedback (heroic nose-up arc when jumping!)
    const targetPitch = r.isAirborne
      ? THREE.MathUtils.clamp(-r.vy * 0.022, -0.32, 0.28)
      : stunt.onRamp
        ? -Math.atan(stunt.rampSlope) * 0.85
        : this.input.brake && r.speed > 5
          ? 0.045
          : this.input.accelerate || r.isBoosting
            ? -0.025
            : 0;
    const targetRoll = -r.steerAngle * Math.min(1, r.speed / 50) * (r.isDrifting ? 0.085 : 0.05);
    r.pitchTilt = THREE.MathUtils.damp(r.pitchTilt, targetPitch, r.isAirborne ? 7 : 11, dt);
    r.rollTilt = THREE.MathUtils.damp(r.rollTilt, targetRoll, 9, dt);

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
    r.aiOverTakeOffset = THREE.MathUtils.damp(r.aiOverTakeOffset, 0, 2.0, dt);
    for (const other of this.racers) {
      if (other === r) continue;
      const dx = other.x - r.x;
      const dz = other.z - r.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < 14 * 14) {
        const fwdDot = dx * Math.sin(r.heading) + dz * Math.cos(r.heading);
        if (fwdDot > 0) {
          const rightDot = dx * Math.cos(r.heading) - dz * Math.sin(r.heading);
          r.aiOverTakeOffset = rightDot > 0 ? -3.4 : 3.4;
          break;
        }
      }
    }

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

    let targetSpeed = maxBase * paceMod;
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

    if (r.speed < targetSpeed) {
      r.speed += 27 * r.config.accelMultiplier * this.track.levelConfig.aiPaceMultiplier * dt;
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
    const minDist = 2.45;
    for (let i = 0; i < this.racers.length; i++) {
      const a = this.racers[i];
      if (a.respawnTimer > 0) continue;
      for (let j = i + 1; j < this.racers.length; j++) {
        const b = this.racers[j];
        if (b.respawnTimer > 0) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > 0.001 && dSq < minDist * minDist) {
          const d = Math.sqrt(dSq);
          const overlap = (minDist - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;

          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          // Subtle bump momentum exchange
          a.speed *= 0.96;
          b.speed *= 0.96;
          if (a.config.isPlayer || b.config.isPlayer) {
            this.cameraShake = Math.max(this.cameraShake, 0.28);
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
        if (r.lap > TOTAL_LAPS && r.finishTimeMs === null) {
          r.finishTimeMs = this.raceElapsedMs;
          if (r.config.isPlayer && this.phase === 'racing') {
            this.phase = 'finished';
            this.audio.playBeep(true);
            this.emitHudSnapshot();
          }
        }
      }
    }

    r.sampleIdx = newSampleIdx;
    r.lapProgress = newRel / N;
    if (!r.passedMidpoint && newRel > N * 0.75) {
      r.totalProgress = r.lap - (N - newRel) / N;
    } else {
      r.totalProgress = Math.min(TOTAL_LAPS + 1, r.lap + r.lapProgress);
    }
  }

  private syncCarTransform(r: RacerState, dt: number): void {
    const rig = r.rig;
    rig.root.position.set(r.x, r.y, r.z);
    rig.root.rotation.y = r.heading + r.driftAngle;

    // Off-track bumpy vertical suspension vibration
    let bumpY = 0;
    if (r.isOffTrack && r.speed > 4) {
      bumpY = Math.sin(performance.now() * 0.048 + r.x) * 0.055;
    }
    rig.bodyGroup.position.y = bumpY;
    rig.bodyGroup.rotation.x = r.pitchTilt;
    rig.bodyGroup.rotation.z = r.rollTilt;

    // Wheel spin & front steering
    r.wheelSpin += (r.speed / 0.36) * dt;
    for (const w of rig.wheelMeshes) {
      w.rotation.x = r.wheelSpin;
    }
    for (const fp of rig.frontWheelPivots) {
      fp.rotation.y = r.steerAngle * 0.42;
    }

    // Bright crimson LED taillights & brake discs (calibrated cleanly for subtle bloom)
    const isBraking = r.config.isPlayer ? this.input.brake : r.pitchTilt > 0.015;
    rig.taillightMat.emissiveIntensity = isBraking ? 2.8 : 2.2;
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
      this.cameraMode === 'cockpit'
        ? 68 + (player.isBoosting ? 10 : speedRatio * 5)
        : Math.min(72, 56 + Math.min(12, (speedKmh / 300) * 12) + (player.isBoosting ? 4 : 0));
    if (Math.abs(targetFov - this.requestedFov) >= 0.3) {
      this.requestedFov = targetFov;
      this.fovTween?.kill();
      this.fovTween = gsap.to(this, {
        currentFov: targetFov,
        duration: 0.38,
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

    // Off-track bumpy camera shake + crash impact shake
    const offTrackShake = player.isOffTrack && player.speed > 8 ? 0.08 * Math.min(1, player.speed / 35) : 0;
    const totalShake = this.cameraShake * 0.35 + offTrackShake;
    const shakeTime = performance.now() * 0.045;
    const shakeX =
      (totalShake > 0 ? (Math.random() - 0.5) * totalShake : 0) +
      Math.sin(shakeTime) * this.nitroShake;
    const shakeY =
      (totalShake > 0 ? (Math.random() - 0.5) * totalShake : 0) +
      Math.cos(shakeTime * 1.17) * this.nitroShake * 0.7;

    if (this.cameraMode === 'cockpit') {
      // Clear forward-and-high driver eye view over the sleek sculpted hood with zero roof clipping
      const bodyYaw = player.heading + player.driftAngle;
      const sinY = Math.sin(bodyYaw);
      const cosY = Math.cos(bodyYaw);

      const eyeX = player.x + sinY * 0.18 + shakeX * 0.3;
      const eyeY = player.y + 1.13 + shakeY * 0.3 + player.rig.bodyGroup.position.y;
      const eyeZ = player.z + cosY * 0.18;

      const lookX = player.x + sinY * 28;
      const lookY = player.y + 1.00 - player.pitchTilt * 4;
      const lookZ = player.z + cosY * 28;

      this.camera.position.set(eyeX, eyeY, eyeZ);
      this.camera.lookAt(lookX, lookY, lookZ);
      return;
    }

    // Heroic close chase camera locked directly to car position (ZERO world-space Z lag!)
    const baseDist = 5.2;
    const speedPullback = Math.min(1.4, (speedKmh / 300) * 1.4);
    const nitroPullback = player.isBoosting ? 0.5 : 0;
    const targetDist = baseDist + speedPullback + nitroPullback;
    const targetYaw = player.heading + player.driftAngle * 0.36;

    // Smooth responsive damping on lateral yaw sway & scalar follow distance (no car runaway!)
    const yawDiff = normalizeAngle(targetYaw - this.chaseYaw);
    this.chaseYaw = normalizeAngle(this.chaseYaw + yawDiff * (1 - Math.exp(-10 * dt)));
    this.chaseDist = THREE.MathUtils.damp(this.chaseDist, targetDist, 6.0, dt);

    const sinC = Math.sin(this.chaseYaw);
    const cosC = Math.cos(this.chaseYaw);
    const chaseHeight = 2.1;

    _vec3A.set(player.x - sinC * this.chaseDist, player.y + chaseHeight, player.z - cosC * this.chaseDist);
    const trackUnderCam = this.track.getTrackInfoAt(_vec3A.x, _vec3A.z, player.sampleIdx);
    if (_vec3A.y < trackUnderCam.surfaceY + 1.4) {
      _vec3A.y = trackUnderCam.surfaceY + 1.4;
    }

    this.cameraPos.copy(_vec3A);
    this.cameraLookAt.set(player.x + sinC * 8.0, player.y + 1.1, player.z + cosC * 8.0);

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

    const standings = (this.track.isArena ? [player] : [...this.racers])
      .sort((a, b) => a.rank - b.rank)
      .map((r) => ({
        id: r.config.id,
        name: r.config.name,
        colorHex: r.config.colorHex,
        isPlayer: r.config.isPlayer,
        rank: r.rank,
        lap: Math.min(TOTAL_LAPS, r.lap),
        finishTimeMs: r.finishTimeMs,
      }));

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
      arenaTimeRemainingMs: Math.max(0, ARENA_DURATION_MS - this.raceElapsedMs),
      isOffTrack: player.isOffTrack,
      isRespawning: player.respawnTimer > 0,
      respawnTimer: Math.max(0, player.respawnTimer),
      sharpTurnAlert: this.phase === 'racing' ? this.getUpcomingSharpTurn(player) : null,
      lap: Math.min(TOTAL_LAPS, Math.max(1, player.lap)),
      totalLaps: TOTAL_LAPS,
      position: player.rank,
      totalRacers: this.track.isArena ? 1 : this.racers.length,
      lapTimeMs: Math.max(0, this.raceElapsedMs - player.lapStartTimeMs),
      bestLapMs: player.bestLapMs,
      totalTimeMs: this.raceElapsedMs,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      phase: this.phase,
      cameraMode: this.cameraMode,
      audioMuted: this.audioMuted,
      standings,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.fovTween?.kill();
    this.nitroShakeTween?.kill();
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.audio.dispose();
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
