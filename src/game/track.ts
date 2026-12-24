import * as THREE from 'three';
import { LevelConfig, LevelId } from '../types/racing';
import { LEVELS } from './levels';
import { ProceduralTextures } from './textures';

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
  private bankBowl?: { cx: number; cz: number; innerR: number; outerR: number; maxH: number; startAng: number; endAng: number };
  private nightEmissiveMats: Array<{ mat: THREE.MeshStandardMaterial; day: number; night: number }> = [];
  private isNightMode = false;

  private readonly sampleCount = 1200;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(levelId: LevelId, textures: ProceduralTextures) {
    const levelDef = LEVELS[levelId];
    this.levelConfig = levelDef.config;
    this.isArena = Boolean(this.levelConfig.isArena);
    this.roadHalfWidth = this.levelConfig.roadHalfWidth;
    this.shoulderHalfWidth = this.levelConfig.shoulderHalfWidth;
    this.guardrailOffset = this.levelConfig.guardrailOffset;
    this.respawnDistance = this.levelConfig.respawnDistance;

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
        minX: -this.arenaHalfSize,
        maxX: this.arenaHalfSize,
        minZ: -this.arenaHalfSize,
        maxZ: this.arenaHalfSize,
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
    this.buildTerrainAndWater(textures);
    this.buildScenicFoliageAndRocks();
    this.buildTrackStunts();
  }

  public getSampleByIndex(idx: number): TrackSample {
    const len = this.samples.length;
    const wrapped = ((idx % len) + len) % len;
    return this.samples[wrapped];
  }

  public getTrackInfoAt(x: number, z: number, hintIdx?: number): TrackQueryResult {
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

    const waterGeo = new THREE.PlaneGeometry(2400, 2400);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: theme === 'canyon' ? 0x164e63 : 0x0b4f6c,
      roughness: 0.18,
      metalness: 0.12,
      clearcoat: 0.8,
      clearcoatRoughness: 0.12,
      envMapIntensity: 0.85,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.set(centerX, -4.5, centerZ);
    water.receiveShadow = true;
    this.group.add(water);

    this.disposables.push(geo, terrainMat, waterGeo, waterMat);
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
  public getStuntSurfaceAt(x: number, z: number, baseRoadY: number): StuntSurfaceQuery {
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

  public setNightMode(isNight: boolean): void {
    this.isNightMode = isNight;
    for (let i = 0; i < this.nightEmissiveMats.length; i++) {
      const entry = this.nightEmissiveMats[i];
      entry.mat.emissiveIntensity = isNight ? entry.night : entry.day;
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
    accentHex = 0x38bdf8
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

    const mat = new THREE.MeshStandardMaterial({
      color: 0x2a313c,
      roughness: 0.72,
      metalness: 0.18,
      envMapIntensity: 0.55,
    });

    const rampMesh = new THREE.Mesh(geo, mat);
    rampMesh.position.set(x, y, z);
    rampMesh.rotation.y = heading;
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    this.group.add(rampMesh);

    // Glowing side guide strips + lip edge accent for crisp visibility at 280+ KM/H
    const lipGeo = new THREE.BoxGeometry(width + 0.16, 0.24, 0.55);
    const railMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.45,
      roughness: 0.22,
      metalness: 0.3,
    });
    const lip = new THREE.Mesh(lipGeo, railMat);
    lip.position.set(
      x + dirX * (length - 0.18),
      y + height - 0.06,
      z + dirZ * (length - 0.18)
    );
    lip.rotation.y = heading;
    this.group.add(lip);

    // Illuminated chevron side runners tracing the curve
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
    isGold = false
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
   * Builds Level 4: "Skyline Mega Ramp Arena" — an expansive sunlit rooftop stunt playground
   * with steep curved mega ramps, mid-air Nitro rings, a banked stunt bowl, and drift zones.
   */
  private buildArenaWorld(textures: ProceduralTextures): void {
    const half = this.arenaHalfSize;
    const size = half * 2;

    // 1. Main sunlit asphalt stunt deck
    const deckGeo = new THREE.PlaneGeometry(size, size);
    deckGeo.rotateX(-Math.PI / 2);
    const deckMat = new THREE.MeshStandardMaterial({
      map: textures.asphaltMap,
      normalMap: textures.asphaltNormalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: textures.asphaltRoughnessMap,
      roughness: 0.78,
      metalness: 0.06,
      envMapIntensity: 0.58,
    });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.receiveShadow = true;
    this.group.add(deck);

    // Underside concrete slab thickness so arena feels like a monumental rooftop deck
    const slabGeo = new THREE.BoxGeometry(size + 4, 14, size + 4);
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0x3b424c,
      roughness: 0.85,
      metalness: 0.14,
    });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.y = -7.02;
    this.group.add(slab);

    // 2. Painted drift zone rings & central target pad
    const ringMatCyan = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ringMatGold = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.5,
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

    // Checkered stunt spawn pad
    const padGeo = new THREE.PlaneGeometry(16, 16);
    padGeo.rotateX(-Math.PI / 2);
    const padMat = new THREE.MeshStandardMaterial({
      map: textures.checkeredMap,
      roughness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const spawnPad = new THREE.Mesh(padGeo, padMat);
    spawnPad.position.set(0, 0.045, 78);
    this.group.add(spawnPad);

    // 3. Sweeping banked curved stunt bowl in the North-East quadrant
    const bCx = 70;
    const bCz = -70;
    const innerR = 32;
    const outerR = 62;
    const maxH = 11.5;
    const startAng = Math.PI * 1.1; // arcs cleanly around outer NE rim
    const endAng = Math.PI * 1.9;
    this.bankBowl = { cx: bCx, cz: bCz, innerR, outerR, maxH, startAng, endAng };

    const aSegs = 36;
    const rSegs = 14;
    const bPos: number[] = [];
    const bUvs: number[] = [];
    const bIdx: number[] = [];
    for (let ia = 0; ia <= aSegs; ia++) {
      const ta = ia / aSegs;
      const ang = THREE.MathUtils.lerp(startAng, endAng, ta);
      const edge = Math.min(1, (ang - startAng) / 0.22, (endAng - ang) / 0.22);
      for (let ir = 0; ir <= rSegs; ir++) {
        const u = ir / rSegs;
        const r = THREE.MathUtils.lerp(innerR, outerR, u);
        const y = maxH * Math.pow(u, 1.65) * edge + 0.02;
        bPos.push(bCx + Math.cos(ang) * r, y, bCz + Math.sin(ang) * r);
        bUvs.push(ta * 8, u * 3);
      }
    }
    const stride = rSegs + 1;
    for (let ia = 0; ia < aSegs; ia++) {
      for (let ir = 0; ir < rSegs; ir++) {
        const a = ia * stride + ir;
        const b = (ia + 1) * stride + ir;
        const c = (ia + 1) * stride + (ir + 1);
        const d = ia * stride + (ir + 1);
        bIdx.push(a, d, b, b, d, c);
      }
    }
    const bowlGeo = new THREE.BufferGeometry();
    bowlGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
    bowlGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bUvs, 2));
    bowlGeo.setIndex(bIdx);
    bowlGeo.computeVertexNormals();
    const bowlMat = new THREE.MeshStandardMaterial({
      color: 0x323945,
      map: textures.asphaltMap,
      roughness: 0.72,
      metalness: 0.14,
      side: THREE.DoubleSide,
    });
    const bowlMesh = new THREE.Mesh(bowlGeo, bowlMat);
    bowlMesh.receiveShadow = true;
    this.group.add(bowlMesh);

    // 4. Steep curved Mega Launch Ramps + aligned Mid-Air Nitro Rings + Approach Boost Pads
    // Center South->North Hero Mega Ramp (bigger incline for heroic 2.5s-3.5s hang time!)
    this.addStuntRampMesh(0, 0, 36, Math.PI, 13.5, 28, 12.6, 1.62, 0x38bdf8);
    this.addNitroPadMesh(0, 0, 52, Math.PI, 5.2, 10.0, false);
    this.addNitroRingMesh(0, 17.5, -10, Math.PI, 5.4, false);
    this.addNitroRingMesh(0, 13.8, -42, Math.PI, 5.0, true);

    // West Ramp facing East
    this.addStuntRampMesh(-84, 0, -6, Math.PI / 2, 11.5, 24, 10.6, 1.56, 0xf59e0b);
    this.addNitroPadMesh(-104, 0, -6, Math.PI / 2, 4.8, 9.5, true);
    this.addNitroRingMesh(-42, 14.8, -6, Math.PI / 2, 5.2, true);

    // East Ramp facing South
    this.addStuntRampMesh(86, 0, 14, 0, 11.5, 24, 10.4, 1.56, 0x38bdf8);
    this.addNitroPadMesh(86, 0, -8, 0, 4.8, 9.5, false);
    this.addNitroRingMesh(86, 14.6, 56, 0, 5.2, false);

    // South-West High-Speed Double-Kicker
    this.addStuntRampMesh(-68, 0, 92, Math.PI * 0.75, 10.5, 22, 9.8, 1.52, 0xf59e0b);
    this.addNitroPadMesh(-82, 0, 106, Math.PI * 0.75, 4.6, 9.0, true);
    this.addNitroRingMesh(-36, 13.2, 60, Math.PI * 0.75, 5.0, true);

    // Drift-Zone Perimeter Boost Pads & Bonus Low Jump Rings
    this.addNitroPadMesh(-26, 0, 26, Math.PI * 0.25, 4.2, 8.4, false);
    this.addNitroPadMesh(30, 0, -18, -Math.PI * 0.25, 4.2, 8.4, true);
    this.addNitroRingMesh(-82, 6.2, -74, Math.PI * 0.25, 4.5, false);
    this.addNitroRingMesh(26, 6.0, 96, -Math.PI * 0.5, 4.4, true);
    this.addNitroRingMesh(68, 12.5, -108, Math.PI * 0.5, 4.6, false);

    // 5. Perimeter Glowing Safety Barrier Rails
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.75,
      roughness: 0.3,
    });
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });
    this.nightEmissiveMats.push({ mat: stripMat, day: 1.2, night: 2.8 });
    const wallH = 2.1;
    const wallGeo = new THREE.BoxGeometry(size, wallH, 1.4);
    const glowGeo = new THREE.BoxGeometry(size, 0.22, 1.56);
    for (const [wx, wz, rotY] of [
      [0, -half, 0],
      [0, half, 0],
      [-half, 0, Math.PI / 2],
      [half, 0, Math.PI / 2],
    ] as Array<[number, number, number]>) {
      const w = new THREE.Mesh(wallGeo, railMat);
      w.position.set(wx, wallH * 0.5, wz);
      w.rotation.y = rotY;
      this.group.add(w);
      const gl = new THREE.Mesh(glowGeo, stripMat);
      gl.position.set(wx, wallH + 0.06, wz);
      gl.rotation.y = rotY;
      this.group.add(gl);
    }

    // 5b. Figure-8 Crossover Highlight Lanes & Framing Arch (visual landmark without blocking hero ramp)
    const fig8Mat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.4,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.nightEmissiveMats.push({ mat: fig8Mat, day: 0.75, night: 2.1 });
    const fig8Pts = 64;
    const loopR = 46;
    for (const cx of [-loopR, loopR]) {
      const loopGeo = new THREE.RingGeometry(loopR - 1.15, loopR + 1.15, fig8Pts);
      loopGeo.rotateX(-Math.PI / 2);
      const loopMesh = new THREE.Mesh(loopGeo, fig8Mat);
      loopMesh.position.set(cx, 0.055, -52);
      this.group.add(loopMesh);
      this.disposables.push(loopGeo);
    }
    // Elevated Figure-8 Crossover Arch framing the north crossing (x=0, z=-52)
    const archGeo = new THREE.TorusGeometry(21, 0.65, 10, 32, Math.PI);
    const archMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.22,
      metalness: 0.7,
    });
    this.nightEmissiveMats.push({ mat: archMat, day: 0.9, night: 2.4 });
    const arch = new THREE.Mesh(archGeo, archMat);
    arch.position.set(0, 0, -52);
    arch.rotation.y = Math.PI / 4;
    this.group.add(arch);
    this.disposables.push(fig8Mat, archGeo, archMat);

    // 5c. 12 Hidden Collectible Golden Stars across Arena ramps, bowl, crossover, and corners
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
      [0, 12.2, 16],       // Hero ramp crest
      [0, 14.5, -10],      // Hero ramp mid-air ring 1
      [0, 2.4, -52],       // Figure-8 crossover center
      [-46, 2.4, -52],     // Figure-8 west loop center
      [46, 2.4, -52],      // Figure-8 east loop center
      [-70, 10.6, -6],     // West ramp crest
      [86, 10.4, 28],      // East ramp crest
      [-56, 9.8, 80],      // SW double kicker launch
      [112, 8.8, -102],    // Banked stunt bowl high rim
      [-118, 2.6, -118],   // NW corner hideout
      [118, 2.6, 118],     // SE corner hideout
      [-118, 2.6, 118],    // SW corner behind ramp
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

    // 6. Sunlit Ocean Below & Distant Coastal Skyline Spires in Golden-Hour Haze
    const oceanGeo = new THREE.PlaneGeometry(2400, 2400);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b4f6c,
      roughness: 0.16,
      metalness: 0.15,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      envMapIntensity: 0.9,
    });
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.y = -48;
    this.group.add(ocean);

    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x62748a,
      roughness: 0.42,
      metalness: 0.55,
      envMapIntensity: 0.8,
    });
    const towerCount = 46;
    const towers = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    let seed = 4242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < towerCount; i++) {
      const ang = (i / towerCount) * Math.PI * 2 + (rand() - 0.5) * 0.08;
      const dist = 250 + rand() * 190;
      const tw = 16 + rand() * 26;
      const td = 16 + rand() * 26;
      const th = 42 + rand() * 135;
      dummy.position.set(Math.cos(ang) * dist, -48 + th * 0.5, Math.sin(ang) * dist);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(tw, th, td);
      dummy.updateMatrix();
      towers.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.58 + (rand() - 0.5) * 0.04, 0.14, 0.34 + rand() * 0.22);
      towers.setColorAt(i, tint);
    }
    towers.instanceMatrix.needsUpdate = true;
    if (towers.instanceColor) towers.instanceColor.needsUpdate = true;
    this.group.add(towers);

    this.disposables.push(
      deckGeo,
      deckMat,
      slabGeo,
      slabMat,
      ringMatCyan,
      ringMatGold,
      padGeo,
      padMat,
      bowlGeo,
      bowlMat,
      railMat,
      stripMat,
      wallGeo,
      glowGeo,
      oceanGeo,
      oceanMat,
      towerGeo,
      towerMat
    );
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
  }
}
