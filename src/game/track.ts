import * as THREE from 'three';
import { GameMode, LevelConfig, LevelId } from '../types/racing';
import { LEVELS } from './levels';
import { ProceduralTextures } from './textures';
import {
  buildDriftTrackEnvironment,
  HorizonRoadPool,
  type DriftClippingPoint,
} from './driftTracks';
import {
  FoundryDriftParkLayout,
  FOUNDRY_FACILITY_HALF_X,
  FOUNDRY_FACILITY_HALF_Z,
} from './foundryDriftPark/layout';
import { buildFoundryDriftParkEnvironment } from './foundryDriftPark/builder';
import type { HorizonRegionSpec } from './horizonHighway';
import {
  FOUNDRY_RINGS,
  FOUNDRY_STATIC_OBSTACLES,
  FOUNDRY_YARD_HALF_X,
  FOUNDRY_YARD_HALF_Z,
  queryFoundrySurface,
  sampleFoundryTruck,
  type FoundrySurface,
} from './stuntArena/arena';
import {
  buildFoundryRingGroup,
  buildSkylineFoundryStructure,
  type FoundryArenaVisuals,
} from './stuntArena/builders';

export interface TrackSample {
  t: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  curvature: number; // signed: + right turn, - left turn
  heading: number; // atan2(tangent.x, tangent.z)
}

export interface TrackQueryResult {
  sampleIdx: number;
  t: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  signedOffset: number;
  dist: number;
  surfaceY: number;
  curvature: number;
  heading: number;
}

export interface TrackCornerMarker {
  t: number;
  direction: 'left' | 'right';
  severity: number;
}

export interface StuntRamp {
  x: number;
  y: number;
  z: number;
  heading: number; // launch direction atan2(dirX, dirZ)
  dirX: number;
  dirZ: number;
  rightX: number;
  rightZ: number;
  halfWidth: number;
  length: number;
  height: number;
  curvePow: number; // >1 gives a smooth upward kick curve
}

export interface NitroPad {
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirZ: number;
  rightX: number;
  rightZ: number;
  halfWidth: number;
  halfLength: number;
  mat: THREE.MeshStandardMaterial;
}

export interface NitroRing {
  x: number;
  y: number;
  z: number;
  radius: number;
  mesh: THREE.Group;
  cooldown: number;
}

export interface StuntSurfaceQuery {
  surfaceY: number;
  onRamp: boolean;
  rampSlope: number; // dy/ds along launch direction
  rampDirX: number;
  rampDirZ: number;
  inBowl: boolean;
  foundrySurface?: FoundrySurface;
}

export interface CollectibleStar {
  id: string;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Group;
  collected: boolean;
  baseY: number;
}

export class RacingTrack {
  public readonly levelConfig: LevelConfig;
  public readonly isArena: boolean;
  public readonly isDriftTrack: boolean;
  public readonly isAdventure: boolean;
  public readonly arenaHalfSize = 148;
  public readonly roadHalfWidth: number;
  public readonly shoulderHalfWidth: number;
  public readonly guardrailOffset: number;
  public readonly respawnDistance: number;

  public readonly curve: THREE.CatmullRomCurve3;
  public readonly samples: TrackSample[] = [];
  public readonly totalLength: number;
  public readonly group = new THREE.Group();
  public readonly cornerMarkers: TrackCornerMarker[] = [];
  public readonly minimapPoints: Array<{ x: number; z: number }> = [];
  public readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  public readonly startFinishSampleIdx: number;

  public readonly stuntRamps: StuntRamp[] = [];
  public readonly nitroPads: NitroPad[] = [];
  public readonly nitroRings: NitroRing[] = [];
  public readonly collectibleStars: CollectibleStar[] = [];
  public readonly clippingPoints: DriftClippingPoint[] = [];
  public readonly foundryDriftLayout?: FoundryDriftParkLayout;
  private horizonPool?: HorizonRoadPool;
  private bankBowl?: { cx: number; cz: number; innerR: number; outerR: number; maxH: number; startAng: number; endAng: number };
  private foundryVisuals?: FoundryArenaVisuals;
  private nightEmissiveMats: Array<{ mat: THREE.MeshStandardMaterial; day: number; night: number }> = [];
  private isNightMode = false;
  private oceanUniforms?: {
    uTime: { value: number };
    uNight: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uDeepColorDay: { value: THREE.Color };
    uShallowColorDay: { value: THREE.Color };
    uSkyReflectDay: { value: THREE.Color };
    uFogColorDay: { value: THREE.Color };
    uFogDensityDay: { value: number };
    uFogColorNight: { value: THREE.Color };
    uFogDensityNight: { value: number };
    uShoreMap: { value: THREE.DataTexture };
    uTerrainBounds: { value: THREE.Vector4 };
  };

  private readonly sampleCount = 1200;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(levelId: LevelId, textures: ProceduralTextures, mode: GameMode = 'race') {
    const levelDef = LEVELS[levelId];
    this.levelConfig = levelDef.config;
    this.isArena = Boolean(this.levelConfig.isArena);
    this.isDriftTrack = Boolean(this.levelConfig.isDriftTrack);
    this.isAdventure = Boolean(this.levelConfig.isAdventure);
    this.roadHalfWidth = this.levelConfig.roadHalfWidth;
    this.shoulderHalfWidth = this.levelConfig.shoulderHalfWidth;
    this.guardrailOffset = this.levelConfig.guardrailOffset;
    this.respawnDistance = this.levelConfig.respawnDistance;

    if (this.isAdventure) {
      this.curve = new THREE.CatmullRomCurve3(levelDef.waypoints, false, 'centripetal', 0.15);
      this.totalLength = this.curve.getLength();
      this.samples.push({
        t: 0,
        point: new THREE.Vector3(0, 0, 0),
        tangent: new THREE.Vector3(0, 0, -1),
        right: new THREE.Vector3(1, 0, 0),
        curvature: 0,
        heading: Math.PI,
      });
      this.minimapPoints.push({ x: 0, z: 0 }, { x: 0, z: -200 });
      this.bounds = { minX: -20, maxX: 20, minZ: -600, maxZ: 20 };
      this.startFinishSampleIdx = 0;
      this.horizonPool = new HorizonRoadPool();
      this.group.add(this.horizonPool.group);
      return;
    }

    if (this.levelConfig.theme === 'drift_foundry') {
      const fdpLayout = new FoundryDriftParkLayout();
      this.foundryDriftLayout = fdpLayout;
      this.curve = new THREE.CatmullRomCurve3(levelDef.waypoints, true, 'centripetal', 0.42);
      this.totalLength = fdpLayout.outerTotalLength;
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < fdpLayout.outerCircuit.length; i++) {
        const pt = fdpLayout.outerCircuit[i];
        const tangent = new THREE.Vector3(pt.tx, 0, pt.tz).normalize();
        const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
        this.samples.push({
          t: i / fdpLayout.outerCircuit.length,
          point: new THREE.Vector3(pt.x, pt.y, pt.z),
          tangent,
          right,
          curvature: pt.curvature,
          heading: pt.heading,
        });
        if (i % 4 === 0) {
          this.minimapPoints.push({ x: pt.x, z: pt.z });
        }
      }
      this.bounds = {
        minX: -FOUNDRY_FACILITY_HALF_X,
        maxX: FOUNDRY_FACILITY_HALF_X,
        minZ: -FOUNDRY_FACILITY_HALF_Z,
        maxZ: FOUNDRY_FACILITY_HALF_Z,
      };
      this.startFinishSampleIdx = fdpLayout.startFinishIdx;
      for (const cp of fdpLayout.clippingPoints) {
        this.clippingPoints.push({ x: cp.x, y: cp.y, z: cp.z, heading: cp.heading });
      }
      const built = buildFoundryDriftParkEnvironment(fdpLayout);
      this.group.add(built.group);
      this.disposables.push(...built.disposables);
      return;
    }

