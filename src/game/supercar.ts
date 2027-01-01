import * as THREE from 'three';
import { ProceduralTextures } from './textures';
import { CarCustomization, RacerConfig } from '../types/racing';
import { getPaintFinish, getRimFinish, getUnderglowSpec } from './garage';
import { attachRacingDriver, DRIVER_SEAT_PROFILES, RacingDriverHandle } from './racingDriver';

export interface SupercarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelMeshes: THREE.Group[]; // [FL, FR, RL, RR]
  wheelMounts?: THREE.Group[]; // [FL, FR, RL, RR] fixed mounts adjusted for grounded contact
  wheelBaseYs?: number[];
  frontWheelPivots: THREE.Group[]; // [FL, FR]
  brakeDiscMats: THREE.MeshStandardMaterial[];
  taillightMat: THREE.MeshStandardMaterial;
  nitroFlames: THREE.Sprite[];
  canopyMesh: THREE.Mesh;
  shadowPlane?: THREE.Mesh;
  shadowMat?: THREE.MeshBasicMaterial;
  underglowMesh?: THREE.Mesh;
  underglowMat?: THREE.MeshBasicMaterial;
  hasUnderglow?: () => boolean;
  cockpitGroup?: THREE.Group;
  steeringWheel?: THREE.Group;
  exteriorWheel?: THREE.Group;
  driver?: RacingDriverHandle;
  dashCanvas?: HTMLCanvasElement;
  dashCtx?: CanvasRenderingContext2D;
  dashTexture?: THREE.CanvasTexture;
  setCockpitMode: (enabled: boolean) => void;
  setNightMode: (isNight: boolean) => void;
  setCustomization: (customization: CarCustomization) => void;
  triggerPartPop?: (kind: 'paint' | 'spoiler' | 'rim' | 'underglow') => void;
  updateShowcasePop?: (dt: number) => void;
  updateCockpitDash?: (
    speedKmh: number,
    gear: number,
    rpmRatio: number,
    nitro: number,
    isBoosting: boolean
  ) => void;
  dispose: () => void;
}

interface BodyStation {
  z: number;
  halfW: number;      // outer fender / shoulder max half-width
  shoulderY: number;  // height at upper fender crest
  centerY: number;    // height at car centerline (hood / cowl / decklid)
  midW: number;       // waist half-width (sculpted lower door line)
  midY: number;       // vertical position of side undercut crease
  sillW: number;      // lower sill half-width
  underY: number;     // lower underbody Y
  domeLift?: number;  // subtle GT hood power-dome crest lift
}

/**
 * Aggressive, low-slung widebody GT sports coupe silhouette modeled on the
 * homepage hero car: long sculpted power-dome hood, taut waist, flared rear
 * haunches, crisp front nose, and tucked rear fascia.
 */
const HULL_KEY_STATIONS: BodyStation[] = [
  // Tucked curved rear bumper & fascia sweeping cleanly into carbon rear diffuser
  { z: -2.22, halfW: 0.78, shoulderY: 0.77, centerY: 0.76,  midW: 0.84, midY: 0.50, sillW: 0.70, underY: 0.30, domeLift: 0.0 },
  { z: -2.02, halfW: 0.94, shoulderY: 0.84, centerY: 0.80,  midW: 0.96, midY: 0.53, sillW: 0.76, underY: 0.25, domeLift: 0.008 },
  // Wide muscular rear haunches over rear tires (z = -1.30)
  { z: -1.70, halfW: 1.03, shoulderY: 0.90, centerY: 0.83,  midW: 1.02, midY: 0.56, sillW: 0.76, underY: 0.23, domeLift: 0.008 },
  { z: -1.30, halfW: 1.06, shoulderY: 0.925, centerY: 0.835, midW: 1.03, midY: 0.57, sillW: 0.72, underY: 0.23, domeLift: 0.006 },
  { z: -0.86, halfW: 1.00, shoulderY: 0.88, centerY: 0.81,  midW: 0.95, midY: 0.53, sillW: 0.78, underY: 0.21, domeLift: 0.004 },
  // Sculpted taut door waist catching warm sunset / cool headlight reflections
  { z: -0.44, halfW: 0.935, shoulderY: 0.835, centerY: 0.78, midW: 0.88, midY: 0.49, sillW: 0.85, underY: 0.195, domeLift: 0.0 },
  { z:  0.05, halfW: 0.935, shoulderY: 0.825, centerY: 0.77, midW: 0.885, midY: 0.48, sillW: 0.86, underY: 0.195, domeLift: 0.0 },
  { z:  0.52, halfW: 0.955, shoulderY: 0.815, centerY: 0.76, midW: 0.915, midY: 0.485, sillW: 0.86, underY: 0.195, domeLift: 0.012 },
  // Long aggressive GT front hood with raised power-dome crease
  { z:  0.94, halfW: 1.00, shoulderY: 0.81, centerY: 0.735, midW: 0.975, midY: 0.49, sillW: 0.81, underY: 0.195, domeLift: 0.032 },
  // Wide flared front fenders over front tires (z = +1.34)
  { z:  1.34, halfW: 1.03, shoulderY: 0.795, centerY: 0.695, midW: 0.995, midY: 0.48, sillW: 0.74, underY: 0.195, domeLift: 0.036 },
  { z:  1.78, halfW: 0.955, shoulderY: 0.675, centerY: 0.59, midW: 0.935, midY: 0.42, sillW: 0.82, underY: 0.195, domeLift: 0.024 },
  // Sharp low sweeping GT nose above wide honeycomb grille
  { z:  2.10, halfW: 0.82, shoulderY: 0.535, centerY: 0.485, midW: 0.855, midY: 0.34, sillW: 0.77, underY: 0.19, domeLift: 0.010 },
  { z:  2.29, halfW: 0.61, shoulderY: 0.435, centerY: 0.405, midW: 0.69, midY: 0.295, sillW: 0.62, underY: 0.195, domeLift: 0.0 },
];

/**
 * Generates a seamless compound-curved widebody GT coupe lower hull by lofting
 * smooth spline cross-sections along Z with sculpted wheel-arch recesses.
 */
