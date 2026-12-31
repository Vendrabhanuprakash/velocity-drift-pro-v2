import * as THREE from 'three';
import { ProceduralTextures } from './textures';
import { CarCustomization, RacerConfig } from '../types/racing';
import { getPaintFinish, getRimFinish, getUnderglowSpec } from './garage';

export interface SupercarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelMeshes: THREE.Group[]; // [FL, FR, RL, RR]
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
  centerY: number;    // height at car centerline (hood / cowl / engine deck)
  midW: number;       // waist half-width (pinched deeply at doors)
  midY: number;       // vertical position of side undercut crease
  sillW: number;      // lower sill half-width
  underY: number;     // lower underbody Y
}

// Sculpted longitudinal stations from rear (-2.22) to front (+2.24)
const HULL_KEY_STATIONS: BodyStation[] = [
  // Tucked curved rear bumper & fascia sweeping cleanly upward to receive dark matte carbon diffuser
  { z: -2.20, halfW: 0.72, shoulderY: 0.70, centerY: 0.695, midW: 0.78, midY: 0.49, sillW: 0.62, underY: 0.31 },
  { z: -2.02, halfW: 0.90, shoulderY: 0.80, centerY: 0.76,  midW: 0.93, midY: 0.52, sillW: 0.72, underY: 0.27 },
  // Muscular swelling rear haunches over rear wheels (z = -1.30) — raised inner corner clears tire opening
  { z: -1.72, halfW: 1.00, shoulderY: 0.88, centerY: 0.79,  midW: 0.98, midY: 0.56, sillW: 0.72, underY: 0.26 },
  { z: -1.34, halfW: 1.04, shoulderY: 0.915, centerY: 0.80, midW: 0.98, midY: 0.58, sillW: 0.68, underY: 0.26 },
  { z: -0.92, halfW: 1.01, shoulderY: 0.87, centerY: 0.78,  midW: 0.92, midY: 0.53, sillW: 0.74, underY: 0.22 },
  // Pinched aerodynamic door waist & deep undercut intake zone
  { z: -0.52, halfW: 0.93, shoulderY: 0.81, centerY: 0.72,  midW: 0.80, midY: 0.48, sillW: 0.83, underY: 0.19 },
  { z: -0.05, halfW: 0.91, shoulderY: 0.78, centerY: 0.69,  midW: 0.79, midY: 0.46, sillW: 0.84, underY: 0.19 },
  { z:  0.42, halfW: 0.93, shoulderY: 0.77, centerY: 0.67,  midW: 0.83, midY: 0.46, sillW: 0.85, underY: 0.19 },
  { z:  0.86, halfW: 0.97, shoulderY: 0.79, centerY: 0.65,  midW: 0.92, midY: 0.48, sillW: 0.82, underY: 0.19 },
  // Swelling sculpted front fenders over front wheels (z = +1.34)
  { z:  1.34, halfW: 1.01, shoulderY: 0.805, centerY: 0.58, midW: 0.95, midY: 0.50, sillW: 0.72, underY: 0.19 },
  { z:  1.76, halfW: 0.94, shoulderY: 0.68, centerY: 0.50,  midW: 0.91, midY: 0.43, sillW: 0.80, underY: 0.19 },
  // Low sweeping aerodynamic nose
  { z:  2.06, halfW: 0.79, shoulderY: 0.53, centerY: 0.41,  midW: 0.82, midY: 0.34, sillW: 0.74, underY: 0.18 },
  { z:  2.24, halfW: 0.56, shoulderY: 0.39, centerY: 0.31,  midW: 0.62, midY: 0.28, sillW: 0.56, underY: 0.19 },
];

/**
 * Generates a high-resolution seamless compound-curved lower body shell by lofting
 * smooth spline cross-sections along Z with outward-wound normals.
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
    HULL_KEY_STATIONS.map((s) => new THREE.Vector3(s.centerY, 0, s.z)),
    false,
    'centripetal',
    0.5
  );

  const zSteps = 56;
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
      { cz: 1.34, cy: 0.36, r: 0.46, strength: 0.37 },
      { cz: -1.30, cy: 0.37, r: 0.50, strength: 0.44 },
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

    const rx = new Float32Array(halfPts + 1);
    const ry = new Float32Array(halfPts + 1);

    // Smooth compound cross-section (0 = under-center .. 16 = top-center)
    rx[0] = 0; ry[0] = underY;
    rx[1] = sillW * 0.50; ry[1] = underY;
    rx[2] = sillW * 0.82; ry[2] = underY + 0.008;
    rx[3] = sillW * 0.98; ry[3] = underY + 0.025;
    rx[4] = THREE.MathUtils.lerp(sillW, midW, 0.36); ry[4] = THREE.MathUtils.lerp(underY + 0.025, midY, 0.30);
    rx[5] = THREE.MathUtils.lerp(sillW, midW, 0.78); ry[5] = THREE.MathUtils.lerp(underY + 0.025, midY, 0.68);
    rx[6] = midW; ry[6] = midY;
    rx[7] = THREE.MathUtils.lerp(midW, halfW, 0.45) + 0.018; ry[7] = THREE.MathUtils.lerp(midY, shoulderY, 0.32);
    rx[8] = THREE.MathUtils.lerp(midW, halfW, 0.82) + 0.024; ry[8] = THREE.MathUtils.lerp(midY, shoulderY, 0.62);
    rx[9] = halfW; ry[9] = THREE.MathUtils.lerp(midY, shoulderY, 0.86);
    rx[10] = halfW * 0.94; ry[10] = shoulderY;
    rx[11] = halfW * 0.84; ry[11] = THREE.MathUtils.lerp(shoulderY, centerY, 0.14) + 0.014;
    rx[12] = halfW * 0.68; ry[12] = THREE.MathUtils.lerp(shoulderY, centerY, 0.38) + 0.015;
    rx[13] = halfW * 0.50; ry[13] = THREE.MathUtils.lerp(shoulderY, centerY, 0.64) + 0.008;
    rx[14] = halfW * 0.30; ry[14] = THREE.MathUtils.lerp(shoulderY, centerY, 0.86);
    rx[15] = halfW * 0.13; ry[15] = THREE.MathUtils.lerp(shoulderY, centerY, 0.97);
    rx[16] = 0; ry[16] = centerY;

    // Gentle rear wrap-around curvature so the rear bumper curves cleanly without flat slab corners
    const rearCurve = z < -1.75 ? Math.pow((-1.75 - z) / 0.45, 2) * 0.11 : 0;
    // Gentle front nose wrap-around curvature
    const frontCurve = z > 1.75 ? Math.pow((z - 1.75) / 0.49, 2) * 0.12 : 0;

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

  // Smooth rounded rear & front endcaps
  const rearCenterIdx = positions.length / 3;
  positions.push(0, 0.50, HULL_KEY_STATIONS[0].z - 0.02);
  uvs.push(0.5, 0);
  for (let j = 0; j < ringPts - 1; j++) {
    indices.push(rearCenterIdx, j + 1, j);
  }

  const frontStart = zSteps * ringPts;
  const frontCenterIdx = positions.length / 3;
  positions.push(0, 0.29, HULL_KEY_STATIONS[HULL_KEY_STATIONS.length - 1].z + 0.02);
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
 * Generates a ribbon-like elliptical tube directly along a spline (NO world-origin .scale() distortion!)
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

    // Subtle taper at very start/end for sleek aerodynamic transitions
    const taper = Math.sin(Math.min(1, t) * Math.PI) * 0.25 + 0.75;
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

const CANOPY_STATIONS = [
  { z: -1.42, halfW: 0.28, baseY: 0.77, topY: 0.80 },
  { z: -1.06, halfW: 0.54, baseY: 0.77, topY: 0.945 },
  { z: -0.62, halfW: 0.67, baseY: 0.76, topY: 1.095 },
  { z: -0.18, halfW: 0.72, baseY: 0.75, topY: 1.158 },
  { z:  0.18, halfW: 0.71, baseY: 0.73, topY: 1.132 },
  { z:  0.54, halfW: 0.68, baseY: 0.69, topY: 0.96 },
  { z:  0.88, halfW: 0.63, baseY: 0.65, topY: 0.74 },
  { z:  1.02, halfW: 0.55, baseY: 0.63, topY: 0.64 },
];

/**
 * Exact parametric sampler matching createTeardropCanopyGeometry() verbatim
 * so roof buttress rails and beltline trim sit welded to the glass with zero air gap.
 */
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
      if (pW.z < zClamped) {
        lo = t;
      } else {
        hi = t;
      }
      t = 0.5 * (lo + hi);
    }
    cW.getPoint(t, pW);
    cT.getPoint(t, pT);
    const hw = pW.x + radialOffset;
    const by = pW.y;
    const ty = pT.x;
    const archH = Math.max(0.015, ty - by) + radialOffset * 0.6;
    const sinT = Math.sin(theta);
    const x = Math.cos(theta) * hw;
    const y = by + Math.pow(Math.max(0, sinT), 0.78) * archH + yOffset;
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
    HULL_KEY_STATIONS.map((s) => new THREE.Vector3(s.centerY, 0, s.z)),
    false,
    'centripetal',
    0.5
  );
  const zMin = HULL_KEY_STATIONS[0].z;
  const zMax = HULL_KEY_STATIONS[HULL_KEY_STATIONS.length - 1].z;
  const pTop = new THREE.Vector3();
  const pCen = new THREE.Vector3();

  // Mirror exact cross-section top control points (indices 10..16 of createLoftedBodyHull)
  // Binary-search curve parameter t so pTop.z matches the exact requested Z despite non-uniform station spacing
  const sample = (absNormX: number, targetZ: number, out: THREE.Vector3, yOffset = 0): THREE.Vector3 => {
    const zClamped = THREE.MathUtils.clamp(targetZ, zMin, zMax);
    let lo = 0;
    let hi = 1;
    let t = (zClamped - zMin) / (zMax - zMin);
    for (let iter = 0; iter < 12; iter++) {
      cTop.getPoint(t, pTop);
      if (pTop.z < zClamped) {
        lo = t;
      } else {
        hi = t;
      }
      t = 0.5 * (lo + hi);
    }
    cTop.getPoint(t, pTop);
    cCenter.getPoint(t, pCen);
    const halfW = pTop.x;
    const shoulderY = pTop.y;
    const centerY = pCen.x;

    // Interpolate smoothly along top profile from centerline (0) to fender crest (0.94)
    const u = THREE.MathUtils.clamp(absNormX, 0, 0.94);
    let y = centerY;
    if (u <= 0.13) {
      y = THREE.MathUtils.lerp(centerY, THREE.MathUtils.lerp(shoulderY, centerY, 0.97), u / 0.13);
    } else if (u <= 0.30) {
      y = THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(shoulderY, centerY, 0.97),
        THREE.MathUtils.lerp(shoulderY, centerY, 0.86),
        (u - 0.13) / 0.17
      );
    } else if (u <= 0.50) {
      y = THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(shoulderY, centerY, 0.86),
        THREE.MathUtils.lerp(shoulderY, centerY, 0.64) + 0.008,
        (u - 0.30) / 0.20
      );
    } else if (u <= 0.68) {
      y = THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(shoulderY, centerY, 0.64) + 0.008,
        THREE.MathUtils.lerp(shoulderY, centerY, 0.38) + 0.015,
        (u - 0.50) / 0.18
      );
    } else if (u <= 0.84) {
      y = THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(shoulderY, centerY, 0.38) + 0.015,
        THREE.MathUtils.lerp(shoulderY, centerY, 0.14) + 0.014,
        (u - 0.68) / 0.16
      );
    } else {
      y = THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(shoulderY, centerY, 0.14) + 0.014,
        shoulderY,
        (u - 0.84) / 0.10
      );
    }

    const rearCurve = pTop.z < -1.75 ? Math.pow((-1.75 - pTop.z) / 0.45, 2) * 0.11 : 0;
    const frontCurve = pTop.z > 1.75 ? Math.pow((pTop.z - 1.75) / 0.49, 2) * 0.12 : 0;
    const zWarp = pTop.z + (rearCurve - frontCurve) * u * u;
    return out.set(halfW * u, y + yOffset, zWarp);
  };
  return sample;
}