    if (this.isArena) {
      this.curve = new THREE.CatmullRomCurve3(levelDef.waypoints, true, 'centripetal', 0.15);
      this.totalLength = this.curve.getLength();
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < 40; i++) {
        const t = i / 40;
        const point = this.curve.getPointAt(t);
        const tangent = this.curve.getTangentAt(t).normalize();
        const flatTan = new THREE.Vector3(tangent.x, 0, tangent.z).normalize();
        const right = new THREE.Vector3().crossVectors(flatTan, up).normalize();
        this.samples.push({
          t,
          point,
          tangent,
          right,
          curvature: 0,
          heading: Math.atan2(flatTan.x, flatTan.z),
        });
        this.minimapPoints.push({ x: point.x, z: point.z });
      }
      this.bounds = {
        minX: -FOUNDRY_YARD_HALF_X,
        maxX: FOUNDRY_YARD_HALF_X,
        minZ: -FOUNDRY_YARD_HALF_Z,
        maxZ: FOUNDRY_YARD_HALF_Z,
      };
      this.startFinishSampleIdx = 0;
      this.buildArenaWorld(textures);
      return;
    }

    this.curve = new THREE.CatmullRomCurve3(levelDef.waypoints, true, 'centripetal', 0.45);
    this.totalLength = this.curve.getLength();

    const up = new THREE.Vector3(0, 1, 0);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i < this.sampleCount; i++) {
      const t = i / this.sampleCount;
      const point = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();
      const flatTan = new THREE.Vector3(tangent.x, 0, tangent.z).normalize();
      const right = new THREE.Vector3().crossVectors(flatTan, up).normalize();
      const heading = Math.atan2(flatTan.x, flatTan.z);

      this.samples.push({
        t,
        point,
        tangent,
        right,
        curvature: 0,
        heading,
      });

      if (i % 6 === 0) {
        this.minimapPoints.push({ x: point.x, z: point.z });
      }
      if (point.x < minX) minX = point.x;
      if (point.x > maxX) maxX = point.x;
      if (point.z < minZ) minZ = point.z;
      if (point.z > maxZ) maxZ = point.z;
    }

    this.bounds = { minX, maxX, minZ, maxZ };

    // Compute signed curvature
    const win = 8;
    const stepArc = (this.totalLength / this.sampleCount) * win * 2;
    for (let i = 0; i < this.sampleCount; i++) {
      const prev = this.samples[(i - win + this.sampleCount) % this.sampleCount];
      const next = this.samples[(i + win) % this.sampleCount];
      let dHeading = next.heading - prev.heading;
      while (dHeading > Math.PI) dHeading -= Math.PI * 2;
      while (dHeading < -Math.PI) dHeading += Math.PI * 2;
      const crossY = prev.tangent.z * next.tangent.x - prev.tangent.x * next.tangent.z;
      const sign = crossY >= 0 ? -1 : 1;
      this.samples[i].curvature = (sign * Math.abs(dHeading)) / Math.max(1, stepArc);
    }

    // Locate start/finish line sample (closest to (0, 0, 0))
    let bestStartIdx = 0;
    let bestStartDist = Infinity;
    for (let i = 0; i < this.sampleCount; i++) {
      const p = this.samples[i].point;
      const d = p.x * p.x + p.z * p.z;
      if (d < bestStartDist) {
        bestStartDist = d;
        bestStartIdx = i;
      }
    }
    this.startFinishSampleIdx = bestStartIdx;

    this.buildRoadSurface(textures);
    this.buildApexCurbs(textures);
    this.buildGuardrails(textures);
    this.buildChevronTurnSigns(textures);
    this.buildStartFinishGantry(textures);
    if (this.isDriftTrack) {
      const driftEnv = buildDriftTrackEnvironment(
        this.levelConfig.theme,
        this.samples,
        this.roadHalfWidth,
        this.guardrailOffset,
        this.group
      );
      this.clippingPoints.push(...driftEnv.clippingPoints);
      this.disposables.push(...driftEnv.disposables);
      this.nightEmissiveMats.push(...driftEnv.nightEmissiveMats);
    } else {
      this.buildTerrainAndWater(textures);
      this.buildScenicFoliageAndRocks();
      // Preserve clean circuit racing: only inject stunt ramps/rings/pads on Circuits 1-3 in explicit Trick mode.
      if (mode === 'trick') {
        this.buildTrackStunts();
      }
    }
  }

  public updateHorizon(playerZ: number): HorizonRegionSpec | null {
    if (!this.horizonPool) return null;
    return this.horizonPool.update(playerZ);
  }

  public getSampleByIndex(idx: number): TrackSample {
    const len = this.samples.length;
    const wrapped = ((idx % len) + len) % len;
    return this.samples[wrapped];
  }

  public getTrackInfoAt(x: number, z: number, hintIdx?: number): TrackQueryResult {
    if (this.isAdventure) {
      return {
        sampleIdx: 0,
        t: 0,
        point: new THREE.Vector3(0, 0, z),
        tangent: new THREE.Vector3(0, 0, -1),
        right: new THREE.Vector3(1, 0, 0),
        signedOffset: x,
        dist: Math.abs(x),
        surfaceY: 0,
        curvature: 0,
        heading: Math.PI,
      };
    }

    if (this.foundryDriftLayout) {
      const q = this.foundryDriftLayout.querySurface(x, z);
      const tx = Math.sin(q.heading);
      const tz = Math.cos(q.heading);
      const rx = -tz;
      const rz = tx;
      return {
        sampleIdx: 0,
        t: 0,
        point: new THREE.Vector3(q.nearestX, q.surfaceY, q.nearestZ),
        tangent: new THREE.Vector3(tx, 0, tz),
        right: new THREE.Vector3(rx, 0, rz),
        signedOffset: q.signedOffset,
        dist: q.inScoringZone ? Math.min(q.distFromCenter, this.roadHalfWidth * 0.5) : q.distFromCenter,
        surfaceY: q.surfaceY,
        curvature: q.curvature,
        heading: q.heading,
      };
    }

    if (this.isArena) {
      const s = this.samples[0];
      const stunt = this.getStuntSurfaceAt(x, z, 0);
      return {
        sampleIdx: 0,
        t: 0,
        point: new THREE.Vector3(x, stunt.surfaceY, z),
        tangent: s.tangent,
        right: s.right,
        signedOffset: 0,
        dist: 0,
        surfaceY: stunt.surfaceY,
        curvature: 0,
        heading: 0,
      };
    }

    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIdx !== undefined && hintIdx >= 0) {
      const windowRadius = 48;
      for (let offset = -windowRadius; offset <= windowRadius; offset++) {
        const idx = (hintIdx + offset + this.sampleCount) % this.sampleCount;
        const p = this.samples[idx].point;
        const dx = x - p.x;
        const dz = z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    if (bestDistSq > 42 * 42 || hintIdx === undefined) {
      bestDistSq = Infinity;
      for (let i = 0; i < this.sampleCount; i++) {
        const p = this.samples[i].point;
        const dx = x - p.x;
        const dz = z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    const s = this.samples[bestIdx];
    const dx = x - s.point.x;
    const dz = z - s.point.z;
    const signedOffset = dx * s.right.x + dz * s.right.z;
    const along = dx * s.tangent.x + dz * s.tangent.z;
    const dist = Math.abs(signedOffset);
    const surfaceY = s.point.y + along * s.tangent.y;

    return {
      sampleIdx: bestIdx,
      t: s.t,
      point: s.point,
      tangent: s.tangent,
      right: s.right,
      signedOffset,
      dist,
      surfaceY,
      curvature: s.curvature,
      heading: s.heading,
    };
  }

  private buildRoadSurface(textures: ProceduralTextures): void {
    const N = this.sampleCount;
    const roadPositions: number[] = [];
    const roadNormals: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];

    const shPositions: number[] = [];
    const shNormals: number[] = [];
    const shUvs: number[] = [];
    const shIndices: number[] = [];

    const segLength = this.totalLength / N;
    let accumDist = 0;

    for (let i = 0; i <= N; i++) {
      const s = this.samples[i % N];
      const vCoord = accumDist / 18;
      accumDist += segLength;

      const lx = s.point.x - s.right.x * this.roadHalfWidth;
      const lz = s.point.z - s.right.z * this.roadHalfWidth;
      const rx = s.point.x + s.right.x * this.roadHalfWidth;
      const rz = s.point.z + s.right.z * this.roadHalfWidth;

      roadPositions.push(lx, s.point.y + 0.02, lz);
      roadPositions.push(rx, s.point.y + 0.02, rz);
      roadNormals.push(0, 1, 0, 0, 1, 0);
      roadUvs.push(0, vCoord, 1, vCoord);

      const slx = s.point.x - s.right.x * this.shoulderHalfWidth;
      const slz = s.point.z - s.right.z * this.shoulderHalfWidth;
      const srx = s.point.x + s.right.x * this.shoulderHalfWidth;
      const srz = s.point.z + s.right.z * this.shoulderHalfWidth;

      shPositions.push(slx, s.point.y - 0.03, slz);
      shPositions.push(srx, s.point.y - 0.03, srz);
      shNormals.push(0, 1, 0, 0, 1, 0);
      shUvs.push(0, vCoord * 1.5, 2, vCoord * 1.5);

      if (i < N) {
        const b = i * 2;
        roadIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        shIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNormals, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);
    roadGeo.computeVertexNormals();

    const roadMat = new THREE.MeshStandardMaterial({
      map: textures.asphaltMap,
      normalMap: textures.asphaltNormalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: textures.asphaltRoughnessMap,
      roughness: 0.80,
      metalness: 0.05,
      envMapIntensity: 0.58,
    });

    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);

    // Subtle dark rubber racing-line wear hugging the outer-to-apex line along sweeping curves
    const rubberPositions: number[] = [];
    const rubberUvs: number[] = [];
    const rubberIndices: number[] = [];
    const lineHalfW = 1.65;
    let rDist = 0;
    for (let i = 0; i <= N; i++) {
      const s = this.samples[i % N];
      const curvBias = THREE.MathUtils.clamp(s.curvature * 140, -1, 1);
      const centerOffset = curvBias * (this.roadHalfWidth * 0.42);
      const rv = rDist / 8;
      rDist += segLength;

      const lx = s.point.x + s.right.x * (centerOffset - lineHalfW);
      const lz = s.point.z + s.right.z * (centerOffset - lineHalfW);
      const rx = s.point.x + s.right.x * (centerOffset + lineHalfW);
      const rz = s.point.z + s.right.z * (centerOffset + lineHalfW);
      rubberPositions.push(lx, s.point.y + 0.026, lz);
      rubberPositions.push(rx, s.point.y + 0.026, rz);
      rubberUvs.push(0, rv, 1, rv);
      if (i < N) {
        const b = i * 2;
        rubberIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const rubberGeo = new THREE.BufferGeometry();
    rubberGeo.setAttribute('position', new THREE.Float32BufferAttribute(rubberPositions, 3));
    rubberGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rubberUvs, 2));
    rubberGeo.setIndex(rubberIndices);
    rubberGeo.computeVertexNormals();
    const rubberMat = new THREE.MeshBasicMaterial({
      map: textures.skidMarkMap,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const rubberMesh = new THREE.Mesh(rubberGeo, rubberMat);
    this.group.add(rubberMesh);
    this.disposables.push(rubberGeo, rubberMat);

    const shGeo = new THREE.BufferGeometry();
    shGeo.setAttribute('position', new THREE.Float32BufferAttribute(shPositions, 3));
    shGeo.setAttribute('normal', new THREE.Float32BufferAttribute(shNormals, 3));
    shGeo.setAttribute('uv', new THREE.Float32BufferAttribute(shUvs, 2));
    shGeo.setIndex(shIndices);
    shGeo.computeVertexNormals();

    const shMat = new THREE.MeshStandardMaterial({
      map: textures.shoulderMap,
      roughness: 0.94,
      metalness: 0.02,
      envMapIntensity: 0.3,
    });
    const shMesh = new THREE.Mesh(shGeo, shMat);
    shMesh.receiveShadow = true;
    this.group.add(shMesh);

    this.disposables.push(roadGeo, roadMat, shGeo, shMat);
  }

  private buildApexCurbs(textures: ProceduralTextures): void {
    const N = this.sampleCount;
    const curbThreshold = 0.0065;
    const curbWidth = 1.4;

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let vertOffset = 0;

    const addCurbRun = (startIdx: number, endIdx: number, sideSign: number) => {
      const len = endIdx - startIdx;
      if (len < 6) return;
      let vAcc = 0;
      for (let k = 0; k <= len; k++) {
        const s = this.samples[(startIdx + k) % N];
        const innerOff = sideSign * (this.roadHalfWidth - 0.15);
        const outerOff = sideSign * (this.roadHalfWidth + curbWidth);
        const ix = s.point.x + s.right.x * innerOff;
        const iz = s.point.z + s.right.z * innerOff;
        const ox = s.point.x + s.right.x * outerOff;
        const oz = s.point.z + s.right.z * outerOff;

        if (sideSign > 0) {
          positions.push(ix, s.point.y + 0.045, iz);
          positions.push(ox, s.point.y + 0.085, oz);
        } else {
          positions.push(ox, s.point.y + 0.085, oz);
          positions.push(ix, s.point.y + 0.045, iz);
        }
        normals.push(0, 1, 0, 0, 1, 0);
        uvs.push(0, vAcc, 1, vAcc);
        vAcc += 0.45;

        if (k < len) {
          const b = vertOffset + k * 2;
          indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
      vertOffset += (len + 1) * 2;
    };

    let runStart = -1;
    let runSign = 0;
    for (let i = 0; i < N; i++) {
      const c = this.samples[i].curvature;
      const active = Math.abs(c) > curbThreshold;
      const sign = c >= 0 ? 1 : -1;
      if (active && runStart === -1) {
        runStart = i;
        runSign = sign;
      } else if ((!active || sign !== runSign) && runStart !== -1) {
        addCurbRun(Math.max(0, runStart - 4), Math.min(N - 1, i + 4), runSign);
        addCurbRun(Math.max(0, runStart - 2), Math.min(N - 1, i + 6), -runSign);
        runStart = active ? i : -1;
        runSign = sign;
      }
    }
    if (runStart !== -1) {
      addCurbRun(runStart, N - 1, runSign);
      addCurbRun(runStart, N - 1, -runSign);
    }

    if (positions.length > 0) {
      const curbGeo = new THREE.BufferGeometry();
      curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      curbGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      curbGeo.setIndex(indices);
      curbGeo.computeVertexNormals();

      const curbMat = new THREE.MeshStandardMaterial({
        map: textures.curbMap,
        roughness: 0.82,
        metalness: 0.02,
        envMapIntensity: 0.35,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });

      const curbMesh = new THREE.Mesh(curbGeo, curbMat);
      curbMesh.receiveShadow = true;
      this.group.add(curbMesh);
      this.disposables.push(curbGeo, curbMat);
    }
  }

  private buildGuardrails(textures: ProceduralTextures): void {
    const N = this.sampleCount;
    const step = 4;
    const count = Math.floor(N / step);
    const segLen = (this.totalLength / N) * step;

    // 4-point corrugated W-beam cross-section for authentic steel highlight ribs
    const profile: Array<{ y: number; inset: number; v: number }> = [
      { y: 0.36, inset: 0.0,  v: 0.0 },
      { y: 0.54, inset: 0.08, v: 0.30 },
      { y: 0.72, inset: -0.02, v: 0.62 },
      { y: 0.90, inset: 0.06, v: 1.0 },
    ];
    const pLen = profile.length;

    const railPositions: number[] = [];
    const railNormals: number[] = [];
    const railUvs: number[] = [];
    const railIndices: number[] = [];
    let vOff = 0;

    for (const side of [-1, 1]) {
      for (let k = 0; k <= count; k++) {
        const s = this.samples[(k * step) % N];
        const u = (k * segLen) / 6.0;
        const nx = -s.right.x * side;
        const nz = -s.right.z * side;
        for (let p = 0; p < pLen; p++) {
          const prof = profile[p];
          const off = side * (this.guardrailOffset - prof.inset);
          const rx = s.point.x + s.right.x * off;
          const rz = s.point.z + s.right.z * off;
          railPositions.push(rx, s.point.y + prof.y, rz);
          // Slight vertical normal tilt across corrugated ribs so steel catches golden-hour sun
          const ny = p === 1 ? 0.25 : p === 2 ? -0.22 : 0.12;
          const nLen = Math.hypot(nx, ny, nz);
          railNormals.push(nx / nLen, ny / nLen, nz / nLen);
          railUvs.push(u, prof.v);
        }

        if (k < count) {
          for (let p = 0; p < pLen - 1; p++) {
            const b = vOff + k * pLen + p;
            if (side === 1) {
              railIndices.push(b, b + pLen, b + 1, b + 1, b + pLen, b + pLen + 1);
            } else {
              railIndices.push(b, b + 1, b + pLen, b + 1, b + pLen + 1, b + pLen);
            }
          }
        }
      }
      vOff += (count + 1) * pLen;
    }

    const railGeo = new THREE.BufferGeometry();
    railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPositions, 3));
    railGeo.setAttribute('normal', new THREE.Float32BufferAttribute(railNormals, 3));
    railGeo.setAttribute('uv', new THREE.Float32BufferAttribute(railUvs, 2));
    railGeo.setIndex(railIndices);

    const railMat = new THREE.MeshStandardMaterial({
      color: 0xa4adb8,
      map: textures.guardrailMap,
      metalness: 0.82,
      roughness: 0.3,
      envMapIntensity: 1.05,
      side: THREE.DoubleSide,
    });
    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    this.group.add(railMesh);

    const postGeo = new THREE.BoxGeometry(0.16, 1.08, 0.16);
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x6f7882,
      metalness: 0.72,
      roughness: 0.44,
      envMapIntensity: 0.65,
    });
    const postCount = count * 2;
    const posts = new THREE.InstancedMesh(postGeo, postMat, postCount);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const side of [-1, 1]) {
      for (let k = 0; k < count; k++) {
        const s = this.samples[(k * step) % N];
        const px = s.point.x + s.right.x * (side * (this.guardrailOffset + 0.16));
        const pz = s.point.z + s.right.z * (side * (this.guardrailOffset + 0.16));
        dummy.position.set(px, s.point.y + 0.44, pz);
        dummy.rotation.set(0, s.heading, 0);
        dummy.updateMatrix();
        posts.setMatrixAt(idx++, dummy.matrix);
      }
    }
    posts.instanceMatrix.needsUpdate = true;
    posts.computeBoundingSphere();
    this.group.add(posts);

    this.disposables.push(railGeo, railMat, postGeo, postMat);
  }

  private buildChevronTurnSigns(textures: ProceduralTextures): void {
    const N = this.sampleCount;
    const sharpThreshold = this.levelConfig.id === 1 ? 0.0085 : 0.0135;
    let inCorner = false;
    let peakIdx = 0;
    let peakVal = 0;
    let cornerStart = 0;

    const signGeo = new THREE.PlaneGeometry(4.4, 2.2);
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.11, 2.6, 8);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });

    const signMatRight = new THREE.MeshStandardMaterial({
      map: textures.chevronSignRightMap,
      emissiveMap: textures.chevronSignRightMap,
      emissive: new THREE.Color(0xd99b0e),
      emissiveIntensity: 0.62,
      roughness: 0.48,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });

    const signMatLeft = new THREE.MeshStandardMaterial({
      map: textures.chevronSignLeftMap,
      emissiveMap: textures.chevronSignLeftMap,
      emissive: new THREE.Color(0xd99b0e),
      emissiveIntensity: 0.62,
      roughness: 0.48,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    this.nightEmissiveMats.push(
      { mat: signMatRight, day: 0.62, night: 2.3 },
      { mat: signMatLeft, day: 0.62, night: 2.3 }
    );

    const placeSignBoard = (sampleIdx: number, dir: 'left' | 'right') => {
      const s = this.samples[(sampleIdx + N) % N];
      const outerSide = dir === 'right' ? -1 : 1;
      const ox = s.point.x + s.right.x * (outerSide * (this.guardrailOffset + 1.2));
      const oz = s.point.z + s.right.z * (outerSide * (this.guardrailOffset + 1.2));

      const signGroup = new THREE.Group();
      signGroup.position.set(ox, s.point.y, oz);
      signGroup.rotation.y = Math.atan2(-s.tangent.x, -s.tangent.z);

      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 1.3;
      pole.castShadow = true;
      signGroup.add(pole);

      const board = new THREE.Mesh(signGeo, dir === 'right' ? signMatRight : signMatLeft);
      board.position.y = 2.65;
      signGroup.add(board);

      this.group.add(signGroup);
    };

    for (let i = 0; i < N; i++) {
      const c = this.samples[i].curvature;
      const absC = Math.abs(c);
      if (absC > sharpThreshold) {
        if (!inCorner) {
          inCorner = true;
          cornerStart = i;
          peakIdx = i;
          peakVal = absC;
        } else if (absC > peakVal) {
          peakVal = absC;
          peakIdx = i;
        }
      } else if (inCorner) {
        inCorner = false;
        const dir: 'left' | 'right' = this.samples[peakIdx].curvature >= 0 ? 'right' : 'left';
        this.cornerMarkers.push({
          t: this.samples[cornerStart].t,
          direction: dir,
          severity: peakVal,
        });

        placeSignBoard(cornerStart - 10, dir);
        placeSignBoard(Math.floor((cornerStart + peakIdx) * 0.5), dir);
        placeSignBoard(peakIdx + 6, dir);
      }
    }

    this.disposables.push(signGeo, poleGeo, poleMat, signMatRight, signMatLeft);
  }

  private buildStartFinishGantry(textures: ProceduralTextures): void {
    const s = this.samples[this.startFinishSampleIdx];
    const gantry = new THREE.Group();
    gantry.position.copy(s.point);
    gantry.rotation.y = s.heading;

    const stripGeo = new THREE.PlaneGeometry(this.roadHalfWidth * 2, 4.5);
    stripGeo.rotateX(-Math.PI / 2);
    const stripMat = new THREE.MeshStandardMaterial({
      map: textures.checkeredMap,
      roughness: 0.6,
      metalness: 0.08,
      envMapIntensity: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.y = 0.04;
    strip.receiveShadow = true;
    gantry.add(strip);

    const pillarGeo = new THREE.BoxGeometry(0.9, 8.2, 0.9);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 });
    const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
    leftPillar.position.set(-this.roadHalfWidth - 2.0, 4.1, 0);
    leftPillar.castShadow = true;
    const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
    rightPillar.position.set(this.roadHalfWidth + 2.0, 4.1, 0);
    rightPillar.castShadow = true;
    gantry.add(leftPillar, rightPillar);

    const beamGeo = new THREE.BoxGeometry((this.roadHalfWidth + 2.5) * 2, 1.8, 1.1);
    const beamMat = new THREE.MeshStandardMaterial({
      map: textures.checkeredMap,
      roughness: 0.5,
      metalness: 0.2,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 7.6, 0);
    beam.castShadow = true;
    gantry.add(beam);

    const lightGeo = new THREE.BoxGeometry(1.1, 0.32, 0.15);
    const lightMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.8,
    });
    for (const lx of [-5.5, -2.0, 2.0, 5.5]) {
      const l1 = new THREE.Mesh(lightGeo, lightMat);
      l1.position.set(lx, 6.5, 0.6);
      const l2 = new THREE.Mesh(lightGeo, lightMat);
      l2.position.set(lx, 6.5, -0.6);
      gantry.add(l1, l2);
    }

    this.group.add(gantry);
    this.disposables.push(stripGeo, stripMat, pillarGeo, pillarMat, beamGeo, beamMat, lightGeo, lightMat);
  }

  private buildTerrainAndWater(textures: ProceduralTextures): void {
    const width = 1220;
    const depth = 1180;
    const centerX = (this.bounds.minX + this.bounds.maxX) * 0.5;
    const centerZ = (this.bounds.minZ + this.bounds.maxZ) * 0.5;
    const segX = 148;
    const segZ = 148;

    const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    geo.translate(centerX, 0, centerZ);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const coarseCount = 300;
    const coarsePts: THREE.Vector3[] = [];
    for (let i = 0; i < coarseCount; i++) {
      coarsePts.push(this.samples[i * 4].point);
    }

    const theme = this.levelConfig.theme;
    const colOlive = new THREE.Color(
      theme === 'canyon' ? 0x8f5b3f : theme === 'coastal' ? 0x48593a : 0x3e5237
    );
    const colDryGrass = new THREE.Color(
      theme === 'canyon' ? 0xaa734c : theme === 'coastal' ? 0x6e6a49 : 0x63654a
    );
    const colDirt = new THREE.Color(theme === 'canyon' ? 0x7a4b32 : 0x6b5c49);
    const colRock = new THREE.Color(
      theme === 'canyon' ? 0x8c6751 : 0x66615a
    );
    const colPeak = new THREE.Color(
      theme === 'canyon' ? 0xc2987c : theme === 'coastal' ? 0x858077 : 0xb5bec8
    );
    const tmpCol = new THREE.Color();

    const clearRadius = this.guardrailOffset + 2.5;
    const blendRadius = clearRadius + 24;

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);

      let minD2 = Infinity;
      let nearestY = 0;
      for (let j = 0; j < coarseCount; j++) {
        const p = coarsePts[j];
        const dx = vx - p.x;
        const dz = vz - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < minD2) {
          minD2 = d2;
          nearestY = p.y;
        }
      }
      const dist = Math.sqrt(minD2);

      const finalY = this.computeTerrainY(vx, vz, dist, nearestY, clearRadius, blendRadius);
      pos.setY(i, finalY);

      // Multi-tone natural patch noise blending earthy olive, dry grass & rocky grey-brown
      const nGrass = Math.sin(vx * 0.036 + Math.cos(vz * 0.029) * 2.2) * 0.5 + 0.5;
      const nRock = Math.sin(vx * 0.052 - vz * 0.044) * Math.cos(vx * 0.021 + vz * 0.031) * 0.5 + 0.5;
      tmpCol.copy(colOlive).lerp(colDryGrass, nGrass * 0.72);
      const rockMix = Math.max(0, (nRock - 0.52) * 1.9) * (finalY > 6 ? 1.0 : 0.45);
      tmpCol.lerp(colRock, Math.min(0.85, rockMix));

      if (dist < clearRadius + 6) {
        tmpCol.lerp(colDirt, 1.0 - Math.max(0, (dist - clearRadius + 1) / 7));
      } else if (finalY > 24) {
        tmpCol.lerp(colRock, 0.45).lerp(colPeak, Math.min(0.65, (finalY - 24) / 16));
      }
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    // Slope-aware rock exposure: steep coastal hillsides show weathered grey-brown rock strata
    const normAttr = geo.attributes.normal as THREE.BufferAttribute;
    const colAttr = geo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const ny = normAttr.getY(i);
      if (ny < 0.90) {
        const slopeRock = Math.min(0.82, ((0.90 - ny) / 0.28) * 0.85);
        tmpCol.setRGB(colAttr.getX(i), colAttr.getY(i), colAttr.getZ(i));
        tmpCol.lerp(colRock, slopeRock);
        colAttr.setXYZ(i, tmpCol.r, tmpCol.g, tmpCol.b);
      }
    }
    colAttr.needsUpdate = true;

    const terrainMat = new THREE.MeshStandardMaterial({
      map: textures.grassDirtMap,
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.02,
      envMapIntensity: 0.26,
    });
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    this.group.add(terrain);

    // Bake a lightweight 128x128 shoreline depth/height map directly from computeTerrainY
    const shoreRes = 128;
    const waterY = -4.5;
    const shoreData = new Uint8Array(shoreRes * shoreRes * 4);
    for (let iz = 0; iz < shoreRes; iz++) {
      const vz = centerZ - depth * 0.5 + (iz / (shoreRes - 1)) * depth;
      for (let ix = 0; ix < shoreRes; ix++) {
        const vx = centerX - width * 0.5 + (ix / (shoreRes - 1)) * width;
        let minD2 = Infinity;
        let nearestY = 0;
        for (let j = 0; j < coarseCount; j += 2) {
          const p = coarsePts[j];
          const dx = vx - p.x;
          const dz = vz - p.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < minD2) {
            minD2 = d2;
            nearestY = p.y;
          }
        }
        const h = this.computeTerrainY(vx, vz, Math.sqrt(minD2), nearestY, clearRadius, blendRadius);
        // Encode [-6m .. +6m] relative to waterY into [0..255] so 0.5 is the exact waterline
        const norm = THREE.MathUtils.clamp((h - (waterY - 6.0)) / 12.0, 0, 1);
        const byte = Math.round(norm * 255);
        const idx = (iz * shoreRes + ix) * 4;
        shoreData[idx] = byte;
        shoreData[idx + 1] = byte;
        shoreData[idx + 2] = byte;
        shoreData[idx + 3] = 255;
      }
    }
    const shoreTex = new THREE.DataTexture(shoreData, shoreRes, shoreRes, THREE.RGBAFormat);
    shoreTex.wrapS = THREE.ClampToEdgeWrapping;
    shoreTex.wrapT = THREE.ClampToEdgeWrapping;
    shoreTex.minFilter = THREE.LinearFilter;
    shoreTex.magFilter = THREE.LinearFilter;
    shoreTex.flipY = false;
    shoreTex.needsUpdate = true;

    const waterGeo = new THREE.PlaneGeometry(2400, 2400, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);

    const fogHexDay = theme === 'canyon' ? 0xdcc5b0 : theme === 'alpine' ? 0xd8d2c8 : 0xdcd4c6;
    const fogDensDay = theme === 'canyon' ? 0.0040 : theme === 'alpine' ? 0.0042 : 0.0045;
    const oceanUniforms = {
      uTime: { value: 0 },
      uNight: { value: this.isNightMode ? 1.0 : 0.0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.28, 0.78).normalize() },
      uDeepColorDay: { value: new THREE.Color(theme === 'canyon' ? 0x0b3140 : 0x041a2c) },
      uShallowColorDay: { value: new THREE.Color(theme === 'canyon' ? 0x134a5c : 0x0b364a) },
      uSkyReflectDay: { value: new THREE.Color(theme === 'canyon' ? 0x627fa0 : 0x3b638a) },
      uFogColorDay: { value: new THREE.Color(fogHexDay) },
      uFogDensityDay: { value: fogDensDay },
      uFogColorNight: { value: new THREE.Color(0x0c1322) },
      uFogDensityNight: { value: fogDensDay * 1.15 },
      uShoreMap: { value: shoreTex },
      uTerrainBounds: { value: new THREE.Vector4(centerX - width * 0.5, centerZ - depth * 0.5, width, depth) },
    };
    this.oceanUniforms = oceanUniforms;

    const waterMat = new THREE.ShaderMaterial({
      uniforms: oceanUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uNight;
        uniform vec3 uSunDir;
        uniform vec3 uDeepColorDay;
        uniform vec3 uShallowColorDay;
        uniform vec3 uSkyReflectDay;
        uniform vec3 uFogColorDay;
        uniform float uFogDensityDay;
        uniform vec3 uFogColorNight;
        uniform float uFogDensityNight;
        uniform sampler2D uShoreMap;
        uniform vec4 uTerrainBounds;
        varying vec3 vWorldPos;

        // Analytical multi-octave directional wave derivatives (fast, crisp, zero aliasing)
        vec3 waveNormal(vec2 p, float t, float detailFade) {
          float dhx = 0.0;
          float dhz = 0.0;

          // Octave 1: long coastal swell
          vec2 d1 = vec2(0.82, 0.57);
          float ph1 = dot(p, d1) * 0.088 + t * 0.92;
          float s1 = cos(ph1) * 0.14 * 0.088;
          dhx += d1.x * s1; dhz += d1.y * s1;

          // Octave 2: cross wind chop
          vec2 d2 = vec2(-0.54, 0.84);
          float ph2 = dot(p, d2) * 0.215 - t * 1.48;
          float s2 = cos(ph2) * 0.11 * 0.215;
          dhx += d2.x * s2; dhz += d2.y * s2;

          // Octave 3: medium ripple
          vec2 d3 = vec2(0.36, -0.93);
          float ph3 = dot(p, d3) * 0.49 + t * 2.10;
          float s3 = cos(ph3) * 0.075 * 0.49 * mix(0.35, 1.0, detailFade);
          dhx += d3.x * s3; dhz += d3.y * s3;

          // Octave 4: fine capillary wind chop for broken moon/sun glitter
          vec2 d4 = vec2(-0.91, -0.41);
          float ph4 = dot(p, d4) * 1.04 - t * 2.65;
          float s4 = cos(ph4) * 0.042 * 1.04 * detailFade;
          dhx += d4.x * s4; dhz += d4.y * s4;

          return normalize(vec3(-dhx * 1.65, 1.0, -dhz * 1.65));
        }

        void main() {
          vec3 toCam = cameraPosition - vWorldPos;
          float camDist = length(toCam);
          vec3 V = toCam / max(camDist, 0.001);
          vec3 L = normalize(uSunDir);

          // Attenuate finest ripples smoothly over distance to keep horizon noise-free on mobile
          float detailFade = 1.0 - smoothstep(120.0, 560.0, camDist);
          vec3 N = waveNormal(vWorldPos.xz, uTime, detailFade);

          // Terrain-accurate shoreline depth & darkening
          vec2 sUv = (vWorldPos.xz - uTerrainBounds.xy) / uTerrainBounds.zw;
          float inside = step(0.0, sUv.x) * step(sUv.x, 1.0) * step(0.0, sUv.y) * step(sUv.y, 1.0);
          float hNorm = mix(0.0, texture2D(uShoreMap, clamp(sUv, 0.0, 1.0)).r, inside);
          // hNorm: 0.0 = 6m+ deep, 0.5 = shoreline waterline, >0.5 = under cliff/sand
          float shallow = smoothstep(0.18, 0.52, hNorm);
          float shoreEdge = smoothstep(0.39, 0.50, hNorm) * (1.0 - smoothstep(0.51, 0.58, hNorm));

          // Subtle animated wind-lapped surf foam hugging the coastline
          float lap = sin(vWorldPos.x * 0.14 + vWorldPos.z * 0.11 - uTime * 2.1 + hNorm * 22.0);
          float foamNoise = 0.5 + 0.5 * sin(vWorldPos.x * 0.55 - vWorldPos.z * 0.43 + uTime * 1.3);
          float foam = shoreEdge * smoothstep(0.12, 0.72, 0.55 + 0.45 * lap * foamNoise);

          // Low dark deep-navy base albedo (much darker at night)
          vec3 deepCol = mix(uDeepColorDay, vec3(0.003, 0.011, 0.026), uNight);
          vec3 shallowCol = mix(uShallowColorDay, vec3(0.002, 0.009, 0.021), uNight);
          vec3 waterCol = mix(deepCol, shallowCol, shallow * 0.82);

          // Darken very near the coast edge for wet rock/cliff grounding
          float coastAO = mix(1.0, 0.56, smoothstep(0.42, 0.53, hNorm));
          waterCol *= coastAO;

          // Physical Schlick Fresnel grazing sky reflection
          float ndv = max(dot(N, V), 0.0);
          float fresnel = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
          vec3 skyCol = mix(uSkyReflectDay, vec3(0.036, 0.072, 0.142), uNight);
          // Slight subtle horizon brightening along sky reflection angle
          vec3 R = reflect(-V, N);
          skyCol *= (0.72 + 0.42 * (1.0 - clamp(R.y, 0.0, 1.0)));
          vec3 col = mix(waterCol, skyCol, clamp(fresnel * mix(0.68, 0.82, uNight), 0.0, 0.86));

          // Stretched wind-chopped moon/sun specular path aligned with light azimuth (no round soft blob)
          vec3 H = normalize(L + V);
          float nh = max(dot(N, H), 0.0);
          vec2 lDirXZ = normalize(L.xz + vec2(0.0001));
          vec2 lPerpXZ = vec2(-lDirXZ.y, lDirXZ.x);
          // Compare reflected ray azimuth & elevation against the moon/sun vector perturbed by ripples
          vec2 rXZ = normalize(R.xz + vec2(0.0001));
          float fwd = smoothstep(0.15, 0.65, dot(rXZ, lDirXZ));
          float azErr = dot(rXZ, lPerpXZ);
          float elErr = R.y - L.y * 0.85;
          float pathWidth = fwd * exp(-(azErr * azErr) / 0.0065) * exp(-(elErr * elErr) / 0.14);
          // Break the reflection ribbon into crisp wind-chopped horizontal shimmer glints
          float chop = smoothstep(0.18, 0.88, 0.5 + 0.5 * sin(dot(vWorldPos.xz, lDirXZ * 0.65 + lPerpXZ * 0.25) - uTime * 2.8 + N.x * 5.0));
          float micro = pow(nh, mix(220.0, 340.0, uNight)) * mix(1.15, 0.95, uNight);
          float specMask = (pathWidth * (0.34 * chop + 0.10) + micro) * smoothstep(0.0, 0.12, max(R.y, 0.0)) * smoothstep(0.0, 0.14, L.y);
          vec3 specCol = mix(vec3(1.0, 0.90, 0.72), vec3(0.68, 0.82, 1.0), uNight);
          col += specCol * specMask * mix(0.88, 0.76, uNight) * (1.0 - foam * 0.65);

          // Delicate shoreline surf foam (muted blue-white under moonlight)
          vec3 foamCol = mix(vec3(0.78, 0.85, 0.90), vec3(0.14, 0.21, 0.31), uNight);
          col = mix(col, foamCol, foam * mix(0.44, 0.36, uNight));

          // Seamless exponential horizon fog matched to scene FogExp2
          vec3 fogCol = mix(uFogColorDay, uFogColorNight, uNight);
          float fogDens = mix(uFogDensityDay, uFogDensityNight, uNight);
          float fogFactor = 1.0 - exp(-(camDist * camDist) * (fogDens * fogDens));
          col = mix(col, fogCol, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.set(centerX, waterY, centerZ);
    this.group.add(water);

    this.disposables.push(geo, terrainMat, shoreTex, waterGeo, waterMat);
  }

  private computeTerrainY(
    vx: number,
    vz: number,
    dist: number,
    nearestY: number,
    clearRadius: number,
    blendRadius: number
  ): number {
    const theme = this.levelConfig.theme;
    const ridgeNoise =
      Math.sin(vx * 0.015) * Math.cos(vz * 0.014) * 14 +
      Math.sin(vx * 0.032 + vz * 0.024) * 6 +
      Math.cos(vx * 0.008 - vz * 0.011) * 18;

    const mountainBias =
      theme === 'coastal'
        ? Math.max(0, -vz * 0.045 + 4)
        : theme === 'canyon'
          ? Math.abs(Math.sin(vx * 0.012 + vz * 0.01)) * 22
          : Math.max(0, vx * 0.06 - vz * 0.08 + 8);

    const coastalDrop =
      theme === 'coastal' && vz > 160
        ? -10
        : vx < -80 && vz > 220
          ? -12
          : vz > 330
            ? -10
            : 0;

    const naturalY = Math.max(-8, ridgeNoise * 0.72 + mountainBias * 0.85 + coastalDrop);

    if (dist < clearRadius) {
      return nearestY - 0.28;
    }
    if (dist < blendRadius) {
      const blend = (dist - clearRadius) / (blendRadius - clearRadius);
      const smooth = blend * blend * (3 - 2 * blend);
      return THREE.MathUtils.lerp(nearestY - 0.2, naturalY, smooth);
    }
    return naturalY;
  }

  private buildScenicFoliageAndRocks(): void {
    const isCanyon = this.levelConfig.theme === 'canyon';
    const propCount = 290;

    // Helper: slightly jitter cone rims so pine tiers look organic, never sterile geometric cones
    const makeIrregularCone = (radius: number, height: number, radialSegs: number, translateY: number, seedOffset: number) => {
      const g = new THREE.ConeGeometry(radius, height, radialSegs, 2);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const r = Math.hypot(x, z);
        if (r > 0.05) {
          const ang = Math.atan2(z, x);
          const jitter = 0.86 + Math.abs(Math.sin(ang * 3.0 + seedOffset + y * 1.4)) * 0.26;
          const droop = -Math.sin(ang * 4.0 + seedOffset) * 0.14 * (r / radius);
          p.setXYZ(i, x * jitter, y + droop, z * jitter);
        }
      }
      g.translate(0, translateY, 0);
      g.computeVertexNormals();
      return g;
    };

    const trunkGeo = isCanyon
      ? new THREE.DodecahedronGeometry(1.5, 0)
      : new THREE.CylinderGeometry(0.20, 0.44, 3.0, 8);
    trunkGeo.translate(0, isCanyon ? 0.95 : 1.5, 0);

    const trunkMat = new THREE.MeshStandardMaterial({
      color: isCanyon ? 0x8a5236 : 0x4b3829,
      roughness: 0.95,
    });

    // 4 staggered organic foliage tiers for natural coastal pines
    const tier1Geo = isCanyon
      ? new THREE.DodecahedronGeometry(1.05, 0)
      : makeIrregularCone(2.75, 3.0, 9, 3.1, 0.4);
    const tier2Geo = isCanyon
      ? new THREE.DodecahedronGeometry(0.78, 0)
      : makeIrregularCone(2.2, 2.8, 9, 4.75, 1.9);
    const tier3Geo = isCanyon
      ? new THREE.DodecahedronGeometry(0.55, 0)
      : makeIrregularCone(1.62, 2.5, 8, 6.25, 3.2);
    const tier4Geo = isCanyon
      ? new THREE.DodecahedronGeometry(0.42, 0)
      : makeIrregularCone(1.02, 2.15, 7, 7.6, 4.7);

    const tier1Mat = new THREE.MeshStandardMaterial({
      color: isCanyon ? 0x9b5a3c : 0x2d482f,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.4,
    });
    const tier2Mat = new THREE.MeshStandardMaterial({
      color: isCanyon ? 0x6c7c48 : 0x375536,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.42,
    });
    const tier3Mat = new THREE.MeshStandardMaterial({
      color: isCanyon ? 0x8f6b47 : 0x314e32,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.44,
    });
    const tier4Mat = new THREE.MeshStandardMaterial({
      color: isCanyon ? 0x7c6344 : 0x3d5c3b,
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 0.46,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, propCount);
    const tier1 = new THREE.InstancedMesh(tier1Geo, tier1Mat, propCount);
    const tier2 = new THREE.InstancedMesh(tier2Geo, tier2Mat, propCount);
    const tier3 = new THREE.InstancedMesh(tier3Geo, tier3Mat, propCount);
    const tier4 = new THREE.InstancedMesh(tier4Geo, tier4Mat, propCount);
    trunks.castShadow = true;
    tier1.castShadow = true;
    tier2.castShadow = true;
    tier3.castShadow = true;
    tier4.castShadow = true;
    tier1.receiveShadow = true;
    tier2.receiveShadow = true;

    // Grounded hillside coastal boulders for natural perimeter detail
    const rockCount = 72;
    const rockGeo = new THREE.DodecahedronGeometry(1.4, 1);
    const rPos = rockGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < rPos.count; i++) {
      const rx = rPos.getX(i);
      const ry = rPos.getY(i);
      const rz = rPos.getZ(i);
      const n = 0.82 + Math.abs(Math.sin(rx * 1.9 + rz * 2.1 + ry * 1.5)) * 0.34;
      rPos.setXYZ(i, rx * n * 1.18, ry * n * 0.68, rz * n);
    }
    rockGeo.computeVertexNormals();
    const rockMat = new THREE.MeshStandardMaterial({
      color: isCanyon ? 0x8b624c : 0x6a655e,
      roughness: 0.94,
      metalness: 0.04,
      envMapIntensity: 0.32,
    });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rocks.castShadow = true;
    rocks.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const tierDummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const paletteMuted = [0x354d33, 0x425638, 0x2f472f, 0x48593a, 0x3b4e34];
    let placed = 0;
    let seed = 1337 + this.levelConfig.id * 97;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const clearRadius = this.guardrailOffset + 2.5;
    const blendRadius = clearRadius + 24;

    let attempts = 0;
    while (placed < propCount && attempts < 3600) {
      attempts++;
      const s = this.samples[Math.floor(rand() * this.sampleCount)];
      const side = rand() > 0.5 ? 1 : -1;
      const offset = this.guardrailOffset + 6.5 + rand() * 82;
      const tx = s.point.x + s.right.x * (side * offset);
      const tz = s.point.z + s.right.z * (side * offset);

      const info = this.getTrackInfoAt(tx, tz);
      if (info.dist < this.guardrailOffset + 5.2) continue;

      const terrainY = this.computeTerrainY(tx, tz, info.dist, info.point.y, clearRadius, blendRadius);
      if (terrainY < -3.8) continue;

      const scaleXZ = isCanyon ? 0.95 + rand() * 1.45 : 0.72 + rand() * 0.78;
      const scaleY = scaleXZ * (0.85 + rand() * 0.62);
      const baseRot = rand() * Math.PI * 2;
      // Seat trees firmly into coastal slopes (y - 0.5) so nothing ever floats
      const baseY = terrainY - 0.5;

      dummy.position.set(tx, baseY, tz);
      dummy.rotation.set(0, baseRot, 0);
      dummy.scale.set(scaleXZ, scaleY, scaleXZ);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);

      const setTier = (mesh: THREE.InstancedMesh, rotOff: number, sMin: number, sSpan: number, yShift = 0) => {
        tierDummy.position.set(tx, baseY + yShift, tz);
        tierDummy.rotation.set((rand() - 0.5) * 0.05, baseRot + rotOff, (rand() - 0.5) * 0.05);
        tierDummy.scale.set(
          scaleXZ * (sMin + rand() * sSpan),
          scaleY * (sMin + rand() * sSpan),
          scaleXZ * (sMin + rand() * sSpan)
        );
        tierDummy.updateMatrix();
        mesh.setMatrixAt(placed, tierDummy.matrix);
      };

      setTier(tier1, 0.35, 0.92, 0.18);
      setTier(tier2, 1.15, 0.88, 0.22);
      setTier(tier3, 2.05, 0.86, 0.24, isCanyon ? 0 : 0);
      setTier(tier4, 2.95, 0.84, 0.26);

      if (isCanyon) {
        tint.setHSL(0.05 + (rand() - 0.5) * 0.03, 0.38, 0.36 + rand() * 0.12);
        tier1.setColorAt(placed, tint);
        tint.setHSL(0.22 + (rand() - 0.5) * 0.05, 0.26, 0.32 + rand() * 0.1);
        tier2.setColorAt(placed, tint);
        tint.setHSL(0.06 + (rand() - 0.5) * 0.03, 0.34, 0.38 + rand() * 0.1);
        tier3.setColorAt(placed, tint);
        tier4.setColorAt(placed, tint);
      } else {
        const baseColor = paletteMuted[Math.floor(rand() * paletteMuted.length)];
        tint.setHex(baseColor).offsetHSL((rand() - 0.5) * 0.02, -0.02 + rand() * 0.04, (rand() - 0.5) * 0.05);
        tier1.setColorAt(placed, tint);
        tint.setHex(0x3a5838).offsetHSL((rand() - 0.5) * 0.02, -0.02 + rand() * 0.04, (rand() - 0.5) * 0.05);
        tier2.setColorAt(placed, tint);
        tint.setHex(baseColor).offsetHSL(0.008, 0, 0.02 + rand() * 0.04);
        tier3.setColorAt(placed, tint);
        tint.setHex(0x48593a).offsetHSL((rand() - 0.5) * 0.015, 0, 0.02 + rand() * 0.04);
        tier4.setColorAt(placed, tint);
      }
      placed++;
    }

    let rocksPlaced = 0;
    let rAttempts = 0;
    while (rocksPlaced < rockCount && rAttempts < 900) {
      rAttempts++;
      const s = this.samples[Math.floor(rand() * this.sampleCount)];
      const side = rand() > 0.5 ? 1 : -1;
      const offset = this.guardrailOffset + 4.8 + rand() * 44;
      const rx = s.point.x + s.right.x * (side * offset);
      const rz = s.point.z + s.right.z * (side * offset);
      const info = this.getTrackInfoAt(rx, rz);
      if (info.dist < this.guardrailOffset + 3.8) continue;
      const ty = this.computeTerrainY(rx, rz, info.dist, info.point.y, clearRadius, blendRadius);
      if (ty < -4.2) continue;

      const rScale = 0.8 + rand() * 1.9;
      dummy.position.set(rx, ty - 0.48, rz);
      dummy.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
      dummy.scale.set(rScale * (0.9 + rand() * 0.5), rScale * (0.7 + rand() * 0.45), rScale);
      dummy.updateMatrix();
      rocks.setMatrixAt(rocksPlaced, dummy.matrix);
      tint.setHex(isCanyon ? 0x8b624c : 0x6a655e).offsetHSL(0, (rand() - 0.5) * 0.05, (rand() - 0.5) * 0.1);
      rocks.setColorAt(rocksPlaced, tint);
      rocksPlaced++;
    }

    for (const mesh of [trunks, tier1, tier2, tier3, tier4]) {
      mesh.count = placed;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.group.add(mesh);
    }
    rocks.count = rocksPlaced;
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    rocks.computeBoundingSphere();
    this.group.add(rocks);

    this.disposables.push(
      trunkGeo,
      trunkMat,
      tier1Geo,
      tier2Geo,
      tier3Geo,
      tier4Geo,
      tier1Mat,
      tier2Mat,
      tier3Mat,
      tier4Mat,
      rockGeo,
      rockMat
    );
  }

  /**
   * Queries ramp / banked bowl elevation at (x, z) so airborne launches and smooth landing physics stay exact.
   */
  public getStuntSurfaceAt(
    x: number,
    z: number,
    baseRoadY: number,
    maxCeilingY?: number
  ): StuntSurfaceQuery {
    if (this.isArena && this.foundryVisuals) {
      const ceiling = maxCeilingY ?? 120;
      const query = queryFoundrySurface(x, z, ceiling);
      if (query.surface) {
        const s = query.surface;
        const slopeMag = Math.hypot(s.sx, s.sz);
        const onRamp = s.kind === 'ramp' && slopeMag > 0.01;
        return {
          surfaceY: query.h,
          onRamp,
          rampSlope: onRamp ? slopeMag : 0,
          rampDirX: slopeMag > 0.01 ? s.sx / slopeMag : 0,
          rampDirZ: slopeMag > 0.01 ? s.sz / slopeMag : 1,
          inBowl: s.kind === 'bank',
          foundrySurface: s,
        };
      }
      return {
        surfaceY: baseRoadY,
        onRamp: false,
        rampSlope: 0,
        rampDirX: 0,
        rampDirZ: 1,
        inBowl: false,
      };
    }

    let surfaceY = baseRoadY;
    let onRamp = false;
    let rampSlope = 0;
    let rampDirX = 0;
    let rampDirZ = 1;
    let inBowl = false;

    for (let i = 0; i < this.stuntRamps.length; i++) {
      const r = this.stuntRamps[i];
      const dx = x - r.x;
      const dz = z - r.z;
      const along = dx * r.dirX + dz * r.dirZ;
      const across = dx * r.rightX + dz * r.rightZ;
      if (along >= 0 && along <= r.length && Math.abs(across) <= r.halfWidth) {
        const u = along / r.length;
        const h = r.y + r.height * Math.pow(u, r.curvePow);
        if (h >= surfaceY) {
          surfaceY = h;
          onRamp = true;
          rampSlope = (r.height * r.curvePow * Math.pow(Math.max(0.05, u), r.curvePow - 1)) / r.length;
          rampDirX = r.dirX;
          rampDirZ = r.dirZ;
        }
      }
    }

    if (this.bankBowl) {
      const b = this.bankBowl;
      const dx = x - b.cx;
      const dz = z - b.cz;
      const dist = Math.hypot(dx, dz);
      if (dist >= b.innerR && dist <= b.outerR) {
        let ang = Math.atan2(dz, dx);
        if (ang < 0) ang += Math.PI * 2;
        if (ang >= b.startAng && ang <= b.endAng) {
          const u = (dist - b.innerR) / (b.outerR - b.innerR);
          // Smooth end feather so cars enter and exit the curved bank seamlessly
          const edge = Math.min(1, (ang - b.startAng) / 0.22, (b.endAng - ang) / 0.22);
          const bowlY = b.maxH * Math.pow(u, 1.65) * edge;
          if (bowlY > surfaceY) {
            surfaceY = bowlY;
            inBowl = true;
          }
        }
      }
    }

    return { surfaceY, onRamp, rampSlope, rampDirX, rampDirZ, inBowl };
  }

  public updateFoundryDynamic(
    dt: number,
    elapsedTime: number,
    brokenIds: ReadonlySet<number>
  ): void {
    if (!this.foundryVisuals) return;
    const { trucks, propRefs } = this.foundryVisuals;
    for (let i = 0; i < trucks.length; i++) {
      const pose = sampleFoundryTruck(i, elapsedTime);
      trucks[i].position.set(pose.x, 0, pose.z);
      trucks[i].rotation.y = pose.yaw;
    }
    for (let i = 0; i < propRefs.length; i++) {
      const entry = propRefs[i];
      if (brokenIds.has(entry.prop.id)) {
        entry.tipProgress = Math.min(1, entry.tipProgress + dt * 6.5);
        entry.group.rotation.z = THREE.MathUtils.lerp(entry.group.rotation.z, 1.48, Math.min(1, dt * 9));
        entry.group.position.y = THREE.MathUtils.lerp(
          entry.group.position.y,
          entry.prop.y + 0.12,
          Math.min(1, dt * 5)
        );
      } else if (entry.tipProgress !== 0) {
        entry.tipProgress = 0;
        entry.group.position.set(entry.prop.x, entry.prop.y, entry.prop.z);
        entry.group.rotation.z = 0;
      }
    }
  }

  public setNightMode(isNight: boolean): void {
    this.isNightMode = isNight;
    for (let i = 0; i < this.nightEmissiveMats.length; i++) {
      const entry = this.nightEmissiveMats[i];
      entry.mat.emissiveIntensity = isNight ? entry.night : entry.day;
    }
    if (this.oceanUniforms) {
      this.oceanUniforms.uNight.value = isNight ? 1.0 : 0.0;
    }
  }

  public applyCollectedStars(collectedIds: Set<string>): void {
    for (let i = 0; i < this.collectibleStars.length; i++) {
      const star = this.collectibleStars[i];
      const isGot = collectedIds.has(star.id);
      star.collected = isGot;
      star.mesh.visible = !isGot;
    }
  }

  public updateStunts(dt: number, elapsedTime: number): void {
    if (this.oceanUniforms) {
      this.oceanUniforms.uTime.value = elapsedTime;
    }
    const basePulse = this.isNightMode ? 1.85 : 0.85;
    const pulseAmp = this.isNightMode ? 0.55 : 0.28;
    const pulse = basePulse + Math.sin(elapsedTime * 5.2) * pulseAmp;
    for (let i = 0; i < this.nitroPads.length; i++) {
      this.nitroPads[i].mat.emissiveIntensity = pulse;
    }
    for (let i = 0; i < this.nitroRings.length; i++) {
      const ring = this.nitroRings[i];
      if (ring.cooldown > 0) {
        ring.cooldown = Math.max(0, ring.cooldown - dt);
        const s = ring.cooldown > 0 ? 0.55 + (1 - Math.min(1, ring.cooldown / 2.2)) * 0.45 : 1.0;
        ring.mesh.scale.setScalar(s);
        ring.mesh.visible = ring.cooldown < 2.2;
      } else {
        ring.mesh.scale.setScalar(1.0 + Math.sin(elapsedTime * 3.0 + i) * 0.04);
        ring.mesh.visible = true;
      }
      ring.mesh.rotation.z += dt * 1.45;
    }
    for (let i = 0; i < this.collectibleStars.length; i++) {
      const star = this.collectibleStars[i];
      if (star.collected) continue;
      star.mesh.rotation.y += dt * 1.9;
      star.mesh.position.y = star.baseY + Math.sin(elapsedTime * 2.8 + i * 0.9) * 0.48;
    }
  }

  private addStuntRampMesh(
    x: number,
    y: number,
    z: number,
    heading: number,
    width: number,
    length: number,
    height: number,
    curvePow: number,
    accentHex = 0x38bdf8,
    foundryTextures?: ProceduralTextures
  ): void {
    const dirX = Math.sin(heading);
    const dirZ = Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);

    this.stuntRamps.push({
      x,
      y,
      z,
      heading,
      dirX,
      dirZ,
      rightX,
      rightZ,
      halfWidth: width * 0.5,
      length,
      height,
      curvePow,
    });

    // Extruded parabolic side profile along X -> rotate to align with launch direction (+Z)
    const segs = 20;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      shape.lineTo(u * length, height * Math.pow(u, curvePow));
    }
    shape.lineTo(length, 0);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: false,
      curveSegments: 16,
    });
    geo.translate(0, 0, -width * 0.5);
    // Map local +X (along ramp) onto local +Z so rotation.y = heading aligns it with (dirX, dirZ)
    geo.rotateY(-Math.PI / 2);

    const isFoundry = Boolean(foundryTextures);
    const bodyTex = foundryTextures ? foundryTextures.concreteMap.clone() : undefined;
    if (bodyTex) {
      bodyTex.repeat.set(0.14, 0.14);
      bodyTex.needsUpdate = true;
      this.disposables.push(bodyTex);
    }

    const mat = new THREE.MeshStandardMaterial({
      color: isFoundry ? 0x677280 : 0x2a313c,
      map: bodyTex ?? null,
      roughness: isFoundry ? 0.78 : 0.72,
      metalness: isFoundry ? 0.24 : 0.18,
      envMapIntensity: isFoundry ? 0.65 : 0.55,
    });

    const rampMesh = new THREE.Mesh(geo, mat);
    rampMesh.position.set(x, y, z);
    rampMesh.rotation.y = heading;
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    this.group.add(rampMesh);

    const railMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.45,
      roughness: 0.22,
      metalness: 0.3,
    });
    this.nightEmissiveMats.push({ mat: railMat, day: 1.45, night: 2.7 });

    // Glowing launch lip edge accent (plus hazard chevron deck plate in Skyline Foundry)
    const lipGeo = new THREE.BoxGeometry(width + 0.24, 0.26, 0.6);
    const lip = new THREE.Mesh(lipGeo, railMat);
    lip.position.set(
      x + dirX * (length - 0.18),
      y + height - 0.06,
      z + dirZ * (length - 0.18)
    );
    lip.rotation.y = heading;
    this.group.add(lip);

    // Illuminated side runners tracing the curve
    const stripGeo = new THREE.BoxGeometry(0.28, 0.16, length / segs + 0.08);
    for (let i = 1; i < segs; i += 2) {
      const u = (i + 0.5) / segs;
      const sy = y + height * Math.pow(u, curvePow) + 0.12;
      const slopeAng = -Math.atan((height * curvePow * Math.pow(u, curvePow - 1)) / length);
      for (const side of [-1, 1]) {
        const runner = new THREE.Mesh(stripGeo, railMat);
        runner.position.set(
          x + dirX * (u * length) + rightX * (side * (width * 0.5 - 0.12)),
          sy,
          z + dirZ * (u * length) + rightZ * (side * (width * 0.5 - 0.12))
        );
        runner.rotation.order = 'YXZ';
        runner.rotation.y = heading;
        runner.rotation.x = slopeAng;
        this.group.add(runner);
      }
    }

    if (foundryTextures) {
      // Bolted steel deck plate runner strips laid flush along the curved surface
      const deckTex = foundryTextures.steelGrateMap.clone();
      deckTex.repeat.set(Math.max(2, Math.round(width * 0.45)), 1);
      deckTex.needsUpdate = true;
      const deckStripMat = new THREE.MeshStandardMaterial({
        map: deckTex,
        color: 0x9aa6b4,
        roughness: 0.48,
        metalness: 0.72,
        envMapIntensity: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });

      const chevTex = foundryTextures.launchChevronMap.clone();
      chevTex.repeat.set(Math.max(2, Math.round(width / 3.8)), 1);
      chevTex.needsUpdate = true;
      const chevMat = new THREE.MeshStandardMaterial({
        map: chevTex,
        roughness: 0.56,
        metalness: 0.28,
        emissive: 0x3a2a08,
        emissiveIntensity: 0.35,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });

      const panelGeo = new THREE.PlaneGeometry(width - 0.7, length / 5 + 0.14);
      panelGeo.rotateX(-Math.PI / 2);
      const panelInst = new THREE.InstancedMesh(panelGeo, deckStripMat, 5);
      const d = new THREE.Object3D();
      for (let i = 0; i < 5; i++) {
        const u = (i + 0.5) / 5;
        const py = y + height * Math.pow(u, curvePow) + 0.045;
        const slopeAng = -Math.atan((height * curvePow * Math.pow(u, curvePow - 1)) / length);
        d.position.set(x + dirX * (u * length), py, z + dirZ * (u * length));
        d.rotation.order = 'YXZ';
        d.rotation.set(slopeAng, heading, 0);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        panelInst.setMatrixAt(i, d.matrix);
      }
      panelInst.instanceMatrix.needsUpdate = true;
      panelInst.receiveShadow = true;
      this.group.add(panelInst);

      // Painted hazard chevron launch lip across the crest edge
      const chevDepth = 2.6;
      const chevU = (length - chevDepth * 0.5) / length;
      const chevSlope = -Math.atan((height * curvePow * Math.pow(chevU, curvePow - 1)) / length);
      const chevGeo = new THREE.PlaneGeometry(width - 0.2, chevDepth);
      chevGeo.rotateX(-Math.PI / 2);
      const chevMesh = new THREE.Mesh(chevGeo, chevMat);
      chevMesh.position.set(
        x + dirX * (length - chevDepth * 0.5),
        y + height * Math.pow(chevU, curvePow) + 0.075,
        z + dirZ * (length - chevDepth * 0.5)
      );
      chevMesh.rotation.order = 'YXZ';
      chevMesh.rotation.set(chevSlope, heading, 0);
      this.group.add(chevMesh);

      // Side steel truss girders (vertical posts + diagonal bracing) in one InstancedMesh
      const trussMat = new THREE.MeshStandardMaterial({
        color: 0x3b4452,
        roughness: 0.44,
        metalness: 0.78,
        envMapIntensity: 0.85,
      });
      const bayCount = 5;
      const maxStruts = bayCount * 2 * 2 + 4; // 2 sides * (vert + diag) + 2 top corner beacons + 2 rear end rails
      const strutGeo = new THREE.BoxGeometry(0.32, 1, 0.32);
      const trussInst = new THREE.InstancedMesh(strutGeo, trussMat, maxStruts);
      let sIdx = 0;
      const upVec = new THREE.Vector3(0, 1, 0);
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      const dirVec = new THREE.Vector3();
      const mid = new THREE.Vector3();
      const addStrut = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, thick = 1.0) => {
        if (sIdx >= maxStruts) return;
        a.set(ax, ay, az);
        b.set(bx, by, bz);
        dirVec.subVectors(b, a);
        const len = dirVec.length();
        if (len < 0.05) return;
        mid.addVectors(a, b).multiplyScalar(0.5);
        d.position.copy(mid);
        d.quaternion.setFromUnitVectors(upVec, dirVec.normalize());
        d.scale.set(thick, len, thick);
        d.updateMatrix();
        trussInst.setMatrixAt(sIdx++, d.matrix);
      };

      for (const side of [-1, 1]) {
        const lat = side * (width * 0.5 + 0.16);
        for (let i = 1; i <= bayCount; i++) {
          const u0 = (i - 1) / bayCount;
          const u1 = i / bayCount;
          const h0 = height * Math.pow(u0, curvePow);
          const h1 = height * Math.pow(u1, curvePow);
          const px1 = x + dirX * (u1 * length) + rightX * lat;
          const pz1 = z + dirZ * (u1 * length) + rightZ * lat;
          const px0 = x + dirX * (u0 * length) + rightX * lat;
          const pz0 = z + dirZ * (u0 * length) + rightZ * lat;
          // Vertical flange post
          addStrut(px1, y, pz1, px1, y + h1, pz1, i === bayCount ? 1.55 : 1.15);
          // Diagonal gusset brace
          if (h1 > 1.2) {
            addStrut(px0, y + h0 * 0.92, pz0, px1, y + 0.18, pz1, 0.72);
          }
        }
        // Horizontal lower tie flange
        const sx = x + dirX * (length * 0.2) + rightX * lat;
        const sz = z + dirZ * (length * 0.2) + rightZ * lat;
        const ex = x + dirX * length + rightX * lat;
        const ez = z + dirZ * length + rightZ * lat;
        addStrut(sx, y + 0.35, sz, ex, y + 0.35, ez, 0.95);
        // Launch corner hazard beacon post
        const topX = x + dirX * (length - 0.18) + rightX * (side * (width * 0.5 + 0.24));
        const topZ = z + dirZ * (length - 0.18) + rightZ * (side * (width * 0.5 + 0.24));
        addStrut(topX, y + height - 0.3, topZ, topX, y + height + 1.4, topZ, 0.85);
      }
      trussInst.count = sIdx;
      trussInst.instanceMatrix.needsUpdate = true;
      trussInst.castShadow = true;
      trussInst.receiveShadow = true;
      this.group.add(trussInst);

      // Glowing beacon globes atop the 2 launch-lip corner masts
      const beaconGeo = new THREE.SphereGeometry(0.26, 8, 8);
      for (const side of [-1, 1]) {
        const bMesh = new THREE.Mesh(beaconGeo, railMat);
        bMesh.position.set(
          x + dirX * (length - 0.18) + rightX * (side * (width * 0.5 + 0.24)),
          y + height + 1.45,
          z + dirZ * (length - 0.18) + rightZ * (side * (width * 0.5 + 0.24))
        );
        this.group.add(bMesh);
      }

      // Grounded soft contact shadow skirt beneath heavy ramp structure
      const shGeo = new THREE.PlaneGeometry(width + 7, length + 6);
      shGeo.rotateX(-Math.PI / 2);
      const shMat = new THREE.MeshBasicMaterial({
        map: foundryTextures.contactShadowMap,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const sh = new THREE.Mesh(shGeo, shMat);
      sh.position.set(x + dirX * (length * 0.52), y + 0.028, z + dirZ * (length * 0.52));
      sh.rotation.y = heading;
      this.group.add(sh);

      this.disposables.push(
        deckTex,
        deckStripMat,
        chevTex,
        chevMat,
        panelGeo,
        chevGeo,
        trussMat,
        strutGeo,
        beaconGeo,
        shGeo,
        shMat
      );
    }

    this.disposables.push(geo, mat, lipGeo, stripGeo, railMat);
  }

  private addNitroPadMesh(
    x: number,
    y: number,
    z: number,
    heading: number,
    width = 4.2,
    length = 8.4,
    isGold = false
  ): void {
    const dirX = Math.sin(heading);
    const dirZ = Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#09101a';
    ctx.fillRect(0, 0, 256, 512);
    const mainCol = isGold ? '#facc15' : '#38bdf8';
    const glowCol = isGold ? '#f59e0b' : '#0284c7';
    ctx.strokeStyle = glowCol;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 496);
    for (let i = 0; i < 4; i++) {
      const cy = 96 + i * 110;
      ctx.beginPath();
      ctx.moveTo(40, cy + 52);
      ctx.lineTo(128, cy - 30);
      ctx.lineTo(216, cy + 52);
      ctx.strokeStyle = mainCol;
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    const geo = new THREE.PlaneGeometry(width, length);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color(isGold ? 0xf59e0b : 0x0ea5e9),
      emissiveMap: tex,
      emissiveIntensity: 1.0,
      roughness: 0.28,
      metalness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const pad = new THREE.Mesh(geo, mat);
    pad.position.set(x, y + 0.055, z);
    pad.rotation.y = heading;
    this.group.add(pad);

    this.nitroPads.push({
      x,
      y,
      z,
      dirX,
      dirZ,
      rightX,
      rightZ,
      halfWidth: width * 0.5,
      halfLength: length * 0.5,
      mat,
    });
    this.disposables.push(tex, geo, mat);
  }

  private addNitroRingMesh(
    x: number,
    y: number,
    z: number,
    heading: number,
    radius = 4.6,
    isGold = false,
    isFoundry = false
  ): void {
    const ringGroup = new THREE.Group();
    ringGroup.position.set(x, y, z);
    ringGroup.rotation.y = heading;

    const outerGeo = new THREE.TorusGeometry(radius, 0.34, 14, 42);
    const innerGeo = new THREE.TorusGeometry(radius - 0.52, 0.12, 10, 36);
    const outerMat = new THREE.MeshStandardMaterial({
      color: isGold ? 0xfbbf24 : 0x38bdf8,
      emissive: isGold ? 0xf59e0b : 0x0ea5e9,
      emissiveIntensity: 1.65,
      roughness: 0.15,
      metalness: 0.5,
    });
    const innerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: isGold ? 0xfef08a : 0xbae6fd,
      emissiveIntensity: 1.5,
      roughness: 0.1,
    });

    ringGroup.add(new THREE.Mesh(outerGeo, outerMat));
    ringGroup.add(new THREE.Mesh(innerGeo, innerMat));

    if (isFoundry) {
      // Industrial bolted steel outer ring frame + 6 radial clamp housings
      const frameGeo = new THREE.TorusGeometry(radius + 0.56, 0.22, 8, 28);
      const frameMat = new THREE.MeshStandardMaterial({
        color: 0x2f3744,
        roughness: 0.42,
        metalness: 0.82,
        envMapIntensity: 0.9,
      });
      ringGroup.add(new THREE.Mesh(frameGeo, frameMat));

      const clampGeo = new THREE.BoxGeometry(0.55, 1.05, 0.72);
      const clamps = new THREE.InstancedMesh(clampGeo, frameMat, 6);
      const d = new THREE.Object3D();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        d.position.set(Math.cos(a) * (radius + 0.3), Math.sin(a) * (radius + 0.3), 0);
        d.rotation.set(0, 0, a - Math.PI / 2);
        d.updateMatrix();
        clamps.setMatrixAt(i, d.matrix);
      }
      clamps.instanceMatrix.needsUpdate = true;
      ringGroup.add(clamps);
      this.disposables.push(frameGeo, frameMat, clampGeo);
    }

    this.group.add(ringGroup);

    this.nitroRings.push({
      x,
      y,
      z,
      radius: radius + 1.15,
      mesh: ringGroup,
      cooldown: 0,
    });
    this.nightEmissiveMats.push(
      { mat: outerMat, day: 1.65, night: 2.9 },
      { mat: innerMat, day: 1.5, night: 2.6 }
    );
    this.disposables.push(outerGeo, innerGeo, outerMat, innerMat);
  }

  /**
   * Optional off-line stunt ramps & Nitro Boost Pads placed on wide straightaways of Levels 1-3
   * so AI racers and the center racing line remain completely clear.
   */
  private buildTrackStunts(): void {
    const N = this.sampleCount;
    const isStraightAt = (idx: number): boolean => {
      for (let d = -18; d <= 18; d += 6) {
        if (Math.abs(this.samples[(idx + d + N) % N].curvature) > 0.0052) return false;
      }
      return true;
    };

    // Place a guaranteed hero Nitro Boost Pad ~150m after start/finish for instant juice
    const stepLen = this.totalLength / N;
    const earlyIdx = (this.startFinishSampleIdx + Math.round(150 / Math.max(0.5, stepLen))) % N;
    const earlySample = this.samples[earlyIdx];
    this.addNitroPadMesh(
      earlySample.point.x,
      earlySample.point.y,
      earlySample.point.z,
      earlySample.heading,
      4.4,
      9.2,
      true
    );

    // Place up to 5 Nitro Boost Pads + 2 smooth, low-angle launch ramps well before corners
    const targetFractions = [0.11, 0.28, 0.48, 0.67, 0.85];
    let rampsPlaced = 0;

    for (let i = 0; i < targetFractions.length; i++) {
      let idx = Math.floor(targetFractions[i] * N);
      // Scan nearby for cleanest straight section with clear landing runout
      let found = false;
      for (let shift = 0; shift < 90; shift += 6) {
        const testA = (idx + shift) % N;
        const testB = (idx - shift + N) % N;
        if (isStraightAt(testA)) {
          idx = testA;
          found = true;
          break;
        }
        if (isStraightAt(testB)) {
          idx = testB;
          found = true;
          break;
        }
      }
      if (!found) continue;

      const s = this.samples[idx];
      const side = i % 2 === 0 ? 1 : -1;
      const padOff = side * Math.max(2.6, this.roadHalfWidth * 0.46);
      this.addNitroPadMesh(
        s.point.x + s.right.x * padOff,
        s.point.y,
        s.point.z + s.right.z * padOff,
        s.heading,
        4.0,
        8.0,
        i % 2 === 1
      );

      if (rampsPlaced < 2 && (i === 0 || i === 2)) {
        // Pull the launch ramp slightly earlier back on the straight so cars land well before the chevron corner
        const backSamples = rampsPlaced === 0 ? 22 : 12;
        const rampIdx = (idx - backSamples + N) % N;
        const rs = this.samples[rampIdx];
        const rampSide = -side;
        const rampOff = rampSide * Math.max(3.6, this.roadHalfWidth * 0.42);
        const rx = rs.point.x + rs.right.x * rampOff;
        const rz = rs.point.z + rs.right.z * rampOff;
        this.addStuntRampMesh(
          rx,
          rs.point.y,
          rz,
          rs.heading,
          4.9,
          14.5,
          2.85,
          1.32,
          rampsPlaced === 0 ? 0x38bdf8 : 0xf59e0b
        );
        // Floating bonus Nitro ring aligned with the higher heroic forward jump arc
        const dirX = Math.sin(rs.heading);
        const dirZ = Math.cos(rs.heading);
        this.addNitroRingMesh(
          rx + dirX * 29,
          rs.point.y + 4.35,
          rz + dirZ * 29,
          rs.heading,
          4.2,
          rampsPlaced === 1
        );
        rampsPlaced++;
      }
    }
  }

  /**
   * Builds Level 4: "Skyline Foundry" — an industrial rooftop stunt playground with
   * wet/scuffed asphalt PBR reflections, bolted truss ramps, gantry rings, cranes,
   * floodlight masts, cargo containers, contact shadows, and multi-tier skyline massing.
   */
  private buildArenaWorld(textures: ProceduralTextures): void {
    const half = this.arenaHalfSize;
    const dummy = new THREE.Object3D();

    // Shared soft radial contact shadow helper (single draw-call material across props)
    const propShadowGeo = new THREE.PlaneGeometry(1, 1);
    propShadowGeo.rotateX(-Math.PI / 2);
    const propShadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const addContactShadow = (sx: number, sz: number, w: number, d: number, rotY = 0) => {
      const m = new THREE.Mesh(propShadowGeo, propShadowMat);
      m.position.set(sx, 0.025, sz);
      m.scale.set(w, 1, d);
      m.rotation.y = rotY;
      this.group.add(m);
    };

    // Clone texture wrappers so tiling stays scoped strictly to Skyline Foundry
    const deckColorTex = textures.asphaltMap.clone();
    deckColorTex.repeat.set(16, 16);
    deckColorTex.needsUpdate = true;
    const deckNormalTex = textures.asphaltNormalMap.clone();
    deckNormalTex.repeat.set(16, 16);
    deckNormalTex.needsUpdate = true;
    const slabConcreteTex = textures.concreteMap.clone();
    slabConcreteTex.repeat.set(22, 1.5);
    slabConcreteTex.needsUpdate = true;
    const bowlConcreteTex = textures.concreteMap.clone();
    bowlConcreteTex.repeat.set(10, 4);
    bowlConcreteTex.needsUpdate = true;
    const grateTex = textures.steelGrateMap.clone();
    grateTex.repeat.set(4, 4);
    grateTex.needsUpdate = true;

    // 1. Main wet/scuffed industrial asphalt stunt deck
    const deckGeo = new THREE.PlaneGeometry(FOUNDRY_YARD_HALF_X * 2, FOUNDRY_YARD_HALF_Z * 2);
    deckGeo.rotateX(-Math.PI / 2);
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0xd0d6de,
      map: deckColorTex,
      normalMap: deckNormalTex,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: textures.foundryAsphaltRoughnessMap,
      roughness: 0.92,
      metalness: 0.10,
      envMapIntensity: 0.98,
    });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.receiveShadow = true;
    this.group.add(deck);

    // Underside cast-concrete deck slab + steel bumper fascia
    const slabGeo = new THREE.BoxGeometry(FOUNDRY_YARD_HALF_X * 2 + 4.4, 14, FOUNDRY_YARD_HALF_Z * 2 + 4.4);
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0x626b77,
      map: slabConcreteTex,
      roughness: 0.86,
      metalness: 0.12,
      envMapIntensity: 0.55,
    });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.y = -7.02;
    this.group.add(slab);

    // Subtle steel I-beam edge fascia ring flush around slab rim
    const fasciaGeo = new THREE.BoxGeometry(FOUNDRY_YARD_HALF_X * 2 + 5.0, 1.35, 1.1);
    const fasciaGeoZ = new THREE.BoxGeometry(FOUNDRY_YARD_HALF_Z * 2 + 5.0, 1.35, 1.1);
    this.disposables.push(fasciaGeoZ);
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x2c3440,
      roughness: 0.42,
      metalness: 0.84,
      envMapIntensity: 0.9,
    });
    for (const [fx, fz, ry] of [
      [0, -FOUNDRY_YARD_HALF_Z - 2.1, 0],
      [0, FOUNDRY_YARD_HALF_Z + 2.1, 0],
      [-FOUNDRY_YARD_HALF_X - 2.1, 0, Math.PI / 2],
      [FOUNDRY_YARD_HALF_X + 2.1, 0, Math.PI / 2],
    ] as Array<[number, number, number]>) {
      const f = new THREE.Mesh(ry === 0 ? fasciaGeo : fasciaGeoZ, darkSteelMat);
      f.position.set(fx, -0.7, fz);
      f.rotation.y = ry;
      this.group.add(f);
    }

    // 2. Painted drift zone rings & central target pad
    const ringMatCyan = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.40,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ringMatGold = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.48,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (const [rIn, rOut, mat] of [
      [18, 19.6, ringMatCyan],
      [34, 35.8, ringMatGold],
      [62, 63.6, ringMatCyan],
    ] as Array<[number, number, THREE.MeshBasicMaterial]>) {
      const g = new THREE.RingGeometry(rIn, rOut, 64);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, mat);
      m.position.y = 0.04;
      this.group.add(m);
      this.disposables.push(g);
    }

    // Checkered stunt spawn pad bordered by steel grate apron (Yard sector spawn at x=0, z=-78)
    const apronGeo = new THREE.PlaneGeometry(19.5, 19.5);
    apronGeo.rotateX(-Math.PI / 2);
    const apronMat = new THREE.MeshStandardMaterial({
      map: grateTex,
      color: 0x8793a1,
      roughness: 0.5,
      metalness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const spawnApron = new THREE.Mesh(apronGeo, apronMat);
    spawnApron.position.set(0, 0.036, -78);
    this.group.add(spawnApron);

    const padGeo = new THREE.PlaneGeometry(15.2, 15.2);
    padGeo.rotateX(-Math.PI / 2);
    const padMat = new THREE.MeshStandardMaterial({
      map: textures.checkeredMap,
      roughness: 0.62,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const spawnPad = new THREE.Mesh(padGeo, padMat);
    spawnPad.position.set(0, 0.048, -78);
    this.group.add(spawnPad);

    // 3. Ported 3-Tier Skyline Foundry Structure (Yard banks, Mid catwalks, Sky runway,
    //    mega kicker, bonus deck, magnetic catch trough, drop chute, 5 traffic loops, 15 props)
    this.foundryVisuals = buildSkylineFoundryStructure(textures);
    this.group.add(this.foundryVisuals.group);
    this.nightEmissiveMats.push(...this.foundryVisuals.emissiveMats);
    this.disposables.push(...this.foundryVisuals.disposables);

    // 4. Twin Sky Foundry Boost Rings (wired into track.nitroRings for HUD pointer & cooldowns)
    for (const ring of FOUNDRY_RINGS) {
      const ringMesh = buildFoundryRingGroup(ring, this.disposables, this.nightEmissiveMats);
      this.group.add(ringMesh);
      this.nitroRings.push({
        x: ring.x,
        y: ring.y,
        z: ring.z,
        radius: ring.r + 0.9,
        mesh: ringMesh,
        cooldown: 0,
      });
    }

    // Subtle ground-tier boost pads aligned with the west mid-access climb and south run-in
    this.addNitroPadMesh(-58, 0, -96, 0, 4.8, 9.5, false);
    this.addNitroPadMesh(0, 0, -64, 0, 4.4, 8.8, true);

    // Unused placeholders kept empty to satisfy disposal array below
    const bowlGeo = new THREE.BufferGeometry();
    const bowlMat = new THREE.MeshBasicMaterial();
    const pierGeo = new THREE.BoxGeometry(0.01, 0.01, 0.01);
    const copingGeo = new THREE.BufferGeometry();

    // 5. Perimeter Steel Barrier Rails + Stanchion Posts + Glowing Guide Strip
    // Flush with FOUNDRY_YARD_HALF_X / FOUNDRY_YARD_HALF_Z so visual walls match physics walls exactly!
    const wallHalfX = FOUNDRY_YARD_HALF_X;
    const wallHalfZ = FOUNDRY_YARD_HALF_Z;
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x3b4553,
      metalness: 0.78,
      roughness: 0.34,
      envMapIntensity: 0.85,
    });
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 1.05,
      roughness: 0.22,
    });
    this.nightEmissiveMats.push({ mat: stripMat, day: 1.05, night: 2.6 });
    const wallH = 2.1;
    const wallGeo = new THREE.BoxGeometry(wallHalfX * 2, wallH, 1.4);
    const glowGeo = new THREE.BoxGeometry(wallHalfX * 2, 0.22, 1.56);
    const wallGeoZ = new THREE.BoxGeometry(wallHalfZ * 2, wallH, 1.4);
    const glowGeoZ = new THREE.BoxGeometry(wallHalfZ * 2, 0.22, 1.56);
    this.disposables.push(wallGeoZ, glowGeoZ);
    for (const [wx, wz, rotY, gW, gG] of [
      [0, -wallHalfZ, 0, wallGeo, glowGeo],
      [0, wallHalfZ, 0, wallGeo, glowGeo],
      [-wallHalfX, 0, Math.PI / 2, wallGeoZ, glowGeoZ],
      [wallHalfX, 0, Math.PI / 2, wallGeoZ, glowGeoZ],
    ] as Array<[number, number, number, THREE.BoxGeometry, THREE.BoxGeometry]>) {
      const w = new THREE.Mesh(gW, railMat);
      w.position.set(wx, wallH * 0.5, wz);
      w.rotation.y = rotY;
      this.group.add(w);
      const gl = new THREE.Mesh(gG, stripMat);
      gl.position.set(wx, wallH + 0.06, wz);
      gl.rotation.y = rotY;
      this.group.add(gl);
    }

    // Instanced steel stanchion posts along perimeter walls for crisp parallax speed read
    const postsPerSide = 14;
    const postGeo = new THREE.BoxGeometry(0.65, 3.2, 1.9);
    const postsInst = new THREE.InstancedMesh(postGeo, darkSteelMat, postsPerSide * 4);
    let pIdx = 0;
    for (let i = 0; i < postsPerSide; i++) {
      const tx = THREE.MathUtils.lerp(-wallHalfX + 12, wallHalfX - 12, i / (postsPerSide - 1));
      const tz = THREE.MathUtils.lerp(-wallHalfZ + 12, wallHalfZ - 12, i / (postsPerSide - 1));
      for (const [px, pz, ry] of [
        [tx, -wallHalfZ, 0],
        [tx, wallHalfZ, 0],
        [-wallHalfX, tz, Math.PI / 2],
        [wallHalfX, tz, Math.PI / 2],
      ] as Array<[number, number, number]>) {
        dummy.position.set(px, 1.6, pz);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postsInst.setMatrixAt(pIdx++, dummy.matrix);
      }
    }
    postsInst.instanceMatrix.needsUpdate = true;
    this.group.add(postsInst);

    // 5b. Bolted Steel Truss Gateway Arch framing the Yard spawn toward the 3-tier arena
    const fig8Mat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.4,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.nightEmissiveMats.push({ mat: fig8Mat, day: 0.65, night: 2.0 });

    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0, -64);
    archGroup.rotation.y = 0;
    const archR = 16.5;
    const archRibGeo = new THREE.TorusGeometry(archR, 0.52, 8, 32, Math.PI);
    const archStripGeo = new THREE.TorusGeometry(archR - 0.65, 0.16, 8, 32, Math.PI);
    const archGlowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });
    this.nightEmissiveMats.push({ mat: archGlowMat, day: 1.35, night: 2.7 });
    const ribF = new THREE.Mesh(archRibGeo, darkSteelMat);
    ribF.position.z = 1.45;
    const ribB = new THREE.Mesh(archRibGeo, darkSteelMat);
    ribB.position.z = -1.45;
    const glowArc = new THREE.Mesh(archStripGeo, archGlowMat);
    archGroup.add(ribF, ribB, glowArc);

    const archBraceCount = 15;
    const braceGeo = new THREE.BoxGeometry(0.32, 0.32, 3.0);
    const braces = new THREE.InstancedMesh(braceGeo, railMat, archBraceCount);
    for (let i = 0; i < archBraceCount; i++) {
      const a = ((i + 0.5) / archBraceCount) * Math.PI;
      dummy.position.set(Math.cos(a) * archR, Math.sin(a) * archR, 0);
      dummy.rotation.set(0, 0, a);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      braces.setMatrixAt(i, dummy.matrix);
    }
    braces.instanceMatrix.needsUpdate = true;
    archGroup.add(braces);

    const footingGeo = new THREE.BoxGeometry(2.6, 2.2, 4.4);
    for (const side of [-1, 1]) {
      const ft = new THREE.Mesh(footingGeo, slabMat);
      ft.position.set(side * archR, 1.1, 0);
      archGroup.add(ft);
      addContactShadow(side * archR, -64, 5.4, 5.4);
    }
    this.group.add(archGroup);

    // 5c. 2 Towering Foundry Gantry Cranes outside deck (altitude & silhouette landmarks)
    const craneYellowMat = new THREE.MeshStandardMaterial({
      color: 0xd9821f,
      roughness: 0.48,
      metalness: 0.62,
      envMapIntensity: 0.8,
    });
    const beaconRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const craneGeoMast = new THREE.BoxGeometry(3.2, 58, 3.2);
    const craneGeoBoom = new THREE.BoxGeometry(46, 2.4, 2.6);
    const craneGeoCounter = new THREE.BoxGeometry(11, 3.6, 3.2);
    const craneGeoCab = new THREE.BoxGeometry(3.6, 3.2, 3.4);
    const craneGeoCable = new THREE.BoxGeometry(0.18, 22, 0.18);
    const craneBeaconGeo = new THREE.SphereGeometry(0.7, 8, 8);
    for (const [cx, cz, ry] of [
      [-half - 24, -46, 0.35],
      [half + 26, -24, Math.PI + 0.45],
    ] as Array<[number, number, number]>) {
      const cg = new THREE.Group();
      cg.position.set(cx, -14, cz);
      cg.rotation.y = ry;
      const mast = new THREE.Mesh(craneGeoMast, craneYellowMat);
      mast.position.y = 29;
      const boom = new THREE.Mesh(craneGeoBoom, craneYellowMat);
      boom.position.set(14, 56, 0);
      const cw = new THREE.Mesh(craneGeoCounter, darkSteelMat);
      cw.position.set(-10, 56, 0);
      const cab = new THREE.Mesh(craneGeoCab, darkSteelMat);
      cab.position.set(2.2, 52.8, 2.1);
      const cable = new THREE.Mesh(craneGeoCable, darkSteelMat);
      cable.position.set(30, 44, 0);
      const beacon = new THREE.Mesh(craneBeaconGeo, beaconRedMat);
      beacon.position.set(0, 59.5, 0);
      cg.add(mast, boom, cw, cab, cable, beacon);
      this.group.add(cg);
    }

    // 5d. 4 Corner Floodlight Mast Towers (aligned exactly with FOUNDRY_STATIC_OBSTACLES)
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0xfff3d6,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.nightEmissiveMats.push({ mat: lampMat, day: 1.5, night: 3.4 });
    const mastGeo = new THREE.CylinderGeometry(0.32, 0.52, 22, 8);
    const headGeo = new THREE.BoxGeometry(4.2, 1.3, 0.8);
    const lampObstacles = FOUNDRY_STATIC_OBSTACLES.filter((o) => o.id.startsWith('lamp-'));
    for (const lamp of lampObstacles) {
      const fg = new THREE.Group();
      fg.position.set(lamp.x, 0, lamp.z);
      fg.lookAt(0, 0, 0);
      const pole = new THREE.Mesh(mastGeo, darkSteelMat);
      pole.position.y = 11;
      const head = new THREE.Mesh(headGeo, lampMat);
      head.position.set(0, 22, 0.6);
      head.rotation.x = 0.35;
      fg.add(pole, head);
      this.group.add(fg);
      addContactShadow(lamp.x, lamp.z, 5.0, 5.0);
    }

    // 5e. 4 Grounded Industrial Cargo Containers (aligned exactly with FOUNDRY_STATIC_OBSTACLES)
    const contGeo = new THREE.BoxGeometry(9.6, 3.4, 3.6);
    const contRustMat = new THREE.MeshStandardMaterial({ color: 0x993e2e, roughness: 0.68, metalness: 0.35 });
    const contSlateMat = new THREE.MeshStandardMaterial({ color: 0x354e66, roughness: 0.66, metalness: 0.4 });
    const contObstacles = FOUNDRY_STATIC_OBSTACLES.filter((o) => o.id.startsWith('cont-'));
    contObstacles.forEach((obs, idx) => {
      const ry = obs.rotY ?? 0;
      const c = new THREE.Mesh(contGeo, idx % 2 === 0 ? contRustMat : contSlateMat);
      c.position.set(obs.x, 1.7, obs.z);
      c.rotation.y = ry;
      c.castShadow = true;
      c.receiveShadow = true;
      this.group.add(c);
      addContactShadow(obs.x, obs.z, 12.2, 6.2, ry);
    });

    // 5f. 12 Hidden Collectible Golden Stars across Arena ramps, bowl, crossover, and corners
    const starShape = new THREE.Shape();
    for (let p = 0; p < 10; p++) {
      const r = p % 2 === 0 ? 1.55 : 0.68;
      const a = (p / 10) * Math.PI * 2 - Math.PI / 2;
      if (p === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    starShape.closePath();
    const starGeo = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.48,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.1,
      bevelSegments: 2,
    });
    starGeo.center();
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.55,
      metalness: 0.85,
      roughness: 0.15,
    });
    const starGlowGeo = new THREE.TorusGeometry(2.15, 0.08, 8, 24);
    const starGlowMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.55,
    });
    this.nightEmissiveMats.push({ mat: starMat, day: 1.55, night: 2.8 });
    this.disposables.push(starGeo, starMat, starGlowGeo, starGlowMat);

    const starPositions: Array<[number, number, number]> = [
      [0, 2.2, -48],       // Yard south approach
      [-58, 12.0, -52],    // Mid-access ramp midpoint (ramp y=9.79 + 2.2m)
      [-58, 20.2, -11],    // Mid arrival deck
      [-58, 20.4, 12],     // Catwalk A
      [-58, 22.4, 39],     // Catwalk B landing
      [-11, 22.4, 14],     // Mid bypass east loop
      [-31, 22.4, -11],    // Mid bypass south loop
      [-58, 44.2, 95],     // Sky start deck
      [-18, 44.2, 95],     // Sky runway center
      [60, 56.2, 95],      // High bonus deck ×3 reward
      [120, 2.4, 95],      // Drop chute runout
      [86, 4.3, -18],      // East yard bank (bank y=2.0 + 2.3m)
    ];
    for (let i = 0; i < starPositions.length; i++) {
      const [sx, sy, sz] = starPositions[i];
      const sg = new THREE.Group();
      sg.position.set(sx, sy, sz);
      const sm = new THREE.Mesh(starGeo, starMat);
      const sr = new THREE.Mesh(starGlowGeo, starGlowMat);
      sr.rotation.x = Math.PI / 2;
      sg.add(sm, sr);
      this.group.add(sg);
      this.collectibleStars.push({
        id: `4-${i}`,
        x: sx,
        y: sy,
        z: sz,
        mesh: sg,
        collected: false,
        baseY: sy,
      });
    }

    // 6. Sunlit Ocean Below & Multi-Tier Industrial Skyline Massing
    const oceanGeo = new THREE.PlaneGeometry(2400, 2400);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b4b66,
      roughness: 0.14,
      metalness: 0.18,
      clearcoat: 0.88,
      clearcoatRoughness: 0.1,
      envMapIntensity: 0.95,
    });
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.y = -48;
    this.group.add(ocean);

    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x627387,
      roughness: 0.44,
      metalness: 0.52,
      envMapIntensity: 0.78,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0xffd199,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    this.nightEmissiveMats.push({ mat: bandMat, day: 0.45, night: 1.9 });

    const towerCount = 48;
    const towers = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
    const crowns = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
    const litBands = new THREE.InstancedMesh(towerGeo, bandMat, towerCount);
    const skyBeacons = new THREE.InstancedMesh(craneBeaconGeo, beaconRedMat, towerCount);
    const tint = new THREE.Color();
    let seed = 4242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < towerCount; i++) {
      const ang = (i / towerCount) * Math.PI * 2 + (rand() - 0.5) * 0.08;
      const dist = 250 + rand() * 200;
      const tw = 16 + rand() * 26;
      const td = 16 + rand() * 26;
      const th = 42 + rand() * 140;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      const rot = rand() * Math.PI;
      dummy.position.set(tx, -48 + th * 0.5, tz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(tw, th, td);
      dummy.updateMatrix();
      towers.setMatrixAt(i, dummy.matrix);

      // Setback upper crown tier
      const cw = tw * (0.58 + rand() * 0.16);
      const cd = td * (0.58 + rand() * 0.16);
      const ch = 10 + rand() * 26;
      dummy.position.set(tx, -48 + th + ch * 0.5, tz);
      dummy.scale.set(cw, ch, cd);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);

      // Warm lit architectural window band near crown
      dummy.position.set(tx, -48 + th * 0.84, tz);
      dummy.scale.set(tw + 0.4, 2.6, td + 0.4);
      dummy.updateMatrix();
      litBands.setMatrixAt(i, dummy.matrix);

      // Rooftop aviation beacon dot
      dummy.position.set(tx, -48 + th + ch + 1.0, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1.2, 1.2, 1.2);
      dummy.updateMatrix();
      skyBeacons.setMatrixAt(i, dummy.matrix);

      tint.setHSL(0.58 + (rand() - 0.5) * 0.04, 0.14, 0.34 + rand() * 0.2);
      towers.setColorAt(i, tint);
      tint.multiplyScalar(0.86);
      crowns.setColorAt(i, tint);
    }
    towers.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    litBands.instanceMatrix.needsUpdate = true;
    skyBeacons.instanceMatrix.needsUpdate = true;
    if (towers.instanceColor) towers.instanceColor.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    this.group.add(towers, crowns, litBands, skyBeacons);

    this.disposables.push(
      propShadowGeo,
      propShadowMat,
      deckColorTex,
      deckNormalTex,
      slabConcreteTex,
      bowlConcreteTex,
      grateTex,
      deckGeo,
      deckMat,
      slabGeo,
      slabMat,
      fasciaGeo,
      darkSteelMat,
      ringMatCyan,
      ringMatGold,
      apronGeo,
      apronMat,
      padGeo,
      padMat,
      bowlGeo,
      bowlMat,
      pierGeo,
      copingGeo,
      railMat,
      stripMat,
      wallGeo,
      glowGeo,
      postGeo,
      fig8Mat,
      archRibGeo,
      archStripGeo,
      archGlowMat,
      braceGeo,
      footingGeo,
      craneYellowMat,
      beaconRedMat,
      craneGeoMast,
      craneGeoBoom,
      craneGeoCounter,
      craneGeoCab,
      craneGeoCable,
      craneBeaconGeo,
      lampMat,
      mastGeo,
      headGeo,
      contGeo,
      contRustMat,
      contSlateMat,
      oceanGeo,
      oceanMat,
      towerGeo,
      towerMat,
      bandMat
    );
  }

  public dispose(): void {
    this.horizonPool?.dispose();
    this.horizonPool = undefined;
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
  }
}