function createLoftedBodyHull(): THREE.BufferGeometry {
  const cTop = new THREE.CatmullRomCurve3(
    HULL_KEY_STATIONS.map((s) => new THREE.Vector3(s.halfW, s.shoulderY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cMid = new THREE.CatmullRomCurve3(
    HULL_KEY_STATIONS.map((s) => new THREE.Vector3(s.midW, s.midY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cBot = new THREE.CatmullRomCurve3(
    HULL_KEY_STATIONS.map((s) => new THREE.Vector3(s.sillW, s.underY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cCenter = new THREE.CatmullRomCurve3(
    HULL_KEY_STATIONS.map((s) => new THREE.Vector3(s.centerY, s.domeLift ?? 0, s.z)),
    false,
    'centripetal',
    0.5
  );

  const zSteps = 60;
  const halfPts = 16;
  const ringPts = halfPts * 2 + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pTop = new THREE.Vector3();
  const pMid = new THREE.Vector3();
  const pBot = new THREE.Vector3();
  const pCen = new THREE.Vector3();

  const wheelRecess = (z: number, y: number): number => {
    let pull = 0;
    const wheels = [
      { cz: 1.34, cy: 0.365, r: 0.455, strength: 0.36 },
      { cz: -1.30, cy: 0.375, r: 0.485, strength: 0.40 },
    ];
    for (const w of wheels) {
      const dz = z - w.cz;
      const dy = y - w.cy;
      const d = Math.sqrt(dz * dz + dy * dy);
      if (d < w.r && y < w.cy + w.r * 0.90) {
        const k = 1 - d / w.r;
        const smooth = k * k * (3 - 2 * k);
        pull = Math.max(pull, smooth * w.strength);
      }
    }
    return pull;
  };

  for (let i = 0; i <= zSteps; i++) {
    const t = i / zSteps;
    cTop.getPoint(t, pTop);
    cMid.getPoint(t, pMid);
    cBot.getPoint(t, pBot);
    cCenter.getPoint(t, pCen);

    const z = pTop.z;
    const halfW = pTop.x;
    const shoulderY = pTop.y;
    const midW = pMid.x;
    const midY = pMid.y;
    const sillW = pBot.x;
    const underY = pBot.y;
    const centerY = pCen.x;
    const domeLift = pCen.y;

    const rx = new Float32Array(halfPts + 1);
    const ry = new Float32Array(halfPts + 1);

    // Sculpted GT coupe cross-section: crisp side crease + flat hood shoulder + power dome
    rx[0] = 0; ry[0] = underY;
    rx[1] = sillW * 0.50; ry[1] = underY;
    rx[2] = sillW * 0.84; ry[2] = underY + 0.008;
    rx[3] = sillW * 0.98; ry[3] = underY + 0.025;
    rx[4] = THREE.MathUtils.lerp(sillW, midW, 0.36); ry[4] = THREE.MathUtils.lerp(underY + 0.025, midY, 0.30);
    rx[5] = THREE.MathUtils.lerp(sillW, midW, 0.78); ry[5] = THREE.MathUtils.lerp(underY + 0.025, midY, 0.68);
    rx[6] = midW; ry[6] = midY;
    rx[7] = THREE.MathUtils.lerp(midW, halfW, 0.45) + 0.016; ry[7] = THREE.MathUtils.lerp(midY, shoulderY, 0.34);
    rx[8] = THREE.MathUtils.lerp(midW, halfW, 0.84) + 0.022; ry[8] = THREE.MathUtils.lerp(midY, shoulderY, 0.66);
    rx[9] = halfW; ry[9] = THREE.MathUtils.lerp(midY, shoulderY, 0.88);
    rx[10] = halfW * 0.95; ry[10] = shoulderY;
    rx[11] = halfW * 0.84; ry[11] = THREE.MathUtils.lerp(shoulderY, centerY, 0.14) + domeLift * 0.15;
    rx[12] = halfW * 0.68; ry[12] = THREE.MathUtils.lerp(shoulderY, centerY, 0.38) + domeLift * 0.25;
    rx[13] = halfW * 0.50; ry[13] = THREE.MathUtils.lerp(shoulderY, centerY, 0.64) + domeLift * 0.55;
    rx[14] = halfW * 0.30; ry[14] = THREE.MathUtils.lerp(shoulderY, centerY, 0.86) + domeLift * 0.92;
    rx[15] = halfW * 0.13; ry[15] = THREE.MathUtils.lerp(shoulderY, centerY, 0.97) + domeLift;
    rx[16] = 0; ry[16] = centerY + domeLift;

    const rearCurve = z < -1.80 ? Math.pow((-1.80 - z) / 0.42, 2) * 0.12 : 0;
    const frontCurve = z > 1.78 ? Math.pow((z - 1.78) / 0.51, 2) * 0.14 : 0;

    for (let k = 2; k <= 9; k++) {
      const pull = wheelRecess(z, ry[k]);
      rx[k] = Math.max(0.50, rx[k] - pull);
    }

    for (let j = 0; j < ringPts; j++) {
      const isLeft = j <= halfPts;
      const idx = isLeft ? j : ringPts - 1 - j;
      const x = isLeft ? -rx[idx] : rx[idx];
      const y = ry[idx];
      const normX = Math.min(1, Math.abs(x) / Math.max(0.01, halfW));
      const zWarp = z + (rearCurve - frontCurve) * normX * normX;
      positions.push(x, y, zWarp);
      uvs.push(j / (ringPts - 1), t);
    }
  }

  for (let i = 0; i < zSteps; i++) {
    for (let j = 0; j < ringPts - 1; j++) {
      const a = i * ringPts + j;
      const b = (i + 1) * ringPts + j;
      const c = (i + 1) * ringPts + (j + 1);
      const d = i * ringPts + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const rearCenterIdx = positions.length / 3;
  positions.push(0, 0.52, HULL_KEY_STATIONS[0].z - 0.02);
  uvs.push(0.5, 0);
  for (let j = 0; j < ringPts - 1; j++) {
    indices.push(rearCenterIdx, j + 1, j);
  }

  const frontStart = zSteps * ringPts;
  const frontCenterIdx = positions.length / 3;
  positions.push(0, 0.34, HULL_KEY_STATIONS[HULL_KEY_STATIONS.length - 1].z + 0.02);
  uvs.push(0.5, 1);
  for (let j = 0; j < ringPts - 1; j++) {
    indices.push(frontCenterIdx, frontStart + j, frontStart + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a ribbon-like elliptical tube directly along a spline.
 */
function createEllipticalTube(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  radiusX: number,
  radiusY: number,
  radialSegments = 12
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();
  const norm = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, p);
    const tangent = frames.tangents[i];
    side.crossVectors(up, tangent);
    if (side.lengthSq() < 0.0001) {
      side.set(1, 0, 0);
    } else {
      side.normalize();
    }
    norm.crossVectors(tangent, side).normalize();

    const taper = Math.sin(Math.min(1, t) * Math.PI) * 0.22 + 0.78;
    for (let j = 0; j <= radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const cx = Math.cos(theta) * radiusX * taper;
      const cy = Math.sin(theta) * radiusY * taper;
      positions.push(
        p.x + side.x * cx + norm.x * cy,
        p.y + side.y * cx + norm.y * cy,
        p.z + side.z * cx + norm.z * cy
      );
      uvs.push(j / radialSegments, t);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sleek fastback GT coupe greenhouse stations: set slightly further back
 * for the iconic long-hood / short-deck silhouette while keeping generous
 * headroom (>= 1.15m) over the rigged racing driver.
 */
const CANOPY_STATIONS = [
  { z: -1.64, halfW: 0.56, baseY: 0.82, topY: 0.855 },
  { z: -1.24, halfW: 0.69, baseY: 0.825, topY: 1.045 },
  { z: -0.76, halfW: 0.74, baseY: 0.82, topY: 1.195 },
  { z: -0.26, halfW: 0.76, baseY: 0.81, topY: 1.248 },
  { z:  0.16, halfW: 0.75, baseY: 0.79, topY: 1.205 },
  { z:  0.52, halfW: 0.72, baseY: 0.76, topY: 0.99 },
  { z:  0.80, halfW: 0.67, baseY: 0.735, topY: 0.785 },
  { z:  0.90, halfW: 0.62, baseY: 0.725, topY: 0.735 },
];

function buildCanopySampler() {
  const cW = new THREE.CatmullRomCurve3(
    CANOPY_STATIONS.map((s) => new THREE.Vector3(s.halfW, s.baseY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cT = new THREE.CatmullRomCurve3(
    CANOPY_STATIONS.map((s) => new THREE.Vector3(s.topY, 0, s.z)),
    false,
    'centripetal',
    0.5
  );
  const zMin = CANOPY_STATIONS[0].z;
  const zMax = CANOPY_STATIONS[CANOPY_STATIONS.length - 1].z;
  const pW = new THREE.Vector3();
  const pT = new THREE.Vector3();

  return (
    targetZ: number,
    theta: number,
    out: THREE.Vector3,
    radialOffset = 0,
    yOffset = 0
  ): THREE.Vector3 => {
    const zClamped = THREE.MathUtils.clamp(targetZ, zMin, zMax);
    let lo = 0;
    let hi = 1;
    let t = (zClamped - zMin) / (zMax - zMin);
    for (let iter = 0; iter < 12; iter++) {
      cW.getPoint(t, pW);
      if (pW.z < zClamped) lo = t;
      else hi = t;
      t = 0.5 * (lo + hi);
    }
    cW.getPoint(t, pW);
    cT.getPoint(t, pT);
    const hw = pW.x + radialOffset;
    const by = pW.y;
    const ty = pT.x;
    const archH = Math.max(0.015, ty - by) + radialOffset * 0.55;
    const sinT = Math.sin(theta);
    const x = Math.cos(theta) * hw;
    const y = by + Math.pow(Math.max(0, sinT), 0.62) * archH + yOffset;
    return out.set(x, y, pW.z);
  };
}

function buildHullTopSampler() {
  const cTop = new THREE.CatmullRomCurve3(
    HULL_KEY_STATIONS.map((s) => new THREE.Vector3(s.halfW, s.shoulderY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cCenter = new THREE.CatmullRomCurve3(
    HULL_KEY_STATIONS.map((s) => new THREE.Vector3(s.centerY, s.domeLift ?? 0, s.z)),
    false,
    'centripetal',
    0.5
  );
  const zMin = HULL_KEY_STATIONS[0].z;
  const zMax = HULL_KEY_STATIONS[HULL_KEY_STATIONS.length - 1].z;
  const pTop = new THREE.Vector3();
  const pCen = new THREE.Vector3();

  return (absNormX: number, targetZ: number, out: THREE.Vector3, yOffset = 0): THREE.Vector3 => {
    const zClamped = THREE.MathUtils.clamp(targetZ, zMin, zMax);
    let lo = 0;
    let hi = 1;
    let t = (zClamped - zMin) / (zMax - zMin);
    for (let iter = 0; iter < 12; iter++) {
      cTop.getPoint(t, pTop);
      if (pTop.z < zClamped) lo = t;
      else hi = t;
      t = 0.5 * (lo + hi);
    }
    cTop.getPoint(t, pTop);
    cCenter.getPoint(t, pCen);
    const halfW = pTop.x;
    const shoulderY = pTop.y;
    const centerY = pCen.x;
    const domeLift = pCen.y;

    const u = THREE.MathUtils.clamp(absNormX, 0, 0.95);
    const pts: Array<[number, number]> = [
      [0.0, centerY + domeLift],
      [0.13, THREE.MathUtils.lerp(shoulderY, centerY, 0.97) + domeLift],
      [0.30, THREE.MathUtils.lerp(shoulderY, centerY, 0.86) + domeLift * 0.92],
      [0.50, THREE.MathUtils.lerp(shoulderY, centerY, 0.64) + domeLift * 0.55],
      [0.68, THREE.MathUtils.lerp(shoulderY, centerY, 0.38) + domeLift * 0.25],
      [0.84, THREE.MathUtils.lerp(shoulderY, centerY, 0.14) + domeLift * 0.15],
      [0.95, shoulderY],
    ];
    let y = shoulderY;
    for (let k = 0; k < pts.length - 1; k++) {
      const [u0, y0] = pts[k];
      const [u1, y1] = pts[k + 1];
      if (u >= u0 && u <= u1) {
        y = THREE.MathUtils.lerp(y0, y1, (u - u0) / (u1 - u0));
        break;
      }
    }

    const rearCurve = pTop.z < -1.80 ? Math.pow((-1.80 - pTop.z) / 0.42, 2) * 0.12 : 0;
    const frontCurve = pTop.z > 1.78 ? Math.pow((pTop.z - 1.78) / 0.51, 2) * 0.14 : 0;
    const zWarp = pTop.z + (rearCurve - frontCurve) * u * u;
    return out.set(halfW * u, y + yOffset, zWarp);
  };
}

function createConformalHullPatch(
  sampleTop: (absNormX: number, z: number, out: THREE.Vector3, yOffset?: number) => THREE.Vector3,
  side: -1 | 1,
  uMin: number,
  uMax: number,
  zMin: number,
  zMax: number,
  offsetY: number,
  taperEnds = true,
  uSteps = 10,
  zSteps = 14
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();

  for (let iz = 0; iz <= zSteps; iz++) {
    const vz = iz / zSteps;
    const z = THREE.MathUtils.lerp(zMin, zMax, vz);
    const zPinch = taperEnds ? 0.72 + 0.28 * Math.sin(vz * Math.PI) : 1.0;
    const uMid = (uMin + uMax) * 0.5;
    const uHalf = (uMax - uMin) * 0.5 * zPinch;
    for (let iu = 0; iu <= uSteps; iu++) {
      const vu = iu / uSteps;
      const u = THREE.MathUtils.lerp(uMid - uHalf, uMid + uHalf, vu);
      sampleTop(u, z, p, offsetY);
      positions.push(side * p.x, p.y, p.z);
      uvs.push(vu, vz);
    }
  }

  const stride = uSteps + 1;
  for (let iz = 0; iz < zSteps; iz++) {
    for (let iu = 0; iu < uSteps; iu++) {
      const a = iz * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      if (side > 0) {
        indices.push(a, c, b, b, c, d);
      } else {
        indices.push(a, b, c, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createConformalPatchSkirt(
  sampleTop: (absNormX: number, z: number, out: THREE.Vector3, yOffset?: number) => THREE.Vector3,
  side: -1 | 1,
  uMin: number,
  uMax: number,
  zMin: number,
  zMax: number,
  topOffsetY: number,
  sinkDepth: number,
  taperEnds = true
): THREE.BufferGeometry {
  const perimeter: Array<{ u: number; z: number }> = [];
  const zSteps = 10;
  const uSteps = 6;

  const boundsAt = (vz: number) => {
    const z = THREE.MathUtils.lerp(zMin, zMax, vz);
    const zPinch = taperEnds ? 0.72 + 0.28 * Math.sin(vz * Math.PI) : 1.0;
    const uMid = (uMin + uMax) * 0.5;
    const uHalf = (uMax - uMin) * 0.5 * zPinch;
    return { z, uL: uMid - uHalf, uR: uMid + uHalf };
  };

  for (let iu = 0; iu < uSteps; iu++) {
    const { z, uL, uR } = boundsAt(0);
    perimeter.push({ u: THREE.MathUtils.lerp(uL, uR, iu / uSteps), z });
  }
  for (let iz = 0; iz < zSteps; iz++) {
    const { z, uR } = boundsAt(iz / zSteps);
    perimeter.push({ u: uR, z });
  }
  for (let iu = uSteps; iu > 0; iu--) {
    const { z, uL, uR } = boundsAt(1);
    perimeter.push({ u: THREE.MathUtils.lerp(uL, uR, iu / uSteps), z });
  }
  for (let iz = zSteps; iz > 0; iz--) {
    const { z, uL } = boundsAt(iz / zSteps);
    perimeter.push({ u: uL, z });
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const n = perimeter.length;

  for (let i = 0; i <= n; i++) {
    const pt = perimeter[i % n];
    sampleTop(pt.u, pt.z, p, topOffsetY);
    positions.push(side * p.x, p.y, p.z);
    uvs.push(i / n, 1);
    positions.push(side * p.x, p.y - sinkDepth, p.z);
    uvs.push(i / n, 0);
  }

  for (let i = 0; i < n; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates dual racing stripes hugging the sculpted hood & rear decklid cleanly.
 */
function createCenteredStripeGeometry(
  sampleTop: (absNormX: number, z: number, out: THREE.Vector3, yOffset?: number) => THREE.Vector3,
  xOffset: number,
  stripeWidth: number,
  zMin: number,
  zMax: number,
  offsetY = 0.0055,
  zSteps = 32
): THREE.BufferGeometry {
  const cTop = new THREE.CatmullRomCurve3(
    HULL_KEY_STATIONS.map((s) => new THREE.Vector3(s.halfW, s.shoulderY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const pTop = new THREE.Vector3();
  const p = new THREE.Vector3();

  const wSteps = 4;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const zHullMin = HULL_KEY_STATIONS[0].z;
  const zHullMax = HULL_KEY_STATIONS[HULL_KEY_STATIONS.length - 1].z;

  for (let iz = 0; iz <= zSteps; iz++) {
    const vz = iz / zSteps;
    const z = THREE.MathUtils.lerp(zMin, zMax, vz);
    let lo = 0;
    let hi = 1;
    let t = THREE.MathUtils.clamp((z - zHullMin) / (zHullMax - zHullMin), 0, 1);
    for (let iter = 0; iter < 10; iter++) {
      cTop.getPoint(t, pTop);
      if (pTop.z < z) lo = t;
      else hi = t;
      t = 0.5 * (lo + hi);
    }
    const halfW = Math.max(0.2, pTop.x);
    for (let iw = 0; iw <= wSteps; iw++) {
      const vw = iw / wSteps;
      const x = xOffset + (vw - 0.5) * stripeWidth;
      const u = THREE.MathUtils.clamp(Math.abs(x) / halfW, 0, 0.94);
      sampleTop(u, z, p, offsetY);
      positions.push(Math.sign(x || 1) * p.x, p.y, p.z);
      uvs.push(vw, vz);
    }
  }

  const stride = wSteps + 1;
  for (let iz = 0; iz < zSteps; iz++) {
    for (let iw = 0; iw < wSteps; iw++) {
      const a = iz * stride + iw;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createTeardropCanopyGeometry(): THREE.BufferGeometry {
  const cW = new THREE.CatmullRomCurve3(
    CANOPY_STATIONS.map((s) => new THREE.Vector3(s.halfW, s.baseY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cT = new THREE.CatmullRomCurve3(
    CANOPY_STATIONS.map((s) => new THREE.Vector3(s.topY, 0, s.z)),
    false,
    'centripetal',
    0.5
  );

  const zSteps = 36;
  const arcSteps = 26;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pW = new THREE.Vector3();
  const pT = new THREE.Vector3();

  for (let i = 0; i <= zSteps; i++) {
    const t = i / zSteps;
    cW.getPoint(t, pW);
    cT.getPoint(t, pT);
    const z = pW.z;
    const hw = pW.x;
    const by = pW.y;
    const ty = pT.x;
    const archH = Math.max(0.015, ty - by);

    for (let j = 0; j <= arcSteps; j++) {
      const u = j / arcSteps;
      const theta = Math.PI * (1 - u);
      const x = Math.cos(theta) * hw;
      const sinT = Math.sin(theta);
      const y = by + Math.pow(Math.max(0, sinT), 0.62) * archH;
      positions.push(x, y, z);
      uvs.push(u, t);
    }
  }

  const stride = arcSteps + 1;
  for (let i = 0; i < zSteps; i++) {
    for (let j = 0; j < arcSteps; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a flush body-colored GT coupe roof cap hugging the upper canopy arc.
 */
function createFlushRoofSkinGeometry(): THREE.BufferGeometry {
  const cW = new THREE.CatmullRomCurve3(
    CANOPY_STATIONS.map((s) => new THREE.Vector3(s.halfW, s.baseY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cT = new THREE.CatmullRomCurve3(
    CANOPY_STATIONS.map((s) => new THREE.Vector3(s.topY, 0, s.z)),
    false,
    'centripetal',
    0.5
  );

  const tStart = 0.25;
  const tEnd = 0.72;
  const zSteps = 24;
  const arcSteps = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pW = new THREE.Vector3();
  const pT = new THREE.Vector3();

  for (let i = 0; i <= zSteps; i++) {
    const vz = i / zSteps;
    const t = THREE.MathUtils.lerp(tStart, tEnd, vz);
    cW.getPoint(t, pW);
    cT.getPoint(t, pT);
    const z = pW.z;
    const hw = pW.x;
    const by = pW.y;
    const ty = pT.x;
    const archH = Math.max(0.015, ty - by);
    const arcHalfSpan = THREE.MathUtils.lerp(0.95, 1.38, Math.sin(vz * Math.PI));

    for (let j = 0; j <= arcSteps; j++) {
      const vu = j / arcSteps;
      const theta = Math.PI * 0.5 + (vu - 0.5) * arcHalfSpan;
      const x = -Math.cos(theta) * hw;
      const sinT = Math.sin(theta);
      const lift = 0.002 + 0.009 * Math.sin(vu * Math.PI) * Math.sin(vz * Math.PI);
      const y = by + Math.pow(Math.max(0, sinT), 0.62) * archH + lift;
      positions.push(x, y, z);
      uvs.push(vu, vz);
    }
  }

  const stride = arcSteps + 1;
  for (let i = 0; i < zSteps; i++) {
    for (let j = 0; j < arcSteps; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates dual racing stripes hugging the GT roof panel cleanly.
 */
function createRoofStripePatch(xOffset: number, stripeWidth: number): THREE.BufferGeometry {
  const cW = new THREE.CatmullRomCurve3(
    CANOPY_STATIONS.map((s) => new THREE.Vector3(s.halfW, s.baseY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cT = new THREE.CatmullRomCurve3(
    CANOPY_STATIONS.map((s) => new THREE.Vector3(s.topY, 0, s.z)),
    false,
    'centripetal',
    0.5
  );

  const tStart = 0.255;
  const tEnd = 0.715;
  const zSteps = 22;
  const wSteps = 4;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pW = new THREE.Vector3();
  const pT = new THREE.Vector3();

  for (let i = 0; i <= zSteps; i++) {
    const vz = i / zSteps;
    const t = THREE.MathUtils.lerp(tStart, tEnd, vz);
    cW.getPoint(t, pW);
    cT.getPoint(t, pT);
    const hw = pW.x;
    const by = pW.y;
    const ty = pT.x;
    const archH = Math.max(0.015, ty - by);

    for (let j = 0; j <= wSteps; j++) {
      const vw = j / wSteps;
      const x = xOffset + (vw - 0.5) * stripeWidth;
      const clampedRatio = THREE.MathUtils.clamp(x / Math.max(0.01, hw), -0.92, 0.92);
      const theta = Math.acos(-clampedRatio);
      const sinT = Math.sin(theta);
      const lift = 0.005 + 0.009 * Math.max(0, 1 - Math.abs(clampedRatio)) * Math.sin(vz * Math.PI);
      const y = by + Math.pow(Math.max(0, sinT), 0.62) * archH + lift;
      positions.push(x, y, pW.z);
      uvs.push(vw, vz);
    }
  }

  const stride = wSteps + 1;
  for (let i = 0; i < zSteps; i++) {
    for (let j = 0; j < wSteps; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createCurvedWingBladeGeometry(): THREE.BufferGeometry {
  const airfoil = new THREE.Shape();
  airfoil.moveTo(-0.18, 0.012);
  airfoil.quadraticCurveTo(0.0, 0.044, 0.175, 0.018);
  airfoil.quadraticCurveTo(0.195, 0.004, 0.165, -0.006);
  airfoil.quadraticCurveTo(0.0, 0.006, -0.18, -0.005);
  airfoil.closePath();

  const span = 1.66;
  const geo = new THREE.ExtrudeGeometry(airfoil, {
    depth: span,
    curveSegments: 24,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.01,
    bevelSegments: 3,
    steps: 24,
  });
  geo.translate(0, 0, -span * 0.5);
  geo.rotateY(Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const nx = x / (span * 0.5);
    const archY = -0.036 * nx * nx;
    const sweepZ = -0.095 * nx * nx;
    pos.setY(i, pos.getY(i) + archY);
    pos.setZ(i, pos.getZ(i) + sweepZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function createCurvedRearFasciaGeometry(): THREE.BufferGeometry {
  const wSteps = 24;
  const hSteps = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= hSteps; iy++) {
    const v = iy / hSteps;
    const y = THREE.MathUtils.lerp(0.50, 0.74, v);
    const halfW = THREE.MathUtils.lerp(0.74, 0.85, v);
    const zInset = THREE.MathUtils.lerp(0.04, 0.0, v);
    for (let ix = 0; ix <= wSteps; ix++) {
      const u = ix / wSteps;
      const nx = (u - 0.5) * 2;
      const x = nx * halfW;
      const z = -2.205 + nx * nx * 0.14 + zInset;
      positions.push(x, y, z);
      uvs.push(u * 2.5, v);
    }
  }

  const stride = wSteps + 1;
  for (let iy = 0; iy < hSteps; iy++) {
    for (let ix = 0; ix < wSteps; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createRacingSeatGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.18, 0);
  s.quadraticCurveTo(0, -0.02, 0.18, 0);
  s.quadraticCurveTo(0.22, 0.04, 0.21, 0.22);
  s.quadraticCurveTo(0.19, 0.42, 0.11, 0.52);
  s.quadraticCurveTo(0, 0.56, -0.11, 0.52);
  s.quadraticCurveTo(-0.19, 0.42, -0.21, 0.22);
  s.quadraticCurveTo(-0.22, 0.04, -0.18, 0);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.075,
    curveSegments: 24,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -0.0375);
  return geo;
}

/**
 * Picks a tasteful automotive racing stripe color matching the active paint finish.
 * On Midnight Blue (the homepage hero spec), uses vibrant metallic electric blue!
 */
function resolveStripeColor(paintId: string): number {
  switch (paintId) {
    case 'midnight_blue': return 0x1d6bff;
    case 'liquid_silver': return 0x152238;
    case 'crimson_pearl': return 0x121418;
    case 'emerald_carbon': return 0x16a34a;
    case 'solar_gold': return 0x14171d;
    case 'obsidian_stealth': return 0x3b82f6;
    case 'glacier_white': return 0x1d4ed8;
    case 'sunset_orange': return 0x121418;
    case 'cyber_violet': return 0x22d3ee;
    default: return 0x1d6bff;
  }
}

export function createSupercar(
  config: RacerConfig,
  textures: ProceduralTextures,
  _isSoftwareGl: boolean
): SupercarRig {
  const root = new THREE.Group();
  root.name = 'carRoot';
  root.rotation.order = 'YXZ';
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'carChassis';
  bodyGroup.rotation.order = 'YXZ';
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];

  // Default hero paint: deep dark metallic blue clearcoat matching homepage GT coupe
  const baseColor = config.isPlayer ? 0x102b5c : new THREE.Color(config.colorHex).getHex();
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: baseColor,
    metalness: config.isPlayer ? 0.88 : 0.86,
    roughness: config.isPlayer ? 0.14 : 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    flatShading: false,
    reflectivity: 1.0,
    envMapIntensity: config.isPlayer ? 1.9 : 1.4,
  });

  // Dynamic clearcoat racing stripe paint matching homepage dual blue stripes
  const stripeMat = new THREE.MeshPhysicalMaterial({
    color: config.isPlayer ? 0x1d6bff : 0x151820,
    metalness: 0.82,
    roughness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.75,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  // Gloss obsidian trim for headlight housings, window gaskets, grille bezel & aero blades
  const glossBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0e13,
    metalness: 0.65,
    roughness: 0.12,
    clearcoat: 0.96,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.3,
  });

  // Satin woven carbon-fiber for splitter, side skirts, canards, diffuser & rear wing
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x191c22,
    map: textures.carbonMap,
    metalness: 0.56,
    roughness: 0.34,
    envMapIntensity: 1.05,
  });

  const diffuserMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    map: textures.carbonMap,
    metalness: 0.52,
    roughness: 0.38,
    envMapIntensity: 0.85,
  });

  const meshGrilleMat = new THREE.MeshStandardMaterial({
    color: 0x11141a,
    map: textures.meshGrilleMap,
    roughness: 0.78,
    metalness: 0.38,
    envMapIntensity: 0.45,
    side: THREE.DoubleSide,
  });

  const exhaustRecessMat = new THREE.MeshStandardMaterial({
    color: 0x090b0f,
    map: textures.meshGrilleMap,
    roughness: 0.90,
    metalness: 0.22,
    envMapIntensity: 0.22,
    side: THREE.DoubleSide,
  });

  const matteInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x14171d,
    roughness: 0.88,
    metalness: 0.08,
    envMapIntensity: 0.30,
  });

  // Crisp smoked automotive glass (clear driver visibility through windshield & side windows)
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1624,
    metalness: 0.28,
    roughness: 0.03,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    reflectivity: 0.98,
    transparent: true,
    opacity: 0.38,
    envMapIntensity: 1.75,
    depthWrite: false,
  });

  // Bright ice-blue/white LED headlights matching homepage coupe glow
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf4fbff,
    emissive: 0xc2e9ff,
    emissiveIntensity: 1.8,
    roughness: 0.08,
    toneMapped: false,
  });

  const amberMarkerMat = new THREE.MeshStandardMaterial({
    color: 0xff8a1a,
    emissive: 0xff6e00,
    emissiveIntensity: 1.5,
    roughness: 0.16,
    toneMapped: false,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff1e1e,
    emissive: 0xff1616,
    emissiveIntensity: 2.35,
    roughness: 0.10,
  });

  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: 0xaab5c4,
    metalness: 0.96,
    roughness: 0.16,
    clearcoat: 0.55,
    envMapIntensity: 1.65,
  });

  const mirrorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd0d8e4,
    metalness: 1.0,
    roughness: 0.04,
    envMapIntensity: 1.8,
  });

  const steeringMarkerMat = new THREE.MeshStandardMaterial({
    color: 0xcc1111,
    roughness: 0.45,
    metalness: 0.1,
  });

  disposables.push(
    paintMat,
    stripeMat,
    glossBlackMat,
    carbonMat,
    diffuserMat,
    meshGrilleMat,
    exhaustRecessMat,
    matteInteriorMat,
    canopyMat,
    headlightMat,
    amberMarkerMat,
    taillightMat,
    titaniumMat,
    mirrorGlassMat,
    steeringMarkerMat
  );

  const chassisGroup = new THREE.Group();
  chassisGroup.name = 'chassisShell';
  chassisGroup.position.y = -0.028;
  bodyGroup.add(chassisGroup);

  const sampleHullTop = buildHullTopSampler();
  const sampleCanopy = buildCanopySampler();

  const exteriorRoofGroup = new THREE.Group();
  chassisGroup.add(exteriorRoofGroup);

  // 1. Compound-Curved Widebody GT Coupe Hull
  const bodyHullGeo = createLoftedBodyHull();
  const bodyHull = new THREE.Mesh(bodyHullGeo, paintMat);
  bodyHull.castShadow = true;
  bodyHull.receiveShadow = true;
  chassisGroup.add(bodyHull);
  disposables.push(bodyHullGeo);

  // 1b. Dual Metallic Racing Stripes (Hood, Trunk Deck & Roof) — matches homepage hero look!
  for (const sx of [-0.155, 0.155]) {
    const hoodStripeGeo = createCenteredStripeGeometry(sampleHullTop, sx, 0.135, 0.88, 2.24, 0.0045, 28);
    const trunkStripeGeo = createCenteredStripeGeometry(sampleHullTop, sx, 0.135, -2.18, -1.62, 0.0045, 16);
    const roofStripeGeo = createRoofStripePatch(sx, 0.135);
    chassisGroup.add(
      new THREE.Mesh(hoodStripeGeo, stripeMat),
      new THREE.Mesh(trunkStripeGeo, stripeMat)
    );
    exteriorRoofGroup.add(new THREE.Mesh(roofStripeGeo, stripeMat));
    disposables.push(hoodStripeGeo, trunkStripeGeo, roofStripeGeo);
  }

  // 2. Watertight Wheel-Well Liners + Sculpted Body-Colored Widebody Fender-Arch Lips
  const frontWellR = 0.398;
  const rearWellR = 0.418;
  const frontWellGeo = new THREE.CylinderGeometry(frontWellR, frontWellR, 0.40, 28, 1, true, -Math.PI * 0.08, Math.PI * 1.16);
  frontWellGeo.rotateZ(Math.PI / 2);
  const rearWellGeo = new THREE.CylinderGeometry(rearWellR, rearWellR, 0.44, 28, 1, true, -Math.PI * 0.08, Math.PI * 1.16);
  rearWellGeo.rotateZ(Math.PI / 2);
  const frontBackGeo = new THREE.CircleGeometry(frontWellR + 0.01, 28);
  const rearBackGeo = new THREE.CircleGeometry(rearWellR + 0.01, 28);
  const wellLinerMat = new THREE.MeshStandardMaterial({
    color: 0x0a0d12,
    roughness: 0.96,
    metalness: 0.04,
    envMapIntensity: 0.14,
    side: THREE.DoubleSide,
  });

  // Molded widebody fender flare arch lips framing all 4 tires cleanly
  const frontArchLipGeo = new THREE.TorusGeometry(0.415, 0.032, 10, 28, Math.PI * 1.04);
  frontArchLipGeo.rotateY(Math.PI / 2);
  const rearArchLipGeo = new THREE.TorusGeometry(0.436, 0.036, 10, 28, Math.PI * 1.04);
  rearArchLipGeo.rotateY(Math.PI / 2);

  const wellSpecs = [
    { x:  0.74, archX:  0.985, y: 0.405, z:  1.34, isFront: true },
    { x: -0.74, archX: -0.985, y: 0.405, z:  1.34, isFront: true },
    { x:  0.76, archX:  1.015, y: 0.420, z: -1.30, isFront: false },
    { x: -0.76, archX: -1.015, y: 0.420, z: -1.30, isFront: false },
  ];
  for (const w of wellSpecs) {
    const sign = Math.sign(w.x);
    const liner = new THREE.Mesh(w.isFront ? frontWellGeo : rearWellGeo, wellLinerMat);
    liner.position.set(w.x, w.y, w.z);
    chassisGroup.add(liner);

    const backplate = new THREE.Mesh(w.isFront ? frontBackGeo : rearBackGeo, wellLinerMat);
    backplate.position.set(sign * 0.54, w.y, w.z);
    backplate.rotation.y = sign * (Math.PI / 2);
    chassisGroup.add(backplate);

    const lip = new THREE.Mesh(w.isFront ? frontArchLipGeo : rearArchLipGeo, paintMat);
    lip.position.set(w.archX, w.y - 0.012, w.z);
    lip.rotation.x = -Math.PI * 0.02;
    lip.castShadow = true;
    chassisGroup.add(lip);
  }
  disposables.push(
    frontWellGeo,
    rearWellGeo,
    frontBackGeo,
    rearBackGeo,
    wellLinerMat,
    frontArchLipGeo,
    rearArchLipGeo
  );

  // 3. Sharp Swept-Back LED Headlights, Ice-Blue DRL Blades & Recessed Carbon Hood Vents
  const conformalGrilleMat = carbonMat.clone();
  conformalGrilleMat.polygonOffset = true;
  conformalGrilleMat.polygonOffsetFactor = -5;
  conformalGrilleMat.polygonOffsetUnits = -5;
  conformalGrilleMat.side = THREE.DoubleSide;

  const conformalHousingMat = glossBlackMat.clone();
  conformalHousingMat.polygonOffset = true;
  conformalHousingMat.polygonOffsetFactor = -4;
  conformalHousingMat.polygonOffsetUnits = -4;
  conformalHousingMat.side = THREE.DoubleSide;

  const drlMat = headlightMat.clone();
  drlMat.color.setHex(0xf6fcff);
  drlMat.emissive.setHex(0x7dd3fc);
  drlMat.emissiveIntensity = 2.4;
  disposables.push(conformalGrilleMat, conformalHousingMat, drlMat);

  const projectorGeo = new THREE.SphereGeometry(0.028, 12, 10);
  projectorGeo.scale(1.55, 0.55, 0.95);
  const markerGeo = new THREE.BoxGeometry(0.018, 0.022, 0.11);
  disposables.push(projectorGeo, markerGeo);

  for (const side of [-1, 1] as const) {
    // Sleek recessed hood heat-extractor louvers flanking the power dome
    const hoodVentGeo = createConformalHullPatch(sampleHullTop, side, 0.34, 0.56, 1.24, 1.66, 0.0085, true, 8, 12);
    const hoodSkirtGeo = createConformalPatchSkirt(sampleHullTop, side, 0.335, 0.565, 1.235, 1.665, 0.010, 0.028, true);
    chassisGroup.add(
      new THREE.Mesh(hoodVentGeo, conformalGrilleMat),
      new THREE.Mesh(hoodSkirtGeo, conformalHousingMat)
    );
    disposables.push(hoodVentGeo, hoodSkirtGeo);

    for (const vz of [1.36, 1.47, 1.57]) {
      const vaneGeo = createConformalHullPatch(sampleHullTop, side, 0.35, 0.55, vz - 0.011, vz + 0.011, 0.0125, false, 6, 2);
      chassisGroup.add(new THREE.Mesh(vaneGeo, conformalHousingMat));
      disposables.push(vaneGeo);
    }

    // Aggressive sharp dark recessed teardrop headlight housing tucked flush along front corner
    const housingGeo = createConformalHullPatch(sampleHullTop, side, 0.46, 0.88, 1.72, 2.13, 0.006, true, 10, 12);
    const housingSkirtGeo = createConformalPatchSkirt(sampleHullTop, side, 0.455, 0.885, 1.715, 2.135, 0.008, 0.024, true);
    chassisGroup.add(
      new THREE.Mesh(housingGeo, conformalHousingMat),
      new THREE.Mesh(housingSkirtGeo, conformalHousingMat)
    );
    disposables.push(housingGeo, housingSkirtGeo);

    // Three-element matrix LED projector pods inside each dark housing
    const projA = sampleHullTop(0.55, 2.02, new THREE.Vector3(), 0.013);
    const projB = sampleHullTop(0.67, 1.94, new THREE.Vector3(), 0.013);
    const projC = sampleHullTop(0.77, 1.85, new THREE.Vector3(), 0.013);
    for (const [pt, yaw] of [
      [projA, 0.18],
      [projB, 0.24],
      [projC, 0.32],
    ] as const) {
      const lens = new THREE.Mesh(projectorGeo, headlightMat);
      lens.position.set(side * pt.x, pt.y, pt.z);
      lens.rotation.set(0.28, side * yaw, 0);
      chassisGroup.add(lens);
    }

    // Razor-sharp glowing ice-blue LED DRL boomerang blade wrapping lower-inner to outer edge
    const p1 = sampleHullTop(0.47, 2.09, new THREE.Vector3(), 0.014);
    const p2 = sampleHullTop(0.68, 2.02, new THREE.Vector3(), 0.014);
    const p3 = sampleHullTop(0.86, 1.76, new THREE.Vector3(), 0.013);
    const p4 = sampleHullTop(0.58, 1.89, new THREE.Vector3(), 0.013);
    const drlCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * p1.x, p1.y, p1.z),
      new THREE.Vector3(side * p2.x, p2.y, p2.z),
      new THREE.Vector3(side * p3.x, p3.y, p3.z),
    ]);
    const drlGeo = createEllipticalTube(drlCurve, 20, 0.009, 0.014, 8);
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * p1.x, p1.y + 0.004, p1.z - 0.01),
      new THREE.Vector3(side * p4.x, p4.y + 0.008, p4.z),
      new THREE.Vector3(side * p3.x, p3.y + 0.004, p3.z),
    ]);
    const browGeo = createEllipticalTube(browCurve, 14, 0.006, 0.008, 6);
    chassisGroup.add(new THREE.Mesh(drlGeo, drlMat), new THREE.Mesh(browGeo, drlMat));
    disposables.push(drlGeo, browGeo);

    // Subtle glowing amber front bumper side-marker strip (matches homepage front-quarter view)
    const marker = new THREE.Mesh(markerGeo, amberMarkerMat);
    marker.position.set(side * 0.905, 0.365, 1.77);
    marker.rotation.y = side * 0.22;
    chassisGroup.add(marker);
  }

  // 4. Aggressive Wide Honeycomb GT Front Grille, Side Brake Intakes & Carbon Splitter w/ Canards
  const splitterShape = new THREE.Shape();
  splitterShape.moveTo(-0.92, -0.14);
  splitterShape.quadraticCurveTo(0, 0.34, 0.92, -0.14);
  splitterShape.quadraticCurveTo(0.90, -0.52, 0.74, -0.54);
  splitterShape.quadraticCurveTo(0, -0.45, -0.74, -0.54);
  splitterShape.quadraticCurveTo(-0.90, -0.52, -0.92, -0.14);
  const splitterGeo = new THREE.ExtrudeGeometry(splitterShape, {
    depth: 0.052,
    curveSegments: 30,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  splitterGeo.rotateX(Math.PI / 2);
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.222, 2.09);
  splitter.castShadow = true;
  chassisGroup.add(splitter);

  // Extended front bumper corner dive-plane canards & splitter end winglets
  const cornerFinShape = new THREE.Shape();
  cornerFinShape.moveTo(-0.15, 0.0);
  cornerFinShape.quadraticCurveTo(0.06, 0.0, 0.16, 0.02);
  cornerFinShape.lineTo(0.03, 0.13);
  cornerFinShape.quadraticCurveTo(-0.11, 0.08, -0.15, 0.0);
  cornerFinShape.closePath();
  const cornerFinGeo = new THREE.ExtrudeGeometry(cornerFinShape, {
    depth: 0.016,
    curveSegments: 14,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  cornerFinGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(cornerFinGeo, carbonMat);
    fin.position.set(side * 0.895, 0.195, 1.95);
    fin.rotation.y = side * 0.18;
    chassisGroup.add(fin);

    // Upper corner aero dive-plane canard
    const canard = new THREE.Mesh(cornerFinGeo, carbonMat);
    canard.scale.set(0.75, 0.55, 0.9);
    canard.position.set(side * 0.885, 0.365, 1.98);
    canard.rotation.set(0.18, side * 0.35, side * -0.4);
    chassisGroup.add(canard);
  }
  disposables.push(cornerFinGeo);

  // Deep wide curved dark honeycomb GT front grille backing
  const radStepsW = 20;
  const radPos: number[] = [];
  const radUv: number[] = [];
  const radIdx: number[] = [];
  for (let iy = 0; iy <= 3; iy++) {
    const v = iy / 3;
    const ry = THREE.MathUtils.lerp(0.215, 0.39, v);
    const rw = THREE.MathUtils.lerp(0.76, 0.58, v);
    for (let ix = 0; ix <= radStepsW; ix++) {
      const u = ix / radStepsW;
      const nx = (u - 0.5) * 2;
      const rx = nx * rw;
      const rz = 2.312 - nx * nx * 0.22;
      radPos.push(rx, ry, rz);
      radUv.push(u * 5.0, v * 2.0);
    }
  }
  const radStride = radStepsW + 1;
  for (let iy = 0; iy < 3; iy++) {
    for (let ix = 0; ix < radStepsW; ix++) {
      const a = iy * radStride + ix;
      const b = a + 1;
      const c = a + radStride;
      const d = c + 1;
      radIdx.push(a, b, c, b, d, c);
    }
  }
  const radMeshGeo = new THREE.BufferGeometry();
  radMeshGeo.setAttribute('position', new THREE.Float32BufferAttribute(radPos, 3));
  radMeshGeo.setAttribute('uv', new THREE.Float32BufferAttribute(radUv, 2));
  radMeshGeo.setIndex(radIdx);
  radMeshGeo.computeVertexNormals();
  chassisGroup.add(new THREE.Mesh(radMeshGeo, exhaustRecessMat));

  // Gloss-black GT grille upper/lower surround frame & aggressive vertical intake fangs
  const grilleTopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.58, 0.39, 2.095),
    new THREE.Vector3( 0.0,  0.395, 2.320),
    new THREE.Vector3( 0.58, 0.39, 2.095),
  ]);
  const grilleTopGeo = createEllipticalTube(grilleTopCurve, 20, 0.015, 0.016, 8);
  chassisGroup.add(new THREE.Mesh(grilleTopGeo, glossBlackMat));

  for (const slatY of [0.255, 0.298, 0.342]) {
    const slatW = slatY > 0.32 ? 0.62 : 0.72;
    const slatCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-slatW, slatY, 2.095),
      new THREE.Vector3( 0.0,   slatY, 2.322),
      new THREE.Vector3( slatW, slatY, 2.095),
    ]);
    const slatGeo = createEllipticalTube(slatCurve, 18, 0.008, 0.010, 6);
    chassisGroup.add(new THREE.Mesh(slatGeo, carbonMat));
    disposables.push(slatGeo);
  }

  // Aggressive angled vertical fang dividers separating central grille from outer brake intakes
  const fangGeo = new THREE.BoxGeometry(0.026, 0.175, 0.07);
  for (const side of [-1, 1]) {
    const fang = new THREE.Mesh(fangGeo, glossBlackMat);
    fang.position.set(side * 0.43, 0.30, 2.238);
    fang.rotation.z = side * 0.22;
    fang.rotation.y = side * -0.18;
    chassisGroup.add(fang);
  }
  // Subtle front emblem ring / badge crest on nose tip
  const badgeGeo = new THREE.TorusGeometry(0.036, 0.008, 8, 20);
  badgeGeo.rotateX(Math.PI * 0.38);
  const badge = new THREE.Mesh(badgeGeo, titaniumMat);
  badge.position.set(0, 0.422, 2.288);
  chassisGroup.add(badge);
  disposables.push(splitterGeo, radMeshGeo, grilleTopGeo, fangGeo, badgeGeo);

  // 5. Carbon Side Skirts, Front Fender Gill Vents w/ Titanium Strakes, Door Handles & Angular Wing Mirrors
  const skirtKickShape = new THREE.Shape();
  skirtKickShape.moveTo(-0.18, 0.0);
  skirtKickShape.lineTo(0.18, 0.0);
  skirtKickShape.lineTo(0.14, 0.125);
  skirtKickShape.quadraticCurveTo(-0.02, 0.07, -0.18, 0.0);
  skirtKickShape.closePath();
  const skirtKickGeo = new THREE.ExtrudeGeometry(skirtKickShape, {
    depth: 0.018,
    curveSegments: 12,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  skirtKickGeo.rotateY(Math.PI / 2);

  // Sculpted front fender gill recess + twin horizontal titanium strakes (homepage GT side cue!)
  const gillFrameShape = new THREE.Shape();
  gillFrameShape.moveTo(-0.18, -0.09);
  gillFrameShape.lineTo(0.18, -0.065);
  gillFrameShape.lineTo(0.22, 0.085);
  gillFrameShape.lineTo(-0.14, 0.06);
  gillFrameShape.closePath();
  const gillGeo = new THREE.ExtrudeGeometry(gillFrameShape, {
    depth: 0.04,
    curveSegments: 8,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  gillGeo.rotateY(Math.PI / 2);
  gillGeo.translate(-0.02, 0, 0);

  const gillStrakeGeo = new THREE.BoxGeometry(0.052, 0.012, 0.31);
  const handleGeo = new THREE.BoxGeometry(0.028, 0.022, 0.14);
  const mirrorCapGeo = new THREE.BoxGeometry(0.16, 0.068, 0.115);
  const mirrorGlassGeo = new THREE.PlaneGeometry(0.135, 0.052);
  disposables.push(skirtKickGeo, gillGeo, gillStrakeGeo, handleGeo, mirrorCapGeo, mirrorGlassGeo);

  for (const side of [-1, 1]) {
    // Low carbon-fiber side skirt running tightly between wheels
    const sillCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.835, 0.215,  0.90),
      new THREE.Vector3(side * 0.855, 0.205,  0.28),
      new THREE.Vector3(side * 0.855, 0.205, -0.32),
      new THREE.Vector3(side * 0.835, 0.222, -0.86),
    ]);
    const sillGeo = createEllipticalTube(sillCurve, 24, 0.095, 0.042, 12);
    const sill = new THREE.Mesh(sillGeo, carbonMat);
    sill.castShadow = true;
    chassisGroup.add(sill);

    const kick = new THREE.Mesh(skirtKickGeo, carbonMat);
    kick.position.set(side * 0.915, 0.205, -0.74);
    chassisGroup.add(kick);

    // Front fender side cooling vent (gill) right behind front wheel opening
    const gill = new THREE.Mesh(gillGeo, exhaustRecessMat);
    gill.position.set(side * 0.918, 0.615, 0.78);
    gill.rotation.y = side * -0.04;
    chassisGroup.add(gill);

    for (const sy of [-0.024, 0.024]) {
      const strake = new THREE.Mesh(gillStrakeGeo, titaniumMat);
      strake.position.set(side * 0.935, 0.615 + sy, 0.79);
      strake.rotation.x = 0.07;
      strake.rotation.y = side * -0.04;
      chassisGroup.add(strake);
    }

    // Crisp lower door character blade crease
    const creaseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.905, 0.36, 0.68),
      new THREE.Vector3(side * 0.895, 0.39, 0.02),
      new THREE.Vector3(side * 0.955, 0.44, -0.72),
    ]);
    const creaseGeo = createEllipticalTube(creaseCurve, 18, 0.016, 0.022, 8);
    chassisGroup.add(new THREE.Mesh(creaseGeo, paintMat));

    // Flush body-colored door handle
    const handle = new THREE.Mesh(handleGeo, paintMat);
    handle.position.set(side * 0.922, 0.715, -0.34);
    chassisGroup.add(handle);

    // Sculpted angular GT side mirror on lower-door forward-swept stalk
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.88, 0.76, 0.48),
      new THREE.Vector3(side * 1.00, 0.84, 0.44),
      new THREE.Vector3(side * 1.09, 0.86, 0.41),
    ]);
    const stalkGeo = new THREE.TubeGeometry(stalkCurve, 12, 0.016, 8, false);
    chassisGroup.add(new THREE.Mesh(stalkGeo, glossBlackMat));

    const mirrorCap = new THREE.Mesh(mirrorCapGeo, paintMat);
    mirrorCap.position.set(side * 1.11, 0.87, 0.41);
    mirrorCap.rotation.y = side * -0.22;
    mirrorCap.rotation.z = side * 0.08;
    mirrorCap.castShadow = true;
    chassisGroup.add(mirrorCap);

    const mGlass = new THREE.Mesh(mirrorGlassGeo, mirrorGlassMat);
    mGlass.position.set(side * 1.11, 0.87, 0.351);
    mGlass.rotation.y = Math.PI + side * -0.22;
    chassisGroup.add(mGlass);

    disposables.push(sillGeo, creaseGeo, stalkGeo);
  }

  // 6. Framed Fastback GT Coupe Greenhouse, Solid Body-Colored A/C Pillars & Window Gaskets
  const canopyGeo = createTeardropCanopyGeometry();
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  exteriorRoofGroup.add(canopyMesh);

  // Body-colored coupe roof panel hugging upper canopy smoothly
  const roofSkinGeo = createFlushRoofSkinGeometry();
  const roofSkinMat = paintMat.clone();
  roofSkinMat.polygonOffset = true;
  roofSkinMat.polygonOffsetFactor = -2;
  roofSkinMat.polygonOffsetUnits = -2;
  const roofSkin = new THREE.Mesh(roofSkinGeo, roofSkinMat);
  roofSkin.castShadow = true;
  exteriorRoofGroup.add(roofSkin);

  const railSample = new THREE.Vector3();
  const deckSample = new THREE.Vector3();
  const railProfile: Array<{ z: number; thetaFromTop: number }> = [
    { z:  0.80, thetaFromTop: 0.68 },
    { z:  0.52, thetaFromTop: 0.62 },
    { z:  0.16, thetaFromTop: 0.56 },
    { z: -0.26, thetaFromTop: 0.56 },
    { z: -0.76, thetaFromTop: 0.59 },
    { z: -1.16, thetaFromTop: 0.65 },
  ];
  const beltZs = [0.80, 0.48, 0.14, -0.26, -0.72, -1.12, -1.42];

  for (const side of [-1, 1]) {
    // Solid body-colored A-pillar -> roofline -> thick fastback C-pillar flowing into rear haunch
    const archPoints: THREE.Vector3[] = railProfile.map(({ z, thetaFromTop }) => {
      const theta = side > 0 ? Math.PI * 0.5 - thetaFromTop : Math.PI * 0.5 + thetaFromTop;
      sampleCanopy(z, theta, railSample, 0.012, -0.004);
      return railSample.clone();
    });
    sampleHullTop(0.68, -1.46, deckSample, 0.012);
    archPoints.push(new THREE.Vector3(side * deckSample.x, deckSample.y + 0.025, deckSample.z));
    sampleHullTop(0.74, -1.82, deckSample, 0.004);
    archPoints.push(new THREE.Vector3(side * deckSample.x, deckSample.y, deckSample.z));

    const pillarCurve = new THREE.CatmullRomCurve3(archPoints);
    const pillarGeo = createEllipticalTube(pillarCurve, 36, 0.048, 0.032, 12);
    const pillarMesh = new THREE.Mesh(pillarGeo, paintMat);
    pillarMesh.castShadow = true;
    exteriorRoofGroup.add(pillarMesh);

    // Subtle gloss-black window beltline rubber gasket trim
    const beltPoints: THREE.Vector3[] = beltZs.map((z) => {
      const theta = side > 0 ? 0.03 : Math.PI - 0.03;
      sampleCanopy(z, theta, railSample, 0.006, -0.002);
      return railSample.clone();
    });
    const beltCurve = new THREE.CatmullRomCurve3(beltPoints);
    const beltGeo = new THREE.TubeGeometry(beltCurve, 20, 0.016, 8, false);
    exteriorRoofGroup.add(new THREE.Mesh(beltGeo, glossBlackMat));

    // Thin B-pillar divider bar for authentic coupe door glass realism
    const bBot = sampleCanopy(-0.22, side > 0 ? 0.05 : Math.PI - 0.05, new THREE.Vector3(), 0.004, 0.0);
    const bTop = sampleCanopy(-0.26, side > 0 ? Math.PI * 0.5 - 0.56 : Math.PI * 0.5 + 0.56, new THREE.Vector3(), 0.006, 0.0);
    const bCurve = new THREE.CatmullRomCurve3([bBot, bTop]);
    const bGeo = new THREE.TubeGeometry(bCurve, 6, 0.013, 6, false);
    exteriorRoofGroup.add(new THREE.Mesh(bGeo, glossBlackMat));

    disposables.push(pillarGeo, beltGeo, bGeo);
  }
  // Windshield upper header & cowl black rubber gasket strips
  for (const [hz, thetaSpan] of [
    [0.82, 0.72],
    [-1.46, 0.65],
  ] as const) {
    const hPts: THREE.Vector3[] = [];
    for (let k = -4; k <= 4; k++) {
      const theta = Math.PI * 0.5 + (k / 4) * thetaSpan;
      hPts.push(sampleCanopy(hz, theta, new THREE.Vector3(), 0.008, 0.0).clone());
    }
    const hGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hPts), 14, 0.014, 6, false);
    exteriorRoofGroup.add(new THREE.Mesh(hGeo, glossBlackMat));
    disposables.push(hGeo);
  }
  disposables.push(canopyGeo, roofSkinGeo, roofSkinMat);

  // 7. Rear Spoiler Styles (Low-Profile Aggressive Carbon GT Wing, Carbon Ducktail, Twin-Pylon Track Wing)
  const gtWingGroup = new THREE.Group();
  const ducktailGroup = new THREE.Group();
  const twinPylonGroup = new THREE.Group();
  ducktailGroup.visible = false;
  twinPylonGroup.visible = false;
  chassisGroup.add(gtWingGroup, ducktailGroup, twinPylonGroup);

  // 7a. Default Low Aggressive Carbon GT Wing (matches homepage rear wing profile)
  const wingBladeGeo = createCurvedWingBladeGeometry();
  const wingBlade = new THREE.Mesh(wingBladeGeo, carbonMat);
  wingBlade.position.set(0, 0.96, -2.04);
  wingBlade.rotation.x = 0.14;
  wingBlade.scale.set(0.95, 0.88, 0.92);
  wingBlade.castShadow = true;
  wingBlade.receiveShadow = true;

  const endplateShape = new THREE.Shape();
  endplateShape.moveTo(-0.20, -0.05);
  endplateShape.quadraticCurveTo(0.02, -0.075, 0.21, -0.01);
  endplateShape.quadraticCurveTo(0.18, 0.055, -0.16, 0.048);
  endplateShape.closePath();
  const endplateGeo = new THREE.ExtrudeGeometry(endplateShape, {
    depth: 0.022,
    curveSegments: 20,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  endplateGeo.rotateY(Math.PI / 2);

  for (const side of [-1, 1]) {
    const ep = new THREE.Mesh(endplateGeo, carbonMat);
    ep.position.set(side * 0.775, 0.922, -2.11);
    ep.rotation.x = 0.14;
    ep.rotation.z = side * -0.12;
    ep.castShadow = true;
    gtWingGroup.add(ep);

    const strutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.34, 0.79, -1.90),
      new THREE.Vector3(side * 0.34, 0.88, -1.97),
      new THREE.Vector3(side * 0.34, 0.955, -2.03),
    ]);
    const strutGeo = createEllipticalTube(strutCurve, 12, 0.020, 0.044, 8);
    const strut = new THREE.Mesh(strutGeo, glossBlackMat);
    strut.castShadow = true;
    gtWingGroup.add(strut);
    disposables.push(strutGeo);
  }
  gtWingGroup.add(wingBlade);
  disposables.push(wingBladeGeo, endplateGeo);

  // 7b. Sculpted Carbon Ducktail Lip Spoiler
  const duckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.82, 0.825, -1.96),
    new THREE.Vector3(-0.50, 0.885, -2.10),
    new THREE.Vector3( 0.00, 0.915, -2.15),
    new THREE.Vector3( 0.50, 0.885, -2.10),
    new THREE.Vector3( 0.82, 0.825, -1.96),
  ]);
  const duckLipGeo = createEllipticalTube(duckCurve, 26, 0.092, 0.040, 12);
  const duckLip = new THREE.Mesh(duckLipGeo, carbonMat);
  duckLip.castShadow = true;
  const duckBaseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, 0.79, -1.90),
    new THREE.Vector3( 0.00, 0.835, -2.04),
    new THREE.Vector3( 0.78, 0.79, -1.90),
  ]);
  const duckBaseGeo = createEllipticalTube(duckBaseCurve, 20, 0.095, 0.046, 10);
  const duckBase = new THREE.Mesh(duckBaseGeo, paintMat);
  duckBase.castShadow = true;
  ducktailGroup.add(duckLip, duckBase);
  disposables.push(duckLipGeo, duckBaseGeo);

  // 7c. Tall Twin-Pylon Endurance Track Wing
  const trackBladeGeo = createCurvedWingBladeGeometry();
  const trackBlade = new THREE.Mesh(trackBladeGeo, carbonMat);
  trackBlade.position.set(0, 1.21, -2.04);
  trackBlade.rotation.x = 0.2;
  trackBlade.scale.set(1.16, 1.15, 1.25);
  trackBlade.castShadow = true;
  twinPylonGroup.add(trackBlade);

  const trackEndShape = new THREE.Shape();
  trackEndShape.moveTo(-0.26, -0.11);
  trackEndShape.quadraticCurveTo(0.06, -0.12, 0.28, -0.02);
  trackEndShape.quadraticCurveTo(0.24, 0.14, -0.22, 0.10);
  trackEndShape.closePath();
  const trackEndGeo = new THREE.ExtrudeGeometry(trackEndShape, {
    depth: 0.026,
    curveSegments: 22,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  trackEndGeo.rotateY(Math.PI / 2);

  for (const side of [-1, 1]) {
    const pylonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.44, 0.80, -1.80),
      new THREE.Vector3(side * 0.44, 1.03, -1.91),
      new THREE.Vector3(side * 0.44, 1.24, -1.98),
      new THREE.Vector3(side * 0.44, 1.22, -2.05),
    ]);
    const pylonGeo = createEllipticalTube(pylonCurve, 14, 0.022, 0.056, 8);
    const pylon = new THREE.Mesh(pylonGeo, glossBlackMat);
    pylon.castShadow = true;
    twinPylonGroup.add(pylon);

    const endplate = new THREE.Mesh(trackEndGeo, paintMat);
    endplate.position.set(side * 0.95, 1.16, -2.12);
    endplate.rotation.x = 0.14;
    endplate.castShadow = true;
    twinPylonGroup.add(endplate);
    disposables.push(pylonGeo);
  }
  disposables.push(trackBladeGeo, trackEndGeo);

  // 8. Contoured Rear Fascia, Smoked Full-Width Crimson LED Taillight Bar, Quad Exhausts & Diffuser
  const rearFasciaGeo = createCurvedRearFasciaGeometry();
  const rearFascia = new THREE.Mesh(rearFasciaGeo, exhaustRecessMat);
  chassisGroup.add(rearFascia);
  disposables.push(rearFasciaGeo);

  const fullTlCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.885, 0.708, -2.01),
    new THREE.Vector3(-0.71,  0.704, -2.15),
    new THREE.Vector3(-0.42,  0.692, -2.22),
    new THREE.Vector3( 0.00,  0.688, -2.238),
    new THREE.Vector3( 0.42,  0.692, -2.22),
    new THREE.Vector3( 0.71,  0.704, -2.15),
    new THREE.Vector3( 0.885, 0.708, -2.01),
  ]);
  const centerTlGeo = createEllipticalTube(fullTlCurve, 40, 0.015, 0.018, 10);
  chassisGroup.add(new THREE.Mesh(centerTlGeo, taillightMat));
  disposables.push(centerTlGeo);

  for (const side of [-1, 1]) {
    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.87,  0.705, -2.02),
      new THREE.Vector3(side * 0.915, 0.665, -1.98),
      new THREE.Vector3(side * 0.855, 0.625, -2.05),
      new THREE.Vector3(side * 0.63,  0.622, -2.16),
    ]);
    const hookGeo = createEllipticalTube(hookCurve, 18, 0.011, 0.012, 8);
    chassisGroup.add(new THREE.Mesh(hookGeo, taillightMat));
    disposables.push(hookGeo);

    // Tall rear corner cooling vent framing outside edge of rear bumper
    const cornerDuctCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.86, 0.59, -2.02),
      new THREE.Vector3(side * 0.80, 0.45, -2.06),
      new THREE.Vector3(side * 0.72, 0.30, -2.07),
    ]);
    const cornerDuctGeo = createEllipticalTube(cornerDuctCurve, 14, 0.056, 0.036, 8);
    chassisGroup.add(new THREE.Mesh(cornerDuctGeo, carbonMat));
    disposables.push(cornerDuctGeo);
  }

  // Quad rolled brushed-titanium exhaust tips flanking the rear diffuser strakes
  const pipeProfile = [
    new THREE.Vector2(0.044, -0.14),
    new THREE.Vector2(0.044,  0.0),
    new THREE.Vector2(0.052,  0.008),
    new THREE.Vector2(0.057,  0.0),
    new THREE.Vector2(0.057, -0.14),
  ];
  const pipeLatheGeo = new THREE.LatheGeometry(pipeProfile, 26);
  pipeLatheGeo.rotateX(-Math.PI / 2);
  const pipeBoreGeo = new THREE.CylinderGeometry(0.043, 0.043, 0.14, 20);
  pipeBoreGeo.rotateX(Math.PI / 2);

  const exhaustSpriteMat = new THREE.SpriteMaterial({
    map: textures.exhaustFlameMap,
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  disposables.push(pipeLatheGeo, pipeBoreGeo, exhaustSpriteMat);

  const nitroFlames: THREE.Sprite[] = [];
  for (const px of [-0.61, -0.47, 0.47, 0.61]) {
    const pipe = new THREE.Mesh(pipeLatheGeo, titaniumMat);
    pipe.position.set(px, 0.335, -2.185);
    const bore = new THREE.Mesh(pipeBoreGeo, matteInteriorMat);
    bore.position.set(px, 0.335, -2.125);
    chassisGroup.add(pipe, bore);

    const glowSprite = new THREE.Sprite(exhaustSpriteMat);
    glowSprite.position.set(px, 0.335, -2.26);
    glowSprite.scale.set(0.24, 0.24, 1);
    glowSprite.visible = false;
    chassisGroup.add(glowSprite);
    nitroFlames.push(glowSprite);
  }

  // Sculpted carbon-fiber rear diffuser with 6 vertical aero strakes
  const diffShape = new THREE.Shape();
  diffShape.moveTo(-0.78, -0.068);
  diffShape.quadraticCurveTo(0, -0.098, 0.78, -0.068);
  diffShape.quadraticCurveTo(0.74, 0.105, 0.66, 0.115);
  diffShape.quadraticCurveTo(0, 0.142, -0.66, 0.115);
  diffShape.quadraticCurveTo(-0.74, 0.105, -0.78, -0.068);
  const diffBaseGeo = new THREE.ExtrudeGeometry(diffShape, {
    depth: 0.17,
    curveSegments: 28,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  const diffBase = new THREE.Mesh(diffBaseGeo, diffuserMat);
  diffBase.position.set(0, 0.34, -2.075);
  diffBase.rotation.x = 0.22;
  chassisGroup.add(diffBase);

  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0.0);
  finShape.quadraticCurveTo(0.15, -0.01, 0.24, 0.06);
  finShape.lineTo(0.21, 0.185);
  finShape.quadraticCurveTo(0.08, 0.165, 0, 0.085);
  finShape.closePath();
  const diffFinGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.016,
    curveSegments: 24,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  diffFinGeo.rotateY(Math.PI / 2);
  diffFinGeo.translate(-0.008, 0, 0);
  for (const fx of [-0.34, -0.20, -0.07, 0.07, 0.20, 0.34]) {
    const fin = new THREE.Mesh(diffFinGeo, diffuserMat);
    fin.position.set(fx, 0.245, -2.00);
    chassisGroup.add(fin);
  }
  const valenceCornerGeo = new THREE.BoxGeometry(0.28, 0.24, 0.38);
  for (const side of [-1, 1]) {
    const corner = new THREE.Mesh(valenceCornerGeo, diffuserMat);
    corner.position.set(side * 0.69, 0.38, -1.91);
    corner.rotation.y = side * 0.14;
    chassisGroup.add(corner);
  }
  disposables.push(diffBaseGeo, diffFinGeo, valenceCornerGeo);

  // 9. Photorealistic Forged Split-5 Y-Spoke Performance Wheels, Cross-Drilled Rotors & Red Calipers
  const wheelMeshes: THREE.Group[] = [];
  const wheelMounts: THREE.Group[] = [];
  const wheelBaseYs: number[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const brakeDiscMats: THREE.MeshStandardMaterial[] = [];

  // Rounded low-profile performance tire cross-section with realistic sidewall bulge
  const tireProfile = [
    new THREE.Vector2(0.245, -0.142),
    new THREE.Vector2(0.320, -0.148),
    new THREE.Vector2(0.354, -0.132),
    new THREE.Vector2(0.366, -0.102),
    new THREE.Vector2(0.366,  0.102),
    new THREE.Vector2(0.354,  0.132),
    new THREE.Vector2(0.320,  0.148),
    new THREE.Vector2(0.245,  0.142),
  ];
  const tireLatheGeo = new THREE.LatheGeometry(tireProfile, 38);
  tireLatheGeo.rotateZ(Math.PI / 2);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d23,
    map: textures.tireTreadMap,
    roughness: 0.84,
    metalness: 0.06,
    envMapIntensity: 0.35,
  });

  const alloyRimMat = new THREE.MeshPhysicalMaterial({
    color: 0x202329,
    metalness: 0.90,
    roughness: 0.22,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.55,
  });

  const rimBarrelMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b1e23,
    metalness: 0.88,
    roughness: 0.28,
    clearcoat: 0.55,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
  });

  // Bright diamond-cut machined outer rim flange ring matching homepage GT wheels
  const machinedLipMat = new THREE.MeshPhysicalMaterial({
    color: 0xc2ccd8,
    metalness: 0.96,
    roughness: 0.11,
    clearcoat: 0.85,
    envMapIntensity: 1.75,
  });

  const barrelGeo = new THREE.CylinderGeometry(0.264, 0.264, 0.248, 34, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const rimLipGeo = new THREE.TorusGeometry(0.262, 0.015, 12, 38);
  rimLipGeo.rotateY(Math.PI / 2);
  const machinedRingGeo = new THREE.TorusGeometry(0.264, 0.006, 8, 38);
  machinedRingGeo.rotateY(Math.PI / 2);
  const hubCapGeo = new THREE.CylinderGeometry(0.056, 0.062, 0.064, 22);
  hubCapGeo.rotateZ(Math.PI / 2);
  const lugGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.032, 6);
  lugGeo.rotateZ(Math.PI / 2);

  // Sculpted beveled split-5 Y-spoke blade geometry (concave forged motorsport look!)
  const spokeShape = new THREE.Shape();
  spokeShape.moveTo(-0.016, 0.044);
  spokeShape.lineTo(0.016, 0.044);
  spokeShape.lineTo(0.0085, 0.259);
  spokeShape.lineTo(-0.0085, 0.259);
  spokeShape.closePath();
  const ySpokeGeo = new THREE.ExtrudeGeometry(spokeShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  ySpokeGeo.translate(0, 0, -0.011);
  ySpokeGeo.rotateY(Math.PI / 2);

  const discGeo = new THREE.CylinderGeometry(0.206, 0.206, 0.034, 34);
  discGeo.rotateZ(Math.PI / 2);

  // Prominent sculpted glossy bright red 6-piston monoblock brake caliper
  const caliperShape = new THREE.Shape();
  caliperShape.absarc(0, 0, 0.20, -0.54, 0.54, false);
  caliperShape.absarc(0, 0, 0.132, 0.54, -0.54, true);
  const caliperGeo = new THREE.ExtrudeGeometry(caliperShape, {
    depth: 0.074,
    curveSegments: 24,
    bevelEnabled: true,
    bevelThickness: 0.011,
    bevelSize: 0.009,
    bevelSegments: 2,
  });
  caliperGeo.translate(0, 0, -0.037);
  caliperGeo.rotateY(Math.PI / 2);

  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: 0xd91c1c,
    metalness: 0.52,
    roughness: 0.20,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  disposables.push(
    tireLatheGeo,
    tireMat,
    alloyRimMat,
    rimBarrelMat,
    machinedLipMat,
    barrelGeo,
    rimLipGeo,
    machinedRingGeo,
    hubCapGeo,
    lugGeo,
    ySpokeGeo,
    discGeo,
    caliperGeo,
    caliperMat
  );

  // Exact road-flush tire placement (keeps racingDriver.test.ts grounded contact contract intact!)
  const TIRE_BASE_RADIUS = 0.366;
  const ROAD_SURFACE_OFFSET = 0.022;
  const wheelCoords: Array<{
    name: 'FL' | 'FR' | 'RL' | 'RR';
    x: number;
    y: number;
    z: number;
    scale: number;
    widthScale: number;
    isFront: boolean;
  }> = [
    { name: 'FL', x:  0.91, y: TIRE_BASE_RADIUS * 0.99 + ROAD_SURFACE_OFFSET, z:  1.34, scale: 0.99, widthScale: 0.96, isFront: true },
    { name: 'FR', x: -0.91, y: TIRE_BASE_RADIUS * 0.99 + ROAD_SURFACE_OFFSET, z:  1.34, scale: 0.99, widthScale: 0.96, isFront: true },
    { name: 'RL', x:  0.945, y: TIRE_BASE_RADIUS * 1.03 + ROAD_SURFACE_OFFSET, z: -1.30, scale: 1.03, widthScale: 1.12, isFront: false },
    { name: 'RR', x: -0.945, y: TIRE_BASE_RADIUS * 1.03 + ROAD_SURFACE_OFFSET, z: -1.30, scale: 1.03, widthScale: 1.12, isFront: false },
  ];

  for (const wc of wheelCoords) {
    const mount = new THREE.Group();
    mount.name = wc.name;
    mount.position.set(wc.x, wc.y, wc.z);
    mount.rotation.order = 'YXZ';
    wheelMounts.push(mount);
    wheelBaseYs.push(wc.y);
    const outSign = Math.sign(wc.x);

    const steerPivot = new THREE.Group();
    steerPivot.name = `${wc.name}_steer`;
    steerPivot.rotation.order = 'YXZ';

    const wheel = new THREE.Group();
    wheel.name = `${wc.name}_spin`;
    wheel.rotation.order = 'XYZ';
    wheel.scale.set(wc.widthScale, wc.scale, wc.scale);
    wheel.userData.baseScale = { x: wc.widthScale, y: wc.scale, z: wc.scale };

    const tire = new THREE.Mesh(tireLatheGeo, tireMat);
    tire.castShadow = true;
    const barrel = new THREE.Mesh(barrelGeo, rimBarrelMat);
    const outerLip = new THREE.Mesh(rimLipGeo, alloyRimMat);
    outerLip.position.x = outSign * 0.118;
    const outerMachined = new THREE.Mesh(machinedRingGeo, machinedLipMat);
    outerMachined.position.x = outSign * 0.130;
    const innerLip = new THREE.Mesh(rimLipGeo, alloyRimMat);
    innerLip.position.x = -outSign * 0.118;
    const hubCap = new THREE.Mesh(hubCapGeo, glossBlackMat);
    hubCap.position.x = outSign * 0.088;

    // Split-5 Y-spoke concave pairs
    for (let s = 0; s < 5; s++) {
      const baseAngle = (s * Math.PI * 2) / 5;
      for (const spread of [-0.19, 0.19]) {
        const spoke = new THREE.Mesh(ySpokeGeo, alloyRimMat);
        spoke.position.x = outSign * 0.098;
        spoke.rotation.x = baseAngle + spread * 0.65;
        spoke.rotation.z = outSign * -0.15;
        wheel.add(spoke);
      }
    }

    // 5 metallic lug nuts circling hub
    for (let l = 0; l < 5; l++) {
      const la = (l * Math.PI * 2) / 5;
      const lug = new THREE.Mesh(lugGeo, machinedLipMat);
      lug.position.set(outSign * 0.108, Math.cos(la) * 0.036, Math.sin(la) * 0.036);
      wheel.add(lug);
    }

    const discMat = new THREE.MeshStandardMaterial({
      color: 0xbac4d0,
      map: textures.brakeRotorMap,
      emissive: 0xff4500,
      emissiveIntensity: 0,
      metalness: 0.90,
      roughness: 0.28,
    });
    brakeDiscMats.push(discMat);
    disposables.push(discMat);

    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.x = outSign * 0.024;
    wheel.add(tire, barrel, outerLip, outerMachined, innerLip, hubCap, disc);

    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.x = outSign * 0.036;
    if (wc.isFront) caliper.rotation.x = Math.PI;
    steerPivot.add(wheel, caliper);
    mount.add(steerPivot);
    bodyGroup.add(mount);

    wheelMeshes.push(wheel);
    if (wc.isFront) {
      frontWheelPivots.push(steerPivot);
    }
  }

  // 10. Sealed Dark Interior Cockpit Tub, Dashboard Cowl & Dual Racing Seats
  const interiorTubGeo = new THREE.BoxGeometry(1.18, 0.12, 1.56);
  const interiorTub = new THREE.Mesh(interiorTubGeo, matteInteriorMat);
  interiorTub.position.set(0, 0.36, -0.06);
  chassisGroup.add(interiorTub);

  const bulkheadGeo = new THREE.BoxGeometry(1.12, 0.42, 0.08);
  const rearBulkhead = new THREE.Mesh(bulkheadGeo, matteInteriorMat);
  rearBulkhead.position.set(0, 0.58, -0.78);
  chassisGroup.add(rearBulkhead);

  const dashCowlCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.62, 0.64, 0.54),
    new THREE.Vector3(-0.32, 0.69, 0.68),
    new THREE.Vector3( 0.00, 0.70, 0.72),
    new THREE.Vector3( 0.32, 0.69, 0.68),
    new THREE.Vector3( 0.62, 0.64, 0.54),
  ]);
  const dashCowlGeo = createEllipticalTube(dashCowlCurve, 18, 0.08, 0.065, 10);
  chassisGroup.add(new THREE.Mesh(dashCowlGeo, matteInteriorMat));

  const seatGeo = createRacingSeatGeometry();
  const cushionGeo = new THREE.CylinderGeometry(0.19, 0.21, 0.36, 16);
  cushionGeo.rotateX(Math.PI / 2);
  cushionGeo.scale(1.05, 0.26, 1.0);
  for (const sx of [-0.31, 0.31]) {
    const back = new THREE.Mesh(seatGeo, matteInteriorMat);
    back.position.set(sx, 0.44, -0.34);
    back.rotation.x = -0.24;
    const cushion = new THREE.Mesh(cushionGeo, matteInteriorMat);
    cushion.position.set(sx, 0.44, -0.06);
    chassisGroup.add(back, cushion);
  }
  const consoleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.50, -0.34),
    new THREE.Vector3(0, 0.54,  0.14),
    new THREE.Vector3(0, 0.60,  0.54),
  ]);
  const consoleGeo = createEllipticalTube(consoleCurve, 12, 0.095, 0.09, 10);
  chassisGroup.add(new THREE.Mesh(consoleGeo, glossBlackMat));

  // Exterior-visible sport steering wheel synced with driver's 9-and-3 gloved hands
  const driverProfile = DRIVER_SEAT_PROFILES.veloce_s7;
  const extWheelPivot = new THREE.Group();
  extWheelPivot.position.set(driverProfile.wheelPos[0], driverProfile.wheelPos[1], driverProfile.wheelPos[2]);
  extWheelPivot.rotation.x = driverProfile.wheelTiltX;
  const exteriorWheel = new THREE.Group();
  const extWheelRimGeo = new THREE.TorusGeometry(driverProfile.wheelRadius, 0.016, 10, 24);
  const extWheelRim = new THREE.Mesh(extWheelRimGeo, carbonMat);
  const extWheelTopGeo = new THREE.BoxGeometry(0.022, 0.026, 0.024);
  const extWheelTop = new THREE.Mesh(extWheelTopGeo, steeringMarkerMat);
  extWheelTop.position.set(0, driverProfile.wheelRadius, 0);
  const extWheelHubGeo = new THREE.CylinderGeometry(0.030, 0.030, 0.024, 14);
  extWheelHubGeo.rotateX(Math.PI / 2);
  const extWheelHub = new THREE.Mesh(extWheelHubGeo, titaniumMat);
  const extWheelSpokeHGeo = new THREE.BoxGeometry(driverProfile.wheelRadius * 1.85, 0.018, 0.012);
  const extWheelSpokeH = new THREE.Mesh(extWheelSpokeHGeo, matteInteriorMat);
  const extWheelSpokeVGeo = new THREE.BoxGeometry(0.022, driverProfile.wheelRadius * 0.9, 0.012);
  const extWheelSpokeV = new THREE.Mesh(extWheelSpokeVGeo, matteInteriorMat);
  extWheelSpokeV.position.set(0, -driverProfile.wheelRadius * 0.45, 0);
  const extColumnGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.30, 10);
  extColumnGeo.rotateX(Math.PI / 2);
  const extColumn = new THREE.Mesh(extColumnGeo, matteInteriorMat);
  extColumn.position.set(0, 0, 0.16);
  exteriorWheel.add(extWheelRim, extWheelTop, extWheelHub, extWheelSpokeH, extWheelSpokeV);
  extWheelPivot.add(exteriorWheel, extColumn);
  exteriorRoofGroup.add(extWheelPivot);

  disposables.push(
    interiorTubGeo,
    bulkheadGeo,
    dashCowlGeo,
    seatGeo,
    cushionGeo,
    consoleGeo,
    extWheelRimGeo,
    extWheelTopGeo,
    extWheelHubGeo,
    extWheelSpokeHGeo,
    extWheelSpokeVGeo,
    extColumnGeo
  );

  const driver = attachRacingDriver(chassisGroup, 'veloce_s7');

  // 11. Soft Radial Contact Shadow Plane
  const shadowGeo = new THREE.PlaneGeometry(2.75, 5.15);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.80,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = 0.028;
  root.add(shadowPlane);
  disposables.push(shadowGeo, shadowMat);

  // 11b. Soft Neon Underglow Ground Light + Tucked Under-Sill LED Strips
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 256;
  glowCanvas.height = 512;
  const gCtx = glowCanvas.getContext('2d');
  if (gCtx) {
    const grad = gCtx.createRadialGradient(128, 256, 40, 128, 256, 224);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.28)');
    grad.addColorStop(0.38, 'rgba(255,255,255,0.46)');
    grad.addColorStop(0.68, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    gCtx.save();
    gCtx.translate(128, 256);
    gCtx.scale(0.68, 1.0);
    gCtx.fillStyle = grad;
    gCtx.beginPath();
    gCtx.arc(0, 0, 224, 0, Math.PI * 2);
    gCtx.fill();
    gCtx.restore();
  }
  const underglowTex = new THREE.CanvasTexture(glowCanvas);
  underglowTex.colorSpace = THREE.SRGBColorSpace;
  const underglowGeo = new THREE.PlaneGeometry(4.0, 6.4);
  underglowGeo.rotateX(-Math.PI / 2);
  const underglowMat = new THREE.MeshBasicMaterial({
    map: underglowTex,
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: true,
  });
  const underglowMesh = new THREE.Mesh(underglowGeo, underglowMat);
  underglowMesh.position.y = 0.032;
  underglowMesh.renderOrder = 2;
  underglowMesh.visible = false;
  root.add(underglowMesh);

  const underStripGeo = new THREE.CylinderGeometry(0.014, 0.014, 2.3, 8);
  underStripGeo.rotateX(Math.PI / 2);
  const underStripMat = new THREE.MeshBasicMaterial({
    color: 0x06b6d4,
    toneMapped: false,
  });
  const underStrips: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(underStripGeo, underStripMat);
    strip.position.set(side * 0.80, 0.195, -0.05);
    strip.visible = false;
    chassisGroup.add(strip);
    underStrips.push(strip);
  }
  let underglowActive = false;
  let nightFlag = false;
  disposables.push(underglowTex, underglowGeo, underglowMat, underStripGeo, underStripMat);

  // 12. Player First-Person Driver Cockpit Rig
  let cockpitGroup: THREE.Group | undefined;
  let steeringWheel: THREE.Group | undefined;
  let dashCanvas: HTMLCanvasElement | undefined;
  let dashCtx: CanvasRenderingContext2D | undefined;
  let dashTexture: THREE.CanvasTexture | undefined;
  let updateCockpitDash: SupercarRig['updateCockpitDash'];

  if (config.isPlayer) {
    cockpitGroup = new THREE.Group();
    cockpitGroup.visible = false;

    const dashTrimMat = new THREE.MeshStandardMaterial({
      color: 0x1d232d,
      roughness: 0.74,
      metalness: 0.14,
      envMapIntensity: 0.55,
      side: THREE.FrontSide,
    });

    const slimPillarMat = new THREE.MeshStandardMaterial({
      color: 0x1f2632,
      roughness: 0.68,
      metalness: 0.18,
      envMapIntensity: 0.6,
      side: THREE.FrontSide,
    });

    const dashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.72, 0.71, 0.62),
      new THREE.Vector3(-0.34, 0.74, 0.72),
      new THREE.Vector3( 0.0,  0.745, 0.74),
      new THREE.Vector3( 0.34, 0.74, 0.72),
      new THREE.Vector3( 0.72, 0.71, 0.62),
    ]);
    const dashBodyGeo = createEllipticalTube(dashCurve, 22, 0.13, 0.085, 12);
    const dashBody = new THREE.Mesh(dashBodyGeo, dashTrimMat);
    cockpitGroup.add(dashBody);

    const hoodCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.20, 0.835, 0.58),
      new THREE.Vector3( 0.0,  0.858, 0.60),
      new THREE.Vector3( 0.20, 0.835, 0.58),
    ]);
    const dashHoodGeo = createEllipticalTube(hoodCurve, 12, 0.055, 0.018, 8);
    cockpitGroup.add(new THREE.Mesh(dashHoodGeo, dashTrimMat));

    const leftPillarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.66, 0.72, 0.74),
      new THREE.Vector3(0.76, 1.05, 0.56),
      new THREE.Vector3(0.84, 1.38, 0.38),
    ]);
    const rightPillarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.66, 0.72, 0.74),
      new THREE.Vector3(-0.76, 1.05, 0.56),
      new THREE.Vector3(-0.84, 1.38, 0.38),
    ]);
    const leftPillarGeo = new THREE.TubeGeometry(leftPillarCurve, 12, 0.016, 8, false);
    const rightPillarGeo = new THREE.TubeGeometry(rightPillarCurve, 12, 0.016, 8, false);
    cockpitGroup.add(
      new THREE.Mesh(leftPillarGeo, slimPillarMat),
      new THREE.Mesh(rightPillarGeo, slimPillarMat)
    );

    dashCanvas = document.createElement('canvas');
    dashCanvas.width = 512;
    dashCanvas.height = 256;
    dashCtx = dashCanvas.getContext('2d')!;
    dashTexture = new THREE.CanvasTexture(dashCanvas);
    dashTexture.colorSpace = THREE.SRGBColorSpace;
    dashTexture.anisotropy = 4;

    const screenGeo = new THREE.PlaneGeometry(0.31, 0.13);
    const screenMat = new THREE.MeshBasicMaterial({
      map: dashTexture,
      color: 0xcbd5e1,
      toneMapped: false,
      side: THREE.FrontSide,
    });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, 0.79, 0.50);
    screenMesh.rotation.order = 'YXZ';
    screenMesh.rotation.set(-0.2, Math.PI, 0);
    cockpitGroup.add(screenMesh);

    steeringWheel = new THREE.Group();
    steeringWheel.position.set(0, 0.735, 0.44);
    steeringWheel.rotation.x = 0.24;

    const wheelRimGeo = new THREE.TorusGeometry(0.128, 0.016, 12, 32);
    const wheelRim = new THREE.Mesh(wheelRimGeo, carbonMat);
    const topCenterStripeGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.022, 10);
    topCenterStripeGeo.rotateZ(Math.PI / 2);
    const topCenterStripe = new THREE.Mesh(topCenterStripeGeo, steeringMarkerMat);
    topCenterStripe.position.set(0, 0.128, 0);

    const hubGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.032, 18);
    hubGeo.rotateX(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, titaniumMat);

    const hBarGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.23, 8);
    hBarGeo.rotateZ(Math.PI / 2);
    const hBar = new THREE.Mesh(hBarGeo, matteInteriorMat);
    const vBarGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.11, 8);
    const vBar = new THREE.Mesh(vBarGeo, matteInteriorMat);
    vBar.position.y = -0.056;

    steeringWheel.add(wheelRim, topCenterStripe, hub, hBar, vBar);
    cockpitGroup.add(steeringWheel);

    chassisGroup.add(cockpitGroup);
    disposables.push(
      dashTrimMat,
      slimPillarMat,
      dashBodyGeo,
      dashHoodGeo,
      leftPillarGeo,
      rightPillarGeo,
      screenGeo,
      screenMat,
      dashTexture,
      wheelRimGeo,
      topCenterStripeGeo,
      hubGeo,
      hBarGeo,
      vBarGeo
    );

    let lastDashDraw = -1;
    updateCockpitDash = (
      speedKmh: number,
      gear: number,
      rpmRatio: number,
      nitro: number,
      isBoosting: boolean
    ) => {
      if (!dashCtx || !dashTexture) return;
      const roundedSpeed = Math.round(speedKmh);
      const rpmSteps = Math.round(rpmRatio * 18);
      const key =
        roundedSpeed * 10000 +
        gear * 1000 +
        rpmSteps * 25 +
        Math.round(nitro / 5) +
        (isBoosting ? 1 : 0);
      if (key === lastDashDraw) return;
      lastDashDraw = key;

      dashCtx.fillStyle = '#070b12';
      dashCtx.fillRect(0, 0, 512, 256);

      dashCtx.strokeStyle = isBoosting ? '#0ea5e9' : '#26344a';
      dashCtx.lineWidth = 6;
      dashCtx.strokeRect(6, 6, 500, 244);

      const segCount = 18;
      const litCount = Math.max(1, Math.min(segCount, Math.round(rpmRatio * segCount)));
      const segW = 22;
      const segGap = 4;
      const startX = (512 - (segCount * segW + (segCount - 1) * segGap)) / 2;
      for (let i = 0; i < segCount; i++) {
        if (i < litCount) {
          dashCtx.fillStyle = i < 10 ? '#22c55e' : i < 14 ? '#f59e0b' : '#ef4444';
        } else {
          dashCtx.fillStyle = '#182230';
        }
        dashCtx.fillRect(startX + i * (segW + segGap), 24, segW, 24);
      }

      dashCtx.fillStyle = '#d8e4f0';
      dashCtx.font = 'bold 112px monospace';
      dashCtx.textAlign = 'center';
      dashCtx.fillText(String(roundedSpeed).padStart(3, '0'), 210, 152);

      dashCtx.fillStyle = '#7e93ad';
      dashCtx.font = 'bold 26px sans-serif';
      dashCtx.fillText('KM/H', 210, 186);

      dashCtx.fillStyle = isBoosting ? '#38bdf8' : '#eab308';
      dashCtx.font = 'bold 84px monospace';
      dashCtx.fillText(`G${gear}`, 412, 148);

      dashCtx.fillStyle = '#7e93ad';
      dashCtx.font = 'bold 22px sans-serif';
      dashCtx.fillText('GEAR', 412, 182);

      dashCtx.fillStyle = '#16202e';
      dashCtx.fillRect(36, 208, 440, 22);
      const nitroPct = Math.max(0, Math.min(100, nitro)) / 100;
      dashCtx.fillStyle = isBoosting ? '#38bdf8' : '#0284c7';
      dashCtx.fillRect(36, 208, 440 * nitroPct, 22);

      dashCtx.fillStyle = '#cbd5e1';
      dashCtx.font = 'bold 15px sans-serif';
      dashCtx.textAlign = 'left';
      dashCtx.fillText('NITRO', 44, 225);

      dashTexture.needsUpdate = true;
    };
  }

  // Tight low-beam asphalt projection strips
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 128;
  beamCanvas.height = 256;
  const bCtx = beamCanvas.getContext('2d');
  if (bCtx) {
    bCtx.clearRect(0, 0, 128, 256);
    const lenGrad = bCtx.createLinearGradient(0, 0, 0, 256);
    lenGrad.addColorStop(0.0, 'rgba(220, 240, 255, 0.45)');
    lenGrad.addColorStop(0.28, 'rgba(195, 228, 255, 0.24)');
    lenGrad.addColorStop(0.68, 'rgba(180, 218, 255, 0.06)');
    lenGrad.addColorStop(0.92, 'rgba(180, 218, 255, 0.0)');
    bCtx.fillStyle = lenGrad;
    bCtx.beginPath();
    bCtx.moveTo(56, 0);
    bCtx.lineTo(72, 0);
    bCtx.quadraticCurveTo(106, 170, 96, 240);
    bCtx.quadraticCurveTo(64, 256, 32, 240);
    bCtx.quadraticCurveTo(22, 170, 56, 0);
    bCtx.closePath();
    bCtx.fill();
  }
  const beamTex = new THREE.CanvasTexture(beamCanvas);
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const beamGeo = new THREE.PlaneGeometry(1.75, 12.2);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 6.1);
  const beamUv = beamGeo.attributes.uv;
  for (let i = 0; i < beamUv.count; i++) {
    beamUv.setY(i, 1 - beamUv.getY(i));
  }
  const headlightBeams: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(side * 0.66, 0.045, 2.08);
    beam.visible = false;
    beam.renderOrder = 2;
    bodyGroup.add(beam);
    headlightBeams.push(beam);
  }
  disposables.push(beamTex, beamMat, beamGeo);

  const headlightSpots: THREE.SpotLight[] = [];
  if (config.isPlayer) {
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xdff2ff, 0, 40, Math.PI * 0.13, 0.4, 1.35);
      spot.castShadow = false;
      spot.position.set(side * 0.68, 0.56, 2.12);
      spot.target.position.set(side * 0.44, 0.0, 15.0);
      bodyGroup.add(spot);
      bodyGroup.add(spot.target);
      headlightSpots.push(spot);
    }
  }

  const setNightMode = (isNight: boolean) => {
    nightFlag = isNight;
    headlightMat.emissiveIntensity = isNight ? 2.1 : 1.75;
    drlMat.emissiveIntensity = isNight ? 2.5 : 2.1;
    taillightMat.emissiveIntensity = isNight ? 2.9 : 2.2;
    beamMat.opacity = isNight ? 0.16 : 0.0;
    for (let i = 0; i < headlightBeams.length; i++) {
      headlightBeams[i].visible = isNight;
    }
    for (let i = 0; i < headlightSpots.length; i++) {
      headlightSpots[i].intensity = isNight ? 16 : 0;
    }
    if (underglowActive) {
      underglowMat.opacity = isNight ? 0.85 : 0.58;
    }
  };

  const setCockpitMode = (enabled: boolean) => {
    exteriorRoofGroup.visible = !enabled;
    driver.setVisible(!enabled);
    if (cockpitGroup) {
      cockpitGroup.visible = enabled;
    }
  };

  const setCustomization = (customization: CarCustomization) => {
    const paint = getPaintFinish(customization.paintId);
    paintMat.color.set(paint.hex);
    paintMat.metalness = paint.metalness;
    paintMat.roughness = paint.roughness;
    paintMat.clearcoat = paint.clearcoat;
    paintMat.clearcoatRoughness = paint.clearcoatRoughness;
    paintMat.envMapIntensity = paint.envMapIntensity;
    paintMat.needsUpdate = true;

    roofSkinMat.color.set(paint.hex);
    roofSkinMat.metalness = paint.metalness;
    roofSkinMat.roughness = paint.roughness;
    roofSkinMat.clearcoat = paint.clearcoat;
    roofSkinMat.clearcoatRoughness = paint.clearcoatRoughness;
    roofSkinMat.envMapIntensity = paint.envMapIntensity;
    roofSkinMat.needsUpdate = true;

    stripeMat.color.setHex(resolveStripeColor(paint.id));
    stripeMat.needsUpdate = true;

    gtWingGroup.visible = customization.spoilerId === 'gt_wing';
    ducktailGroup.visible = customization.spoilerId === 'ducktail';
    twinPylonGroup.visible = customization.spoilerId === 'twin_pylon';

    const rim = getRimFinish(customization.rimId);
    alloyRimMat.color.set(rim.hex);
    alloyRimMat.metalness = rim.metalness;
    alloyRimMat.roughness = rim.roughness;
    alloyRimMat.needsUpdate = true;
    rimBarrelMat.color.set(rim.hex);
    rimBarrelMat.metalness = rim.metalness;
    rimBarrelMat.roughness = Math.min(1, rim.roughness + 0.04);
    rimBarrelMat.needsUpdate = true;

    const glow = getUnderglowSpec(customization.underglowId);
    underglowActive = glow.id !== 'none';
    underglowMesh.visible = underglowActive;
    for (const s of underStrips) {
      s.visible = underglowActive;
    }
    if (underglowActive) {
      underglowMat.color.set(glow.hex);
      underStripMat.color.set(glow.swatchHex);
      underglowMat.opacity = nightFlag ? 0.85 : 0.62;
    } else {
      underglowMat.opacity = 0;
    }
  };

  let popSpoilerT = 1;
  let popRimT = 1;
  let popPaintT = 1;
  let popGlowT = 1;

  const triggerPartPop = (kind: 'paint' | 'spoiler' | 'rim' | 'underglow') => {
    if (kind === 'spoiler') popSpoilerT = 0;
    else if (kind === 'rim') popRimT = 0;
    else if (kind === 'paint') popPaintT = 0;
    else if (kind === 'underglow') popGlowT = 0;
  };

  const updateShowcasePop = (dt: number) => {
    const speed = 3.4;
    if (popSpoilerT < 1) {
      popSpoilerT = Math.min(1, popSpoilerT + dt * speed);
      const decay = 1 - popSpoilerT;
      const bounce = Math.sin(popSpoilerT * Math.PI * 2.5) * decay * 0.16;
      const activeWing = gtWingGroup.visible
        ? gtWingGroup
        : ducktailGroup.visible
          ? ducktailGroup
          : twinPylonGroup;
      activeWing.scale.set(1 + bounce * 0.55, 1 + bounce * 1.15, 1 + bounce * 0.55);
      if (popSpoilerT >= 1) {
        gtWingGroup.scale.set(1, 1, 1);
        ducktailGroup.scale.set(1, 1, 1);
        twinPylonGroup.scale.set(1, 1, 1);
      }
    }
    if (popRimT < 1) {
      popRimT = Math.min(1, popRimT + dt * speed);
      const decay = 1 - popRimT;
      const mult = 1 + Math.sin(popRimT * Math.PI * 2.4) * decay * 0.11;
      for (const w of wheelMeshes) {
        const base = (w.userData.baseScale as { x: number; y: number; z: number } | undefined) ?? { x: 1, y: 1, z: 1 };
        w.scale.set(base.x * mult, base.y * mult, base.z * mult);
      }
      if (popRimT >= 1) {
        for (const w of wheelMeshes) {
          const base = (w.userData.baseScale as { x: number; y: number; z: number } | undefined) ?? { x: 1, y: 1, z: 1 };
          w.scale.set(base.x, base.y, base.z);
        }
      }
    }
    if (popPaintT < 1) {
      popPaintT = Math.min(1, popPaintT + dt * speed);
      const decay = 1 - popPaintT;
      const squash = Math.sin(popPaintT * Math.PI * 2.2) * decay * 0.032;
      bodyGroup.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.3);
      if (popPaintT >= 1) {
        bodyGroup.scale.set(1, 1, 1);
      }
    }
    if (popGlowT < 1) {
      popGlowT = Math.min(1, popGlowT + dt * speed);
      const easeOut = 1 - Math.pow(1 - popGlowT, 3);
      const s = 0.72 + easeOut * 0.28 + Math.sin(popGlowT * Math.PI) * 0.06;
      underglowMesh.scale.set(s, 1, s);
      if (popGlowT >= 1) {
        underglowMesh.scale.set(1, 1, 1);
      }
    }
  };

  return {
    root,
    bodyGroup,
    wheelMeshes,
    wheelMounts,
    wheelBaseYs,
    frontWheelPivots,
    brakeDiscMats,
    taillightMat,
    nitroFlames,
    canopyMesh,
    shadowPlane,
    shadowMat,
    underglowMesh,
    underglowMat,
    hasUnderglow: () => underglowActive,
    cockpitGroup,
    steeringWheel,
    exteriorWheel,
    driver,
    dashCanvas,
    dashCtx,
    dashTexture,
    setCockpitMode,
    setNightMode,
    setCustomization,
    triggerPartPop,
    updateShowcasePop,
    updateCockpitDash,
    dispose: () => {
      driver.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