/**
 * Generates a razor-flush conformal curved surface patch hovering cleanly above the lofted hood/fender.
 */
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

/**
 * Generates a watertight recessed-duct skirt around a hood intake patch, extending
 * downward into the hood hull so there is zero floating seam or z-fighting from any angle.
 */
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
 * Generates the sleek teardrop panoramic glasshouse canopy tapering cleanly onto the rear decklid.
 */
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
      const y = by + Math.pow(Math.max(0, sinT), 0.78) * archH;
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
 * Generates a flush thin carbon-fiber roof skin that hugs the upper canopy surface ONLY
 * (never hangs below the glass dome or clips through the front windshield).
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

  // Covers crown arc from z = -0.78 (t=0.26) to z = +0.34 (t=0.72) smoothly tapered at ends
  const tStart = 0.25;
  const tEnd = 0.72;
  const zSteps = 24;
  const arcSteps = 18;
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
    // Taper arc width cleanly near windshield header & rear crown so it blends flush
    const arcHalfSpan = THREE.MathUtils.lerp(0.46, 0.78, Math.sin(vz * Math.PI));

    for (let j = 0; j <= arcSteps; j++) {
      const vu = j / arcSteps;
      const theta = Math.PI * 0.5 + (vu - 0.5) * arcHalfSpan;
      const x = -Math.cos(theta) * hw;
      const sinT = Math.sin(theta);
      // Slight outer flush crown lift (+0.0055) tapering to +0.001 at edges — zero inner protrusion
      const lift = 0.0015 + 0.005 * Math.sin(vu * Math.PI) * Math.sin(vz * Math.PI);
      const y = by + Math.pow(Math.max(0, sinT), 0.78) * archH + lift;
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
 * Generates the sculpted active curved airfoil rear wing blade with smooth curved arch & sweep.
 */
function createCurvedWingBladeGeometry(): THREE.BufferGeometry {
  const airfoil = new THREE.Shape();
  airfoil.moveTo(-0.18, 0.012);
  airfoil.quadraticCurveTo(0.0, 0.042, 0.175, 0.018);
  airfoil.quadraticCurveTo(0.195, 0.004, 0.165, -0.006);
  airfoil.quadraticCurveTo(0.0, 0.006, -0.18, -0.005);
  airfoil.closePath();

  const span = 1.62;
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
    const archY = -0.042 * nx * nx;
    const sweepZ = -0.098 * nx * nx;
    pos.setY(i, pos.getY(i) + archY);
    pos.setZ(i, pos.getZ(i) + sweepZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a smoothly curved recessed rear honeycomb grille fascia that conforms
 * to the hypercar's curved rear tail (replaces flat rectangular BoxGeometry backing).
 */
function createCurvedRearFasciaGeometry(): THREE.BufferGeometry {
  const wSteps = 24;
  const hSteps = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= hSteps; iy++) {
    const v = iy / hSteps;
    const y = THREE.MathUtils.lerp(0.495, 0.70, v);
    const halfW = THREE.MathUtils.lerp(0.68, 0.80, v);
    const zInset = THREE.MathUtils.lerp(0.04, 0.0, v);
    for (let ix = 0; ix <= wSteps; ix++) {
      const u = ix / wSteps;
      const nx = (u - 0.5) * 2;
      const x = nx * halfW;
      const z = -2.185 + nx * nx * 0.14 + zInset;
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

/**
 * Creates a rounded beveled seat shell using ExtrudeGeometry (replaces blocky box seats).
 */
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

export function createSupercar(
  config: RacerConfig,
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): SupercarRig {
  const root = new THREE.Group();
  root.name = 'carRoot';
  root.rotation.order = 'YXZ';
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'carChassis';
  bodyGroup.rotation.order = 'YXZ';
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];

  // Liquid metallic silver PBR automotive paint (#c8d0d8 for player — swappable via Garage)
  const baseColor = config.isPlayer ? 0xc8d0d8 : new THREE.Color(config.colorHex).getHex();
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: baseColor,
    metalness: config.isPlayer ? 0.92 : 0.86,
    roughness: config.isPlayer ? 0.18 : 0.20,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    flatShading: false,
    reflectivity: 1.0,
    envMapIntensity: config.isPlayer ? 1.55 : 1.3,
  });

  // Gloss obsidian trim for headlight housings, window seals, and trim accents
  const glossBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f1217,
    metalness: 0.62,
    roughness: 0.14,
    clearcoat: 0.92,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.15,
  });

  // Matte/satin woven carbon-fiber (#181a1d) for splitter, hood vents, side intakes, side skirts, diffuser & rear wing
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x181a1d,
    map: textures.carbonMap,
    metalness: 0.55,
    roughness: 0.36,
    envMapIntensity: 0.95,
  });

  // Rear diffuser carbon trim (matched satin carbon #181a1d)
  const diffuserMat = new THREE.MeshStandardMaterial({
    color: 0x181a1d,
    map: textures.carbonMap,
    metalness: 0.55,
    roughness: 0.38,
    envMapIntensity: 0.82,
  });

  // Dark honeycomb mesh grille for rear fascia air outlets, engine bay louver & side intakes
  const meshGrilleMat = new THREE.MeshStandardMaterial({
    color: 0x12151a,
    map: textures.meshGrilleMap,
    roughness: 0.78,
    metalness: 0.35,
    envMapIntensity: 0.4,
    side: THREE.DoubleSide,
  });

  // Deep matte exhaust cavity recess
  const exhaustRecessMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d11,
    map: textures.meshGrilleMap,
    roughness: 0.9,
    metalness: 0.2,
    envMapIntensity: 0.22,
    side: THREE.DoubleSide,
  });

  // Matte charcoal interior trim & wheel well liners
  const matteInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x15181e,
    roughness: 0.88,
    metalness: 0.08,
    envMapIntensity: 0.3,
  });

  // Tinted smoked glasshouse canopy (clear visibility of interior & twin mid-engine plenums)
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b121c,
    metalness: 0.32,
    roughness: 0.05,
    clearcoat: 0.96,
    clearcoatRoughness: 0.04,
    reflectivity: 0.95,
    transparent: true,
    opacity: 0.72,
    envMapIntensity: 1.4,
    depthWrite: false,
  });

  // Crisp white/cyan LED headlights & glowing crimson rear LED taillight blades (#ff1e1e)
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    emissive: 0xdcecff,
    emissiveIntensity: 1.45,
    roughness: 0.1,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff1c1c,
    emissive: 0xff1818,
    emissiveIntensity: 2.35,
    roughness: 0.1,
  });

  // Brushed titanium exhaust tips & engine ribs
  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: 0x9aa4b2,
    metalness: 0.96,
    roughness: 0.2,
    clearcoat: 0.45,
    envMapIntensity: 1.45,
  });

  const steeringMarkerMat = new THREE.MeshStandardMaterial({
    color: 0xcc1111,
    roughness: 0.45,
    metalness: 0.1,
  });

  disposables.push(
    paintMat,
    glossBlackMat,
    carbonMat,
    diffuserMat,
    meshGrilleMat,
    exhaustRecessMat,
    matteInteriorMat,
    canopyMat,
    headlightMat,
    taillightMat,
    titaniumMat,
    steeringMarkerMat
  );

  // Planted low supercar stance (-0.052) inside carChassis for tight ~0.05 wheel-arch clearance
  // All 4 wheel mounts (FL, FR, RL, RR) stay strictly direct children of carChassis (bodyGroup)!
  const chassisGroup = new THREE.Group();
  chassisGroup.name = 'chassisShell';
  chassisGroup.position.y = -0.052;
  bodyGroup.add(chassisGroup);

  const sampleHullTop = buildHullTopSampler();
  const sampleCanopy = buildCanopySampler();

  // Exterior roof/canopy elements hidden cleanly in cockpit mode [C]
  const exteriorRoofGroup = new THREE.Group();
  chassisGroup.add(exteriorRoofGroup);

  // 1. Compound-Curved Lofted Hypercar Lower Body Hull
  const bodyHullGeo = createLoftedBodyHull();
  const bodyHull = new THREE.Mesh(bodyHullGeo, paintMat);
  bodyHull.castShadow = true;
  bodyHull.receiveShadow = true;
  chassisGroup.add(bodyHull);
  disposables.push(bodyHullGeo);

  // 2. Watertight Integrated Dark Inner Wheel-Well Tubs (no detached floating arch strips!)
  const frontWellR = 0.392;
  const rearWellR = 0.412;
  const frontWellGeo = new THREE.CylinderGeometry(frontWellR, frontWellR, 0.38, 28, 1, true, -Math.PI * 0.08, Math.PI * 1.16);
  frontWellGeo.rotateZ(Math.PI / 2);
  const rearWellGeo = new THREE.CylinderGeometry(rearWellR, rearWellR, 0.42, 28, 1, true, -Math.PI * 0.08, Math.PI * 1.16);
  rearWellGeo.rotateZ(Math.PI / 2);
  const frontBackGeo = new THREE.CircleGeometry(frontWellR + 0.008, 28);
  const rearBackGeo = new THREE.CircleGeometry(rearWellR + 0.008, 28);
  const wellLinerMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    roughness: 0.96,
    metalness: 0.04,
    envMapIntensity: 0.14,
    side: THREE.DoubleSide,
  });

  const wellSpecs = [
    { x:  0.715, y: 0.405, z:  1.34, isFront: true },
    { x: -0.715, y: 0.405, z:  1.34, isFront: true },
    { x:  0.735, y: 0.422, z: -1.30, isFront: false },
    { x: -0.735, y: 0.422, z: -1.30, isFront: false },
  ];
  for (const w of wellSpecs) {
    const sign = Math.sign(w.x);
    const liner = new THREE.Mesh(w.isFront ? frontWellGeo : rearWellGeo, wellLinerMat);
    liner.position.set(w.x, w.y, w.z);
    chassisGroup.add(liner);

    // Solid inboard circular backplate closes the wheel-well cavity cleanly from every angle
    const backplate = new THREE.Mesh(w.isFront ? frontBackGeo : rearBackGeo, wellLinerMat);
    backplate.position.set(sign * 0.525, w.y, w.z);
    backplate.rotation.y = sign * (Math.PI / 2);
    chassisGroup.add(backplate);
  }
  disposables.push(frontWellGeo, rearWellGeo, frontBackGeo, rearBackGeo, wellLinerMat);

  // 3. Flush Recessed Carbon Hood Extractors, Swept Fender Vents & Angled LED Headlight Blades
  const conformalGrilleMat = carbonMat.clone();
  conformalGrilleMat.polygonOffset = true;
  conformalGrilleMat.polygonOffsetFactor = -5;
  conformalGrilleMat.polygonOffsetUnits = -5;
  conformalGrilleMat.side = THREE.DoubleSide;

  const conformalHousingMat = glossBlackMat.clone();
  conformalHousingMat.polygonOffset = true;
  conformalHousingMat.polygonOffsetFactor = -3;
  conformalHousingMat.polygonOffsetUnits = -3;
  conformalHousingMat.side = THREE.DoubleSide;

  const drlMat = headlightMat.clone();
  drlMat.toneMapped = false;
  drlMat.color.setHex(0xf4fbff);
  drlMat.emissive.setHex(0xbbeeff);
  drlMat.emissiveIntensity = 2.0;
  disposables.push(conformalGrilleMat, conformalHousingMat, drlMat);

  const projectorGeo = new THREE.SphereGeometry(0.025, 12, 10);
  projectorGeo.scale(1.45, 0.52, 0.9);
  disposables.push(projectorGeo);

  for (const side of [-1, 1] as const) {
    // Dual recessed carbon hood air-extractors with sealed vertical perimeter walls (zero z-fighting!)
    const hoodVentGeo = createConformalHullPatch(sampleHullTop, side, 0.25, 0.49, 1.18, 1.60, 0.009, true, 8, 12);
    const hoodSkirtGeo = createConformalPatchSkirt(sampleHullTop, side, 0.245, 0.495, 1.175, 1.605, 0.011, 0.032, true);
    chassisGroup.add(
      new THREE.Mesh(hoodVentGeo, conformalGrilleMat),
      new THREE.Mesh(hoodSkirtGeo, conformalHousingMat)
    );
    disposables.push(hoodVentGeo, hoodSkirtGeo);

    // Sleek recessed cross-vane divider ribs inside each hood extractor
    for (const vz of [1.31, 1.42, 1.52]) {
      const vaneGeo = createConformalHullPatch(sampleHullTop, side, 0.26, 0.48, vz - 0.012, vz + 0.012, 0.013, false, 6, 2);
      chassisGroup.add(new THREE.Mesh(vaneGeo, conformalHousingMat));
      disposables.push(vaneGeo);
    }

    // Swept flush carbon front fender shoulder vents behind headlights (matching Top & Front 3/4 views)
    const fVentGeo = createConformalHullPatch(sampleHullTop, side, 0.58, 0.85, 1.16, 1.60, 0.0085, true, 8, 12);
    const fVentSkirtGeo = createConformalPatchSkirt(sampleHullTop, side, 0.575, 0.855, 1.155, 1.605, 0.010, 0.028, true);
    chassisGroup.add(
      new THREE.Mesh(fVentGeo, conformalGrilleMat),
      new THREE.Mesh(fVentSkirtGeo, conformalHousingMat)
    );
    disposables.push(fVentGeo, fVentSkirtGeo);

    // Compact angled dark teardrop headlight housing tucked cleanly inside front corner
    const housingGeo = createConformalHullPatch(sampleHullTop, side, 0.50, 0.82, 1.72, 2.04, 0.006, true, 10, 10);
    chassisGroup.add(new THREE.Mesh(housingGeo, conformalHousingMat));
    disposables.push(housingGeo);

    // Twin stacked LED projector optics nestled inside the dark housing
    const projA = sampleHullTop(0.61, 1.94, new THREE.Vector3(), 0.012);
    const projB = sampleHullTop(0.71, 1.85, new THREE.Vector3(), 0.012);
    const lensA = new THREE.Mesh(projectorGeo, headlightMat);
    lensA.position.set(side * projA.x, projA.y, projA.z);
    lensA.rotation.set(0.28, side * 0.22, 0);
    const lensB = new THREE.Mesh(projectorGeo, headlightMat);
    lensB.position.set(side * projB.x, projB.y, projB.z);
    lensB.rotation.set(0.28, side * 0.28, 0);
    chassisGroup.add(lensA, lensB);

    // Flush angled white/cyan L/C LED DRL blade hugging the lower-inner headlight edge
    const p1 = sampleHullTop(0.51, 2.01, new THREE.Vector3(), 0.013);
    const p2 = sampleHullTop(0.69, 1.94, new THREE.Vector3(), 0.013);
    const p3 = sampleHullTop(0.80, 1.75, new THREE.Vector3(), 0.013);
    const p4 = sampleHullTop(0.63, 1.85, new THREE.Vector3(), 0.011);
    const drlCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * p1.x, p1.y, p1.z),
      new THREE.Vector3(side * p2.x, p2.y, p2.z),
      new THREE.Vector3(side * p3.x, p3.y, p3.z),
    ]);
    const drlGeo = createEllipticalTube(drlCurve, 18, 0.0085, 0.0135, 8);
    const drlAccentCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * p1.x, p1.y, p1.z),
      new THREE.Vector3(side * p4.x, p4.y, p4.z),
    ]);
    const drlAccentGeo = createEllipticalTube(drlAccentCurve, 10, 0.0065, 0.010, 6);
    chassisGroup.add(new THREE.Mesh(drlGeo, drlMat), new THREE.Mesh(drlAccentGeo, drlMat));
    disposables.push(drlGeo, drlAccentGeo);
  }

  // 4. Flush Extended Carbon-Fiber Front Splitter With Upturned Corner Winglets
  const splitterShape = new THREE.Shape();
  splitterShape.moveTo(-0.90, -0.14);
  splitterShape.quadraticCurveTo(0, 0.32, 0.90, -0.14);
  splitterShape.quadraticCurveTo(0.88, -0.50, 0.72, -0.52);
  splitterShape.quadraticCurveTo(0, -0.44, -0.72, -0.52);
  splitterShape.quadraticCurveTo(-0.88, -0.50, -0.90, -0.14);
  const splitterGeo = new THREE.ExtrudeGeometry(splitterShape, {
    depth: 0.056,
    curveSegments: 28,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  splitterGeo.rotateX(Math.PI / 2);
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.218, 2.07);
  splitter.castShadow = true;
  chassisGroup.add(splitter);

  const cornerFinShape = new THREE.Shape();
  cornerFinShape.moveTo(-0.14, 0.0);
  cornerFinShape.quadraticCurveTo(0.04, 0.0, 0.14, 0.02);
  cornerFinShape.lineTo(0.02, 0.12);
  cornerFinShape.quadraticCurveTo(-0.10, 0.07, -0.14, 0.0);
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
    fin.position.set(side * 0.875, 0.195, 1.94);
    fin.rotation.y = side * 0.18;
    chassisGroup.add(fin);
  }
  disposables.push(cornerFinGeo);

  // Dark recessed honeycomb radiator backing curved inside the lower bumper opening
  const radStepsW = 16;
  const radPos: number[] = [];
  const radUv: number[] = [];
  const radIdx: number[] = [];
  for (let iy = 0; iy <= 2; iy++) {
    const v = iy / 2;
    const ry = THREE.MathUtils.lerp(0.205, 0.315, v);
    const rw = THREE.MathUtils.lerp(0.58, 0.50, v);
    for (let ix = 0; ix <= radStepsW; ix++) {
      const u = ix / radStepsW;
      const nx = (u - 0.5) * 2;
      const rx = nx * rw;
      const rz = 2.268 - nx * nx * 0.155;
      radPos.push(rx, ry, rz);
      radUv.push(u * 4.0, v * 1.4);
    }
  }
  const radStride = radStepsW + 1;
  for (let iy = 0; iy < 2; iy++) {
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

  // Slim gloss-black bumper intake upper frame + 3 horizontal slatted radiator vanes
  const intakeTopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.52, 0.315, 2.118),
    new THREE.Vector3( 0.0,  0.315, 2.274),
    new THREE.Vector3( 0.52, 0.315, 2.118),
  ]);
  const intakeTopGeo = createEllipticalTube(intakeTopCurve, 16, 0.012, 0.014, 8);
  chassisGroup.add(new THREE.Mesh(intakeTopGeo, glossBlackMat));

  for (const slatY of [0.228, 0.258, 0.288]) {
    const slatW = slatY > 0.27 ? 0.51 : 0.55;
    const slatCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-slatW, slatY, 2.120),
      new THREE.Vector3( 0.0,   slatY, 2.276),
      new THREE.Vector3( slatW, slatY, 2.120),
    ]);
    const slatGeo = createEllipticalTube(slatCurve, 16, 0.008, 0.012, 6);
    chassisGroup.add(new THREE.Mesh(slatGeo, carbonMat));
    disposables.push(slatGeo);
  }
  // Vertical center & outer intake divider fins
  const divFinGeo = new THREE.BoxGeometry(0.018, 0.108, 0.05);
  for (const dx of [-0.28, 0, 0.28]) {
    const divFin = new THREE.Mesh(divFinGeo, glossBlackMat);
    divFin.position.set(dx, 0.26, dx === 0 ? 2.266 : 2.224);
    chassisGroup.add(divFin);
  }
  disposables.push(splitterGeo, radMeshGeo, intakeTopGeo, divFinGeo);

  // 5. Flush Carbon Side Skirts With Rear Kick Fin, Sculpted Door Air-Intake Channel & Mirrors
  const sideScoopShape = new THREE.Shape();
  sideScoopShape.moveTo(-0.62, -0.02);
  sideScoopShape.quadraticCurveTo(0.05, 0.04, 0.70, 0.14);
  sideScoopShape.quadraticCurveTo(0.76, -0.06, 0.56, -0.18);
  sideScoopShape.quadraticCurveTo(-0.08, -0.14, -0.62, -0.02);
  sideScoopShape.closePath();
  const sideScoopGeo = new THREE.ExtrudeGeometry(sideScoopShape, {
    depth: 0.085,
    curveSegments: 20,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  sideScoopGeo.rotateY(Math.PI / 2);
  sideScoopGeo.translate(-0.0425, 0, 0);
  disposables.push(sideScoopGeo);

  const skirtKickShape = new THREE.Shape();
  skirtKickShape.moveTo(-0.18, 0.0);
  skirtKickShape.lineTo(0.18, 0.0);
  skirtKickShape.lineTo(0.14, 0.12);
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
  disposables.push(skirtKickGeo);

  for (const side of [-1, 1]) {
    const sillCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.79, 0.22,  0.94),
      new THREE.Vector3(side * 0.81, 0.208, 0.32),
      new THREE.Vector3(side * 0.81, 0.208, -0.32),
      new THREE.Vector3(side * 0.79, 0.228, -0.90),
    ]);
    const sillGeo = createEllipticalTube(sillCurve, 24, 0.095, 0.048, 12);
    const sill = new THREE.Mesh(sillGeo, carbonMat);
    sill.castShadow = true;
    chassisGroup.add(sill);

    // Subtle aero upward kick fin right ahead of rear wheel arch (both sides angled rearward)
    const kick = new THREE.Mesh(skirtKickGeo, carbonMat);
    kick.position.set(side * 0.875, 0.21, -0.74);
    chassisGroup.add(kick);

    // Signature sculpted triangular/teardrop carbon door air-intake channel (positive scale keeps outward normals)
    const scoop = new THREE.Mesh(sideScoopGeo, carbonMat);
    scoop.position.set(side * 0.835, 0.49, -0.06);
    scoop.rotation.y = side * -0.05;
    chassisGroup.add(scoop);

    const intakeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.835, 0.44,  0.34),
      new THREE.Vector3(side * 0.865, 0.49, -0.28),
      new THREE.Vector3(side * 0.905, 0.56, -0.74),
    ]);
    const intakeGeo = createEllipticalTube(intakeCurve, 16, 0.036, 0.092, 10);
    chassisGroup.add(new THREE.Mesh(intakeGeo, meshGrilleMat));

    // Streamlined body-colored teardrop side mirror on slim forward-swept stalk
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.84, 0.72, 0.58),
      new THREE.Vector3(side * 0.98, 0.815, 0.53),
      new THREE.Vector3(side * 1.06, 0.84, 0.50),
    ]);
    const stalkGeo = new THREE.TubeGeometry(stalkCurve, 12, 0.015, 8, false);
    chassisGroup.add(new THREE.Mesh(stalkGeo, paintMat));

    const mirrorGeo = new THREE.SphereGeometry(0.088, 16, 12);
    mirrorGeo.scale(1.24, 0.50, 0.82);
    const mirror = new THREE.Mesh(mirrorGeo, paintMat);
    mirror.position.set(side * 1.08, 0.845, 0.49);
    mirror.rotation.y = side * -0.22;
    mirror.castShadow = true;
    chassisGroup.add(mirror);

    disposables.push(sillGeo, intakeGeo, stalkGeo, mirrorGeo);
  }

  // 6. Sculpted Teardrop Panoramic Glasshouse, Flush Carbon Roof Spine & Swept Flying Buttresses
  const canopyGeo = createTeardropCanopyGeometry();
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  exteriorRoofGroup.add(canopyMesh);

  // Flush matte/satin carbon-fiber roof panel hugging outer upper canopy arc
  const roofSkinGeo = createFlushRoofSkinGeometry();
  const roofSkinMat = carbonMat.clone();
  roofSkinMat.polygonOffset = true;
  roofSkinMat.polygonOffsetFactor = -2;
  roofSkinMat.polygonOffsetUnits = -2;
  const roofSkin = new THREE.Mesh(roofSkinGeo, roofSkinMat);
  roofSkin.castShadow = true;
  exteriorRoofGroup.add(roofSkin);

  const railSample = new THREE.Vector3();
  const deckSample = new THREE.Vector3();
  const railProfile: Array<{ z: number; thetaFromTop: number }> = [
    { z:  0.88, thetaFromTop: 0.48 },
    { z:  0.54, thetaFromTop: 0.42 },
    { z:  0.18, thetaFromTop: 0.38 },
    { z: -0.20, thetaFromTop: 0.38 },
    { z: -0.62, thetaFromTop: 0.41 },
    { z: -1.00, thetaFromTop: 0.50 },
  ];
  const beltZs = [0.90, 0.58, 0.22, -0.18, -0.58, -0.96, -1.16];

  for (const side of [-1, 1]) {
    // Swept liquid-silver flying buttresses derived DIRECTLY from CANOPY_STATIONS (zero air gap!)
    const archPoints: THREE.Vector3[] = railProfile.map(({ z, thetaFromTop }) => {
      const theta = side > 0 ? Math.PI * 0.5 - thetaFromTop : Math.PI * 0.5 + thetaFromTop;
      sampleCanopy(z, theta, railSample, 0.008, -0.004);
      return railSample.clone();
    });
    // Blend buttress tail smoothly directly down onto the muscular rear haunch decklid
    sampleHullTop(0.62, -1.30, deckSample, 0.014);
    archPoints.push(new THREE.Vector3(side * deckSample.x, deckSample.y + 0.032, deckSample.z));
    sampleHullTop(0.68, -1.68, deckSample, 0.006);
    archPoints.push(new THREE.Vector3(side * deckSample.x, deckSample.y, deckSample.z));

    const continuousArchCurve = new THREE.CatmullRomCurve3(archPoints);
    const archGeo = createEllipticalTube(continuousArchCurve, 36, 0.040, 0.028, 12);
    const archMesh = new THREE.Mesh(archGeo, paintMat);
    archMesh.castShadow = true;
    exteriorRoofGroup.add(archMesh);

    // Lower canopy beltline trim derived directly from canopy base seam (theta = 0 / PI)
    const beltPoints: THREE.Vector3[] = beltZs.map((z) => {
      const theta = side > 0 ? 0.03 : Math.PI - 0.03;
      sampleCanopy(z, theta, railSample, 0.006, -0.002);
      return railSample.clone();
    });
    const beltCurve = new THREE.CatmullRomCurve3(beltPoints);
    const beltGeo = new THREE.TubeGeometry(beltCurve, 20, 0.015, 8, false);
    exteriorRoofGroup.add(new THREE.Mesh(beltGeo, glossBlackMat));

    disposables.push(archGeo, beltGeo);
  }
  disposables.push(canopyGeo, roofSkinGeo, roofSkinMat);

  // 7. Mid-Engine Bay Twin Valve Covers Under Glass Hatch & Carbon Slatted Rear Cooling Louver
  const bayPlenumGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.56, 16);
  bayPlenumGeo.rotateX(Math.PI / 2);
  bayPlenumGeo.scale(1.05, 0.52, 1.0);
  const bayRibGeo = new THREE.BoxGeometry(0.19, 0.014, 0.032);
  for (const side of [-1, 1]) {
    const plenum = new THREE.Mesh(bayPlenumGeo, glossBlackMat);
    plenum.position.set(side * 0.19, 0.77, -1.08);
    plenum.rotation.x = 0.18;
    chassisGroup.add(plenum);
    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(bayRibGeo, titaniumMat);
      rib.position.set(side * 0.19, 0.818 - r * 0.018, -0.94 - r * 0.085);
      rib.rotation.x = 0.18;
      chassisGroup.add(rib);
    }
  }
  disposables.push(bayPlenumGeo, bayRibGeo);

  const engineVentGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.04, 24);
  engineVentGeo.scale(1.12, 1.0, 1.48);
  const engineVent = new THREE.Mesh(engineVentGeo, meshGrilleMat);
  engineVent.position.set(0, 0.79, -1.44);
  engineVent.rotation.x = 0.06;
  chassisGroup.add(engineVent);

  const slatCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.28, 0, 0),
    new THREE.Vector3( 0.0,  0.008, -0.022),
    new THREE.Vector3( 0.28, 0, 0),
  ]);
  const slatGeo = createEllipticalTube(slatCurve, 12, 0.018, 0.009, 6);
  for (let s = 0; s < 5; s++) {
    const slat = new THREE.Mesh(slatGeo, carbonMat);
    slat.position.set(0, 0.818 - s * 0.006, -1.25 - s * 0.095);
    chassisGroup.add(slat);
  }
  disposables.push(engineVentGeo, slatGeo);

  // 8. Rear Spoiler Styles (Integrated Low-Profile Active Wing, Carbon Ducktail, Twin-Pylon Track Wing)
  const gtWingGroup = new THREE.Group();
  const ducktailGroup = new THREE.Group();
  const twinPylonGroup = new THREE.Group();
  ducktailGroup.visible = false;
  twinPylonGroup.visible = false;
  chassisGroup.add(gtWingGroup, ducktailGroup, twinPylonGroup);

  // 8a. Integrated Low-Profile Active Matte-Carbon Rear Wing (Default — exact 4-view reference silhouette)
  const wingBladeGeo = createCurvedWingBladeGeometry();
  const wingBlade = new THREE.Mesh(wingBladeGeo, carbonMat);
  wingBlade.position.set(0, 0.895, -2.01);
  wingBlade.rotation.x = 0.12;
  wingBlade.scale.set(0.92, 0.86, 0.90);
  wingBlade.castShadow = true;
  wingBlade.receiveShadow = true;

  const endplateShape = new THREE.Shape();
  endplateShape.moveTo(-0.18, -0.04);
  endplateShape.quadraticCurveTo(0.02, -0.065, 0.19, -0.01);
  endplateShape.quadraticCurveTo(0.16, 0.045, -0.14, 0.04);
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
    ep.position.set(side * 0.735, 0.852, -2.075);
    ep.rotation.x = 0.12;
    ep.rotation.z = side * -0.16;
    ep.castShadow = true;
    gtWingGroup.add(ep);

    // Compact low active wing upright mounts
    const strutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.30, 0.74, -1.87),
      new THREE.Vector3(side * 0.30, 0.82, -1.94),
      new THREE.Vector3(side * 0.30, 0.89, -2.00),
    ]);
    const strutGeo = createEllipticalTube(strutCurve, 12, 0.018, 0.042, 8);
    const strut = new THREE.Mesh(strutGeo, carbonMat);
    strut.castShadow = true;
    gtWingGroup.add(strut);
    disposables.push(strutGeo);
  }
  gtWingGroup.add(wingBlade);
  disposables.push(wingBladeGeo, endplateGeo);

  // 8b. Sculpted Integrated Carbon Ducktail Lip Spoiler
  const duckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, 0.785, -1.92),
    new THREE.Vector3(-0.48, 0.845, -2.06),
    new THREE.Vector3( 0.00, 0.875, -2.12),
    new THREE.Vector3( 0.48, 0.845, -2.06),
    new THREE.Vector3( 0.78, 0.785, -1.92),
  ]);
  const duckLipGeo = createEllipticalTube(duckCurve, 26, 0.088, 0.038, 12);
  const duckLip = new THREE.Mesh(duckLipGeo, carbonMat);
  duckLip.castShadow = true;
  duckLip.receiveShadow = true;
  const duckBaseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.74, 0.755, -1.86),
    new THREE.Vector3( 0.00, 0.795, -2.01),
    new THREE.Vector3( 0.74, 0.755, -1.86),
  ]);
  const duckBaseGeo = createEllipticalTube(duckBaseCurve, 20, 0.095, 0.045, 10);
  const duckBase = new THREE.Mesh(duckBaseGeo, paintMat);
  duckBase.castShadow = true;
  ducktailGroup.add(duckLip, duckBase);
  disposables.push(duckLipGeo, duckBaseGeo);

  // 8c. Tall Twin-Pylon Endurance Track Wing
  const trackBladeGeo = createCurvedWingBladeGeometry();
  const trackBlade = new THREE.Mesh(trackBladeGeo, carbonMat);
  trackBlade.position.set(0, 1.18, -2.02);
  trackBlade.rotation.x = 0.2;
  trackBlade.scale.set(1.16, 1.15, 1.25);
  trackBlade.castShadow = true;
  trackBlade.receiveShadow = true;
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
      new THREE.Vector3(side * 0.44, 0.76, -1.78),
      new THREE.Vector3(side * 0.44, 1.00, -1.89),
      new THREE.Vector3(side * 0.44, 1.21, -1.96),
      new THREE.Vector3(side * 0.44, 1.19, -2.03),
    ]);
    const pylonGeo = createEllipticalTube(pylonCurve, 14, 0.022, 0.056, 8);
    const pylon = new THREE.Mesh(pylonGeo, glossBlackMat);
    pylon.castShadow = true;
    twinPylonGroup.add(pylon);

    const endplate = new THREE.Mesh(trackEndGeo, paintMat);
    endplate.position.set(side * 0.94, 1.13, -2.10);
    endplate.rotation.x = 0.14;
    endplate.castShadow = true;
    twinPylonGroup.add(endplate);
    disposables.push(pylonGeo);
  }
  disposables.push(trackBladeGeo, trackEndGeo);

  // 9. Contoured Rear Fascia, ONE Seamless Crimson LED Taillight Blade (#ff1e1e), Recessed Twin Titanium Exhausts
  const rearFasciaGeo = createCurvedRearFasciaGeometry();
  const rearFascia = new THREE.Mesh(rearFasciaGeo, exhaustRecessMat);
  chassisGroup.add(rearFascia);
  disposables.push(rearFasciaGeo);

  // Full-width razor-sharp crimson LED taillight blade with outer C-hook corner returns
  const fullTlCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.855, 0.672, -2.005),
    new THREE.Vector3(-0.69,  0.668, -2.138),
    new THREE.Vector3(-0.40,  0.658, -2.208),
    new THREE.Vector3( 0.00,  0.654, -2.226),
    new THREE.Vector3( 0.40,  0.658, -2.208),
    new THREE.Vector3( 0.69,  0.668, -2.138),
    new THREE.Vector3( 0.855, 0.672, -2.005),
  ]);
  const centerTlGeo = createEllipticalTube(fullTlCurve, 40, 0.012, 0.014, 10);
  chassisGroup.add(new THREE.Mesh(centerTlGeo, taillightMat));
  disposables.push(centerTlGeo);

  // Outer horizontal C-hook LED corner return loops matching Rear 3/4 view
  for (const side of [-1, 1]) {
    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.84,  0.668, -2.012),
      new THREE.Vector3(side * 0.885, 0.630, -1.975),
      new THREE.Vector3(side * 0.83,  0.588, -2.035),
      new THREE.Vector3(side * 0.62,  0.585, -2.145),
    ]);
    const hookGeo = createEllipticalTube(hookCurve, 18, 0.009, 0.010, 8);
    chassisGroup.add(new THREE.Mesh(hookGeo, taillightMat));
    disposables.push(hookGeo);

    // Tall matte-carbon rear corner cooling duct framing outside edge of rear bumper
    const cornerDuctCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.83, 0.57, -2.01),
      new THREE.Vector3(side * 0.77, 0.44, -2.05),
      new THREE.Vector3(side * 0.70, 0.30, -2.06),
    ]);
    const cornerDuctGeo = createEllipticalTube(cornerDuctCurve, 14, 0.055, 0.036, 8);
    chassisGroup.add(new THREE.Mesh(cornerDuctGeo, carbonMat));
    disposables.push(cornerDuctGeo);
  }

  // Twin center-low circular titanium exhaust tips inside the carbon rear diffuser (4-view reference!)
  const pipeProfile = [
    new THREE.Vector2(0.052, -0.14),
    new THREE.Vector2(0.052,  0.0),
    new THREE.Vector2(0.060,  0.008),
    new THREE.Vector2(0.066,  0.0),
    new THREE.Vector2(0.066, -0.14),
  ];
  const pipeLatheGeo = new THREE.LatheGeometry(pipeProfile, 26);
  pipeLatheGeo.rotateX(-Math.PI / 2);
  const pipeBoreGeo = new THREE.CylinderGeometry(0.051, 0.051, 0.14, 20);
  pipeBoreGeo.rotateX(Math.PI / 2);

  const exhaustSpriteMat = new THREE.SpriteMaterial({
    map: textures.exhaustFlameMap,
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  disposables.push(pipeLatheGeo, pipeBoreGeo, exhaustSpriteMat);

  const nitroFlames: THREE.Sprite[] = [];
  for (const px of [-0.095, 0.095]) {
    const pipe = new THREE.Mesh(pipeLatheGeo, titaniumMat);
    pipe.position.set(px, 0.365, -2.205);
    const bore = new THREE.Mesh(pipeBoreGeo, matteInteriorMat);
    bore.position.set(px, 0.365, -2.14);
    chassisGroup.add(pipe, bore);

    const glowSprite = new THREE.Sprite(exhaustSpriteMat);
    glowSprite.position.set(px, 0.365, -2.275);
    glowSprite.scale.set(0.28, 0.28, 1);
    glowSprite.visible = false;
    chassisGroup.add(glowSprite);
    nitroFlames.push(glowSprite);
  }

  // Sculpted full-width matte/satin carbon-fiber rear diffuser (#181a1d) with 6 vertical strakes
  const diffShape = new THREE.Shape();
  diffShape.moveTo(-0.74, -0.065);
  diffShape.quadraticCurveTo(0, -0.095, 0.74, -0.065);
  diffShape.quadraticCurveTo(0.70, 0.095, 0.62, 0.105);
  diffShape.quadraticCurveTo(0, 0.135, -0.62, 0.105);
  diffShape.quadraticCurveTo(-0.70, 0.095, -0.74, -0.065);
  const diffBaseGeo = new THREE.ExtrudeGeometry(diffShape, {
    depth: 0.16,
    curveSegments: 28,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  const diffBase = new THREE.Mesh(diffBaseGeo, diffuserMat);
  diffBase.position.set(0, 0.35, -2.07);
  diffBase.rotation.x = 0.22;
  chassisGroup.add(diffBase);

  // 6 crisp vertical aerodynamic strakes flanking the center-low twin exhausts
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0.0);
  finShape.quadraticCurveTo(0.15, -0.01, 0.24, 0.06);
  finShape.lineTo(0.21, 0.18);
  finShape.quadraticCurveTo(0.08, 0.16, 0, 0.08);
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
  for (const fx of [-0.56, -0.38, -0.22, 0.22, 0.38, 0.56]) {
    const fin = new THREE.Mesh(diffFinGeo, diffuserMat);
    fin.position.set(fx, 0.255, -2.00);
    chassisGroup.add(fin);
  }
  // Dark carbon inner rear bumper valence backing closing corners behind rear tires cleanly
  const valenceCornerGeo = new THREE.BoxGeometry(0.26, 0.24, 0.36);
  for (const side of [-1, 1]) {
    const corner = new THREE.Mesh(valenceCornerGeo, diffuserMat);
    corner.position.set(side * 0.66, 0.38, -1.91);
    corner.rotation.y = side * 0.14;
    chassisGroup.add(corner);
  }
  disposables.push(diffBaseGeo, diffFinGeo, valenceCornerGeo);

  // 10. Forged 10-Spoke Dark Alloy Wheels (0x222428), Lathe Tires, Brake Discs & Crimson Calipers (0xcc1111)
  const wheelMeshes: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const brakeDiscMats: THREE.MeshStandardMaterial[] = [];

  const tireProfile = [
    new THREE.Vector2(0.24, -0.14),
    new THREE.Vector2(0.355, -0.136),
    new THREE.Vector2(0.366, -0.105),
    new THREE.Vector2(0.366,  0.105),
    new THREE.Vector2(0.355,  0.136),
    new THREE.Vector2(0.24,  0.14),
  ];
  const tireLatheGeo = new THREE.LatheGeometry(tireProfile, 32);
  tireLatheGeo.rotateZ(Math.PI / 2);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16181d,
    roughness: 0.88,
    metalness: 0.05,
    envMapIntensity: 0.35,
  });

  const alloyRimMat = new THREE.MeshPhysicalMaterial({
    color: 0x222428,
    metalness: 0.88,
    roughness: 0.26,
    clearcoat: 0.55,
    envMapIntensity: 1.35,
  });

  // DoubleSide strictly on thin open-ended wheel barrel so rims never vanish when viewed from underneath
  const rimBarrelMat = new THREE.MeshPhysicalMaterial({
    color: 0x222428,
    metalness: 0.88,
    roughness: 0.30,
    clearcoat: 0.5,
    envMapIntensity: 1.25,
    side: THREE.DoubleSide,
  });

  const barrelGeo = new THREE.CylinderGeometry(0.265, 0.265, 0.24, 28, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const rimLipGeo = new THREE.TorusGeometry(0.262, 0.015, 10, 32);
  rimLipGeo.rotateY(Math.PI / 2);
  const hubCapGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.06, 18);
  hubCapGeo.rotateZ(Math.PI / 2);
  const ySpokeGeo = new THREE.CylinderGeometry(0.011, 0.014, 0.225, 8);
  const discGeo = new THREE.CylinderGeometry(0.198, 0.198, 0.038, 26);
  discGeo.rotateZ(Math.PI / 2);

  // Curved sport brake caliper housing (bright red 0xcc1111)
  const caliperShape = new THREE.Shape();
  caliperShape.absarc(0, 0, 0.185, -0.45, 0.45, false);
  caliperShape.absarc(0, 0, 0.135, 0.45, -0.45, true);
  const caliperGeo = new THREE.ExtrudeGeometry(caliperShape, {
    depth: 0.064,
    curveSegments: 24,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  caliperGeo.translate(0, 0, -0.032);
  caliperGeo.rotateY(Math.PI / 2);

  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: 0xcc1111,
    metalness: 0.55,
    roughness: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });

  disposables.push(
    tireLatheGeo,
    tireMat,
    alloyRimMat,
    rimBarrelMat,
    barrelGeo,
    rimLipGeo,
    hubCapGeo,
    ySpokeGeo,
    discGeo,
    caliperGeo,
    caliperMat
  );

  // Flush/slightly proud placement outside the sculpted fenders (zero body clipping from underneath)
  const wheelCoords: Array<{
    name: 'FL' | 'FR' | 'RL' | 'RR';
    x: number;
    y: number;
    z: number;
    scale: number;
    widthScale: number;
    isFront: boolean;
  }> = [
    { name: 'FL', x:  0.91, y: 0.36, z:  1.34, scale: 0.99, widthScale: 0.96, isFront: true },
    { name: 'FR', x: -0.91, y: 0.36, z:  1.34, scale: 0.99, widthScale: 0.96, isFront: true },
    { name: 'RL', x:  0.945, y: 0.37, z: -1.30, scale: 1.03, widthScale: 1.12, isFront: false },
    { name: 'RR', x: -0.945, y: 0.37, z: -1.30, scale: 1.03, widthScale: 1.12, isFront: false },
  ];

  for (const wc of wheelCoords) {
    // Fixed wheel mount directly on carChassis (bodyGroup) so all 4 wheels inherit exact pitch/roll/yaw during flips
    const mount = new THREE.Group();
    mount.name = wc.name;
    mount.position.set(wc.x, wc.y, wc.z);
    mount.rotation.order = 'YXZ';
    const outSign = Math.sign(wc.x);

    // Inner steering pivot (front steering rotates rotation.y strictly here; caliper tracks knuckle)
    const steerPivot = new THREE.Group();
    steerPivot.name = `${wc.name}_steer`;
    steerPivot.rotation.order = 'YXZ';

    // Inner spinning pivot (wheel spin rotates rotation.x strictly here)
    const wheel = new THREE.Group();
    wheel.name = `${wc.name}_spin`;
    wheel.rotation.order = 'XYZ';
    wheel.scale.set(wc.widthScale, wc.scale, wc.scale);
    wheel.userData.baseScale = { x: wc.widthScale, y: wc.scale, z: wc.scale };

    const tire = new THREE.Mesh(tireLatheGeo, tireMat);
    tire.castShadow = true;
    const barrel = new THREE.Mesh(barrelGeo, rimBarrelMat);
    const outerLip = new THREE.Mesh(rimLipGeo, alloyRimMat);
    outerLip.position.x = outSign * 0.115;
    const innerLip = new THREE.Mesh(rimLipGeo, alloyRimMat);
    innerLip.position.x = -outSign * 0.115;
    const hubCap = new THREE.Mesh(hubCapGeo, glossBlackMat);
    hubCap.position.x = outSign * 0.105;

    for (let s = 0; s < 5; s++) {
      const baseAngle = (s * Math.PI * 2) / 5;
      for (const spread of [-0.21, 0.21]) {
        const spoke = new THREE.Mesh(ySpokeGeo, alloyRimMat);
        const angle = baseAngle + spread;
        spoke.position.set(outSign * 0.105, Math.cos(angle) * 0.145, Math.sin(angle) * 0.145);
        spoke.rotation.x = angle + spread * -0.5;
        wheel.add(spoke);
      }
    }

    const discMat = new THREE.MeshStandardMaterial({
      color: 0x76808e,
      emissive: 0xff4500,
      emissiveIntensity: 0,
      metalness: 0.92,
      roughness: 0.28,
    });
    brakeDiscMats.push(discMat);
    disposables.push(discMat);

    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.x = outSign * 0.03;
    wheel.add(tire, barrel, outerLip, innerLip, hubCap, disc);

    // Fixed red caliper hugging rotor arc (steers with knuckle on front wheels, does not spin)
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.x = outSign * 0.04;
    if (wc.isFront) caliper.rotation.x = Math.PI;
    steerPivot.add(wheel, caliper);
    mount.add(steerPivot);
    bodyGroup.add(mount);

    wheelMeshes.push(wheel);
    if (wc.isFront) {
      frontWheelPivots.push(steerPivot);
    }
  }

  // 11. Sealed Dark Interior Cockpit Tub, Dashboard Cowl & Dual Racing Seats Visible Through Tinted Glass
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

  // Exterior-visible sport steering wheel mounted on driver's left side (clearly seen through smoked dome)
  const extWheelRimGeo = new THREE.TorusGeometry(0.115, 0.016, 10, 24);
  const extWheelRim = new THREE.Mesh(extWheelRimGeo, carbonMat);
  extWheelRim.position.set(0.31, 0.695, 0.34);
  extWheelRim.rotation.x = 0.28;
  const extWheelTopGeo = new THREE.BoxGeometry(0.022, 0.028, 0.024);
  const extWheelTop = new THREE.Mesh(extWheelTopGeo, steeringMarkerMat);
  extWheelTop.position.set(0.31, 0.805, 0.37);
  extWheelTop.rotation.x = 0.28;
  exteriorRoofGroup.add(extWheelRim, extWheelTop);

  disposables.push(
    interiorTubGeo,
    bulkheadGeo,
    dashCowlGeo,
    seatGeo,
    cushionGeo,
    consoleGeo,
    extWheelRimGeo,
    extWheelTopGeo
  );

  // Exterior driver, hidden in first-person view.
  const driver = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({color: 0x26354b, roughness: 0.8});
  const helmet = new THREE.MeshStandardMaterial({color: 0xe8edf4, roughness: 0.3});
  const visor = new THREE.MeshStandardMaterial({color: 0x101b29, metalness: 0.65, roughness: 0.2});
  const bodyGeo = new THREE.SphereGeometry(1, 12, 8);
  const part = (mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const mesh = new THREE.Mesh(bodyGeo, mat);
    mesh.position.set(x,y,z); mesh.scale.set(sx,sy,sz); driver.add(mesh); return mesh;
  };
  part(suit, .31,.66,-.19,.19,.24,.13);
  part(helmet,.31,.94,-.13,.115,.135,.12);
  part(visor,.31,.96,-.035,.105,.055,.045);
  for (const side of [-1,1]) {
    const arm = part(suit,.31+side*.13,.71,.07,.055,.06,.19);
    arm.rotation.y = -side*.22;
    part(visor,.31+side*.105,.70,.25,.055,.045,.055);
  }
  chassisGroup.add(driver);
  disposables.push(bodyGeo,suit,helmet,visor);

  // 12. Soft Radial Contact Shadow Plane
  const shadowGeo = new THREE.PlaneGeometry(2.7, 5.1);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = 0.036;
  root.add(shadowPlane);
  disposables.push(shadowGeo, shadowMat);

  // 12b. Soft Neon Underglow Ground Light + Tucked Under-Sill LED Strips
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 256;
  glowCanvas.height = 512;
  const gCtx = glowCanvas.getContext('2d');
  if (gCtx) {
    // Diffused soft radial ground halo (no blinding white core hot-spot beneath the doors)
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
  underglowMesh.position.y = 0.044;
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
    strip.position.set(side * 0.78, 0.195, -0.05);
    strip.visible = false;
    chassisGroup.add(strip);
    underStrips.push(strip);
  }
  let underglowActive = false;
  let nightFlag = false;
  disposables.push(underglowTex, underglowGeo, underglowMat, underStripGeo, underStripMat);

  // 13. Player First-Person Driver Cockpit Rig (Wide panoramic view, curved cowl, zero glare)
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

  // Tight low-beam asphalt projection strips (subtle grazing hotspot — no milky volume wash)
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 128;
  beamCanvas.height = 256;
  const bCtx = beamCanvas.getContext('2d');
  if (bCtx) {
    bCtx.clearRect(0, 0, 128, 256);
    const lenGrad = bCtx.createLinearGradient(0, 0, 0, 256);
    lenGrad.addColorStop(0.0, 'rgba(232, 242, 255, 0.42)');
    lenGrad.addColorStop(0.28, 'rgba(220, 235, 255, 0.22)');
    lenGrad.addColorStop(0.68, 'rgba(205, 226, 255, 0.06)');
    lenGrad.addColorStop(0.92, 'rgba(200, 222, 255, 0.0)');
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
  const beamGeo = new THREE.PlaneGeometry(1.7, 11.8);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 5.9);
  // Flip V so gradient starts near car bumper (z=0) and cuts off cleanly ahead (+Z)
  const beamUv = beamGeo.attributes.uv;
  for (let i = 0; i < beamUv.count; i++) {
    beamUv.setY(i, 1 - beamUv.getY(i));
  }
  const headlightBeams: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(side * 0.64, 0.045, 2.02);
    beam.visible = false;
    beam.renderOrder = 2;
    bodyGroup.add(beam);
    headlightBeams.push(beam);
  }
  disposables.push(beamTex, beamMat, beamGeo);

  // Real automotive low-beam SpotLights (player car only, no shadow maps, sharp low cutoff)
  const headlightSpots: THREE.SpotLight[] = [];
  if (config.isPlayer) {
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xf2f6ff, 0, 38, Math.PI * 0.125, 0.38, 1.4);
      spot.castShadow = false;
      spot.position.set(side * 0.66, 0.56, 2.08);
      spot.target.position.set(side * 0.42, 0.0, 14.5);
      bodyGroup.add(spot);
      bodyGroup.add(spot.target);
      headlightSpots.push(spot);
    }
  }

  const setNightMode = (isNight: boolean) => {
    nightFlag = isNight;
    // Keep cool-white 5500K headlights below harsh bloom blowout threshold
    headlightMat.emissiveIntensity = isNight ? 1.55 : 1.35;
    drlMat.emissiveIntensity = isNight ? 1.4 : 1.25;
    taillightMat.emissiveIntensity = isNight ? 2.8 : 2.0;
    beamMat.opacity = isNight ? 0.14 : 0.0;
    for (let i = 0; i < headlightBeams.length; i++) {
      headlightBeams[i].visible = isNight;
    }
    for (let i = 0; i < headlightSpots.length; i++) {
      headlightSpots[i].intensity = isNight ? 14 : 0;
    }
    if (underglowActive) {
      underglowMat.opacity = isNight ? 0.8 : 0.58;
    }
  };

  const setCockpitMode = (enabled: boolean) => {
    exteriorRoofGroup.visible = !enabled;
    driver.visible = !enabled;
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
      for (const d of disposables) d.dispose();
    },
  };
}
