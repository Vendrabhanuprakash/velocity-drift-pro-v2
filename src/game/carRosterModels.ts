import * as THREE from 'three';
import { ProceduralTextures } from './textures';
import { CarCustomization, CarId, RacerConfig } from '../types/racing';
import { getPaintFinish, getRimFinish, getUnderglowSpec } from './garage';
import type { SupercarRig } from './supercar';
import { attachRacingDriver, DRIVER_SEAT_PROFILES } from './racingDriver';

interface LoftStation {
  z: number;
  halfW: number;
  shoulderY: number;
  centerY: number;
  midW: number;
  midY: number;
  sillW: number;
  underY: number;
  crownLift?: number;
}

interface WheelWellSpec {
  cz: number;
  cy: number;
  r: number;
  strength: number;
}

interface GreenhouseStation {
  z: number;
  halfW: number;
  baseY: number;
  topY: number;
  shoulderPow: number;
}

function createCustomLoftedHull(
  stations: LoftStation[],
  wheelRecesses: WheelWellSpec[],
  rearCurveStart: number,
  rearCurveAmp: number,
  frontCurveStart: number,
  frontCurveAmp: number
): THREE.BufferGeometry {
  const cTop = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(s.halfW, s.shoulderY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cMid = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(s.midW, s.midY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cBot = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(s.sillW, s.underY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cCen = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(s.centerY, s.crownLift ?? 0, s.z)),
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

  const wheelPull = (z: number, y: number): number => {
    let pull = 0;
    for (const w of wheelRecesses) {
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
    cCen.getPoint(t, pCen);

    const z = pTop.z;
    const halfW = pTop.x;
    const shoulderY = pTop.y;
    const midW = pMid.x;
    const midY = pMid.y;
    const sillW = pBot.x;
    const underY = pBot.y;
    const centerY = pCen.x;
    const crownLift = pCen.y;

    const rx = new Float32Array(halfPts + 1);
    const ry = new Float32Array(halfPts + 1);

    rx[0] = 0; ry[0] = underY;
    rx[1] = sillW * 0.50; ry[1] = underY;
    rx[2] = sillW * 0.82; ry[2] = underY + 0.008;
    rx[3] = sillW * 0.98; ry[3] = underY + 0.025;
    rx[4] = THREE.MathUtils.lerp(sillW, midW, 0.36); ry[4] = THREE.MathUtils.lerp(underY + 0.025, midY, 0.30);
    rx[5] = THREE.MathUtils.lerp(sillW, midW, 0.78); ry[5] = THREE.MathUtils.lerp(underY + 0.025, midY, 0.68);
    rx[6] = midW; ry[6] = midY;
    rx[7] = THREE.MathUtils.lerp(midW, halfW, 0.45) + 0.015; ry[7] = THREE.MathUtils.lerp(midY, shoulderY, 0.34);
    rx[8] = THREE.MathUtils.lerp(midW, halfW, 0.82) + 0.022; ry[8] = THREE.MathUtils.lerp(midY, shoulderY, 0.66);
    rx[9] = halfW; ry[9] = THREE.MathUtils.lerp(midY, shoulderY, 0.88);
    rx[10] = halfW * 0.95; ry[10] = shoulderY;
    rx[11] = halfW * 0.84; ry[11] = THREE.MathUtils.lerp(shoulderY, centerY, 0.14) + crownLift * 0.5;
    rx[12] = halfW * 0.68; ry[12] = THREE.MathUtils.lerp(shoulderY, centerY, 0.36) + crownLift * 0.75;
    rx[13] = halfW * 0.50; ry[13] = THREE.MathUtils.lerp(shoulderY, centerY, 0.62) + crownLift * 0.9;
    rx[14] = halfW * 0.30; ry[14] = THREE.MathUtils.lerp(shoulderY, centerY, 0.84) + crownLift;
    rx[15] = halfW * 0.13; ry[15] = THREE.MathUtils.lerp(shoulderY, centerY, 0.96) + crownLift;
    rx[16] = 0; ry[16] = centerY + crownLift;

    const rearCurve = z < rearCurveStart ? Math.pow((rearCurveStart - z) / Math.max(0.1, rearCurveStart - stations[0].z), 2) * rearCurveAmp : 0;
    const frontCurve = z > frontCurveStart ? Math.pow((z - frontCurveStart) / Math.max(0.1, stations[stations.length - 1].z - frontCurveStart), 2) * frontCurveAmp : 0;

    for (let k = 2; k <= 9; k++) {
      const pull = wheelPull(z, ry[k]);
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

  const first = stations[0];
  const last = stations[stations.length - 1];
  const rearCenterIdx = positions.length / 3;
  positions.push(0, (first.shoulderY + first.underY) * 0.52, first.z - 0.015);
  uvs.push(0.5, 0);
  for (let j = 0; j < ringPts - 1; j++) {
    indices.push(rearCenterIdx, j + 1, j);
  }

  const frontStart = zSteps * ringPts;
  const frontCenterIdx = positions.length / 3;
  positions.push(0, (last.shoulderY + last.underY) * 0.48, last.z + 0.015);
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

function createGreenhouseCanopyGeometry(stations: GreenhouseStation[]): THREE.BufferGeometry {
  const cW = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(s.halfW, s.baseY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cT = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(s.topY, s.shoulderPow, s.z)),
    false,
    'centripetal',
    0.5
  );

  const zSteps = 34;
  const arcSteps = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pW = new THREE.Vector3();
  const pT = new THREE.Vector3();

  for (let i = 0; i <= zSteps; i++) {
    const t = i / zSteps;
    cW.getPoint(t, pW);
    cT.getPoint(t, pT);
    const hw = pW.x;
    const by = pW.y;
    const ty = pT.x;
    const pow = THREE.MathUtils.clamp(pT.y, 0.45, 1.0);
    const archH = Math.max(0.018, ty - by);
    for (let j = 0; j <= arcSteps; j++) {
      const u = j / arcSteps;
      const theta = Math.PI * (1 - u);
      const x = Math.cos(theta) * hw;
      const sinT = Math.sin(theta);
      const y = by + Math.pow(Math.max(0, sinT), pow) * archH;
      positions.push(x, y, pW.z);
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

function createRoofCapGeometry(
  stations: GreenhouseStation[],
  tStart: number,
  tEnd: number,
  arcHalfWidth: number,
  liftPeak = 0.012
): THREE.BufferGeometry {
  const cW = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(s.halfW, s.baseY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cT = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(s.topY, s.shoulderPow, s.z)),
    false,
    'centripetal',
    0.5
  );
  const zSteps = 22;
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
    const hw = pW.x;
    const by = pW.y;
    const ty = pT.x;
    const pow = THREE.MathUtils.clamp(pT.y, 0.45, 1.0);
    const archH = Math.max(0.018, ty - by);
    const span = arcHalfWidth * (0.86 + 0.14 * Math.sin(vz * Math.PI));

    for (let j = 0; j <= arcSteps; j++) {
      const vu = j / arcSteps;
      const theta = Math.PI * 0.5 + (vu - 0.5) * span;
      const x = -Math.cos(theta) * hw;
      const sinT = Math.sin(theta);
      const lift = 0.002 + liftPeak * Math.sin(vu * Math.PI) * Math.sin(vz * Math.PI);
      const y = by + Math.pow(Math.max(0, sinT), pow) * archH + lift;
      positions.push(x, y, pW.z);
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

function createRibbonTube(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  radiusX: number,
  radiusY: number,
  radialSegments = 10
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
    if (side.lengthSq() < 0.0001) side.set(1, 0, 0);
    else side.normalize();
    norm.crossVectors(tangent, side).normalize();
    const taper = 0.8 + 0.2 * Math.sin(t * Math.PI);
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

function createAirfoilWingGeometry(span = 1.62, arch = -0.04, sweep = -0.08): THREE.BufferGeometry {
  const airfoil = new THREE.Shape();
  airfoil.moveTo(-0.17, 0.012);
  airfoil.quadraticCurveTo(0.0, 0.044, 0.17, 0.018);
  airfoil.quadraticCurveTo(0.19, 0.004, 0.16, -0.006);
  airfoil.quadraticCurveTo(0.0, 0.006, -0.17, -0.005);
  airfoil.closePath();

  const geo = new THREE.ExtrudeGeometry(airfoil, {
    depth: span,
    curveSegments: 20,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.009,
    bevelSegments: 2,
    steps: 20,
  });
  geo.translate(0, 0, -span * 0.5);
  geo.rotateY(Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) / (span * 0.5);
    pos.setY(i, pos.getY(i) + arch * nx * nx);
    pos.setZ(i, pos.getZ(i) + sweep * nx * nx);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSeatShell(): THREE.BufferGeometry {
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
    curveSegments: 20,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.0375);
  return geo;
}

function createHullTopStripeGeometry(
  stations: LoftStation[],
  rearCurveStart: number,
  rearCurveAmp: number,
  frontCurveStart: number,
  frontCurveAmp: number,
  xOffset: number,
  stripeWidth: number,
  zMin: number,
  zMax: number,
  lift = 0.0055
): THREE.BufferGeometry {
  const cTop = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(s.halfW, s.shoulderY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cCen = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(s.centerY, s.crownLift ?? 0, s.z)),
    false,
    'centripetal',
    0.5
  );

  const zStart = stations[0].z;
  const zEnd = stations[stations.length - 1].z;
  const pTop = new THREE.Vector3();
  const pCen = new THREE.Vector3();

  const evalUpperY = (halfW: number, shoulderY: number, centerY: number, crownLift: number, absX: number) => {
    const pts: Array<[number, number]> = [
      [0, centerY + crownLift],
      [halfW * 0.13, THREE.MathUtils.lerp(shoulderY, centerY, 0.96) + crownLift],
      [halfW * 0.30, THREE.MathUtils.lerp(shoulderY, centerY, 0.84) + crownLift],
      [halfW * 0.50, THREE.MathUtils.lerp(shoulderY, centerY, 0.62) + crownLift * 0.9],
      [halfW * 0.68, THREE.MathUtils.lerp(shoulderY, centerY, 0.36) + crownLift * 0.75],
      [halfW * 0.84, THREE.MathUtils.lerp(shoulderY, centerY, 0.14) + crownLift * 0.5],
      [halfW * 0.95, shoulderY],
    ];
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, y0] = pts[k];
      const [x1, y1] = pts[k + 1];
      if (absX >= x0 && absX <= x1) {
        const u = (absX - x0) / Math.max(0.0001, x1 - x0);
        return THREE.MathUtils.lerp(y0, y1, u);
      }
    }
    return shoulderY;
  };

  const zSteps = 44;
  const wSteps = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= zSteps; i++) {
    const vz = i / zSteps;
    const targetZ = THREE.MathUtils.lerp(zMin, zMax, vz);
    const t = THREE.MathUtils.clamp((targetZ - zStart) / Math.max(0.01, zEnd - zStart), 0, 1);
    cTop.getPoint(t, pTop);
    cCen.getPoint(t, pCen);

    const z = pTop.z;
    const halfW = pTop.x;
    const shoulderY = pTop.y;
    const centerY = pCen.x;
    const crownLift = pCen.y;

    const rearCurve = z < rearCurveStart ? Math.pow((rearCurveStart - z) / Math.max(0.1, rearCurveStart - zStart), 2) * rearCurveAmp : 0;
    const frontCurve = z > frontCurveStart ? Math.pow((z - frontCurveStart) / Math.max(0.1, zEnd - frontCurveStart), 2) * frontCurveAmp : 0;

    for (let j = 0; j <= wSteps; j++) {
      const vw = j / wSteps;
      const x = xOffset + (vw - 0.5) * stripeWidth;
      const normX = Math.min(1, Math.abs(x) / Math.max(0.01, halfW));
      const zWarp = z + (rearCurve - frontCurve) * normX * normX;
      const y = evalUpperY(halfW, shoulderY, centerY, crownLift, Math.abs(x)) + lift;
      positions.push(x, y, zWarp);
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

function createRoofStripeGeometry(
  stations: GreenhouseStation[],
  tStart: number,
  tEnd: number,
  xOffset: number,
  stripeWidth: number,
  liftPeak = 0.015,
  extraLift = 0.0055
): THREE.BufferGeometry {
  const cW = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(s.halfW, s.baseY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cT = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(s.topY, s.shoulderPow, s.z)),
    false,
    'centripetal',
    0.5
  );

  const zSteps = 22;
  const wSteps = 6;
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
    const pow = THREE.MathUtils.clamp(pT.y, 0.45, 1.0);
    const archH = Math.max(0.018, ty - by);

    for (let j = 0; j <= wSteps; j++) {
      const vw = j / wSteps;
      const x = xOffset + (vw - 0.5) * stripeWidth;
      const clampedRatio = THREE.MathUtils.clamp(x / Math.max(0.01, hw), -0.95, 0.95);
      const theta = Math.acos(-clampedRatio);
      const sinT = Math.sin(theta);
      const roofEdgeApprox = Math.max(0, 1 - Math.abs(clampedRatio) * 1.15);
      const lift = 0.002 + liftPeak * roofEdgeApprox * Math.sin(vz * Math.PI) + extraLift;
      const y = by + Math.pow(Math.max(0, sinT), pow) * archH + lift;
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

interface RosterModelDesign {
  chassisYOffset: number;
  hullStations: LoftStation[];
  wheelRecesses: WheelWellSpec[];
  rearCurveStart: number;
  rearCurveAmp: number;
  frontCurveStart: number;
  frontCurveAmp: number;
  greenhouse: GreenhouseStation[];
  roofCap: { tStart: number; tEnd: number; arcSpan: number; paintMatched: boolean; liftPeak: number };
  wheelTrackFront: number;
  wheelTrackRear: number;
  wheelZFront: number;
  wheelZRear: number;
  wheelScaleFront: number;
  wheelScaleRear: number;
  wheelWidthFront: number;
  wheelWidthRear: number;
  wingDeckY: number;
  wingZ: number;
  spokeCount: number;
  exhaustXs: number[];
  exhaustY: number;
  exhaustZ: number;
  exhaustRadius: number;
  splitterY: number;
  splitterZ: number;
  splitterW: number;
  sillY: number;
  sillX: number;
  seatZ: number;
  seatY: number;
  cockpitDashZ: number;
}

const DESIGNS: Record<Exclude<CarId, 'veloce_s7'>, RosterModelDesign> = {
  // 2. Vortex R35 — JDM Widebody Street Tuner (inspired by GT-R)
  vortex_r35: {
    chassisYOffset: -0.032,
    hullStations: [
      { z: -2.26, halfW: 0.86, shoulderY: 0.84, centerY: 0.85, midW: 0.90, midY: 0.56, sillW: 0.78, underY: 0.25, crownLift: 0.01 },
      { z: -2.02, halfW: 0.96, shoulderY: 0.90, centerY: 0.88, midW: 0.98, midY: 0.59, sillW: 0.84, underY: 0.22, crownLift: 0.01 },
      { z: -1.68, halfW: 1.02, shoulderY: 0.93, centerY: 0.90, midW: 1.03, midY: 0.60, sillW: 0.84, underY: 0.21, crownLift: 0.01 },
      { z: -1.32, halfW: 1.04, shoulderY: 0.935, centerY: 0.89, midW: 1.04, midY: 0.60, sillW: 0.80, underY: 0.21, crownLift: 0.01 },
      { z: -0.84, halfW: 0.98, shoulderY: 0.90, centerY: 0.87, midW: 0.96, midY: 0.57, sillW: 0.86, underY: 0.20, crownLift: 0.01 },
      { z: -0.10, halfW: 0.96, shoulderY: 0.87, centerY: 0.84, midW: 0.94, midY: 0.55, sillW: 0.87, underY: 0.20, crownLift: 0.01 },
      { z:  0.60, halfW: 0.97, shoulderY: 0.84, centerY: 0.80, midW: 0.96, midY: 0.54, sillW: 0.87, underY: 0.20, crownLift: 0.012 },
      { z:  1.02, halfW: 1.01, shoulderY: 0.81, centerY: 0.76, midW: 1.00, midY: 0.52, sillW: 0.83, underY: 0.20, crownLift: 0.014 },
      { z:  1.34, halfW: 1.03, shoulderY: 0.785, centerY: 0.73, midW: 1.02, midY: 0.50, sillW: 0.78, underY: 0.20, crownLift: 0.015 },
      { z:  1.80, halfW: 0.96, shoulderY: 0.67, centerY: 0.63, midW: 0.96, midY: 0.43, sillW: 0.85, underY: 0.20, crownLift: 0.012 },
      { z:  2.14, halfW: 0.84, shoulderY: 0.56, centerY: 0.54, midW: 0.88, midY: 0.36, sillW: 0.82, underY: 0.19, crownLift: 0.008 },
      { z:  2.29, halfW: 0.68, shoulderY: 0.49, centerY: 0.48, midW: 0.74, midY: 0.32, sillW: 0.68, underY: 0.19, crownLift: 0.0 },
    ],
    wheelRecesses: [
      { cz: 1.34, cy: 0.36, r: 0.45, strength: 0.38 },
      { cz: -1.32, cy: 0.365, r: 0.47, strength: 0.40 },
    ],
    rearCurveStart: -1.90,
    rearCurveAmp: 0.08,
    frontCurveStart: 1.88,
    frontCurveAmp: 0.11,
    greenhouse: [
      { z: -1.62, halfW: 0.62, baseY: 0.87, topY: 0.90, shoulderPow: 0.65 },
      { z: -1.16, halfW: 0.73, baseY: 0.87, topY: 1.18, shoulderPow: 0.58 },
      { z: -0.62, halfW: 0.76, baseY: 0.85, topY: 1.30, shoulderPow: 0.54 },
      { z:  0.05, halfW: 0.76, baseY: 0.83, topY: 1.29, shoulderPow: 0.54 },
      { z:  0.48, halfW: 0.75, baseY: 0.81, topY: 1.18, shoulderPow: 0.56 },
      { z:  0.88, halfW: 0.72, baseY: 0.77, topY: 0.86, shoulderPow: 0.68 },
      { z:  1.00, halfW: 0.67, baseY: 0.75, topY: 0.76, shoulderPow: 0.72 },
    ],
    roofCap: { tStart: 0.22, tEnd: 0.70, arcSpan: 1.38, paintMatched: true, liftPeak: 0.015 },
    wheelTrackFront: 0.92,
    wheelTrackRear: 0.935,
    wheelZFront: 1.34,
    wheelZRear: -1.32,
    wheelScaleFront: 0.98,
    wheelScaleRear: 1.00,
    wheelWidthFront: 0.98,
    wheelWidthRear: 1.06,
    wingDeckY: 0.90,
    wingZ: -2.06,
    spokeCount: 6,
    exhaustXs: [-0.62, -0.45, 0.45, 0.62],
    exhaustY: 0.31,
    exhaustZ: -2.26,
    exhaustRadius: 0.052,
    splitterY: 0.20,
    splitterZ: 2.13,
    splitterW: 0.86,
    sillY: 0.21,
    sillX: 0.83,
    seatZ: -0.35,
    seatY: 0.48,
    cockpitDashZ: 0.58,
  },

  // 3. Apex GT-9 — Rear-Engine Track Coupe (inspired by 911 GT3 RS)
  apex_gt9: {
    chassisYOffset: -0.042,
    hullStations: [
      { z: -2.18, halfW: 0.80, shoulderY: 0.79, centerY: 0.78, midW: 0.85, midY: 0.53, sillW: 0.74, underY: 0.26, crownLift: 0.008 },
      { z: -1.94, halfW: 0.96, shoulderY: 0.86, centerY: 0.81, midW: 0.99, midY: 0.57, sillW: 0.82, underY: 0.22, crownLift: 0.005 },
      { z: -1.62, halfW: 1.05, shoulderY: 0.915, centerY: 0.83, midW: 1.05, midY: 0.59, sillW: 0.80, underY: 0.21, crownLift: 0.005 },
      { z: -1.26, halfW: 1.06, shoulderY: 0.92, centerY: 0.84, midW: 1.05, midY: 0.59, sillW: 0.78, underY: 0.21, crownLift: 0.005 },
      { z: -0.78, halfW: 0.95, shoulderY: 0.86, centerY: 0.81, midW: 0.93, midY: 0.55, sillW: 0.84, underY: 0.19, crownLift: 0.005 },
      { z: -0.06, halfW: 0.91, shoulderY: 0.82, centerY: 0.78, midW: 0.89, midY: 0.53, sillW: 0.85, underY: 0.19, crownLift: 0.004 },
      { z:  0.60, halfW: 0.94, shoulderY: 0.80, centerY: 0.72, midW: 0.92, midY: 0.52, sillW: 0.85, underY: 0.19, crownLift: -0.015 },
      { z:  1.06, halfW: 0.99, shoulderY: 0.82, centerY: 0.63, midW: 0.98, midY: 0.52, sillW: 0.80, underY: 0.19, crownLift: -0.025 },
      { z:  1.38, halfW: 1.01, shoulderY: 0.83, centerY: 0.57, midW: 0.99, midY: 0.52, sillW: 0.76, underY: 0.19, crownLift: -0.022 },
      { z:  1.78, halfW: 0.94, shoulderY: 0.74, centerY: 0.50, midW: 0.92, midY: 0.45, sillW: 0.83, underY: 0.19, crownLift: -0.012 },
      { z:  2.08, halfW: 0.82, shoulderY: 0.59, centerY: 0.43, midW: 0.84, midY: 0.36, sillW: 0.78, underY: 0.19, crownLift: -0.005 },
      { z:  2.22, halfW: 0.64, shoulderY: 0.45, centerY: 0.37, midW: 0.69, midY: 0.30, sillW: 0.64, underY: 0.20, crownLift: 0.0 },
    ],
    wheelRecesses: [
      { cz: 1.38, cy: 0.36, r: 0.46, strength: 0.37 },
      { cz: -1.26, cy: 0.37, r: 0.49, strength: 0.42 },
    ],
    rearCurveStart: -1.78,
    rearCurveAmp: 0.14,
    frontCurveStart: 1.76,
    frontCurveAmp: 0.14,
    greenhouse: [
      { z: -1.68, halfW: 0.48, baseY: 0.82, topY: 0.85, shoulderPow: 0.72 },
      { z: -1.22, halfW: 0.66, baseY: 0.83, topY: 1.06, shoulderPow: 0.70 },
      { z: -0.70, halfW: 0.72, baseY: 0.82, topY: 1.22, shoulderPow: 0.68 },
      { z: -0.14, halfW: 0.74, baseY: 0.80, topY: 1.27, shoulderPow: 0.66 },
      { z:  0.34, halfW: 0.73, baseY: 0.77, topY: 1.21, shoulderPow: 0.66 },
      { z:  0.76, halfW: 0.68, baseY: 0.72, topY: 0.90, shoulderPow: 0.72 },
      { z:  0.96, halfW: 0.61, baseY: 0.67, topY: 0.70, shoulderPow: 0.76 },
    ],
    roofCap: { tStart: 0.24, tEnd: 0.70, arcSpan: 1.28, paintMatched: false, liftPeak: 0.012 },
    wheelTrackFront: 0.915,
    wheelTrackRear: 0.955,
    wheelZFront: 1.38,
    wheelZRear: -1.26,
    wheelScaleFront: 0.98,
    wheelScaleRear: 1.03,
    wheelWidthFront: 0.96,
    wheelWidthRear: 1.12,
    wingDeckY: 0.83,
    wingZ: -1.96,
    spokeCount: 10,
    exhaustXs: [-0.11, 0.11],
    exhaustY: 0.34,
    exhaustZ: -2.18,
    exhaustRadius: 0.056,
    splitterY: 0.20,
    splitterZ: 2.06,
    splitterW: 0.88,
    sillY: 0.20,
    sillX: 0.82,
    seatZ: -0.34,
    seatY: 0.45,
    cockpitDashZ: 0.56,
  },

  // 4. Titan V8 — American Widebody Muscle Coupe
  titan_v8: {
    chassisYOffset: -0.025,
    hullStations: [
      { z: -2.32, halfW: 0.88, shoulderY: 0.87, centerY: 0.86, midW: 0.94, midY: 0.57, sillW: 0.82, underY: 0.24, crownLift: 0.008 },
      { z: -2.04, halfW: 0.99, shoulderY: 0.93, centerY: 0.90, midW: 1.02, midY: 0.60, sillW: 0.87, underY: 0.22, crownLift: 0.01 },
      { z: -1.68, halfW: 1.05, shoulderY: 0.96, centerY: 0.91, midW: 1.06, midY: 0.62, sillW: 0.86, underY: 0.21, crownLift: 0.01 },
      { z: -1.32, halfW: 1.07, shoulderY: 0.965, centerY: 0.90, midW: 1.07, midY: 0.62, sillW: 0.82, underY: 0.21, crownLift: 0.01 },
      { z: -0.82, halfW: 0.99, shoulderY: 0.91, centerY: 0.87, midW: 0.98, midY: 0.58, sillW: 0.88, underY: 0.20, crownLift: 0.01 },
      { z: -0.18, halfW: 0.98, shoulderY: 0.87, centerY: 0.84, midW: 0.97, midY: 0.56, sillW: 0.89, underY: 0.20, crownLift: 0.012 },
      { z:  0.44, halfW: 0.99, shoulderY: 0.85, centerY: 0.82, midW: 0.98, midY: 0.55, sillW: 0.89, underY: 0.20, crownLift: 0.025 },
      { z:  0.96, halfW: 1.02, shoulderY: 0.83, centerY: 0.80, midW: 1.01, midY: 0.53, sillW: 0.84, underY: 0.20, crownLift: 0.042 },
      { z:  1.38, halfW: 1.05, shoulderY: 0.81, centerY: 0.78, midW: 1.04, midY: 0.52, sillW: 0.80, underY: 0.20, crownLift: 0.045 },
      { z:  1.88, halfW: 0.98, shoulderY: 0.74, centerY: 0.72, midW: 0.98, midY: 0.48, sillW: 0.86, underY: 0.20, crownLift: 0.032 },
      { z:  2.22, halfW: 0.89, shoulderY: 0.65, centerY: 0.64, midW: 0.92, midY: 0.42, sillW: 0.86, underY: 0.20, crownLift: 0.014 },
      { z:  2.36, halfW: 0.76, shoulderY: 0.58, centerY: 0.58, midW: 0.82, midY: 0.38, sillW: 0.76, underY: 0.20, crownLift: 0.0 },
    ],
    wheelRecesses: [
      { cz: 1.38, cy: 0.37, r: 0.47, strength: 0.39 },
      { cz: -1.32, cy: 0.375, r: 0.49, strength: 0.42 },
    ],
    rearCurveStart: -2.02,
    rearCurveAmp: 0.06,
    frontCurveStart: 2.02,
    frontCurveAmp: 0.09,
    greenhouse: [
      { z: -1.78, halfW: 0.58, baseY: 0.89, topY: 0.92, shoulderPow: 0.58 },
      { z: -1.26, halfW: 0.71, baseY: 0.89, topY: 1.15, shoulderPow: 0.56 },
      { z: -0.72, halfW: 0.75, baseY: 0.87, topY: 1.28, shoulderPow: 0.53 },
      { z: -0.14, halfW: 0.76, baseY: 0.84, topY: 1.29, shoulderPow: 0.53 },
      { z:  0.26, halfW: 0.74, baseY: 0.82, topY: 1.14, shoulderPow: 0.58 },
      { z:  0.56, halfW: 0.70, baseY: 0.80, topY: 0.88, shoulderPow: 0.66 },
      { z:  0.68, halfW: 0.65, baseY: 0.78, topY: 0.80, shoulderPow: 0.70 },
    ],
    roofCap: { tStart: 0.28, tEnd: 0.74, arcSpan: 1.42, paintMatched: true, liftPeak: 0.015 },
    wheelTrackFront: 0.935,
    wheelTrackRear: 0.96,
    wheelZFront: 1.38,
    wheelZRear: -1.32,
    wheelScaleFront: 1.00,
    wheelScaleRear: 1.04,
    wheelWidthFront: 1.02,
    wheelWidthRear: 1.14,
    wingDeckY: 0.91,
    wingZ: -2.14,
    spokeCount: 5,
    exhaustXs: [-0.64, -0.49, 0.49, 0.64],
    exhaustY: 0.30,
    exhaustZ: -2.31,
    exhaustRadius: 0.056,
    splitterY: 0.20,
    splitterZ: 2.20,
    splitterW: 0.90,
    sillY: 0.21,
    sillX: 0.85,
    seatZ: -0.42,
    seatY: 0.48,
    cockpitDashZ: 0.36,
  },

  // 5. Sakura RZ — Smooth Rounded 90s JDM GT Coupe (Supra Mk4-inspired)
  sakura_rz: {
    chassisYOffset: -0.034,
    hullStations: [
      { z: -2.20, halfW: 0.80, shoulderY: 0.80, centerY: 0.81, midW: 0.86, midY: 0.54, sillW: 0.74, underY: 0.25, crownLift: 0.015 },
      { z: -1.96, halfW: 0.92, shoulderY: 0.86, centerY: 0.84, midW: 0.96, midY: 0.58, sillW: 0.80, underY: 0.22, crownLift: 0.014 },
      { z: -1.62, halfW: 0.99, shoulderY: 0.90, centerY: 0.86, midW: 1.01, midY: 0.60, sillW: 0.81, underY: 0.21, crownLift: 0.012 },
      { z: -1.28, halfW: 1.01, shoulderY: 0.91, centerY: 0.86, midW: 1.02, midY: 0.60, sillW: 0.78, underY: 0.21, crownLift: 0.012 },
      { z: -0.78, halfW: 0.95, shoulderY: 0.86, centerY: 0.83, midW: 0.94, midY: 0.56, sillW: 0.83, underY: 0.20, crownLift: 0.012 },
      { z: -0.08, halfW: 0.92, shoulderY: 0.82, centerY: 0.80, midW: 0.91, midY: 0.54, sillW: 0.84, underY: 0.20, crownLift: 0.012 },
      { z:  0.56, halfW: 0.93, shoulderY: 0.80, centerY: 0.78, midW: 0.92, midY: 0.52, sillW: 0.84, underY: 0.20, crownLift: 0.022 },
      { z:  0.98, halfW: 0.97, shoulderY: 0.78, centerY: 0.74, midW: 0.96, midY: 0.50, sillW: 0.80, underY: 0.20, crownLift: 0.026 },
      { z:  1.32, halfW: 0.99, shoulderY: 0.75, centerY: 0.69, midW: 0.98, midY: 0.48, sillW: 0.77, underY: 0.20, crownLift: 0.022 },
      { z:  1.78, halfW: 0.92, shoulderY: 0.64, centerY: 0.59, midW: 0.93, midY: 0.42, sillW: 0.82, underY: 0.20, crownLift: 0.015 },
      { z:  2.12, halfW: 0.80, shoulderY: 0.52, centerY: 0.49, midW: 0.84, midY: 0.35, sillW: 0.78, underY: 0.19, crownLift: 0.010 },
      { z:  2.26, halfW: 0.62, shoulderY: 0.44, centerY: 0.43, midW: 0.70, midY: 0.30, sillW: 0.64, underY: 0.20, crownLift: 0.0 },
    ],
    wheelRecesses: [
      { cz: 1.32, cy: 0.35, r: 0.44, strength: 0.37 },
      { cz: -1.28, cy: 0.36, r: 0.46, strength: 0.39 },
    ],
    rearCurveStart: -1.80,
    rearCurveAmp: 0.14,
    frontCurveStart: 1.78,
    frontCurveAmp: 0.16,
    greenhouse: [
      { z: -1.66, halfW: 0.52, baseY: 0.84, topY: 0.86, shoulderPow: 0.66 },
      { z: -1.16, halfW: 0.67, baseY: 0.85, topY: 1.11, shoulderPow: 0.62 },
      { z: -0.64, halfW: 0.71, baseY: 0.83, topY: 1.24, shoulderPow: 0.60 },
      { z: -0.06, halfW: 0.72, baseY: 0.80, topY: 1.25, shoulderPow: 0.58 },
      { z:  0.38, halfW: 0.70, baseY: 0.78, topY: 1.14, shoulderPow: 0.60 },
      { z:  0.76, halfW: 0.66, baseY: 0.75, topY: 0.86, shoulderPow: 0.68 },
      { z:  0.90, halfW: 0.61, baseY: 0.73, topY: 0.75, shoulderPow: 0.72 },
    ],
    roofCap: { tStart: 0.26, tEnd: 0.70, arcSpan: 1.34, paintMatched: true, liftPeak: 0.016 },
    wheelTrackFront: 0.89,
    wheelTrackRear: 0.915,
    wheelZFront: 1.32,
    wheelZRear: -1.28,
    wheelScaleFront: 0.96,
    wheelScaleRear: 0.99,
    wheelWidthFront: 0.94,
    wheelWidthRear: 1.04,
    wingDeckY: 0.85,
    wingZ: -1.96,
    spokeCount: 5,
    exhaustXs: [-0.54],
    exhaustY: 0.30,
    exhaustZ: -2.18,
    exhaustRadius: 0.068,
    splitterY: 0.195,
    splitterZ: 2.09,
    splitterW: 0.79,
    sillY: 0.205,
    sillX: 0.80,
    seatZ: -0.36,
    seatY: 0.45,
    cockpitDashZ: 0.48,
  },

  // 6. Stallion 500 — Striped Modern Muscle Fastback (Mustang GT-inspired)
  stallion_500: {
    chassisYOffset: -0.028,
    hullStations: [
      { z: -2.30, halfW: 0.86, shoulderY: 0.87, centerY: 0.85, midW: 0.92, midY: 0.56, sillW: 0.80, underY: 0.24, crownLift: 0.008 },
      { z: -2.02, halfW: 0.96, shoulderY: 0.92, centerY: 0.89, midW: 0.99, midY: 0.59, sillW: 0.84, underY: 0.22, crownLift: 0.010 },
      { z: -1.66, halfW: 1.02, shoulderY: 0.94, centerY: 0.90, midW: 1.03, midY: 0.61, sillW: 0.83, underY: 0.21, crownLift: 0.010 },
      { z: -1.32, halfW: 1.04, shoulderY: 0.945, centerY: 0.89, midW: 1.04, midY: 0.61, sillW: 0.80, underY: 0.21, crownLift: 0.010 },
      { z: -0.82, halfW: 0.97, shoulderY: 0.90, centerY: 0.86, midW: 0.96, midY: 0.57, sillW: 0.86, underY: 0.20, crownLift: 0.010 },
      { z: -0.18, halfW: 0.95, shoulderY: 0.86, centerY: 0.83, midW: 0.94, midY: 0.55, sillW: 0.86, underY: 0.20, crownLift: 0.012 },
      { z:  0.46, halfW: 0.96, shoulderY: 0.84, centerY: 0.81, midW: 0.95, midY: 0.54, sillW: 0.86, underY: 0.20, crownLift: 0.022 },
      { z:  0.96, halfW: 1.00, shoulderY: 0.82, centerY: 0.78, midW: 0.99, midY: 0.52, sillW: 0.82, underY: 0.20, crownLift: 0.032 },
      { z:  1.38, halfW: 1.02, shoulderY: 0.79, centerY: 0.75, midW: 1.01, midY: 0.50, sillW: 0.79, underY: 0.20, crownLift: 0.030 },
      { z:  1.88, halfW: 0.96, shoulderY: 0.71, centerY: 0.68, midW: 0.96, midY: 0.45, sillW: 0.85, underY: 0.20, crownLift: 0.018 },
      { z:  2.22, halfW: 0.86, shoulderY: 0.61, centerY: 0.59, midW: 0.89, midY: 0.39, sillW: 0.83, underY: 0.19, crownLift: 0.010 },
      { z:  2.36, halfW: 0.72, shoulderY: 0.53, centerY: 0.52, midW: 0.78, midY: 0.34, sillW: 0.72, underY: 0.20, crownLift: 0.0 },
    ],
    wheelRecesses: [
      { cz: 1.38, cy: 0.365, r: 0.46, strength: 0.38 },
      { cz: -1.32, cy: 0.37, r: 0.48, strength: 0.40 },
    ],
    rearCurveStart: -1.96,
    rearCurveAmp: 0.08,
    frontCurveStart: 1.94,
    frontCurveAmp: 0.12,
    greenhouse: [
      { z: -1.76, halfW: 0.56, baseY: 0.88, topY: 0.90, shoulderPow: 0.60 },
      { z: -1.24, halfW: 0.69, baseY: 0.88, topY: 1.13, shoulderPow: 0.58 },
      { z: -0.70, halfW: 0.74, baseY: 0.86, topY: 1.27, shoulderPow: 0.54 },
      { z: -0.14, halfW: 0.74, baseY: 0.84, topY: 1.28, shoulderPow: 0.54 },
      { z:  0.26, halfW: 0.73, baseY: 0.81, topY: 1.14, shoulderPow: 0.58 },
      { z:  0.58, halfW: 0.69, baseY: 0.79, topY: 0.88, shoulderPow: 0.66 },
      { z:  0.70, halfW: 0.64, baseY: 0.77, topY: 0.79, shoulderPow: 0.70 },
    ],
    roofCap: { tStart: 0.28, tEnd: 0.73, arcSpan: 1.40, paintMatched: true, liftPeak: 0.015 },
    wheelTrackFront: 0.915,
    wheelTrackRear: 0.935,
    wheelZFront: 1.38,
    wheelZRear: -1.32,
    wheelScaleFront: 0.99,
    wheelScaleRear: 1.02,
    wheelWidthFront: 0.98,
    wheelWidthRear: 1.08,
    wingDeckY: 0.89,
    wingZ: -2.14,
    spokeCount: 10,
    exhaustXs: [-0.62, -0.47, 0.47, 0.62],
    exhaustY: 0.30,
    exhaustZ: -2.29,
    exhaustRadius: 0.052,
    splitterY: 0.195,
    splitterZ: 2.20,
    splitterW: 0.88,
    sillY: 0.205,
    sillX: 0.83,
    seatZ: -0.40,
    seatY: 0.47,
    cockpitDashZ: 0.38,
  },

  // 7. Vector TR — Aggressive 5-Door Hot Hatch (Civic Type R FK8-inspired)
  vector_tr: {
    chassisYOffset: -0.024,
    hullStations: [
      { z: -2.14, halfW: 0.83, shoulderY: 0.93, centerY: 0.92, midW: 0.88, midY: 0.61, sillW: 0.79, underY: 0.25, crownLift: 0.010 },
      { z: -1.90, halfW: 0.94, shoulderY: 0.97, centerY: 0.94, midW: 0.96, midY: 0.63, sillW: 0.82, underY: 0.22, crownLift: 0.010 },
      { z: -1.56, halfW: 0.99, shoulderY: 0.98, centerY: 0.95, midW: 1.00, midY: 0.64, sillW: 0.81, underY: 0.21, crownLift: 0.010 },
      { z: -1.28, halfW: 1.01, shoulderY: 0.975, centerY: 0.94, midW: 1.01, midY: 0.64, sillW: 0.78, underY: 0.21, crownLift: 0.010 },
      { z: -0.76, halfW: 0.95, shoulderY: 0.93, centerY: 0.90, midW: 0.95, midY: 0.60, sillW: 0.84, underY: 0.20, crownLift: 0.010 },
      { z:  0.00, halfW: 0.94, shoulderY: 0.89, centerY: 0.86, midW: 0.93, midY: 0.58, sillW: 0.85, underY: 0.20, crownLift: 0.012 },
      { z:  0.64, halfW: 0.95, shoulderY: 0.86, centerY: 0.82, midW: 0.94, midY: 0.56, sillW: 0.84, underY: 0.20, crownLift: 0.016 },
      { z:  1.06, halfW: 0.98, shoulderY: 0.82, centerY: 0.78, midW: 0.97, midY: 0.53, sillW: 0.81, underY: 0.20, crownLift: 0.018 },
      { z:  1.34, halfW: 1.00, shoulderY: 0.78, centerY: 0.74, midW: 0.99, midY: 0.50, sillW: 0.78, underY: 0.20, crownLift: 0.016 },
      { z:  1.78, halfW: 0.94, shoulderY: 0.67, centerY: 0.64, midW: 0.94, midY: 0.43, sillW: 0.83, underY: 0.20, crownLift: 0.012 },
      { z:  2.08, halfW: 0.83, shoulderY: 0.56, centerY: 0.54, midW: 0.87, midY: 0.36, sillW: 0.80, underY: 0.19, crownLift: 0.008 },
      { z:  2.22, halfW: 0.68, shoulderY: 0.47, centerY: 0.47, midW: 0.74, midY: 0.32, sillW: 0.68, underY: 0.19, crownLift: 0.0 },
    ],
    wheelRecesses: [
      { cz: 1.34, cy: 0.36, r: 0.45, strength: 0.37 },
      { cz: -1.28, cy: 0.365, r: 0.46, strength: 0.38 },
    ],
    rearCurveStart: -1.84,
    rearCurveAmp: 0.09,
    frontCurveStart: 1.82,
    frontCurveAmp: 0.12,
    greenhouse: [
      { z: -2.04, halfW: 0.62, baseY: 0.94, topY: 0.98, shoulderPow: 0.58 },
      { z: -1.78, halfW: 0.72, baseY: 0.95, topY: 1.28, shoulderPow: 0.54 },
      { z: -1.28, halfW: 0.77, baseY: 0.94, topY: 1.39, shoulderPow: 0.52 },
      { z: -0.52, halfW: 0.78, baseY: 0.90, topY: 1.41, shoulderPow: 0.50 },
      { z:  0.14, halfW: 0.77, baseY: 0.87, topY: 1.38, shoulderPow: 0.52 },
      { z:  0.56, halfW: 0.75, baseY: 0.83, topY: 1.18, shoulderPow: 0.56 },
      { z:  0.96, halfW: 0.70, baseY: 0.79, topY: 0.83, shoulderPow: 0.68 },
    ],
    roofCap: { tStart: 0.16, tEnd: 0.74, arcSpan: 1.46, paintMatched: true, liftPeak: 0.015 },
    wheelTrackFront: 0.905,
    wheelTrackRear: 0.915,
    wheelZFront: 1.34,
    wheelZRear: -1.28,
    wheelScaleFront: 0.98,
    wheelScaleRear: 0.99,
    wheelWidthFront: 0.96,
    wheelWidthRear: 0.98,
    wingDeckY: 1.15,
    wingZ: -1.96,
    spokeCount: 10,
    exhaustXs: [-0.14, 0, 0.14],
    exhaustY: 0.30,
    exhaustZ: -2.14,
    exhaustRadius: 0.044,
    splitterY: 0.195,
    splitterZ: 2.06,
    splitterW: 0.85,
    sillY: 0.205,
    sillX: 0.82,
    seatZ: -0.26,
    seatY: 0.50,
    cockpitDashZ: 0.54,
  },

  // 8. Solstice RF — Compact Targa Roadster (MX-5 RF ND-inspired)
  solstice_rf: {
    chassisYOffset: -0.040,
    hullStations: [
      { z: -1.96, halfW: 0.74, shoulderY: 0.79, centerY: 0.79, midW: 0.80, midY: 0.53, sillW: 0.70, underY: 0.25, crownLift: 0.012 },
      { z: -1.72, halfW: 0.86, shoulderY: 0.85, centerY: 0.82, midW: 0.89, midY: 0.56, sillW: 0.76, underY: 0.22, crownLift: 0.010 },
      { z: -1.42, halfW: 0.92, shoulderY: 0.89, centerY: 0.84, midW: 0.94, midY: 0.57, sillW: 0.77, underY: 0.21, crownLift: 0.010 },
      { z: -1.16, halfW: 0.94, shoulderY: 0.90, centerY: 0.84, midW: 0.95, midY: 0.58, sillW: 0.75, underY: 0.21, crownLift: 0.010 },
      { z: -0.68, halfW: 0.89, shoulderY: 0.84, centerY: 0.80, midW: 0.88, midY: 0.54, sillW: 0.79, underY: 0.20, crownLift: 0.010 },
      { z: -0.06, halfW: 0.87, shoulderY: 0.81, centerY: 0.78, midW: 0.86, midY: 0.52, sillW: 0.80, underY: 0.20, crownLift: 0.012 },
      { z:  0.46, halfW: 0.89, shoulderY: 0.80, centerY: 0.74, midW: 0.88, midY: 0.51, sillW: 0.79, underY: 0.20, crownLift: 0.018 },
      { z:  0.86, halfW: 0.93, shoulderY: 0.78, centerY: 0.70, midW: 0.92, midY: 0.49, sillW: 0.76, underY: 0.20, crownLift: 0.020 },
      { z:  1.16, halfW: 0.94, shoulderY: 0.76, centerY: 0.65, midW: 0.93, midY: 0.47, sillW: 0.73, underY: 0.20, crownLift: 0.016 },
      { z:  1.56, halfW: 0.88, shoulderY: 0.65, centerY: 0.55, midW: 0.88, midY: 0.41, sillW: 0.78, underY: 0.20, crownLift: 0.010 },
      { z:  1.86, halfW: 0.76, shoulderY: 0.52, centerY: 0.46, midW: 0.80, midY: 0.34, sillW: 0.74, underY: 0.19, crownLift: 0.006 },
      { z:  2.00, halfW: 0.59, shoulderY: 0.42, centerY: 0.40, midW: 0.65, midY: 0.29, sillW: 0.60, underY: 0.20, crownLift: 0.0 },
    ],
    wheelRecesses: [
      { cz: 1.16, cy: 0.34, r: 0.42, strength: 0.36 },
      { cz: -1.16, cy: 0.345, r: 0.43, strength: 0.37 },
    ],
    rearCurveStart: -1.62,
    rearCurveAmp: 0.12,
    frontCurveStart: 1.58,
    frontCurveAmp: 0.14,
    greenhouse: [
      { z: -0.96, halfW: 0.58, baseY: 0.84, topY: 0.92, shoulderPow: 0.62 },
      { z: -0.68, halfW: 0.66, baseY: 0.83, topY: 1.22, shoulderPow: 0.58 },
      { z: -0.22, halfW: 0.68, baseY: 0.81, topY: 1.24, shoulderPow: 0.56 },
      { z:  0.22, halfW: 0.67, baseY: 0.79, topY: 1.19, shoulderPow: 0.58 },
      { z:  0.54, halfW: 0.64, baseY: 0.76, topY: 0.90, shoulderPow: 0.66 },
      { z:  0.68, halfW: 0.60, baseY: 0.74, topY: 0.76, shoulderPow: 0.70 },
    ],
    roofCap: { tStart: 0.18, tEnd: 0.66, arcSpan: 1.38, paintMatched: true, liftPeak: 0.014 },
    wheelTrackFront: 0.85,
    wheelTrackRear: 0.86,
    wheelZFront: 1.16,
    wheelZRear: -1.16,
    wheelScaleFront: 0.91,
    wheelScaleRear: 0.92,
    wheelWidthFront: 0.88,
    wheelWidthRear: 0.92,
    wingDeckY: 0.83,
    wingZ: -1.78,
    spokeCount: 8,
    exhaustXs: [-0.46, -0.32],
    exhaustY: 0.30,
    exhaustZ: -1.94,
    exhaustRadius: 0.044,
    splitterY: 0.195,
    splitterZ: 1.85,
    splitterW: 0.75,
    sillY: 0.205,
    sillX: 0.76,
    seatZ: -0.38,
    seatY: 0.44,
    cockpitDashZ: 0.34,
  },
};

export function createRosterCar(
  carId: Exclude<CarId, 'veloce_s7'>,
  config: RacerConfig,
  textures: ProceduralTextures
): SupercarRig {
  const d = DESIGNS[carId];
  const root = new THREE.Group();
  root.name = 'carRoot';
  root.rotation.order = 'YXZ';
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'carChassis';
  bodyGroup.rotation.order = 'YXZ';
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];

  const baseColor = config.isPlayer ? 0xc8d0d8 : new THREE.Color(config.colorHex).getHex();
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: baseColor,
    metalness: 0.90,
    roughness: 0.17,
    clearcoat: 0.94,
    clearcoatRoughness: 0.09,
    flatShading: false,
    reflectivity: 1.0,
    envMapIntensity: 1.5,
  });

  const glossBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x0e1116,
    metalness: 0.6,
    roughness: 0.14,
    clearcoat: 0.92,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.15,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x181b20,
    map: textures.carbonMap,
    metalness: 0.52,
    roughness: 0.36,
    envMapIntensity: 0.92,
  });

  const meshGrilleMat = new THREE.MeshStandardMaterial({
    color: 0x101318,
    map: textures.meshGrilleMap,
    roughness: 0.80,
    metalness: 0.32,
    envMapIntensity: 0.4,
    side: THREE.DoubleSide,
  });

  const matteInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x15181e,
    roughness: 0.88,
    metalness: 0.08,
    envMapIntensity: 0.3,
  });

  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d1724,
    metalness: 0.24,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    reflectivity: 0.96,
    transparent: true,
    opacity: 0.40,
    envMapIntensity: 1.5,
    depthWrite: false,
  });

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

  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: 0xa1acb8,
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

  const wellLinerMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    roughness: 0.96,
    metalness: 0.04,
    envMapIntensity: 0.14,
    side: THREE.DoubleSide,
  });

  disposables.push(
    paintMat,
    glossBlackMat,
    carbonMat,
    meshGrilleMat,
    matteInteriorMat,
    canopyMat,
    headlightMat,
    taillightMat,
    titaniumMat,
    steeringMarkerMat,
    wellLinerMat
  );

  const chassisGroup = new THREE.Group();
  chassisGroup.name = 'chassisShell';
  chassisGroup.position.y = d.chassisYOffset + 0.02;
  bodyGroup.add(chassisGroup);

  const exteriorRoofGroup = new THREE.Group();
  chassisGroup.add(exteriorRoofGroup);

  // 1. Unified Smooth-Shaded Lofted Body Shell
  const hullGeo = createCustomLoftedHull(
    d.hullStations,
    d.wheelRecesses,
    d.rearCurveStart,
    d.rearCurveAmp,
    d.frontCurveStart,
    d.frontCurveAmp
  );
  const hullMesh = new THREE.Mesh(hullGeo, paintMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  chassisGroup.add(hullMesh);
  disposables.push(hullGeo);

  // 2. Watertight Integrated Dark Inner Wheel-Well Liners + Solid Inboard Backplates
  const frontWellR = 0.395;
  const rearWellR = 0.415;
  const fWellGeo = new THREE.CylinderGeometry(frontWellR, frontWellR, 0.38, 24, 1, true, -Math.PI * 0.08, Math.PI * 1.16);
  fWellGeo.rotateZ(Math.PI / 2);
  const rWellGeo = new THREE.CylinderGeometry(rearWellR, rearWellR, 0.42, 24, 1, true, -Math.PI * 0.08, Math.PI * 1.16);
  rWellGeo.rotateZ(Math.PI / 2);
  const fBackGeo = new THREE.CircleGeometry(frontWellR + 0.01, 24);
  const rBackGeo = new THREE.CircleGeometry(rearWellR + 0.01, 24);
  disposables.push(fWellGeo, rWellGeo, fBackGeo, rBackGeo);

  const wellInboardX = carId === 'solstice_rf' ? 0.67 : 0.72;
  const wellRearInboardX = carId === 'solstice_rf' ? 0.68 : 0.74;
  const wellBackX = carId === 'solstice_rf' ? 0.49 : 0.53;
  const wells = [
    { x:  wellInboardX, y: 0.40, z: d.wheelZFront, front: true },
    { x: -wellInboardX, y: 0.40, z: d.wheelZFront, front: true },
    { x:  wellRearInboardX, y: 0.41, z: d.wheelZRear, front: false },
    { x: -wellRearInboardX, y: 0.41, z: d.wheelZRear, front: false },
  ];
  for (const w of wells) {
    const sign = Math.sign(w.x);
    const liner = new THREE.Mesh(w.front ? fWellGeo : rWellGeo, wellLinerMat);
    liner.position.set(w.x, w.y, w.z);
    const back = new THREE.Mesh(w.front ? fBackGeo : rBackGeo, wellLinerMat);
    back.position.set(sign * wellBackX, w.y, w.z);
    back.rotation.y = sign * (Math.PI / 2);
    chassisGroup.add(liner, back);
  }

  // 3. Flush Carbon Front Splitter & Side Skirts
  const spShape = new THREE.Shape();
  spShape.moveTo(-d.splitterW, -0.14);
  spShape.quadraticCurveTo(0, 0.24, d.splitterW, -0.14);
  spShape.quadraticCurveTo(d.splitterW * 0.96, -0.44, d.splitterW * 0.80, -0.46);
  spShape.lineTo(-d.splitterW * 0.80, -0.46);
  spShape.quadraticCurveTo(-d.splitterW * 0.96, -0.44, -d.splitterW, -0.14);
  const spGeo = new THREE.ExtrudeGeometry(spShape, {
    depth: 0.048,
    curveSegments: 22,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  spGeo.rotateX(Math.PI / 2);
  const splitter = new THREE.Mesh(spGeo, carbonMat);
  splitter.position.set(0, d.splitterY + 0.02, d.splitterZ);
  splitter.castShadow = true;
  chassisGroup.add(splitter);
  disposables.push(spGeo);

  for (const side of [-1, 1] as const) {
    const sillCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * d.sillX, d.sillY + 0.01, d.wheelZFront - 0.42),
      new THREE.Vector3(side * (d.sillX + 0.02), d.sillY, 0.20),
      new THREE.Vector3(side * (d.sillX + 0.02), d.sillY, -0.35),
      new THREE.Vector3(side * d.sillX, d.sillY + 0.015, d.wheelZRear + 0.42),
    ]);
    const sillGeo = createRibbonTube(sillCurve, 20, 0.088, 0.044, 10);
    const sill = new THREE.Mesh(sillGeo, carbonMat);
    sill.castShadow = true;
    chassisGroup.add(sill);

    // Streamlined side mirrors seated cleanly on door shoulders
    const mBaseY = d.greenhouse[Math.min(4, d.greenhouse.length - 2)].baseY;
    const mZ =
      carId === 'titan_v8' || carId === 'stallion_500'
        ? 0.34
        : carId === 'solstice_rf'
          ? 0.36
          : carId === 'sakura_rz'
            ? 0.44
            : carId === 'vector_tr'
              ? 0.52
              : 0.56;
    const mirrorBaseX = carId === 'solstice_rf' ? 0.81 : 0.88;
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * mirrorBaseX, mBaseY - 0.05, mZ + 0.06),
      new THREE.Vector3(side * (mirrorBaseX + 0.14), mBaseY + 0.04, mZ + 0.02),
      new THREE.Vector3(side * (mirrorBaseX + 0.21), mBaseY + 0.06, mZ),
    ]);
    const stalkGeo = new THREE.TubeGeometry(stalkCurve, 10, 0.015, 8, false);
    const mirrorGeo = new THREE.SphereGeometry(0.082, 14, 10);
    mirrorGeo.scale(1.22, 0.50, 0.82);
    const mirrorMat = carId === 'vector_tr' ? glossBlackMat : paintMat;
    const mirror = new THREE.Mesh(mirrorGeo, mirrorMat);
    mirror.position.set(side * (mirrorBaseX + 0.23), mBaseY + 0.065, mZ - 0.01);
    mirror.rotation.y = side * -0.18;
    mirror.castShadow = true;
    chassisGroup.add(new THREE.Mesh(stalkGeo, mirrorMat), mirror);
    disposables.push(sillGeo, stalkGeo, mirrorGeo);
  }

  // 4. Greenhouse Canopy, Roof Cap, Trim Rails
  const canopyGeo = createGreenhouseCanopyGeometry(d.greenhouse);
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  exteriorRoofGroup.add(canopyMesh);

  const roofCapGeo = createRoofCapGeometry(
    d.greenhouse,
    d.roofCap.tStart,
    d.roofCap.tEnd,
    d.roofCap.arcSpan,
    d.roofCap.liftPeak
  );
  const roofCap = new THREE.Mesh(roofCapGeo, d.roofCap.paintMatched ? paintMat : carbonMat);
  roofCap.castShadow = true;
  exteriorRoofGroup.add(roofCap);

  // Clean A/C pillar framing rails integrated against the glasshouse
  for (const side of [-1, 1] as const) {
    const pPts = d.greenhouse.map((st) => new THREE.Vector3(side * st.halfW * 0.72, st.baseY + (st.topY - st.baseY) * 0.86, st.z));
    const railCurve = new THREE.CatmullRomCurve3(pPts);
    const railGeo = createRibbonTube(railCurve, 26, 0.032, 0.022, 8);
    exteriorRoofGroup.add(new THREE.Mesh(railGeo, carId === 'vortex_r35' ? glossBlackMat : paintMat));

    const beltPts = d.greenhouse.map((st) => new THREE.Vector3(side * st.halfW * 0.99, st.baseY + 0.008, st.z));
    const beltGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(beltPts), 20, 0.014, 8, false);
    exteriorRoofGroup.add(new THREE.Mesh(beltGeo, glossBlackMat));
    disposables.push(railGeo, beltGeo);
  }
  disposables.push(canopyGeo, roofCapGeo);

  // 5. SIGNATURE CAR-SPECIFIC STYLING (Front Grille, Headlights, Hood Vents, Taillights, Rear Fascia)
  if (carId === 'vortex_r35') {
    // Bold trapezoidal front grille + brushed aluminum intercooler bumper beam
    const grilleGeo = new THREE.BoxGeometry(0.96, 0.25, 0.14);
    const grille = new THREE.Mesh(grilleGeo, meshGrilleMat);
    grille.position.set(0, 0.34, 2.275);
    const beamGeo = new THREE.BoxGeometry(1.02, 0.055, 0.15);
    const beam = new THREE.Mesh(beamGeo, titaniumMat);
    beam.position.set(0, 0.365, 2.29);
    const lowerLipGeo = new THREE.BoxGeometry(1.16, 0.04, 0.12);
    const lowerLip = new THREE.Mesh(lowerLipGeo, glossBlackMat);
    lowerLip.position.set(0, 0.215, 2.28);
    chassisGroup.add(grille, beam, lowerLip);
    disposables.push(grilleGeo, beamGeo, lowerLipGeo);

    // Side brake cooling ducts, twin hood NACA ducts, boomerang LED headlights, quad circular taillights!
    const sideDuctGeo = new THREE.BoxGeometry(0.18, 0.14, 0.10);
    const nacaGeo = new THREE.BoxGeometry(0.12, 0.025, 0.28);
    const hlBoxGeo = new THREE.BoxGeometry(0.32, 0.065, 0.26);
    const ringOuterGeo = new THREE.TorusGeometry(0.088, 0.016, 12, 26);
    const ringInnerGeo = new THREE.TorusGeometry(0.068, 0.013, 12, 24);
    const lensDiscGeo = new THREE.CircleGeometry(0.072, 20);
    const darkLensMat = glossBlackMat;
    const badgeStripGeo = new THREE.BoxGeometry(0.11, 0.025, 0.015);
    const rearValenceGeo = new THREE.BoxGeometry(1.56, 0.19, 0.18);
    const rearValence = new THREE.Mesh(rearValenceGeo, carbonMat);
    rearValence.position.set(0, 0.30, -2.23);
    chassisGroup.add(rearValence);

    for (const side of [-1, 1] as const) {
      const duct = new THREE.Mesh(sideDuctGeo, meshGrilleMat);
      duct.position.set(side * 0.64, 0.33, 2.21);
      duct.rotation.y = side * -0.22;
      chassisGroup.add(duct);

      // Twin hood NACA air ducts
      const naca = new THREE.Mesh(nacaGeo, glossBlackMat);
      naca.position.set(side * 0.26, 0.72, 1.48);
      naca.rotation.x = 0.18;
      chassisGroup.add(naca);

      // Sharp swept boomerang LED headlights
      const hlHouse = new THREE.Mesh(hlBoxGeo, glossBlackMat);
      hlHouse.position.set(side * 0.68, 0.56, 2.02);
      hlHouse.rotation.set(0.28, side * 0.34, side * -0.10);
      chassisGroup.add(hlHouse);

      const boomCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.56, 0.55, 2.18),
        new THREE.Vector3(side * 0.72, 0.585, 2.06),
        new THREE.Vector3(side * 0.80, 0.625, 1.88),
      ]);
      const boomGeo = createRibbonTube(boomCurve, 14, 0.013, 0.017, 8);
      chassisGroup.add(new THREE.Mesh(boomGeo, headlightMat));
      disposables.push(boomGeo);

      // Side fender badge vent
      const badge = new THREE.Mesh(badgeStripGeo, titaniumMat);
      badge.position.set(side * 0.99, 0.64, 0.94);
      badge.rotation.y = side * Math.PI * 0.5;
      chassisGroup.add(badge);

      // ICONIC QUAD CIRCULAR RED LED TAILLIGHTS (Outer larger ring + Inner slightly smaller ring)
      const outerHalo = new THREE.Mesh(ringOuterGeo, taillightMat);
      outerHalo.position.set(side * 0.61, 0.69, -2.235);
      const outerCore = new THREE.Mesh(lensDiscGeo, darkLensMat);
      outerCore.position.set(side * 0.61, 0.69, -2.24);
      outerCore.rotation.y = Math.PI;

      const innerHalo = new THREE.Mesh(ringInnerGeo, taillightMat);
      innerHalo.position.set(side * 0.41, 0.69, -2.265);
      const innerCore = new THREE.Mesh(lensDiscGeo, darkLensMat);
      innerCore.scale.setScalar(0.76);
      innerCore.position.set(side * 0.41, 0.69, -2.27);
      innerCore.rotation.y = Math.PI;
      chassisGroup.add(outerHalo, outerCore, innerHalo, innerCore);

      // Vertical carbon rear corner vents
      const rVent = new THREE.Mesh(sideDuctGeo, meshGrilleMat);
      rVent.position.set(side * 0.78, 0.48, -2.20);
      rVent.rotation.z = Math.PI / 2;
      rVent.scale.set(0.95, 0.55, 0.8);
      chassisGroup.add(rVent);
    }
    disposables.push(sideDuctGeo, nacaGeo, hlBoxGeo, ringOuterGeo, ringInnerGeo, lensDiscGeo, badgeStripGeo, rearValenceGeo);
  } else if (carId === 'apex_gt9') {
    // Wide track-spec lower front radiator intake with center & side splitter fins
    const frontIntakeGeo = new THREE.BoxGeometry(1.42, 0.14, 0.14);
    const frontIntake = new THREE.Mesh(frontIntakeGeo, meshGrilleMat);
    frontIntake.position.set(0, 0.28, 2.15);
    const finBarGeo = new THREE.BoxGeometry(0.025, 0.15, 0.18);
    for (const fx of [-0.42, 0, 0.42]) {
      const bar = new THREE.Mesh(finBarGeo, glossBlackMat);
      bar.position.set(fx, 0.28, 2.165);
      chassisGroup.add(bar);
    }
    chassisGroup.add(frontIntake);

    // Signature rear slatted cooling decklid grille
    const deckGrilleGeo = new THREE.BoxGeometry(0.84, 0.03, 0.46);
    const deckGrille = new THREE.Mesh(deckGrilleGeo, meshGrilleMat);
    deckGrille.position.set(0, 0.825, -1.66);
    deckGrille.rotation.x = 0.08;
    chassisGroup.add(deckGrille);
    const slatBarGeo = new THREE.BoxGeometry(0.82, 0.018, 0.026);
    for (let s = 0; s < 5; s++) {
      const slat = new THREE.Mesh(slatBarGeo, carbonMat);
      slat.position.set(0, 0.842 - s * 0.008, -1.48 - s * 0.09);
      chassisGroup.add(slat);
    }

    // Iconic raised fender OVAL quad-point LED headlights
    const ovalRimGeo = new THREE.TorusGeometry(0.088, 0.015, 12, 28);
    ovalRimGeo.scale(0.86, 1.18, 1.0);
    const ovalBackingGeo = new THREE.CircleGeometry(0.088, 24);
    ovalBackingGeo.scale(0.86, 1.18, 1.0);
    const quadDotGeo = new THREE.SphereGeometry(0.015, 8, 8);
    for (const side of [-1, 1] as const) {
      const ovalRim = new THREE.Mesh(ovalRimGeo, headlightMat);
      ovalRim.position.set(side * 0.67, 0.60, 1.96);
      ovalRim.rotation.set(-0.62, side * 0.20, side * -0.10);
      const ovalBack = new THREE.Mesh(ovalBackingGeo, glossBlackMat);
      ovalBack.position.set(side * 0.67, 0.595, 1.955);
      ovalBack.rotation.set(-0.62, side * 0.20, side * -0.10);
      chassisGroup.add(ovalRim, ovalBack);

      for (const [dx, dy] of [[-0.028, 0.032], [0.028, 0.032], [-0.028, -0.032], [0.028, -0.032]]) {
        const dot = new THREE.Mesh(quadDotGeo, headlightMat);
        dot.position.set(side * 0.67 + dx, 0.608 + dy * 0.72, 1.97 + dy * 0.45);
        chassisGroup.add(dot);
      }

      // Hood dual GT nostril vents
      const nostrilGeo = new THREE.BoxGeometry(0.18, 0.022, 0.24);
      const nostril = new THREE.Mesh(nostrilGeo, glossBlackMat);
      nostril.position.set(side * 0.22, 0.54, 1.56);
      nostril.rotation.x = 0.24;
      chassisGroup.add(nostril);
      disposables.push(nostrilGeo);

      // Front fender louver gill vents
      const gillGeo = new THREE.BoxGeometry(0.12, 0.025, 0.26);
      const gill = new THREE.Mesh(gillGeo, carbonMat);
      gill.position.set(side * 0.80, 0.815, 1.24);
      gill.rotation.set(0.08, side * 0.14, side * -0.18);
      chassisGroup.add(gill);
      disposables.push(gillGeo);
    }

    // Crisp continuous Porsche-inspired rear crimson LED blade + sculpted rear diffuser
    const tlCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.84, 0.67, -1.96),
      new THREE.Vector3(-0.56, 0.67, -2.13),
      new THREE.Vector3( 0.00, 0.67, -2.195),
      new THREE.Vector3( 0.56, 0.67, -2.13),
      new THREE.Vector3( 0.84, 0.67, -1.96),
    ]);
    const tlGeo = createRibbonTube(tlCurve, 32, 0.015, 0.018, 10);
    const tlBackGeo = createRibbonTube(tlCurve, 28, 0.028, 0.036, 8);
    const tlBack = new THREE.Mesh(tlBackGeo, glossBlackMat);
    tlBack.position.z = 0.01;
    const diffGeo = new THREE.BoxGeometry(1.42, 0.20, 0.18);
    const diff = new THREE.Mesh(diffGeo, carbonMat);
    diff.position.set(0, 0.30, -2.15);
    chassisGroup.add(new THREE.Mesh(tlGeo, taillightMat), tlBack, diff);

    disposables.push(frontIntakeGeo, finBarGeo, deckGrilleGeo, slatBarGeo, ovalRimGeo, ovalBackingGeo, quadDotGeo, tlGeo, tlBackGeo, diffGeo);
  } else if (carId === 'titan_v8') {
    // 4. Titan V8 — Aggressive Muscle Front Grille, Power-Bulge Hood Vents, Tri-Bar Headlights & Triple Vertical Taillights!
    const mainGrilleGeo = new THREE.BoxGeometry(1.18, 0.21, 0.16);
    const mainGrille = new THREE.Mesh(mainGrilleGeo, meshGrilleMat);
    mainGrille.position.set(0, 0.45, 2.33);
    const lowGrilleGeo = new THREE.BoxGeometry(1.26, 0.13, 0.16);
    const lowGrille = new THREE.Mesh(lowGrilleGeo, meshGrilleMat);
    lowGrille.position.set(0, 0.27, 2.32);
    const grilleRimGeo = new THREE.BoxGeometry(1.22, 0.03, 0.18);
    const topRim = new THREE.Mesh(grilleRimGeo, glossBlackMat);
    topRim.position.set(0, 0.56, 2.335);
    chassisGroup.add(mainGrille, lowGrille, topRim);

    // Chiseled hood dual heat-extractor vents flanking the power bulge
    const hoodVentGeo = new THREE.BoxGeometry(0.18, 0.028, 0.42);
    const hoodBulgeGeo = new THREE.BoxGeometry(0.56, 0.048, 1.38);
    const hoodBulge = new THREE.Mesh(hoodBulgeGeo, paintMat);
    hoodBulge.position.set(0, 0.77, 1.32);
    hoodBulge.rotation.x = 0.08;
    chassisGroup.add(hoodBulge);

    const rearPanelGeo = new THREE.BoxGeometry(1.76, 0.28, 0.10);
    const rearPanel = new THREE.Mesh(rearPanelGeo, glossBlackMat);
    rearPanel.position.set(0, 0.70, -2.31);
    const rearDiffGeo = new THREE.BoxGeometry(1.66, 0.19, 0.20);
    const rearDiff = new THREE.Mesh(rearDiffGeo, carbonMat);
    rearDiff.position.set(0, 0.29, -2.28);
    chassisGroup.add(rearPanel, rearDiff);

    const triBarGeo = new THREE.BoxGeometry(0.026, 0.078, 0.04);
    const tailBarGeo = new THREE.BoxGeometry(0.048, 0.20, 0.045);
    const louverGeo = new THREE.BoxGeometry(0.03, 0.022, 0.36);

    for (const side of [-1, 1] as const) {
      // Hood extractor vent
      const hv = new THREE.Mesh(hoodVentGeo, glossBlackMat);
      hv.position.set(side * 0.42, 0.755, 1.44);
      hv.rotation.set(0.09, side * 0.08, 0);
      chassisGroup.add(hv);

      // Tri-bar signature LED headlights tucked cleanly into outer front fascia
      const hlBackingGeo = new THREE.BoxGeometry(0.30, 0.11, 0.12);
      const hlBacking = new THREE.Mesh(hlBackingGeo, glossBlackMat);
      hlBacking.position.set(side * 0.69, 0.49, 2.24);
      hlBacking.rotation.y = side * 0.22;
      chassisGroup.add(hlBacking);
      disposables.push(hlBackingGeo);

      for (let b = 0; b < 3; b++) {
        const bar = new THREE.Mesh(triBarGeo, headlightMat);
        bar.position.set(side * (0.60 + b * 0.068), 0.49, 2.295 - b * 0.02);
        bar.rotation.z = side * -0.18;
        bar.rotation.y = side * 0.20;
        chassisGroup.add(bar);
      }

      // Rear quarter window horizontal louver slats
      for (let lv = 0; lv < 3; lv++) {
        const lMesh = new THREE.Mesh(louverGeo, glossBlackMat);
        lMesh.position.set(side * 0.69, 0.99 + lv * 0.065, -0.98 - lv * 0.08);
        lMesh.rotation.set(0.28, side * 0.24, side * 0.35);
        exteriorRoofGroup.add(lMesh);
      }

      // ICONIC TRIPLE VERTICAL RED LED TAILLIGHT BARS per side
      for (let tb = 0; tb < 3; tb++) {
        const tBar = new THREE.Mesh(tailBarGeo, taillightMat);
        tBar.position.set(side * (0.48 + tb * 0.115), 0.70, -2.35 + tb * 0.014);
        tBar.rotation.x = 0.08;
        tBar.rotation.z = side * -0.10;
        chassisGroup.add(tBar);
      }
    }
    disposables.push(mainGrilleGeo, lowGrilleGeo, grilleRimGeo, hoodVentGeo, hoodBulgeGeo, rearPanelGeo, rearDiffGeo, triBarGeo, tailBarGeo, louverGeo);
  } else if (carId === 'sakura_rz') {
    // 5. Sakura RZ — Smiling lower intake with crossbar, oval 3-projector bubble headlights, amber corners, rear-quarter scoops, quad round tail pods
    const amberMat = new THREE.MeshStandardMaterial({
      color: 0xff8c1a,
      emissive: 0xff6a00,
      emissiveIntensity: 0.75,
      roughness: 0.22,
    });
    const smokedGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x161c26,
      metalness: 0.35,
      roughness: 0.08,
      clearcoat: 0.96,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd0d8e2,
      metalness: 0.95,
      roughness: 0.14,
    });

    const smileGeo = new THREE.BoxGeometry(0.96, 0.15, 0.12);
    const smile = new THREE.Mesh(smileGeo, meshGrilleMat);
    smile.position.set(0, 0.295, 2.21);
    const smileBarGeo = new THREE.BoxGeometry(0.92, 0.028, 0.14);
    const smileBar = new THREE.Mesh(smileBarGeo, paintMat);
    smileBar.position.set(0, 0.30, 2.225);
    const rearValGeo = new THREE.BoxGeometry(1.48, 0.16, 0.16);
    const rearVal = new THREE.Mesh(rearValGeo, carbonMat);
    rearVal.position.set(0, 0.29, -2.16);
    const tailHousingGeo = new THREE.BoxGeometry(0.56, 0.14, 0.09);
    const tailPodRingGeo = new THREE.TorusGeometry(0.052, 0.013, 10, 20);
    const tailPodCoreGeo = new THREE.CircleGeometry(0.042, 16);

    const brakeDuctGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.10, 16);
    brakeDuctGeo.rotateX(Math.PI / 2);
    const amberCornerGeo = new THREE.BoxGeometry(0.14, 0.042, 0.06);
    const sideMarkerGeo = new THREE.BoxGeometry(0.018, 0.026, 0.075);
    const scoopGeo = new THREE.BoxGeometry(0.06, 0.22, 0.28);
    const hlBucketGeo = new THREE.SphereGeometry(0.135, 18, 12);
    hlBucketGeo.scale(1.38, 0.56, 1.15);
    const projGeo = new THREE.SphereGeometry(0.032, 12, 10);
    const projRimGeo = new THREE.TorusGeometry(0.034, 0.006, 8, 16);

    chassisGroup.add(smile, smileBar, rearVal);

    for (const side of [-1, 1] as const) {
      // Round side brake cooling ducts
      const duct = new THREE.Mesh(brakeDuctGeo, meshGrilleMat);
      duct.position.set(side * 0.62, 0.295, 2.13);
      duct.rotation.y = side * -0.26;
      chassisGroup.add(duct);

      // Amber bumper turn signals + fender side marker
      const amber = new THREE.Mesh(amberCornerGeo, amberMat);
      amber.position.set(side * 0.64, 0.39, 2.13);
      amber.rotation.y = side * 0.32;
      const marker = new THREE.Mesh(sideMarkerGeo, amberMat);
      marker.position.set(side * 0.96, 0.44, 0.90);
      chassisGroup.add(amber, marker);

      // Sculpted oval bubble-lens 3-projector headlights
      const hlBack = new THREE.Mesh(hlBucketGeo, glossBlackMat);
      hlBack.position.set(side * 0.59, 0.57, 1.94);
      hlBack.rotation.set(0.28, side * 0.26, side * -0.10);
      const hlGlass = new THREE.Mesh(hlBucketGeo, smokedGlassMat);
      hlGlass.scale.set(1.03, 1.06, 1.03);
      hlGlass.position.set(side * 0.59, 0.578, 1.952);
      hlGlass.rotation.set(0.28, side * 0.26, side * -0.10);
      chassisGroup.add(hlBack, hlGlass);

      for (const [ox, oz] of [[-0.08, 0.045], [0, 0.025], [0.08, -0.005]]) {
        const proj = new THREE.Mesh(projGeo, headlightMat);
        proj.position.set(side * (0.59 + ox), 0.585, 1.99 + oz);
        const pRim = new THREE.Mesh(projRimGeo, chromeMat);
        pRim.position.set(side * (0.59 + ox), 0.585, 1.985 + oz);
        pRim.rotation.y = side * 0.24;
        chassisGroup.add(proj, pRim);
      }

      // Rear-quarter recessed intake scoop behind door
      const scoop = new THREE.Mesh(scoopGeo, glossBlackMat);
      scoop.position.set(side * 0.945, 0.54, -0.78);
      scoop.rotation.y = side * -0.12;
      scoop.rotation.x = -0.12;
      chassisGroup.add(scoop);

      // Quad circular red tail pods inside smoked rear housing
      const tHouse = new THREE.Mesh(tailHousingGeo, glossBlackMat);
      tHouse.position.set(side * 0.52, 0.68, -2.16);
      tHouse.rotation.y = side * -0.10;
      chassisGroup.add(tHouse);

      for (const px of [-0.15, 0.0, 0.15]) {
        const pod = new THREE.Mesh(tailPodRingGeo, taillightMat);
        pod.position.set(side * (0.52 + px), 0.68, -2.205);
        pod.rotation.y = side * -0.10;
        const core = new THREE.Mesh(tailPodCoreGeo, taillightMat);
        core.position.set(side * (0.52 + px), 0.68, -2.202);
        core.rotation.y = Math.PI + side * -0.10;
        chassisGroup.add(pod, core);
      }
    }

    disposables.push(
      amberMat, smokedGlassMat, chromeMat, smileGeo, smileBarGeo, rearValGeo, tailHousingGeo,
      tailPodRingGeo, tailPodCoreGeo, brakeDuctGeo, amberCornerGeo, sideMarkerGeo, scoopGeo,
      hlBucketGeo, projGeo, projRimGeo
    );
  } else if (carId === 'stallion_500') {
    // 6. Stallion 500 — Dual conformal racing stripes, hex honeycomb grille, bumper fangs, shark-eye triple-gill DRLs, triple vertical rear bars
    const stripeMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b4048,
      metalness: 0.72,
      roughness: 0.24,
      clearcoat: 0.88,
      clearcoatRoughness: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const amberMat = new THREE.MeshStandardMaterial({
      color: 0xff8a14,
      emissive: 0xff6200,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    // Conformal dual racing stripes along hood, roof, and rear decklid (zero z-fighting)
    for (const sx of [-0.155, 0.155]) {
      const hoodStripeGeo = createHullTopStripeGeometry(
        d.hullStations, d.rearCurveStart, d.rearCurveAmp, d.frontCurveStart, d.frontCurveAmp,
        sx, 0.20, 0.66, 2.30, 0.0055
      );
      const deckStripeGeo = createHullTopStripeGeometry(
        d.hullStations, d.rearCurveStart, d.rearCurveAmp, d.frontCurveStart, d.frontCurveAmp,
        sx, 0.20, -2.28, -1.72, 0.0055
      );
      const roofStripeGeo = createRoofStripeGeometry(
        d.greenhouse, d.roofCap.tStart, d.roofCap.tEnd, sx, 0.20, d.roofCap.liftPeak, 0.009
      );
      // Lower front bumper nose stripes seated cleanly on the crossbar between upper hex grille and lower air dam
      const noseStripeGeo = new THREE.BoxGeometry(0.19, 0.072, 0.04);
      const noseStripe = new THREE.Mesh(noseStripeGeo, stripeMat);
      noseStripe.position.set(sx, 0.335, 2.388);
      noseStripe.rotation.x = 0.06;

      chassisGroup.add(
        new THREE.Mesh(hoodStripeGeo, stripeMat),
        new THREE.Mesh(deckStripeGeo, stripeMat),
        noseStripe
      );
      exteriorRoofGroup.add(new THREE.Mesh(roofStripeGeo, stripeMat));
      disposables.push(hoodStripeGeo, deckStripeGeo, roofStripeGeo, noseStripeGeo);
    }

    // Hexagonal honeycomb main grille + lower air dam + splitter bezel
    const hexGrilleGeo = new THREE.BoxGeometry(1.08, 0.19, 0.15);
    const hexGrille = new THREE.Mesh(hexGrilleGeo, meshGrilleMat);
    hexGrille.position.set(0, 0.45, 2.32);
    const hexFrameGeo = new THREE.BoxGeometry(1.14, 0.032, 0.17);
    const hexTop = new THREE.Mesh(hexFrameGeo, glossBlackMat);
    hexTop.position.set(0, 0.545, 2.325);
    const hexBot = new THREE.Mesh(hexFrameGeo, glossBlackMat);
    hexBot.position.set(0, 0.355, 2.325);
    const lowDamGeo = new THREE.BoxGeometry(1.16, 0.11, 0.15);
    const lowDam = new THREE.Mesh(lowDamGeo, meshGrilleMat);
    lowDam.position.set(0, 0.255, 2.31);
    const rearPanelGeo = new THREE.BoxGeometry(1.70, 0.26, 0.10);
    const rearPanel = new THREE.Mesh(rearPanelGeo, glossBlackMat);
    rearPanel.position.set(0, 0.70, -2.29);
    const rearDiffGeo = new THREE.BoxGeometry(1.62, 0.19, 0.18);
    const rearDiff = new THREE.Mesh(rearDiffGeo, carbonMat);
    rearDiff.position.set(0, 0.29, -2.26);
    chassisGroup.add(hexGrille, hexTop, hexBot, lowDam, rearPanel, rearDiff);

    const fangGeo = new THREE.BoxGeometry(0.055, 0.16, 0.14);
    const cornerVentGeo = new THREE.BoxGeometry(0.24, 0.095, 0.12);
    const cornerLedGeo = new THREE.BoxGeometry(0.18, 0.018, 0.03);
    const hoodVentGeo = new THREE.BoxGeometry(0.16, 0.022, 0.32);
    const hlBoxGeo = new THREE.BoxGeometry(0.32, 0.088, 0.12);
    const gillGeo = new THREE.BoxGeometry(0.018, 0.068, 0.035);
    const amberTipGeo = new THREE.BoxGeometry(0.055, 0.035, 0.035);
    const tailBarGeo = new THREE.BoxGeometry(0.044, 0.19, 0.045);

    for (const side of [-1, 1] as const) {
      // Vertical bumper fangs flanking lower intake
      const fang = new THREE.Mesh(fangGeo, glossBlackMat);
      fang.position.set(side * 0.54, 0.32, 2.32);
      fang.rotation.z = side * -0.22;
      const cVent = new THREE.Mesh(cornerVentGeo, meshGrilleMat);
      cVent.position.set(side * 0.68, 0.29, 2.24);
      cVent.rotation.y = side * 0.28;
      const cLed = new THREE.Mesh(cornerLedGeo, headlightMat);
      cLed.position.set(side * 0.68, 0.305, 2.295);
      cLed.rotation.y = side * 0.28;
      chassisGroup.add(fang, cVent, cLed);

      // Subtle dark hood heat extractors
      const hv = new THREE.Mesh(hoodVentGeo, glossBlackMat);
      hv.position.set(side * 0.40, 0.75, 1.48);
      hv.rotation.set(0.10, side * 0.06, 0);
      chassisGroup.add(hv);

      // Shark-eye headlights with triple angled LED gill DRLs & amber corner
      const hlBox = new THREE.Mesh(hlBoxGeo, glossBlackMat);
      hlBox.position.set(side * 0.68, 0.50, 2.21);
      hlBox.rotation.y = side * 0.26;
      chassisGroup.add(hlBox);

      for (let g = 0; g < 3; g++) {
        const gill = new THREE.Mesh(gillGeo, headlightMat);
        gill.position.set(side * (0.59 + g * 0.056), 0.505, 2.275 - g * 0.015);
        gill.rotation.set(0.06, side * 0.24, side * -0.26);
        chassisGroup.add(gill);
      }
      const amberTip = new THREE.Mesh(amberTipGeo, amberMat);
      amberTip.position.set(side * 0.80, 0.505, 2.18);
      amberTip.rotation.y = side * 0.38;
      chassisGroup.add(amberTip);

      // Triple vertical red LED taillight bars per side
      for (let tb = 0; tb < 3; tb++) {
        const tBar = new THREE.Mesh(tailBarGeo, taillightMat);
        tBar.position.set(side * (0.46 + tb * 0.115), 0.70, -2.33 + tb * 0.014);
        tBar.rotation.x = 0.08;
        tBar.rotation.z = side * -0.10;
        chassisGroup.add(tBar);
      }
    }

    disposables.push(
      stripeMat, amberMat, hexGrilleGeo, hexFrameGeo, lowDamGeo, rearPanelGeo, rearDiffGeo,
      fangGeo, cornerVentGeo, cornerLedGeo, hoodVentGeo, hlBoxGeo, gillGeo, amberTipGeo, tailBarGeo
    );
  } else if (carId === 'vector_tr') {
    // 7. Vector TR — Gloss-black upper grille bar, blade LED headlights, turbo hood scoop, red pinstripes, fender gills, C-shaped taillights
    const redAccentMat = new THREE.MeshStandardMaterial({
      color: 0xd81b28,
      emissive: 0x380005,
      emissiveIntensity: 0.3,
      roughness: 0.28,
      metalness: 0.35,
    });

    // Gloss-black upper grille bar linking headlights + lower honeycomb intake
    const upperBarGeo = new THREE.BoxGeometry(1.16, 0.095, 0.12);
    const upperBar = new THREE.Mesh(upperBarGeo, glossBlackMat);
    upperBar.position.set(0, 0.49, 2.19);
    const lowerGrilleGeo = new THREE.BoxGeometry(1.10, 0.14, 0.12);
    const lowerGrille = new THREE.Mesh(lowerGrilleGeo, meshGrilleMat);
    lowerGrille.position.set(0, 0.29, 2.19);
    const frontPinGeo = new THREE.BoxGeometry(1.58, 0.020, 0.04);
    const frontPin = new THREE.Mesh(frontPinGeo, redAccentMat);
    frontPin.position.set(0, 0.208, 2.288);
    const rearPin = new THREE.Mesh(frontPinGeo, redAccentMat);
    rearPin.scale.set(0.94, 1, 1);
    rearPin.position.set(0, 0.225, -2.148);
    const rearDiffGeo = new THREE.BoxGeometry(1.52, 0.18, 0.18);
    const rearDiff = new THREE.Mesh(rearDiffGeo, glossBlackMat);
    rearDiff.position.set(0, 0.30, -2.10);

    // Central recessed turbo hood scoop
    const scoopFrameGeo = new THREE.BoxGeometry(0.40, 0.044, 0.30);
    const scoopFrame = new THREE.Mesh(scoopFrameGeo, paintMat);
    scoopFrame.position.set(0, 0.725, 1.46);
    scoopFrame.rotation.x = 0.20;
    const scoopMouthGeo = new THREE.BoxGeometry(0.32, 0.032, 0.08);
    const scoopMouth = new THREE.Mesh(scoopMouthGeo, meshGrilleMat);
    scoopMouth.position.set(0, 0.735, 1.60);
    scoopMouth.rotation.x = 0.18;

    chassisGroup.add(upperBar, lowerGrille, frontPin, rearPin, rearDiff, scoopFrame, scoopMouth);

    const hlGeo = new THREE.BoxGeometry(0.34, 0.056, 0.14);
    const ledBladeGeo = new THREE.BoxGeometry(0.30, 0.018, 0.03);
    const sidePocketGeo = new THREE.BoxGeometry(0.28, 0.19, 0.14);
    const fogGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.06, 14);
    fogGeo.rotateX(Math.PI / 2);
    const fenderGillGeo = new THREE.BoxGeometry(0.03, 0.26, 0.11);
    const sidePinGeo = new THREE.BoxGeometry(0.018, 0.018, 1.72);
    const rearPocketGeo = new THREE.BoxGeometry(0.24, 0.20, 0.12);

    for (const side of [-1, 1] as const) {
      // Swept multi-LED blade headlights
      const hl = new THREE.Mesh(hlGeo, glossBlackMat);
      hl.position.set(side * 0.68, 0.51, 2.08);
      hl.rotation.set(0.18, side * 0.34, side * -0.10);
      const blade = new THREE.Mesh(ledBladeGeo, headlightMat);
      blade.position.set(side * 0.68, 0.518, 2.145);
      blade.rotation.set(0.18, side * 0.34, side * -0.10);
      chassisGroup.add(hl, blade);

      // Aggressive lower corner pockets with round fog lights
      const pocket = new THREE.Mesh(sidePocketGeo, meshGrilleMat);
      pocket.position.set(side * 0.67, 0.33, 2.11);
      pocket.rotation.y = side * 0.28;
      const fog = new THREE.Mesh(fogGeo, headlightMat);
      fog.position.set(side * 0.66, 0.31, 2.17);
      fog.rotation.y = side * 0.28;
      chassisGroup.add(pocket, fog);

      // Vertical front-fender extractor gill
      const fGill = new THREE.Mesh(fenderGillGeo, glossBlackMat);
      fGill.position.set(side * 0.96, 0.54, 0.88);
      fGill.rotation.y = side * -0.12;
      chassisGroup.add(fGill);

      // Signature red side-skirt pinstripe
      const sPin = new THREE.Mesh(sidePinGeo, redAccentMat);
      sPin.position.set(side * (d.sillX + 0.06), d.sillY + 0.015, 0.02);
      chassisGroup.add(sPin);

      // Rear fake vent pockets + C-shaped wrap-around red LED taillights
      const rPkt = new THREE.Mesh(rearPocketGeo, meshGrilleMat);
      rPkt.position.set(side * 0.68, 0.44, -2.09);
      rPkt.rotation.y = side * -0.22;
      chassisGroup.add(rPkt);

      const cCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.56, 0.84, -2.14),
        new THREE.Vector3(side * 0.80, 0.82, -2.04),
        new THREE.Vector3(side * 0.82, 0.72, -2.02),
        new THREE.Vector3(side * 0.66, 0.69, -2.13),
      ]);
      const cGeo = createRibbonTube(cCurve, 18, 0.018, 0.022, 8);
      chassisGroup.add(new THREE.Mesh(cGeo, taillightMat));
      disposables.push(cGeo);
    }

    disposables.push(
      redAccentMat, upperBarGeo, lowerGrilleGeo, frontPinGeo, rearDiffGeo,
      scoopFrameGeo, scoopMouthGeo, hlGeo, ledBladeGeo, sidePocketGeo, fogGeo,
      fenderGillGeo, sidePinGeo, rearPocketGeo
    );
  } else if (carId === 'solstice_rf') {
    // 8. Solstice RF — Wide smiling oval grille, almond cat-eye LEDs, RF targa flying-buttress C-pillars + vertical rear window, circular+bar taillights
    const mouthGeo = new THREE.BoxGeometry(0.92, 0.16, 0.14);
    const mouth = new THREE.Mesh(mouthGeo, meshGrilleMat);
    mouth.position.set(0, 0.285, 1.945);
    const mouthRimGeo = new THREE.TorusGeometry(0.45, 0.014, 8, 28);
    mouthRimGeo.scale(1.06, 0.20, 1.0);
    const mouthRim = new THREE.Mesh(mouthRimGeo, glossBlackMat);
    mouthRim.position.set(0, 0.285, 2.00);
    const rearValGeo = new THREE.BoxGeometry(1.38, 0.16, 0.14);
    const rearVal = new THREE.Mesh(rearValGeo, glossBlackMat);
    rearVal.position.set(0, 0.28, -1.92);

    // Recessed vertical RF rear glass window tucked between the flying buttresses
    const rearGlassGeo = new THREE.PlaneGeometry(0.84, 0.28);
    const rearGlass = new THREE.Mesh(rearGlassGeo, canopyMat);
    rearGlass.position.set(0, 1.04, -0.78);
    rearGlass.rotation.y = Math.PI;
    exteriorRoofGroup.add(rearGlass);
    chassisGroup.add(mouth, mouthRim, rearVal);

    const hlHouseGeo = new THREE.SphereGeometry(0.11, 16, 10);
    hlHouseGeo.scale(1.48, 0.42, 0.90);
    const hlDotGeo = new THREE.SphereGeometry(0.026, 10, 10);
    const sideVentGeo = new THREE.BoxGeometry(0.12, 0.095, 0.09);
    const drlDotGeo = new THREE.SphereGeometry(0.014, 8, 8);
    const tailRingGeo = new THREE.TorusGeometry(0.064, 0.016, 10, 22);
    const tailBarGeo = new THREE.BoxGeometry(0.18, 0.032, 0.04);

    for (const side of [-1, 1] as const) {
      // Narrow almond / cat-eye swept LED headlights
      const hl = new THREE.Mesh(hlHouseGeo, glossBlackMat);
      hl.position.set(side * 0.62, 0.53, 1.78);
      hl.rotation.set(0.24, side * 0.34, side * -0.14);
      const lens = new THREE.Mesh(hlDotGeo, headlightMat);
      lens.position.set(side * 0.60, 0.536, 1.855);
      chassisGroup.add(hl, lens);

      // Subtle outer bumper brake vent with tiny DRL pin
      const sv = new THREE.Mesh(sideVentGeo, glossBlackMat);
      sv.position.set(side * 0.62, 0.285, 1.88);
      sv.rotation.y = side * 0.32;
      const drl = new THREE.Mesh(drlDotGeo, headlightMat);
      drl.position.set(side * 0.62, 0.305, 1.93);
      chassisGroup.add(sv, drl);

      // Sculpted RF targa flying-buttress C-pillars sweeping from roof to rear decklid
      const buttressCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.50, 1.21, -0.58),
        new THREE.Vector3(side * 0.54, 1.07, -0.96),
        new THREE.Vector3(side * 0.57, 0.89, -1.32),
        new THREE.Vector3(side * 0.58, 0.82, -1.52),
      ]);
      const buttressGeo = createRibbonTube(buttressCurve, 18, 0.078, 0.044, 10);
      const buttress = new THREE.Mesh(buttressGeo, paintMat);
      buttress.castShadow = true;
      exteriorRoofGroup.add(buttress);
      disposables.push(buttressGeo);

      // Sleek circular + horizontal bar red LED taillights
      const tRing = new THREE.Mesh(tailRingGeo, taillightMat);
      tRing.position.set(side * 0.58, 0.68, -1.945);
      tRing.rotation.y = side * -0.10;
      const tBar = new THREE.Mesh(tailBarGeo, taillightMat);
      tBar.position.set(side * 0.44, 0.68, -1.955);
      tBar.rotation.y = side * -0.06;
      chassisGroup.add(tRing, tBar);
    }

    disposables.push(
      mouthGeo, mouthRimGeo, rearValGeo, rearGlassGeo, hlHouseGeo, hlDotGeo,
      sideVentGeo, drlDotGeo, tailRingGeo, tailBarGeo
    );
  }

  // 6. Universal Swappable Rear Spoilers (GT Wing, Ducktail, Twin-Pylon)
  const gtWingGroup = new THREE.Group();
  const ducktailGroup = new THREE.Group();
  const twinPylonGroup = new THREE.Group();
  ducktailGroup.visible = false;
  twinPylonGroup.visible = false;
  chassisGroup.add(gtWingGroup, ducktailGroup, twinPylonGroup);

  const wingBladeGeo = createAirfoilWingGeometry(1.66, -0.04, -0.08);
  const epGeo = new THREE.BoxGeometry(0.024, 0.12, 0.26);

  if (carId === 'sakura_rz') {
    // Iconic curved body-colored hoop/arch rear wing
    const hoopCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.74, d.wingDeckY - 0.02, d.wingZ + 0.04),
      new THREE.Vector3(-0.70, d.wingDeckY + 0.19, d.wingZ - 0.04),
      new THREE.Vector3(-0.36, d.wingDeckY + 0.25, d.wingZ - 0.08),
      new THREE.Vector3( 0.00, d.wingDeckY + 0.26, d.wingZ - 0.09),
      new THREE.Vector3( 0.36, d.wingDeckY + 0.25, d.wingZ - 0.08),
      new THREE.Vector3( 0.70, d.wingDeckY + 0.19, d.wingZ - 0.04),
      new THREE.Vector3( 0.74, d.wingDeckY - 0.02, d.wingZ + 0.04),
    ]);
    const hoopGeo = createRibbonTube(hoopCurve, 34, 0.068, 0.032, 10);
    const hoopMesh = new THREE.Mesh(hoopGeo, paintMat);
    hoopMesh.castShadow = true;
    gtWingGroup.add(hoopMesh);
    disposables.push(hoopGeo);
  } else if (carId === 'vector_tr') {
    // Angular hatch-mounted wing with gloss-black center blade and wide painted endplates
    const trBlade = new THREE.Mesh(wingBladeGeo, glossBlackMat);
    trBlade.position.set(0, d.wingDeckY + 0.22, d.wingZ - 0.06);
    trBlade.scale.set(0.86, 1.0, 0.96);
    trBlade.rotation.x = 0.08;
    trBlade.castShadow = true;
    gtWingGroup.add(trBlade);
    const trEndGeo = new THREE.BoxGeometry(0.036, 0.34, 0.30);
    for (const side of [-1, 1] as const) {
      const endPlate = new THREE.Mesh(trEndGeo, paintMat);
      endPlate.position.set(side * 0.70, d.wingDeckY + 0.08, d.wingZ - 0.02);
      endPlate.rotation.x = 0.18;
      endPlate.castShadow = true;
      gtWingGroup.add(endPlate);
    }
    disposables.push(trEndGeo);
  } else if (carId === 'stallion_500' || carId === 'solstice_rf') {
    // Clean factory low-profile body-colored decklid lip spoiler
    const lipSpan = carId === 'solstice_rf' ? 0.62 : 0.76;
    const lipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-lipSpan, d.wingDeckY - 0.01, d.wingZ + 0.08),
      new THREE.Vector3(-lipSpan * 0.55, d.wingDeckY + 0.055, d.wingZ - 0.02),
      new THREE.Vector3(0, d.wingDeckY + 0.068, d.wingZ - 0.06),
      new THREE.Vector3(lipSpan * 0.55, d.wingDeckY + 0.055, d.wingZ - 0.02),
      new THREE.Vector3(lipSpan, d.wingDeckY - 0.01, d.wingZ + 0.08),
    ]);
    const lipGeo = createRibbonTube(lipCurve, 22, 0.064, 0.024, 10);
    const lipMesh = new THREE.Mesh(lipGeo, paintMat);
    lipMesh.castShadow = true;
    gtWingGroup.add(lipMesh);
    disposables.push(lipGeo);
  } else {
    const wingBlade = new THREE.Mesh(wingBladeGeo, carbonMat);
    wingBlade.position.set(0, d.wingDeckY + 0.14, d.wingZ + 0.02);
    wingBlade.rotation.x = 0.12;
    wingBlade.castShadow = true;
    gtWingGroup.add(wingBlade);

    for (const side of [-1, 1] as const) {
      const pylonCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.42, d.wingDeckY - 0.02, d.wingZ + 0.12),
        new THREE.Vector3(side * 0.42, d.wingDeckY + 0.08, d.wingZ + 0.06),
        new THREE.Vector3(side * 0.42, d.wingDeckY + 0.14, d.wingZ + 0.02),
      ]);
      const strutGeo = createRibbonTube(pylonCurve, 10, 0.018, 0.04, 8);
      gtWingGroup.add(new THREE.Mesh(strutGeo, glossBlackMat));
      const ep = new THREE.Mesh(epGeo, carbonMat);
      ep.position.set(side * 0.82, d.wingDeckY + 0.11, d.wingZ - 0.04);
      ep.rotation.x = 0.12;
      gtWingGroup.add(ep);
      disposables.push(strutGeo);
    }
  }

  const duckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, d.wingDeckY - 0.02, d.wingZ + 0.08),
    new THREE.Vector3(-0.46, d.wingDeckY + 0.07, d.wingZ - 0.05),
    new THREE.Vector3( 0.00, d.wingDeckY + 0.09, d.wingZ - 0.10),
    new THREE.Vector3( 0.46, d.wingDeckY + 0.07, d.wingZ - 0.05),
    new THREE.Vector3( 0.78, d.wingDeckY - 0.02, d.wingZ + 0.08),
  ]);
  const duckLipGeo = createRibbonTube(duckCurve, 22, 0.085, 0.036, 10);
  const duckLip = new THREE.Mesh(duckLipGeo, carbonMat);
  duckLip.castShadow = true;
  ducktailGroup.add(duckLip);

  const trackBlade = new THREE.Mesh(wingBladeGeo, carbonMat);
  trackBlade.position.set(0, d.wingDeckY + 0.34, d.wingZ - 0.02);
  trackBlade.scale.set(1.12, 1.15, 1.24);
  trackBlade.rotation.x = 0.2;
  trackBlade.castShadow = true;
  twinPylonGroup.add(trackBlade);
  const tEpGeo = new THREE.BoxGeometry(0.026, 0.22, 0.36);
  for (const side of [-1, 1] as const) {
    const tCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.46, d.wingDeckY - 0.02, d.wingZ + 0.16),
      new THREE.Vector3(side * 0.46, d.wingDeckY + 0.18, d.wingZ + 0.08),
      new THREE.Vector3(side * 0.46, d.wingDeckY + 0.35, d.wingZ - 0.02),
    ]);
    const tGeo = createRibbonTube(tCurve, 12, 0.022, 0.052, 8);
    twinPylonGroup.add(new THREE.Mesh(tGeo, glossBlackMat));
    const tep = new THREE.Mesh(tEpGeo, paintMat);
    tep.position.set(side * 0.92, d.wingDeckY + 0.31, d.wingZ - 0.10);
    tep.rotation.x = 0.15;
    twinPylonGroup.add(tep);
    disposables.push(tGeo);
  }
  disposables.push(wingBladeGeo, epGeo, duckLipGeo, tEpGeo);

  // 7. Titanium Exhaust Pipes & Nitro Flames
  const pipeGeo = new THREE.CylinderGeometry(d.exhaustRadius, d.exhaustRadius, 0.16, 20, 1, true);
  pipeGeo.rotateX(Math.PI / 2);
  const boreGeo = new THREE.CylinderGeometry(d.exhaustRadius - 0.008, d.exhaustRadius - 0.008, 0.15, 16);
  boreGeo.rotateX(Math.PI / 2);
  const exhaustSpriteMat = new THREE.SpriteMaterial({
    map: textures.exhaustFlameMap,
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const nitroFlames: THREE.Sprite[] = [];
  for (const px of d.exhaustXs) {
    const pipe = new THREE.Mesh(pipeGeo, titaniumMat);
    pipe.position.set(px, d.exhaustY, d.exhaustZ - 0.04);
    const bore = new THREE.Mesh(boreGeo, matteInteriorMat);
    bore.position.set(px, d.exhaustY, d.exhaustZ + 0.01);
    const flame = new THREE.Sprite(exhaustSpriteMat);
    flame.position.set(px, d.exhaustY, d.exhaustZ - 0.12);
    flame.scale.set(0.28, 0.28, 1);
    flame.visible = false;
    chassisGroup.add(pipe, bore, flame);
    nitroFlames.push(flame);
  }
  disposables.push(pipeGeo, boreGeo, exhaustSpriteMat);

  // 8. Forged Alloy Wheels (STRICTLY direct children of carChassis/bodyGroup for flips!)
  const wheelMeshes: THREE.Group[] = [];
  const wheelMounts: THREE.Group[] = [];
  const wheelBaseYs: number[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const brakeDiscMats: THREE.MeshStandardMaterial[] = [];

  const tireProfile = [
    new THREE.Vector2(0.245, -0.142),
    new THREE.Vector2(0.320, -0.148),
    new THREE.Vector2(0.354, -0.132),
    new THREE.Vector2(0.366, -0.102),
    new THREE.Vector2(0.366, 0.102),
    new THREE.Vector2(0.354, 0.132),
    new THREE.Vector2(0.320, 0.148),
    new THREE.Vector2(0.245, 0.142),
  ];
  const tireLatheGeo = new THREE.LatheGeometry(tireProfile, 36);
  tireLatheGeo.rotateZ(Math.PI / 2);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d23,
    map: textures.tireTreadMap,
    roughness: 0.84,
    metalness: 0.06,
    envMapIntensity: 0.35,
  });
  const alloyRimMat = new THREE.MeshPhysicalMaterial({
    color: 0x22252b,
    metalness: 0.90,
    roughness: 0.22,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.55,
  });
  const rimBarrelMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c1f24,
    metalness: 0.88,
    roughness: 0.28,
    clearcoat: 0.55,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
  });
  const machinedLipMat = new THREE.MeshPhysicalMaterial({
    color: 0xbac4d2,
    metalness: 0.96,
    roughness: 0.12,
    clearcoat: 0.8,
    envMapIntensity: 1.65,
  });

  const barrelGeo = new THREE.CylinderGeometry(0.264, 0.264, 0.248, 32, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const rimLipGeo = new THREE.TorusGeometry(0.262, 0.015, 12, 36);
  rimLipGeo.rotateY(Math.PI / 2);
  const machinedRingGeo = new THREE.TorusGeometry(0.264, 0.0055, 8, 36);
  machinedRingGeo.rotateY(Math.PI / 2);
  const hubCapGeo = new THREE.CylinderGeometry(0.056, 0.062, 0.062, 20);
  hubCapGeo.rotateZ(Math.PI / 2);
  const lugGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.03, 6);
  lugGeo.rotateZ(Math.PI / 2);

  // Tapered beveled forged blade spoke for authentic concave sports wheel look
  const spokeShape = new THREE.Shape();
  spokeShape.moveTo(-0.018, 0.044);
  spokeShape.lineTo(0.018, 0.044);
  spokeShape.lineTo(0.009, 0.258);
  spokeShape.lineTo(-0.009, 0.258);
  spokeShape.closePath();
  const spokeGeo = new THREE.ExtrudeGeometry(spokeShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  spokeGeo.translate(0, 0, -0.011);
  spokeGeo.rotateY(Math.PI / 2);

  const discGeo = new THREE.CylinderGeometry(0.205, 0.205, 0.034, 32);
  discGeo.rotateZ(Math.PI / 2);

  const calShape = new THREE.Shape();
  calShape.absarc(0, 0, 0.198, -0.52, 0.52, false);
  calShape.absarc(0, 0, 0.132, 0.52, -0.52, true);
  const caliperGeo = new THREE.ExtrudeGeometry(calShape, {
    depth: 0.072,
    curveSegments: 24,
    bevelEnabled: true,
    bevelThickness: 0.011,
    bevelSize: 0.009,
    bevelSegments: 2,
  });
  caliperGeo.translate(0, 0, -0.036);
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
    spokeGeo,
    discGeo,
    caliperGeo,
    caliperMat
  );

  // Exact road-flush tire placement: bottom of outer tread (0.366 * scale) rests on road asphalt (+0.022)
  const TIRE_BASE_RADIUS = 0.366;
  const ROAD_SURFACE_OFFSET = 0.022;
  const wheelCoords: Array<{ name: 'FL' | 'FR' | 'RL' | 'RR'; x: number; y: number; z: number; scale: number; widthScale: number; isFront: boolean }> = [
    { name: 'FL', x:  d.wheelTrackFront, y: TIRE_BASE_RADIUS * d.wheelScaleFront + ROAD_SURFACE_OFFSET, z: d.wheelZFront, scale: d.wheelScaleFront, widthScale: d.wheelWidthFront, isFront: true },
    { name: 'FR', x: -d.wheelTrackFront, y: TIRE_BASE_RADIUS * d.wheelScaleFront + ROAD_SURFACE_OFFSET, z: d.wheelZFront, scale: d.wheelScaleFront, widthScale: d.wheelWidthFront, isFront: true },
    { name: 'RL', x:  d.wheelTrackRear, y: TIRE_BASE_RADIUS * d.wheelScaleRear + ROAD_SURFACE_OFFSET, z: d.wheelZRear, scale: d.wheelScaleRear, widthScale: d.wheelWidthRear, isFront: false },
    { name: 'RR', x: -d.wheelTrackRear, y: TIRE_BASE_RADIUS * d.wheelScaleRear + ROAD_SURFACE_OFFSET, z: d.wheelZRear, scale: d.wheelScaleRear, widthScale: d.wheelWidthRear, isFront: false },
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
    outerMachined.position.x = outSign * 0.129;
    const innerLip = new THREE.Mesh(rimLipGeo, alloyRimMat);
    innerLip.position.x = -outSign * 0.118;
    const hubCap = new THREE.Mesh(hubCapGeo, glossBlackMat);
    hubCap.position.x = outSign * 0.088;

    for (let s = 0; s < d.spokeCount; s++) {
      const angle = (s * Math.PI * 2) / d.spokeCount;
      const spoke = new THREE.Mesh(spokeGeo, alloyRimMat);
      spoke.position.x = outSign * 0.098;
      spoke.rotation.x = angle;
      spoke.rotation.z = outSign * -0.14;
      wheel.add(spoke);
    }

    for (let l = 0; l < 5; l++) {
      const la = (l * Math.PI * 2) / 5;
      const lug = new THREE.Mesh(lugGeo, machinedLipMat);
      lug.position.set(outSign * 0.106, Math.cos(la) * 0.036, Math.sin(la) * 0.036);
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
    disc.position.x = outSign * 0.025;
    wheel.add(tire, barrel, outerLip, outerMachined, innerLip, hubCap, disc);

    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.x = outSign * 0.036;
    if (wc.isFront) caliper.rotation.x = Math.PI;
    steerPivot.add(wheel, caliper);
    mount.add(steerPivot);
    bodyGroup.add(mount);

    wheelMeshes.push(wheel);
    if (wc.isFront) frontWheelPivots.push(steerPivot);
  }

  // 9. Sealed Dark Interior Tub, Dashboard, Dual Seats & Exterior-Visible Steering Wheel
  const tubLen = carId === 'solstice_rf' ? 1.32 : 1.56;
  const tubW = carId === 'solstice_rf' ? 1.12 : 1.22;
  const interiorTubGeo = new THREE.BoxGeometry(tubW, 0.12, tubLen);
  const interiorTub = new THREE.Mesh(interiorTubGeo, matteInteriorMat);
  interiorTub.position.set(0, 0.40, d.seatZ + 0.24);
  const seatGeo = createSeatShell();
  const cushionGeo = new THREE.BoxGeometry(0.40, 0.08, 0.40);
  let seatMat = matteInteriorMat;
  if (carId === 'vector_tr') {
    seatMat = new THREE.MeshStandardMaterial({
      color: 0xa61922,
      roughness: 0.72,
      metalness: 0.08,
      envMapIntensity: 0.35,
    });
    disposables.push(seatMat);
  }
  for (const sx of [-0.32, 0.32]) {
    const back = new THREE.Mesh(seatGeo, seatMat);
    back.position.set(sx, d.seatY, d.seatZ);
    back.rotation.x = -0.22;
    const cushion = new THREE.Mesh(cushionGeo, seatMat);
    cushion.position.set(sx, d.seatY, d.seatZ + 0.26);
    chassisGroup.add(back, cushion);
  }
  const dashBoxGeo = new THREE.BoxGeometry(tubW + 0.04, 0.18, 0.28);
  const dashBox = new THREE.Mesh(dashBoxGeo, matteInteriorMat);
  dashBox.position.set(0, 0.72, d.cockpitDashZ);
  chassisGroup.add(interiorTub, dashBox);

  // Exterior-visible sport steering wheel synced with driver's gloved hands
  const driverProfile = DRIVER_SEAT_PROFILES[carId];
  const extWheelPivot = new THREE.Group();
  extWheelPivot.position.set(driverProfile.wheelPos[0], driverProfile.wheelPos[1], driverProfile.wheelPos[2]);
  extWheelPivot.rotation.x = driverProfile.wheelTiltX;
  const exteriorWheel = new THREE.Group();
  const extWheelRimGeo = new THREE.TorusGeometry(driverProfile.wheelRadius, 0.016, 10, 22);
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
  const extColumnGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.28, 10);
  extColumnGeo.rotateX(Math.PI / 2);
  const extColumn = new THREE.Mesh(extColumnGeo, matteInteriorMat);
  extColumn.position.set(0, 0, 0.15);
  exteriorWheel.add(extWheelRim, extWheelTop, extWheelHub, extWheelSpokeH, extWheelSpokeV);
  extWheelPivot.add(exteriorWheel, extColumn);
  exteriorRoofGroup.add(extWheelPivot);

  // Realistic rigged CC0 3D racing driver seated in bucket seat & gripping steering wheel
  const driver = attachRacingDriver(chassisGroup, carId);

  disposables.push(
    interiorTubGeo,
    seatGeo,
    cushionGeo,
    dashBoxGeo,
    extWheelRimGeo,
    extWheelTopGeo,
    extWheelHubGeo,
    extWheelSpokeHGeo,
    extWheelSpokeVGeo,
    extColumnGeo
  );

  // 10. Soft Radial Contact Shadow Plane
  const shadowGeo = new THREE.PlaneGeometry(2.75, 5.2);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = 0.028;
  root.add(shadowPlane);
  disposables.push(shadowGeo, shadowMat);

  // 11. Neon Underglow Ground Halo + Side Sill Strips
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
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: true,
  });
  const underglowMesh = new THREE.Mesh(underglowGeo, underglowMat);
  underglowMesh.position.y = 0.032;
  underglowMesh.renderOrder = 2;
  underglowMesh.visible = false;
  root.add(underglowMesh);

  const underStripLen = Math.max(1.4, d.wheelZFront - d.wheelZRear - 0.52);
  const underStripGeo = new THREE.CylinderGeometry(0.014, 0.014, underStripLen, 8);
  underStripGeo.rotateX(Math.PI / 2);
  const underStripMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4, toneMapped: false });
  const underStrips: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const strip = new THREE.Mesh(underStripGeo, underStripMat);
    strip.position.set(side * (d.sillX - 0.03), 0.195, (d.wheelZFront + d.wheelZRear) * 0.5);
    strip.visible = false;
    chassisGroup.add(strip);
    underStrips.push(strip);
  }
  let underglowActive = false;
  let nightFlag = false;
  disposables.push(underglowTex, underglowGeo, underglowMat, underStripGeo, underStripMat);

  // 12. First-Person Cockpit Rig for Player Mode
  let cockpitGroup: THREE.Group | undefined;
  let steeringWheel: THREE.Group | undefined;
  let dashCanvas: HTMLCanvasElement | undefined;
  let dashCtx: CanvasRenderingContext2D | undefined;
  let dashTexture: THREE.CanvasTexture | undefined;
  let updateCockpitDash: SupercarRig['updateCockpitDash'];

  if (config.isPlayer) {
    cockpitGroup = new THREE.Group();
    cockpitGroup.visible = false;
    const dashTrimMat = new THREE.MeshStandardMaterial({ color: 0x1d232d, roughness: 0.74, metalness: 0.14 });
    const dashBodyGeo = new THREE.BoxGeometry(1.42, 0.18, 0.28);
    const dashBody = new THREE.Mesh(dashBodyGeo, dashTrimMat);
    dashBody.position.set(0, 0.74, 0.68);
    cockpitGroup.add(dashBody);

    dashCanvas = document.createElement('canvas');
    dashCanvas.width = 512;
    dashCanvas.height = 256;
    dashCtx = dashCanvas.getContext('2d')!;
    dashTexture = new THREE.CanvasTexture(dashCanvas);
    dashTexture.colorSpace = THREE.SRGBColorSpace;
    const screenGeo = new THREE.PlaneGeometry(0.31, 0.13);
    const screenMat = new THREE.MeshBasicMaterial({ map: dashTexture, color: 0xcbd5e1, toneMapped: false });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, 0.81, 0.50);
    screenMesh.rotation.order = 'YXZ';
    screenMesh.rotation.set(-0.2, Math.PI, 0);
    cockpitGroup.add(screenMesh);

    steeringWheel = new THREE.Group();
    steeringWheel.position.set(0, 0.74, 0.44);
    steeringWheel.rotation.x = 0.24;
    const wheelRimGeo = new THREE.TorusGeometry(0.128, 0.016, 10, 28);
    const hubGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.032, 16);
    hubGeo.rotateX(Math.PI / 2);
    const topGeo = new THREE.BoxGeometry(0.022, 0.026, 0.024);
    const top = new THREE.Mesh(topGeo, steeringMarkerMat);
    top.position.set(0, 0.128, 0);
    steeringWheel.add(new THREE.Mesh(wheelRimGeo, carbonMat), new THREE.Mesh(hubGeo, titaniumMat), top);
    cockpitGroup.add(steeringWheel);
    chassisGroup.add(cockpitGroup);
    disposables.push(dashTrimMat, dashBodyGeo, dashTexture, screenGeo, screenMat, wheelRimGeo, hubGeo, topGeo);

    let lastDashDraw = -1;
    updateCockpitDash = (speedKmh, gear, rpmRatio, nitro, isBoosting) => {
      if (!dashCtx || !dashTexture) return;
      const key = Math.round(speedKmh) * 10000 + gear * 1000 + Math.round(rpmRatio * 18) * 25 + Math.round(nitro / 5) + (isBoosting ? 1 : 0);
      if (key === lastDashDraw) return;
      lastDashDraw = key;
      dashCtx.fillStyle = '#070b12';
      dashCtx.fillRect(0, 0, 512, 256);
      dashCtx.strokeStyle = isBoosting ? '#0ea5e9' : '#26344a';
      dashCtx.lineWidth = 6;
      dashCtx.strokeRect(6, 6, 500, 244);
      dashCtx.fillStyle = '#d8e4f0';
      dashCtx.font = 'bold 112px monospace';
      dashCtx.textAlign = 'center';
      dashCtx.fillText(String(Math.round(speedKmh)).padStart(3, '0'), 210, 152);
      dashCtx.fillStyle = '#7e93ad';
      dashCtx.font = 'bold 26px sans-serif';
      dashCtx.fillText('KM/H', 210, 186);
      dashCtx.fillStyle = isBoosting ? '#38bdf8' : '#eab308';
      dashCtx.font = 'bold 84px monospace';
      dashCtx.fillText(`G${gear}`, 412, 148);
      dashCtx.fillStyle = '#16202e';
      dashCtx.fillRect(36, 208, 440, 22);
      dashCtx.fillStyle = isBoosting ? '#38bdf8' : '#0284c7';
      dashCtx.fillRect(36, 208, 440 * Math.max(0, Math.min(1, nitro / 100)), 22);
      dashTexture.needsUpdate = true;
    };
  }

  // 13. Tight Night-Mode Low-Beam Asphalt Projection Strips (no milky volume wash)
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
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const beamGeo = new THREE.PlaneGeometry(1.7, 11.8);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 5.9);
  const beamUv = beamGeo.attributes.uv;
  for (let i = 0; i < beamUv.count; i++) beamUv.setY(i, 1 - beamUv.getY(i));
  const headlightBeams: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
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
    for (const side of [-1, 1] as const) {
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
    headlightMat.emissiveIntensity = isNight ? 1.55 : 1.35;
    taillightMat.emissiveIntensity = isNight ? 2.8 : 2.1;
    beamMat.opacity = isNight ? 0.14 : 0.0;
    for (const b of headlightBeams) b.visible = isNight;
    for (let i = 0; i < headlightSpots.length; i++) {
      headlightSpots[i].intensity = isNight ? 14 : 0;
    }
    if (underglowActive) underglowMat.opacity = isNight ? 0.8 : 0.58;
  };

  const setCockpitMode = (enabled: boolean) => {
    exteriorRoofGroup.visible = !enabled;
    driver.setVisible(!enabled);
    if (cockpitGroup) cockpitGroup.visible = enabled;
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
    for (const s of underStrips) s.visible = underglowActive;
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
      const activeWing = gtWingGroup.visible ? gtWingGroup : ducktailGroup.visible ? ducktailGroup : twinPylonGroup;
      activeWing.scale.set(1 + bounce * 0.55, 1 + bounce * 1.15, 1 + bounce * 0.55);
      if (popSpoilerT >= 1) {
        gtWingGroup.scale.set(1, 1, 1);
        ducktailGroup.scale.set(1, 1, 1);
        twinPylonGroup.scale.set(1, 1, 1);
      }
    }
    if (popRimT < 1) {
      popRimT = Math.min(1, popRimT + dt * speed);
      const mult = 1 + Math.sin(popRimT * Math.PI * 2.4) * (1 - popRimT) * 0.11;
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
      const squash = Math.sin(popPaintT * Math.PI * 2.2) * (1 - popPaintT) * 0.032;
      bodyGroup.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.3);
      if (popPaintT >= 1) bodyGroup.scale.set(1, 1, 1);
    }
    if (popGlowT < 1) {
      popGlowT = Math.min(1, popGlowT + dt * speed);
      const easeOut = 1 - Math.pow(1 - popGlowT, 3);
      const s = 0.72 + easeOut * 0.28 + Math.sin(popGlowT * Math.PI) * 0.06;
      underglowMesh.scale.set(s, 1, s);
      if (popGlowT >= 1) underglowMesh.scale.set(1, 1, 1);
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
      for (const item of disposables) item.dispose();
    },
  };
}
