import * as THREE from 'three';
import { ProceduralTextures } from './textures';
import { CarCustomization, RacerConfig } from '../types/racing';
import { getPaintFinish, getRimFinish } from './garage';

export interface SupercarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelMeshes: THREE.Group[]; // [FL, FR, RL, RR]
  frontWheelPivots: THREE.Group[]; // [FL, FR]
  brakeDiscMats: THREE.MeshStandardMaterial[];
  taillightMat: THREE.MeshStandardMaterial;
  nitroFlames: THREE.Sprite[];
  canopyMesh: THREE.Mesh;
  cockpitGroup?: THREE.Group;
  steeringWheel?: THREE.Group;
  dashCanvas?: HTMLCanvasElement;
  dashCtx?: CanvasRenderingContext2D;
  dashTexture?: THREE.CanvasTexture;
  setCockpitMode: (enabled: boolean) => void;
  setCustomization: (customization: CarCustomization) => void;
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
  // Tucked curved rear bumper & fascia sweeping slightly upward to receive dark matte carbon diffuser
  { z: -2.20, halfW: 0.72, shoulderY: 0.70, centerY: 0.695, midW: 0.78, midY: 0.49, sillW: 0.64, underY: 0.30 },
  { z: -2.02, halfW: 0.90, shoulderY: 0.80, centerY: 0.76,  midW: 0.94, midY: 0.52, sillW: 0.76, underY: 0.24 },
  // Muscular swelling rear haunches over rear wheels (z = -1.30)
  { z: -1.72, halfW: 1.00, shoulderY: 0.88, centerY: 0.79,  midW: 0.99, midY: 0.56, sillW: 0.82, underY: 0.22 },
  { z: -1.34, halfW: 1.04, shoulderY: 0.915, centerY: 0.80, midW: 0.99, midY: 0.58, sillW: 0.74, underY: 0.21 },
  { z: -0.92, halfW: 1.01, shoulderY: 0.87, centerY: 0.78,  midW: 0.92, midY: 0.53, sillW: 0.76, underY: 0.20 },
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
      { cz: 1.34, cy: 0.36, r: 0.44 },
      { cz: -1.30, cy: 0.37, r: 0.455 },
    ];
    for (const w of wheels) {
      const dz = z - w.cz;
      const dy = y - w.cy;
      const d = Math.sqrt(dz * dz + dy * dy);
      if (d < w.r && y < w.cy + w.r * 0.88) {
        const k = 1 - d / w.r;
        const smooth = k * k * (3 - 2 * k);
        pull = Math.max(pull, smooth * 0.35);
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
      rx[k] = Math.max(0.56, rx[k] - pull);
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

/**
 * Generates the sleek teardrop panoramic glasshouse canopy tapering cleanly onto the rear decklid.
 */
function createTeardropCanopyGeometry(): THREE.BufferGeometry {
  const stations = [
    { z: -1.42, halfW: 0.28, baseY: 0.77, topY: 0.80 },
    { z: -1.06, halfW: 0.54, baseY: 0.77, topY: 0.945 },
    { z: -0.62, halfW: 0.67, baseY: 0.76, topY: 1.095 },
    { z: -0.18, halfW: 0.72, baseY: 0.75, topY: 1.158 },
    { z:  0.18, halfW: 0.71, baseY: 0.73, topY: 1.132 },
    { z:  0.54, halfW: 0.68, baseY: 0.69, topY: 0.96 },
    { z:  0.88, halfW: 0.63, baseY: 0.65, topY: 0.74 },
    { z:  1.02, halfW: 0.55, baseY: 0.63, topY: 0.64 },
  ];

  const cW = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(s.halfW, s.baseY, s.z)),
    false,
    'centripetal',
    0.5
  );
  const cT = new THREE.CatmullRomCurve3(
    stations.map((s) => new THREE.Vector3(s.topY, 0, s.z)),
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
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];

  // Deep reflective metallic midnight-blue automotive paint (#162642 for player)
  const baseColor = config.isPlayer ? 0x162642 : new THREE.Color(config.colorHex).getHex();
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: baseColor,
    metalness: config.isPlayer ? 0.92 : 0.88,
    roughness: config.isPlayer ? 0.14 : 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    envMapIntensity: config.isPlayer ? 1.6 : 1.3,
  });

  // Gloss obsidian trim for roof arch, pillars, side intake frames, wing uprights & mirror stalks
  const glossBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f131a,
    metalness: 0.58,
    roughness: 0.12,
    clearcoat: 0.95,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.15,
  });

  // Subtle woven carbon-fiber for front splitter, side aero blades & wing underside
  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x181c22,
    map: textures.carbonMap,
    metalness: 0.34,
    roughness: 0.36,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.8,
  });

  // Dark matte carbon-fiber rear diffuser (#121417, roughness: 0.7)
  const diffuserMat = new THREE.MeshStandardMaterial({
    color: 0x121417,
    map: textures.carbonMap,
    metalness: 0.22,
    roughness: 0.7,
    envMapIntensity: 0.38,
  });

  // Dark honeycomb mesh grille for rear fascia air outlets, engine bay louver & side intakes
  const meshGrilleMat = new THREE.MeshStandardMaterial({
    color: 0x12161e,
    map: textures.meshGrilleMap,
    roughness: 0.82,
    metalness: 0.28,
    envMapIntensity: 0.35,
    side: THREE.DoubleSide,
  });

  // Deep matte exhaust cavity recess
  const exhaustRecessMat = new THREE.MeshStandardMaterial({
    color: 0x0a0d12,
    map: textures.meshGrilleMap,
    roughness: 0.92,
    metalness: 0.15,
    envMapIntensity: 0.2,
    side: THREE.DoubleSide,
  });

  // Matte charcoal interior trim & wheel well liners
  const matteInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x171c24,
    roughness: 0.9,
    metalness: 0.06,
    envMapIntensity: 0.32,
  });

  // Tinted panoramic smoked glasshouse canopy
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x08101c,
    metalness: 0.45,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    reflectivity: 1.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.72 : 0.66,
    envMapIntensity: 1.5,
    depthWrite: false,
  });

  // Crisp LED headlights & glowing crimson rear LED taillight blades (#ff1e1e)
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xe6f4ff,
    emissive: 0xcceaff,
    emissiveIntensity: 1.75,
    roughness: 0.1,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff1e1e,
    emissive: 0xff1e1e,
    emissiveIntensity: 2.2,
    roughness: 0.12,
  });

  // Brushed titanium exhaust tips
  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: 0x8b95a3,
    metalness: 0.96,
    roughness: 0.2,
    clearcoat: 0.4,
    envMapIntensity: 1.4,
  });

  const steeringMarkerMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.5,
    metalness: 0.05,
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

  // Exterior roof/canopy elements hidden cleanly in cockpit mode [C]
  const exteriorRoofGroup = new THREE.Group();
  bodyGroup.add(exteriorRoofGroup);

  // 1. Compound-Curved Lofted Hypercar Lower Body Hull
  const bodyHullGeo = createLoftedBodyHull();
  const bodyHull = new THREE.Mesh(bodyHullGeo, paintMat);
  bodyHull.castShadow = true;
  bodyHull.receiveShadow = true;
  bodyGroup.add(bodyHull);
  disposables.push(bodyHullGeo);

  // 2. Sculpted Flared Wheel Arch Lips & Dark Inner Wheel Well Liners
  const frontArchLipGeo = new THREE.TorusGeometry(0.415, 0.044, 14, 32, Math.PI * 1.18);
  const rearArchLipGeo = new THREE.TorusGeometry(0.428, 0.048, 14, 32, Math.PI * 1.18);
  const frontWellGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.28, 22);
  frontWellGeo.rotateZ(Math.PI / 2);
  const rearWellGeo = new THREE.CylinderGeometry(0.40, 0.40, 0.32, 22);
  rearWellGeo.rotateZ(Math.PI / 2);

  const archSpecs = [
    { x:  0.86, y: 0.36, z:  1.34, isFront: true },
    { x: -0.86, y: 0.36, z:  1.34, isFront: true },
    { x:  0.89, y: 0.37, z: -1.30, isFront: false },
    { x: -0.89, y: 0.37, z: -1.30, isFront: false },
  ];
  for (const a of archSpecs) {
    const lip = new THREE.Mesh(a.isFront ? frontArchLipGeo : rearArchLipGeo, paintMat);
    lip.position.set(a.x + Math.sign(a.x) * 0.11, a.y, a.z);
    lip.rotation.order = 'YXZ';
    lip.rotation.y = Math.PI / 2;
    lip.rotation.z = -Math.PI * 0.09;
    lip.scale.set(1.03, 1.0, 0.86);
    lip.castShadow = true;
    lip.receiveShadow = true;
    bodyGroup.add(lip);

    const liner = new THREE.Mesh(a.isFront ? frontWellGeo : rearWellGeo, matteInteriorMat);
    liner.position.set(a.x - Math.sign(a.x) * 0.14, a.y + 0.02, a.z);
    bodyGroup.add(liner);
  }
  disposables.push(frontArchLipGeo, rearArchLipGeo, frontWellGeo, rearWellGeo);

  // 3. Curved Clamshell Hood Aero Scoops, Fender Louvers & Recessed Eye-Socket LED Headlights
  const scoopShape = new THREE.Shape();
  scoopShape.moveTo(-0.08, -0.26);
  scoopShape.quadraticCurveTo(0.11, -0.20, 0.10, 0.18);
  scoopShape.quadraticCurveTo(0.02, 0.28, -0.07, 0.22);
  scoopShape.quadraticCurveTo(-0.11, 0.02, -0.08, -0.26);
  const hoodScoopGeo = new THREE.ExtrudeGeometry(scoopShape, {
    depth: 0.022,
    curveSegments: 24,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  hoodScoopGeo.rotateX(Math.PI / 2);

  const ventShape = new THREE.Shape();
  ventShape.moveTo(-0.045, -0.12);
  ventShape.quadraticCurveTo(0.055, -0.08, 0.048, 0.12);
  ventShape.quadraticCurveTo(0.0, 0.14, -0.045, 0.10);
  ventShape.closePath();
  const fenderVentGeo = new THREE.ExtrudeGeometry(ventShape, {
    depth: 0.016,
    curveSegments: 20,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  fenderVentGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1]) {
    const scoop = new THREE.Mesh(hoodScoopGeo, meshGrilleMat);
    scoop.position.set(side * 0.42, 0.56, 1.50);
    scoop.rotation.set(0.22, side * 0.14, 0);
    bodyGroup.add(scoop);

    const fenderVent = new THREE.Mesh(fenderVentGeo, glossBlackMat);
    fenderVent.position.set(side * 0.78, 0.785, 1.48);
    fenderVent.rotation.set(0.16, side * 0.1, side * -0.18);
    bodyGroup.add(fenderVent);

    const socketGeo = new THREE.SphereGeometry(0.17, 16, 10);
    socketGeo.scale(1.25, 0.42, 1.8);
    const socket = new THREE.Mesh(socketGeo, glossBlackMat);
    socket.position.set(side * 0.65, 0.48, 1.94);
    socket.rotation.set(0.24, side * 0.26, 0);
    bodyGroup.add(socket);

    const drlCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.48, 0.45, 2.13),
      new THREE.Vector3(side * 0.66, 0.47, 2.02),
      new THREE.Vector3(side * 0.81, 0.53, 1.84),
    ]);
    const drlGeo = new THREE.TubeGeometry(drlCurve, 14, 0.015, 8, false);
    bodyGroup.add(new THREE.Mesh(drlGeo, headlightMat));
    disposables.push(socketGeo, drlGeo);
  }
  disposables.push(hoodScoopGeo, fenderVentGeo);

  // 4. Aggressive Curved Carbon Front Splitter & Contoured Lower Intake
  const splitterShape = new THREE.Shape();
  splitterShape.moveTo(-0.88, -0.16);
  splitterShape.quadraticCurveTo(0, 0.30, 0.88, -0.16);
  splitterShape.quadraticCurveTo(0.86, -0.34, 0.72, -0.36);
  splitterShape.quadraticCurveTo(0, -0.28, -0.72, -0.36);
  splitterShape.quadraticCurveTo(-0.86, -0.34, -0.88, -0.16);
  const splitterGeo = new THREE.ExtrudeGeometry(splitterShape, {
    depth: 0.04,
    curveSegments: 28,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  splitterGeo.rotateX(Math.PI / 2);
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.20, 2.06);
  splitter.castShadow = true;
  bodyGroup.add(splitter);

  const frontIntakeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.58, 0.27, 2.12),
    new THREE.Vector3( 0.0,  0.27, 2.215),
    new THREE.Vector3( 0.58, 0.27, 2.12),
  ]);
  const frontIntakeGeo = createEllipticalTube(frontIntakeCurve, 16, 0.045, 0.068, 10);
  bodyGroup.add(new THREE.Mesh(frontIntakeGeo, meshGrilleMat));
  disposables.push(splitterGeo, frontIntakeGeo);

  // 5. Flowing Carbon Side Sills, Deep Dihedral Side Intakes & Teardrop Side Mirrors (NO origin-scale!)
  for (const side of [-1, 1]) {
    const sillCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.85, 0.22,  0.90),
      new THREE.Vector3(side * 0.87, 0.205, 0.15),
      new THREE.Vector3(side * 0.88, 0.22, -0.58),
      new THREE.Vector3(side * 0.90, 0.34, -0.92),
    ]);
    const sillGeo = createEllipticalTube(sillCurve, 22, 0.056, 0.036, 10);
    const sill = new THREE.Mesh(sillGeo, carbonMat);
    sill.castShadow = true;
    bodyGroup.add(sill);

    // Sculpted side air intake recessed cleanly into the rear haunch flank
    const intakeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.82, 0.43,  0.18),
      new THREE.Vector3(side * 0.84, 0.48, -0.45),
      new THREE.Vector3(side * 0.91, 0.59, -0.85),
    ]);
    const intakeGeo = createEllipticalTube(intakeCurve, 16, 0.046, 0.115, 10);
    bodyGroup.add(new THREE.Mesh(intakeGeo, meshGrilleMat));

    // Sculpted teardrop side mirror on slim sweeping stalk
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.85, 0.72, 0.56),
      new THREE.Vector3(side * 0.99, 0.82, 0.52),
      new THREE.Vector3(side * 1.06, 0.845, 0.50),
    ]);
    const stalkGeo = new THREE.TubeGeometry(stalkCurve, 12, 0.015, 8, false);
    bodyGroup.add(new THREE.Mesh(stalkGeo, glossBlackMat));

    const mirrorGeo = new THREE.SphereGeometry(0.088, 16, 12);
    mirrorGeo.scale(1.22, 0.52, 0.84);
    const mirror = new THREE.Mesh(mirrorGeo, paintMat);
    mirror.position.set(side * 1.08, 0.85, 0.49);
    mirror.rotation.y = side * -0.22;
    mirror.castShadow = true;
    bodyGroup.add(mirror);

    disposables.push(sillGeo, intakeGeo, stalkGeo, mirrorGeo);
  }

  // 6. Sculpted Teardrop Panoramic Glasshouse, Gloss-Black Roof Spine & Flying Buttresses (all exact coords!)
  const canopyGeo = createTeardropCanopyGeometry();
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  exteriorRoofGroup.add(canopyMesh);

  const roofCapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.075, -0.58),
    new THREE.Vector3(0, 1.158, -0.18),
    new THREE.Vector3(0, 1.132,  0.16),
    new THREE.Vector3(0, 1.055,  0.39),
  ]);
  const roofCapGeo = createEllipticalTube(roofCapCurve, 20, 0.43, 0.042, 14);
  const roofCap = new THREE.Mesh(roofCapGeo, glossBlackMat);
  roofCap.castShadow = true;
  exteriorRoofGroup.add(roofCap);

  for (const side of [-1, 1]) {
    const aPillarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.62, 0.66, 0.90),
      new THREE.Vector3(side * 0.67, 0.94, 0.52),
      new THREE.Vector3(side * 0.58, 1.12, 0.16),
      new THREE.Vector3(side * 0.54, 1.14, -0.22),
    ]);
    const aPillarGeo = new THREE.TubeGeometry(aPillarCurve, 18, 0.025, 10, false);
    const aPillar = new THREE.Mesh(aPillarGeo, glossBlackMat);
    aPillar.castShadow = true;
    exteriorRoofGroup.add(aPillar);

    // Sculpted sweeping flying-buttress C-pillar hugging the rear deck haunches
    const buttressCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.53, 1.135, -0.22),
      new THREE.Vector3(side * 0.54, 1.045, -0.78),
      new THREE.Vector3(side * 0.61, 0.90,  -1.28),
      new THREE.Vector3(side * 0.66, 0.80,  -1.68),
    ]);
    const buttressGeo = createEllipticalTube(buttressCurve, 20, 0.052, 0.036, 12);
    const buttress = new THREE.Mesh(buttressGeo, paintMat);
    buttress.castShadow = true;
    exteriorRoofGroup.add(buttress);

    const beltCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.66, 0.68, 0.82),
      new THREE.Vector3(side * 0.73, 0.76, 0.18),
      new THREE.Vector3(side * 0.71, 0.79, -0.58),
      new THREE.Vector3(side * 0.53, 0.82, -1.06),
    ]);
    const beltGeo = new THREE.TubeGeometry(beltCurve, 16, 0.018, 8, false);
    exteriorRoofGroup.add(new THREE.Mesh(beltGeo, glossBlackMat));

    disposables.push(aPillarGeo, buttressGeo, beltGeo);
  }
  disposables.push(canopyGeo, roofCapGeo);

  // 7. Rear Engine Bay Cooling Louver Vent (teardrop honeycomb opening + slim beveled slats)
  const engineVentGeo = new THREE.CylinderGeometry(0.32, 0.37, 0.04, 24);
  engineVentGeo.scale(1.1, 1.0, 1.45);
  const engineVent = new THREE.Mesh(engineVentGeo, meshGrilleMat);
  engineVent.position.set(0, 0.79, -1.42);
  engineVent.rotation.x = 0.06;
  bodyGroup.add(engineVent);

  const slatCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.27, 0, 0),
    new THREE.Vector3( 0.0,  0.008, -0.02),
    new THREE.Vector3( 0.27, 0, 0),
  ]);
  const slatGeo = createEllipticalTube(slatCurve, 12, 0.016, 0.009, 6);
  for (let s = 0; s < 5; s++) {
    const slat = new THREE.Mesh(slatGeo, glossBlackMat);
    slat.position.set(0, 0.818 - s * 0.005, -1.24 - s * 0.09);
    bodyGroup.add(slat);
  }
  disposables.push(engineVentGeo, slatGeo);

  // 8. Rear Spoiler Styles (Active GT Wing, Carbon Ducktail, Twin-Pylon Track Wing)
  const gtWingGroup = new THREE.Group();
  const ducktailGroup = new THREE.Group();
  const twinPylonGroup = new THREE.Group();
  ducktailGroup.visible = false;
  twinPylonGroup.visible = false;
  bodyGroup.add(gtWingGroup, ducktailGroup, twinPylonGroup);

  // 8a. Active Curved Airfoil Rear Wing (Default)
  const wingBladeGeo = createCurvedWingBladeGeometry();
  const wingBlade = new THREE.Mesh(wingBladeGeo, paintMat);
  wingBlade.position.set(0, 0.995, -1.96);
  wingBlade.rotation.x = 0.14;
  wingBlade.castShadow = true;
  wingBlade.receiveShadow = true;

  const wingCarbonUnderGeo = wingBladeGeo.clone();
  const wingCarbonUnder = new THREE.Mesh(wingCarbonUnderGeo, carbonMat);
  wingCarbonUnder.position.set(0, 0.985, -1.958);
  wingCarbonUnder.rotation.x = 0.14;
  wingCarbonUnder.scale.set(0.98, 0.65, 0.96);

  const endplateShape = new THREE.Shape();
  endplateShape.moveTo(-0.22, -0.05);
  endplateShape.quadraticCurveTo(0.02, -0.08, 0.24, -0.01);
  endplateShape.quadraticCurveTo(0.20, 0.06, -0.16, 0.05);
  endplateShape.closePath();
  const endplateGeo = new THREE.ExtrudeGeometry(endplateShape, {
    depth: 0.026,
    curveSegments: 24,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  endplateGeo.rotateY(Math.PI / 2);

  for (const side of [-1, 1]) {
    const ep = new THREE.Mesh(endplateGeo, paintMat);
    ep.position.set(side * 0.80, 0.94, -2.04);
    ep.rotation.x = 0.12;
    ep.rotation.z = side * -0.18;
    ep.castShadow = true;
    gtWingGroup.add(ep);

    // Properly positioned slim airfoil wing strut (no origin-scale Z shift!)
    const strutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.34, 0.77, -1.80),
      new THREE.Vector3(side * 0.34, 0.89, -1.87),
      new THREE.Vector3(side * 0.34, 0.99, -1.94),
    ]);
    const strutGeo = createEllipticalTube(strutCurve, 12, 0.016, 0.044, 8);
    const strut = new THREE.Mesh(strutGeo, glossBlackMat);
    strut.castShadow = true;
    gtWingGroup.add(strut);
    disposables.push(strutGeo);
  }
  gtWingGroup.add(wingBlade, wingCarbonUnder);
  disposables.push(wingBladeGeo, wingCarbonUnderGeo, endplateGeo);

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

  // 9. Contoured Rear Fascia, Curved Crimson LED Taillight Blades (#ff1e1e), Recessed Twin Titanium Exhausts
  const rearFasciaGeo = createCurvedRearFasciaGeometry();
  const rearFascia = new THREE.Mesh(rearFasciaGeo, exhaustRecessMat);
  bodyGroup.add(rearFascia);
  disposables.push(rearFasciaGeo);

  // Full sweeping crimson LED taillight blade across rear curve
  const fullTlCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.88, 0.692, -1.99),
    new THREE.Vector3(-0.74, 0.678, -2.115),
    new THREE.Vector3(-0.46, 0.658, -2.202),
    new THREE.Vector3( 0.00, 0.650, -2.222),
    new THREE.Vector3( 0.46, 0.658, -2.202),
    new THREE.Vector3( 0.74, 0.678, -2.115),
    new THREE.Vector3( 0.88, 0.692, -1.99),
  ]);
  const centerTlGeo = new THREE.TubeGeometry(fullTlCurve, 32, 0.014, 10, false);
  bodyGroup.add(new THREE.Mesh(centerTlGeo, taillightMat));
  disposables.push(centerTlGeo);

  for (const side of [-1, 1]) {
    const tlCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.28, 0.654, -2.215),
      new THREE.Vector3(side * 0.56, 0.668, -2.192),
      new THREE.Vector3(side * 0.78, 0.690, -2.105),
      new THREE.Vector3(side * 0.89, 0.704, -1.985),
    ]);
    const tlGeo = new THREE.TubeGeometry(tlCurve, 22, 0.024, 10, false);
    bodyGroup.add(new THREE.Mesh(tlGeo, taillightMat));

    const lowTlCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.34, 0.528, -2.19),
      new THREE.Vector3(side * 0.60, 0.532, -2.155),
    ]);
    const lowTlGeo = new THREE.TubeGeometry(lowTlCurve, 12, 0.01, 8, false);
    bodyGroup.add(new THREE.Mesh(lowTlGeo, taillightMat));

    const pocketCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.33, 0.635, -2.18),
      new THREE.Vector3(side * 0.74, 0.66, -2.10),
      new THREE.Vector3(side * 0.82, 0.555, -2.05),
      new THREE.Vector3(side * 0.43, 0.535, -2.16),
    ], true);
    const pocketGeo = new THREE.TubeGeometry(pocketCurve, 20, 0.015, 8, true);
    bodyGroup.add(new THREE.Mesh(pocketGeo, glossBlackMat));

    disposables.push(tlGeo, lowTlGeo, pocketGeo);
  }

  // Recessed twin titanium exhaust pipes built via LatheGeometry (clean beveled thin wall)
  const pipeProfile = [
    new THREE.Vector2(0.050, -0.14),
    new THREE.Vector2(0.050,  0.0),
    new THREE.Vector2(0.058,  0.008),
    new THREE.Vector2(0.064,  0.0),
    new THREE.Vector2(0.064, -0.14),
  ];
  const pipeLatheGeo = new THREE.LatheGeometry(pipeProfile, 26);
  pipeLatheGeo.rotateX(-Math.PI / 2);
  const pipeBoreGeo = new THREE.CylinderGeometry(0.049, 0.049, 0.14, 20);
  pipeBoreGeo.rotateX(Math.PI / 2);

  const exhaustSpriteMat = new THREE.SpriteMaterial({
    map: textures.exhaustFlameMap,
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  disposables.push(pipeLatheGeo, pipeBoreGeo, exhaustSpriteMat);

  const nitroFlames: THREE.Sprite[] = [];
  for (const px of [-0.185, 0.185]) {
    const pipe = new THREE.Mesh(pipeLatheGeo, titaniumMat);
    pipe.position.set(px, 0.612, -2.192);
    const bore = new THREE.Mesh(pipeBoreGeo, matteInteriorMat);
    bore.position.set(px, 0.612, -2.125);
    bodyGroup.add(pipe, bore);

    const glowSprite = new THREE.Sprite(exhaustSpriteMat);
    glowSprite.position.set(px, 0.612, -2.255);
    glowSprite.scale.set(0.30, 0.30, 1);
    glowSprite.visible = false;
    bodyGroup.add(glowSprite);
    nitroFlames.push(glowSprite);
  }

  // Sleek dark matte carbon-fiber rear diffuser (#121417, roughness: 0.7) tucked cleanly underneath
  const diffShape = new THREE.Shape();
  diffShape.moveTo(-0.68, -0.055);
  diffShape.quadraticCurveTo(0, -0.085, 0.68, -0.055);
  diffShape.quadraticCurveTo(0.64, 0.075, 0.56, 0.085);
  diffShape.quadraticCurveTo(0, 0.11, -0.56, 0.085);
  diffShape.quadraticCurveTo(-0.64, 0.075, -0.68, -0.055);
  const diffBaseGeo = new THREE.ExtrudeGeometry(diffShape, {
    depth: 0.14,
    curveSegments: 28,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  const diffBase = new THREE.Mesh(diffBaseGeo, diffuserMat);
  diffBase.position.set(0, 0.34, -2.09);
  diffBase.rotation.x = 0.22;
  bodyGroup.add(diffBase);

  // Slim tapered vertical aerodynamic strakes tucked flush inside the diffuser channel
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0.0);
  finShape.quadraticCurveTo(0.14, -0.01, 0.22, 0.06);
  finShape.lineTo(0.20, 0.15);
  finShape.quadraticCurveTo(0.08, 0.14, 0, 0.08);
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
  for (const fx of [-0.46, -0.18, 0.18, 0.46]) {
    const fin = new THREE.Mesh(diffFinGeo, diffuserMat);
    fin.position.set(fx, 0.26, -2.00);
    bodyGroup.add(fin);
  }
  disposables.push(diffBaseGeo, diffFinGeo);

  // 10. Forged Multi-Spoke Alloy Wheels, Lathe Tires, Metallic Brake Discs & Red Calipers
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
    color: 0x16191f,
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 0.35,
  });

  const alloyRimMat = new THREE.MeshPhysicalMaterial({
    color: 0x7b8594,
    metalness: 0.94,
    roughness: 0.18,
    clearcoat: 0.55,
    envMapIntensity: 1.45,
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

  // Curved sport brake caliper housing (no sharp brick edges!)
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
    color: 0xdc2626,
    metalness: 0.55,
    roughness: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });

  disposables.push(
    tireLatheGeo,
    tireMat,
    alloyRimMat,
    barrelGeo,
    rimLipGeo,
    hubCapGeo,
    ySpokeGeo,
    discGeo,
    caliperGeo,
    caliperMat
  );

  const wheelCoords: Array<{ x: number; y: number; z: number; scale: number; widthScale: number; isFront: boolean }> = [
    { x:  0.89, y: 0.36, z:  1.34, scale: 0.99, widthScale: 0.96, isFront: true },
    { x: -0.89, y: 0.36, z:  1.34, scale: 0.99, widthScale: 0.96, isFront: true },
    { x:  0.92, y: 0.37, z: -1.30, scale: 1.03, widthScale: 1.12, isFront: false },
    { x: -0.92, y: 0.37, z: -1.30, scale: 1.03, widthScale: 1.12, isFront: false },
  ];

  for (const wc of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wc.y, wc.z);
    const outSign = Math.sign(wc.x);

    const wheel = new THREE.Group();
    wheel.scale.set(wc.widthScale, wc.scale, wc.scale);

    const tire = new THREE.Mesh(tireLatheGeo, tireMat);
    tire.castShadow = true;
    const barrel = new THREE.Mesh(barrelGeo, alloyRimMat);
    const outerLip = new THREE.Mesh(rimLipGeo, alloyRimMat);
    outerLip.position.x = outSign * 0.115;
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
    wheel.add(tire, barrel, outerLip, hubCap, disc);

    // Fixed red caliper hugging rotor arc
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.x = outSign * 0.04;
    if (wc.isFront) caliper.rotation.x = Math.PI;
    pivot.add(wheel, caliper);
    root.add(pivot);

    wheelMeshes.push(wheel);
    if (wc.isFront) {
      frontWheelPivots.push(pivot);
    }
  }

  // 11. Contoured Interior Visible Through Panoramic Glass
  const seatGeo = createRacingSeatGeometry();
  const cushionGeo = new THREE.CylinderGeometry(0.19, 0.21, 0.36, 16);
  cushionGeo.rotateX(Math.PI / 2);
  cushionGeo.scale(1.05, 0.26, 1.0);
  for (const sx of [-0.31, 0.31]) {
    const back = new THREE.Mesh(seatGeo, matteInteriorMat);
    back.position.set(sx, 0.50, -0.34);
    back.rotation.x = -0.24;
    const cushion = new THREE.Mesh(cushionGeo, matteInteriorMat);
    cushion.position.set(sx, 0.48, -0.06);
    bodyGroup.add(back, cushion);
  }
  const consoleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.52, -0.34),
    new THREE.Vector3(0, 0.56,  0.14),
    new THREE.Vector3(0, 0.62,  0.54),
  ]);
  const consoleGeo = createEllipticalTube(consoleCurve, 12, 0.095, 0.09, 10);
  bodyGroup.add(new THREE.Mesh(consoleGeo, glossBlackMat));
  disposables.push(seatGeo, cushionGeo, consoleGeo);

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

    bodyGroup.add(cockpitGroup);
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

  const setCockpitMode = (enabled: boolean) => {
    exteriorRoofGroup.visible = !enabled;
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
    cockpitGroup,
    steeringWheel,
    dashCanvas,
    dashCtx,
    dashTexture,
    setCockpitMode,
    setCustomization,
    updateCockpitDash,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
