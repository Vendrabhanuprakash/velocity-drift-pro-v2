import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CarId } from '../types/racing';

export interface DriverSeatProfile {
  /** Driver X offset inside chassisGroup (positive = left side facing +Z). */
  seatX: number;
  /** Pelvis anchor Y inside chassisGroup (flush on bucket seat pocket). */
  pelvisY: number;
  /** Pelvis anchor Z inside chassisGroup. */
  pelvisZ: number;
  /** Uniform character scale calibrated so helmet clears canopy roof with headroom. */
  scale: number;
  /** Base spine pitch (rad; + leans forward toward wheel, - leans back). */
  torsoPitch: number;
  /** Base hip flexion pitch for seated thighs (rad). */
  thighPitch: number;
  /** Base knee flexion angle (rad). */
  kneeBend: number;
  /** Steering wheel center inside chassisGroup (must match exterior wheel!). */
  wheelPos: [number, number, number];
  /** Steering wheel rim radius (m). */
  wheelRadius: number;
  /** Steering wheel tilt X rotation (rad). */
  wheelTiltX: number;
  /** Optional canopy ceiling Y at driver head (used in verification tests). */
  roofCeilingY: number;
  /** Door X clearance bound (|x| must stay inside). */
  doorInnerX: number;
  /** Dashboard rear face Z bound (head/hands stay behind). */
  dashRearZ: number;
}

/**
 * Calibrated per-car seating & steering-wheel reach profiles for all 8 playable cars.
 * Every coordinate is in the car's `chassisGroup` local frame (car faces +Z, driver on +X).
 */
export const DRIVER_SEAT_PROFILES: Record<CarId, DriverSeatProfile> = {
  veloce_s7: {
    seatX: 0.31,
    pelvisY: 0.445,
    pelvisZ: -0.105,
    scale: 0.69,
    torsoPitch: 0.11,
    thighPitch: -1.32,
    kneeBend: 1.38,
    wheelPos: [0.31, 0.72, 0.21],
    wheelRadius: 0.115,
    wheelTiltX: 0.28,
    roofCeilingY: 1.12,
    doorInnerX: 0.66,
    dashRearZ: 0.50,
  },
  vortex_r35: {
    seatX: 0.32,
    pelvisY: 0.50,
    pelvisZ: -0.10,
    scale: 0.74,
    torsoPitch: 0.10,
    thighPitch: -1.30,
    kneeBend: 1.34,
    wheelPos: [0.32, 0.79, 0.23],
    wheelRadius: 0.115,
    wheelTiltX: 0.26,
    roofCeilingY: 1.26,
    doorInnerX: 0.72,
    dashRearZ: 0.44,
  },
  apex_gt9: {
    seatX: 0.32,
    pelvisY: 0.48,
    pelvisZ: -0.115,
    scale: 0.73,
    torsoPitch: 0.10,
    thighPitch: -1.31,
    kneeBend: 1.36,
    wheelPos: [0.32, 0.77, 0.21],
    wheelRadius: 0.115,
    wheelTiltX: 0.26,
    roofCeilingY: 1.23,
    doorInnerX: 0.70,
    dashRearZ: 0.42,
  },
  titan_v8: {
    seatX: 0.32,
    pelvisY: 0.50,
    pelvisZ: -0.20,
    scale: 0.74,
    torsoPitch: 0.11,
    thighPitch: -1.28,
    kneeBend: 1.32,
    wheelPos: [0.32, 0.78, 0.13],
    wheelRadius: 0.115,
    wheelTiltX: 0.26,
    roofCeilingY: 1.25,
    doorInnerX: 0.72,
    dashRearZ: 0.26,
  },
  sakura_rz: {
    seatX: 0.32,
    pelvisY: 0.48,
    pelvisZ: -0.145,
    scale: 0.72,
    torsoPitch: 0.11,
    thighPitch: -1.30,
    kneeBend: 1.36,
    wheelPos: [0.32, 0.76, 0.18],
    wheelRadius: 0.115,
    wheelTiltX: 0.26,
    roofCeilingY: 1.21,
    doorInnerX: 0.68,
    dashRearZ: 0.34,
  },
  stallion_500: {
    seatX: 0.32,
    pelvisY: 0.495,
    pelvisZ: -0.18,
    scale: 0.73,
    torsoPitch: 0.11,
    thighPitch: -1.29,
    kneeBend: 1.34,
    wheelPos: [0.32, 0.775, 0.15],
    wheelRadius: 0.115,
    wheelTiltX: 0.26,
    roofCeilingY: 1.24,
    doorInnerX: 0.70,
    dashRearZ: 0.28,
  },
  vector_tr: {
    seatX: 0.32,
    pelvisY: 0.54,
    pelvisZ: -0.045,
    scale: 0.76,
    torsoPitch: 0.09,
    thighPitch: -1.26,
    kneeBend: 1.30,
    wheelPos: [0.32, 0.84, 0.29],
    wheelRadius: 0.115,
    wheelTiltX: 0.26,
    roofCeilingY: 1.37,
    doorInnerX: 0.72,
    dashRearZ: 0.44,
  },
  solstice_rf: {
    seatX: 0.32,
    pelvisY: 0.47,
    pelvisZ: -0.205,
    scale: 0.71,
    torsoPitch: 0.11,
    thighPitch: -1.32,
    kneeBend: 1.38,
    wheelPos: [0.32, 0.75, 0.115],
    wheelRadius: 0.115,
    wheelTiltX: 0.26,
    roofCeilingY: 1.20,
    doorInnerX: 0.64,
    dashRearZ: 0.24,
  },
};

export interface DriverMotionInput {
  /** Current car steering input/angle in radians (positive = turning left). */
  steerAngle: number;
  /** Forward longitudinal acceleration normalized roughly to [-1, +1] (+accel, -brake). */
  longitudinalG: number;
  /** Lateral cornering/drift G normalized roughly to [-1, +1]. */
  lateralG: number;
  /** Active drift intensity [0, 1]. */
  driftFactor: number;
  /** Elapsed time in seconds for idle breathing micro-motion. */
  elapsedSec: number;
  /** Fixed frame delta seconds. */
  dt: number;
  /** True when the car is stationary in the Garage showroom. */
  isShowroom?: boolean;
}

export interface RacingDriverHandle {
  /** Root anchor attached inside the car's chassisGroup. */
  group: THREE.Group;
  /** Live update driven every frame from game engine or showroom loop. */
  update: (motion: DriverMotionInput) => void;
  /** Trigger a brief damped torso/head jolt on collision or heavy landing. */
  triggerImpact: (intensity: number) => void;
  /** Toggle visibility (hidden during cockpit/hood views). */
  setVisible: (visible: boolean) => void;
  /** True once the rigged GLB has finished hydrating into the group. */
  isReady: () => boolean;
  /** Detach & stop future async hydration. */
  dispose: () => void;
}

interface SharedDriverAssets {
  templateRoot: THREE.Object3D;
  suitMaterial: THREE.MeshStandardMaterial;
  helmetShellGeo: THREE.BufferGeometry;
  helmetShellMat: THREE.MeshPhysicalMaterial;
  helmetVisorGeo: THREE.BufferGeometry;
  helmetVisorMat: THREE.MeshPhysicalMaterial;
  helmetPodGeo: THREE.BufferGeometry;
  helmetPodMat: THREE.MeshStandardMaterial;
  helmetNeckGeo: THREE.BufferGeometry;
  helmetNeckMat: THREE.MeshStandardMaterial;
  hansGeo: THREE.BufferGeometry;
  hansMat: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
}

let sharedAssetsPromise: Promise<SharedDriverAssets> | null = null;
let cachedSharedAssets: SharedDriverAssets | null = null;

// Pre-allocated scratch math helpers (zero GC in render loop)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _vE = new THREE.Vector3();
const _vF = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _vRight = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qC = new THREE.Quaternion();
const _qParentInv = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _mat4 = new THREE.Matrix4();
const _basisMat = new THREE.Matrix4();

/** Procedural woven Nomex fabric micro-bump texture for authentic white racing suit texture. */
function createSuitFabricTextures(): { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Fine diagonal Nomex twill weave + quilted vertical seam ribbing
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const twill = ((x + y) & 4) ? 14 : -10;
      const cross = ((x - y + 512) & 6) === 0 ? -8 : 0;
      const val = 128 + twill + cross;
      bCtx.fillStyle = `rgb(${val},${val},${val})`;
      bCtx.fillRect(x, y, 2, 2);
    }
  }
  // Subtle tailored quilted stitching bands
  bCtx.strokeStyle = 'rgba(72,72,72,0.55)';
  bCtx.lineWidth = 1.5;
  for (let sx = 32; sx < size; sx += 64) {
    bCtx.setLineDash([5, 3]);
    bCtx.beginPath();
    bCtx.moveTo(sx, 0);
    bCtx.lineTo(sx, size);
    bCtx.stroke();
  }
  bCtx.setLineDash([]);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#c8c8c8'; // matte Nomex (~0.78 roughness)
  rCtx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const v = 192 + (((x * 13 + y * 29) & 15) - 7);
      rCtx.fillStyle = `rgb(${v},${v},${v})`;
      rCtx.fillRect(x, y, 4, 4);
    }
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 6);
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 6);
  roughnessMap.anisotropy = 4;

  return { bumpMap, roughnessMap };
}

/**
 * High-detail procedural livery texture for the black full-face helmet matching the
 * reference design: glossy obsidian-black shell, crisp white brow strip, fine silver-white
 * aerodynamic contour pinstripes, and recessed chin vent louvers.
 */
function createHelmetLiveryTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich metallic charcoal-obsidian base
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#18202c');
  grad.addColorStop(0.45, '#0f141e');
  grad.addColorStop(1.0, '#090d14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle woven carbon micro-sheen
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let y = 0; y < h; y += 6) {
    for (let x = (y % 12 === 0 ? 0 : 3); x < w; x += 6) {
      ctx.fillRect(x, y, 3, 2);
    }
  }

  // UV layout: u = 0.5 is front (+Z), v = 0 is top crown, v = 1 is bottom neck
  // Fine silver-white aerodynamic contour pinstripes sweeping across crown and cheeks
  ctx.strokeStyle = 'rgba(220, 228, 240, 0.72)';
  ctx.lineWidth = 2.0;
  for (const rOff of [42, 74, 108]) {
    ctx.beginPath();
    ctx.moveTo(0, rOff);
    ctx.bezierCurveTo(w * 0.25, rOff + 22, w * 0.75, rOff + 22, w, rOff);
    ctx.stroke();
  }
  // Swept side aero stripes curving around temples toward rear spoiler
  for (const side of [-1, 1]) {
    const cx = w * 0.5;
    for (const dx of [30, 56, 86]) {
      ctx.strokeStyle = dx === 30 ? 'rgba(235, 242, 250, 0.85)' : 'rgba(205, 218, 232, 0.55)';
      ctx.lineWidth = dx === 30 ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + side * dx, 18);
      ctx.quadraticCurveTo(cx + side * (dx + 68), 120, cx + side * (dx + 104), 210);
      ctx.quadraticCurveTo(cx + side * (dx + 115), 295, cx + side * (dx + 72), 390);
      ctx.stroke();
    }
  }

  // Crisp white horizontal brow band directly above visor (exact signature of reference!)
  ctx.fillStyle = '#e7edf5';
  ctx.beginPath();
  ctx.moveTo(w * 0.27, 178);
  ctx.quadraticCurveTo(w * 0.5, 166, w * 0.73, 178);
  ctx.lineTo(w * 0.73, 212);
  ctx.quadraticCurveTo(w * 0.5, 200, w * 0.27, 212);
  ctx.closePath();
  ctx.fill();

  // Dark inner eyeport recess band
  ctx.fillStyle = '#070a10';
  ctx.beginPath();
  ctx.moveTo(w * 0.24, 210);
  ctx.quadraticCurveTo(w * 0.5, 198, w * 0.76, 210);
  ctx.lineTo(w * 0.75, 294);
  ctx.quadraticCurveTo(w * 0.5, 306, w * 0.25, 294);
  ctx.closePath();
  ctx.fill();

  // Chin bar fine silver-white contour lines + recessed air intake vent
  ctx.strokeStyle = 'rgba(220, 228, 240, 0.75)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(w * 0.30, 316);
  ctx.quadraticCurveTo(w * 0.5, 330, w * 0.70, 316);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w * 0.34, 396);
  ctx.quadraticCurveTo(w * 0.5, 412, w * 0.66, 396);
  ctx.stroke();

  // Recessed front chin vent louver
  ctx.fillStyle = '#05070b';
  ctx.beginPath();
  ctx.roundRect(w * 0.415, 342, w * 0.17, 28, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(130, 148, 170, 0.4)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) {
    const vy = 349 + i * 7;
    ctx.beginPath();
    ctx.moveTo(w * 0.425, vy);
    ctx.lineTo(w * 0.575, vy);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds a sculpted aerodynamic full-face racing helmet shell (local +Z forward, origin at neck base).
 * Distinct crown dome, tapered jaw/chin bar, brow shelf, and rear aero ducktail spoiler.
 */
function createRacingHelmetGeometry(): THREE.BufferGeometry {
  const latSteps = 22;
  const lonSteps = 32;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= latSteps; iy++) {
    const v = iy / latSteps; // 0 = crown top, 1 = bottom neck opening
    const phi = v * Math.PI * 0.88; // stop cleanly at neck skirt opening
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    for (let ix = 0; ix <= lonSteps; ix++) {
      const u = ix / lonSteps; // 0.5 = front (+Z)
      const theta = (u - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Base anatomical oval helmet dimensions (in unscaled character meters)
      let rx = 0.122;
      let rz = 0.146;
      const ry = 0.152;

      // Subtle brow ridge & sculpted cheek taper toward lower chin bar
      const chinMask = Math.max(0, (v - 0.45) / 0.55);
      const frontMask = Math.max(0, cosT);
      const backMask = Math.max(0, -cosT);

      // Elongated protective chin bar forward on +Z
      rz += chinMask * frontMask * 0.030 * (1 - Math.abs(v - 0.78) * 1.8);
      // Taper lower cheeks inward cleanly for authentic motorsport full-face silhouette
      rx *= 1 - chinMask * 0.14;
      // Subtle rear aero ducktail flare behind crown
      const spoilerBand = Math.exp(-Math.pow((v - 0.44) / 0.13, 2));
      rz += backMask * spoilerBand * 0.022;
      // Flatten top crown slightly like Snell/FIA aero helmets
      let y = cosP * ry + 0.112;
      if (cosP > 0.75) {
        y -= (cosP - 0.75) * 0.018;
      }

      // Recessed eyeport indentation on front around v = [0.40..0.58]
      const eyeV = Math.exp(-Math.pow((v - 0.49) / 0.085, 2));
      const eyeH = Math.max(0, (cosT - 0.42) / 0.58);
      const eyeIndent = eyeV * eyeH * 0.014;

      const x = sinP * sinT * rx;
      const z = sinP * cosT * rz - eyeIndent * cosT + 0.014;

      positions.push(x, y, z);
      uvs.push(u, 1 - v); // flip so v=0 crown maps to top of canvas
    }
  }

  const stride = lonSteps + 1;
  for (let iy = 0; iy < latSteps; iy++) {
    for (let ix = 0; ix < lonSteps; ix++) {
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

/** Curved wrap-around dark reflective racing visor sitting flush inside the helmet eyeport. */
function createHelmetVisorGeometry(): THREE.BufferGeometry {
  const latSteps = 8;
  const lonSteps = 22;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= latSteps; iy++) {
    const tv = iy / latSteps;
    const v = THREE.MathUtils.lerp(0.395, 0.575, tv);
    const phi = v * Math.PI * 0.88;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    for (let ix = 0; ix <= lonSteps; ix++) {
      const tu = ix / lonSteps;
      const theta = THREE.MathUtils.lerp(-1.12, 1.12, tu);
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      const x = sinP * sinT * 0.1255;
      const z = sinP * cosT * 0.1485 + 0.017;
      const y = cosP * 0.152 + 0.112;
      positions.push(x, y, z);
      uvs.push(tu, 1 - tv);
    }
  }

  const stride = lonSteps + 1;
  for (let iy = 0; iy < latSteps; iy++) {
    for (let ix = 0; ix < lonSteps; ix++) {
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
 * Builds symmetrical curved HANS-style carbon/dark-navy shoulder collar pads matching
 * the driver reference image (`image_71ec2b72.png`).
 */
function createHansCollarGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.04, 0);
  shape.quadraticCurveTo(0, -0.015, 0.04, 0);
  shape.lineTo(0.042, 0.19);
  shape.quadraticCurveTo(0, 0.22, -0.042, 0.19);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.032,
    curveSegments: 12,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/**
 * Preload and cache the single CC0 rigged racing driver GLB + shared materials & geometries.
 * Called once during engine initialization so all 8 cars share the same GPU assets.
 */
export function preloadRacingDriver(): Promise<SharedDriverAssets> {
  if (cachedSharedAssets) return Promise.resolve(cachedSharedAssets);
  if (sharedAssetsPromise) return sharedAssetsPromise;

  const loader = new GLTFLoader();
  const url = `${import.meta.env.BASE_URL}models/racing_driver.glb`;

  sharedAssetsPromise = new Promise<SharedDriverAssets>((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        const { bumpMap, roughnessMap } = createSuitFabricTextures();
        const helmetMap = createHelmetLiveryTexture();

        const suitMaterial = new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.82,
          metalness: 0.05,
          bumpMap,
          bumpScale: 0.008,
          roughnessMap,
          envMapIntensity: 0.65,
        });

        const helmetShellGeo = createRacingHelmetGeometry();
        const helmetShellMat = new THREE.MeshPhysicalMaterial({
          map: helmetMap,
          color: 0xffffff,
          metalness: 0.38,
          roughness: 0.18,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
          envMapIntensity: 1.45,
        });

        const helmetVisorGeo = createHelmetVisorGeometry();
        const helmetVisorMat = new THREE.MeshPhysicalMaterial({
          color: 0x3f628a,
          metalness: 0.92,
          roughness: 0.05,
          clearcoat: 1.0,
          clearcoatRoughness: 0.03,
          reflectivity: 1.0,
          envMapIntensity: 1.9,
          side: THREE.DoubleSide,
        });

        const helmetPodGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.018, 12);
        helmetPodGeo.rotateZ(Math.PI / 2);
        const helmetPodMat = new THREE.MeshStandardMaterial({
          color: 0x202733,
          metalness: 0.72,
          roughness: 0.28,
        });

        const helmetNeckGeo = new THREE.TorusGeometry(0.095, 0.018, 8, 22);
        helmetNeckGeo.rotateX(Math.PI / 2);
        const helmetNeckMat = new THREE.MeshStandardMaterial({
          color: 0x0d1118,
          roughness: 0.88,
          metalness: 0.05,
        });

        const hansGeo = createHansCollarGeometry();
        const hansMat = new THREE.MeshStandardMaterial({
          color: 0x161f2f,
          roughness: 0.56,
          metalness: 0.18,
          envMapIntensity: 0.7,
        });

        gltf.scene.traverse((obj) => {
          if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
            const sm = obj as THREE.SkinnedMesh;
            sm.material = suitMaterial;
            sm.castShadow = false; // driver sits inside glass canopy; avoids extra shadow draw cost on mobile
            sm.receiveShadow = true;
            sm.frustumCulled = false; // prevent bounding-sphere culling when seated pose shifts from T-pose
          }
        });

        cachedSharedAssets = {
          templateRoot: gltf.scene,
          suitMaterial,
          helmetShellGeo,
          helmetShellMat,
          helmetVisorGeo,
          helmetVisorMat,
          helmetPodGeo,
          helmetPodMat,
          helmetNeckGeo,
          helmetNeckMat,
          hansGeo,
          hansMat,
          textures: [bumpMap, roughnessMap, helmetMap],
        };
        resolve(cachedSharedAssets);
      },
      undefined,
      (err) => {
        sharedAssetsPromise = null;
        console.warn('[RacingDriver] Failed to load racing_driver.glb:', err);
        reject(err);
      }
    );
  });

  return sharedAssetsPromise;
}

interface FingerChain {
  bones: THREE.Bone[];
  restQuats: THREE.Quaternion[];
  curlAxis: THREE.Vector3;
}

interface DriverInstance {
  model: THREE.Object3D;
  bones: Record<string, THREE.Bone>;
  restQuat: Record<string, THREE.Quaternion>;
  restLocalDir: Record<string, THREE.Vector3>;
  upperArmLen: number;
  lowerArmLen: number;
  leftFingers: FingerChain[];
  rightFingers: FingerChain[];
  /** Smoothed dynamic motion state. */
  dynPitch: number;
  dynRoll: number;
  dynHeadYaw: number;
  dynHeadRoll: number;
  impactPitch: number;
  impactRoll: number;
  impactPitchVel: number;
  impactRollVel: number;
}

/**
 * Pure helper solving law-of-cosines 2-bone IK in an arbitrary 3D frame.
 * Computes exact elbow world position given shoulder, target wrist, lengths, and pole vector.
 */
export function solveTwoBoneElbow(
  shoulder: THREE.Vector3,
  target: THREE.Vector3,
  upperLen: number,
  lowerLen: number,
  poleHint: THREE.Vector3,
  outElbow: THREE.Vector3
): THREE.Vector3 {
  _vDir.subVectors(target, shoulder);
  const rawDist = _vDir.length();
  const minDist = Math.abs(upperLen - lowerLen) + 0.015;
  const maxDist = upperLen + lowerLen - 0.008;
  const dist = THREE.MathUtils.clamp(rawDist, minDist, maxDist);

  if (rawDist < 1e-5) {
    _vDir.set(0, 0, 1);
  } else {
    _vDir.multiplyScalar(1 / rawDist);
  }

  // Law of cosines for distance along shoulder->target axis to elbow projection
  const cosAngle = THREE.MathUtils.clamp(
    (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist),
    -1,
    1
  );
  const along = upperLen * cosAngle;
  const perp = Math.sqrt(Math.max(0, upperLen * upperLen - along * along));

  // Project poleHint perpendicular to shoulder->target axis
  const proj = poleHint.dot(_vDir);
  _vPole.copy(poleHint).addScaledVector(_vDir, -proj);
  if (_vPole.lengthSq() < 1e-6) {
    _vPole.set(0, -1, 0).addScaledVector(_vDir, -_vDir.y * -1);
  }
  _vPole.normalize();

  return outElbow
    .copy(shoulder)
    .addScaledVector(_vDir, along)
    .addScaledVector(_vPole, perp);
}

/** Rotate a bone so its rest local Y-axis points cleanly along `desiredWorldDir` (zero GC). */
function aimBoneWorldDir(
  bone: THREE.Bone,
  desiredWorldDir: THREE.Vector3,
  twistUpHint?: THREE.Vector3
): void {
  const parent = bone.parent;
  if (!parent) return;

  parent.updateWorldMatrix(true, false);
  parent.getWorldQuaternion(_qParentInv).invert();

  // Convert target direction to bone's parent-local space
  _vC.copy(desiredWorldDir).normalize().applyQuaternion(_qParentInv);

  if (twistUpHint) {
    // Build orthonormal basis with local +Y = _vC and +Z biased toward twistUpHint
    _vD.copy(twistUpHint).applyQuaternion(_qParentInv);
    _vRight.crossVectors(_vC, _vD);
    if (_vRight.lengthSq() < 1e-5) {
      _qA.setFromUnitVectors(_vUp, _vC);
      bone.quaternion.copy(_qA);
      return;
    }
    _vRight.normalize();
    _vD.crossVectors(_vRight, _vC).normalize();
    _basisMat.makeBasis(_vRight, _vC, _vD);
    bone.quaternion.setFromRotationMatrix(_basisMat);
  } else {
    _qA.setFromUnitVectors(_vUp, _vC);
    bone.quaternion.copy(_qA);
  }
}

function buildFingerChains(
  bones: Record<string, THREE.Bone>,
  side: 'l' | 'r'
): FingerChain[] {
  const names = ['index', 'middle', 'ring', 'pinky', 'thumb'];
  const chains: FingerChain[] = [];
  for (const fn of names) {
    const segs: THREE.Bone[] = [];
    const restQuats: THREE.Quaternion[] = [];
    for (const seg of ['01', '02', '03']) {
      const b = bones[`${fn}_${seg}_${side}`];
      if (b) {
        segs.push(b);
        restQuats.push(b.quaternion.clone());
      }
    }
    if (segs.length > 0) {
      // Curl fingers inward toward palm (tested against Quaternius local bone axes)
      const axis =
        fn === 'thumb'
          ? new THREE.Vector3(side === 'l' ? -0.3 : 0.3, 0, side === 'l' ? 0.95 : -0.95)
          : new THREE.Vector3(side === 'l' ? 1 : -1, 0, 0);
      chains.push({ bones: segs, restQuats, curlAxis: axis.normalize() });
    }
  }
  return chains;
}

function hydrateDriverInstance(
  assets: SharedDriverAssets,
  profile: DriverSeatProfile
): DriverInstance {
  const model = SkeletonUtils.clone(assets.templateRoot);
  const bones: Record<string, THREE.Bone> = {};
  const restQuat: Record<string, THREE.Quaternion> = {};
  const restLocalDir: Record<string, THREE.Vector3> = {};

  model.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      const b = obj as THREE.Bone;
      bones[b.name] = b;
      restQuat[b.name] = b.quaternion.clone();
      restLocalDir[b.name] = new THREE.Vector3(0, 1, 0);
    }
  });

  // Measure scaled bone lengths from rest skeleton for exact 2-bone IK
  model.scale.setScalar(profile.scale);
  model.updateMatrixWorld(true);

  const upperL = bones.upperarm_l;
  const lowerL = bones.lowerarm_l;
  const handL = bones.hand_l;
  let upperArmLen = 0.251 * profile.scale;
  let lowerArmLen = 0.244 * profile.scale;
  if (upperL && lowerL && handL) {
    upperL.getWorldPosition(_vA);
    lowerL.getWorldPosition(_vB);
    handL.getWorldPosition(_vC);
    upperArmLen = Math.max(0.05, _vA.distanceTo(_vB));
    lowerArmLen = Math.max(0.05, _vB.distanceTo(_vC));
  }

  // Attach sculpted aerodynamic full-face black racing helmet directly to Head bone
  const headBone = bones.Head;
  if (headBone) {
    const helmetGroup = new THREE.Group();
    helmetGroup.name = 'racingHelmet';
    // Slight forward seating on Head bone so visor centers accurately over face
    helmetGroup.position.set(0, 0.005, 0.012);

    const shell = new THREE.Mesh(assets.helmetShellGeo, assets.helmetShellMat);
    const visor = new THREE.Mesh(assets.helmetVisorGeo, assets.helmetVisorMat);
    const neckSkirt = new THREE.Mesh(assets.helmetNeckGeo, assets.helmetNeckMat);
    neckSkirt.position.set(0, -0.022, 0.008);
    neckSkirt.scale.set(1.05, 1.0, 1.24);

    helmetGroup.add(shell, visor, neckSkirt);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(assets.helmetPodGeo, assets.helmetPodMat);
      pod.position.set(side * 0.118, 0.122, 0.018);
      pod.rotation.y = side * -0.18;
      helmetGroup.add(pod);
    }
    headBone.add(helmetGroup);
  }

  // Attach dark charcoal HANS-style shoulder collar pads directly to upper torso (spine_03)
  const chestBone = bones.spine_03;
  if (chestBone) {
    const hansGroup = new THREE.Group();
    hansGroup.name = 'hansCollar';
    for (const side of [-1, 1]) {
      const yoke = new THREE.Mesh(assets.hansGeo, assets.hansMat);
      yoke.position.set(side * 0.095, 0.18, 0.005);
      yoke.rotation.set(-1.18, side * 0.14, side * -0.12);
      hansGroup.add(yoke);
    }
    // Rear collar bridge behind neck
    const rearBridge = new THREE.Mesh(assets.hansGeo, assets.hansMat);
    rearBridge.position.set(0, 0.21, -0.095);
    rearBridge.scale.set(1.6, 0.42, 0.85);
    rearBridge.rotation.set(-0.28, 0, 0);
    hansGroup.add(rearBridge);
    chestBone.add(hansGroup);
  }

  // Align driver root so pelvis sits EXACTLY at local (0, 0, 0) -> profile (seatX, pelvisY, pelvisZ)!
  const pelvisBone = bones.pelvis;
  if (pelvisBone) {
    model.updateMatrixWorld(true);
    pelvisBone.getWorldPosition(_vA);
    model.position.set(-_vA.x, -_vA.y, -_vA.z);
  }

  // Pose static seated lower body (thighs forward, knees bent cleanly down toward pedals)
  for (const side of ['l', 'r'] as const) {
    const sgn = side === 'l' ? 1 : -1;
    const thigh = bones[`thigh_${side}`];
    const calf = bones[`calf_${side}`];
    const foot = bones[`foot_${side}`];
    if (thigh) {
      // Slight natural knee splay so thighs frame the steering column
      _euler.set(profile.thighPitch, sgn * 0.10, sgn * -0.06);
      thigh.quaternion.copy(restQuat[`thigh_${side}`]).multiply(_qA.setFromEuler(_euler));
    }
    if (calf) {
      _euler.set(profile.kneeBend, 0, 0);
      calf.quaternion.copy(restQuat[`calf_${side}`]).multiply(_qA.setFromEuler(_euler));
    }
    if (foot) {
      _euler.set(-0.35, 0, 0);
      foot.quaternion.copy(restQuat[`foot_${side}`]).multiply(_qA.setFromEuler(_euler));
    }
  }

  const leftFingers = buildFingerChains(bones, 'l');
  const rightFingers = buildFingerChains(bones, 'r');

  // Set natural wrapped grip curl on all fingers around the steering wheel rim
  const applyFingerCurl = (chains: FingerChain[], amount: number) => {
    for (const ch of chains) {
      for (let i = 0; i < ch.bones.length; i++) {
        const angle = amount * (i === 0 ? 0.85 : i === 1 ? 1.15 : 0.72);
        _qB.setFromAxisAngle(ch.curlAxis, angle);
        ch.bones[i].quaternion.copy(ch.restQuats[i]).multiply(_qB);
      }
    }
  };
  applyFingerCurl(leftFingers, 0.92);
  applyFingerCurl(rightFingers, 0.92);

  return {
    model,
    bones,
    restQuat,
    restLocalDir,
    upperArmLen,
    lowerArmLen,
    leftFingers,
    rightFingers,
    dynPitch: 0,
    dynRoll: 0,
    dynHeadYaw: 0,
    dynHeadRoll: 0,
    impactPitch: 0,
    impactRoll: 0,
    impactPitchVel: 0,
    impactRollVel: 0,
  };
}

/**
 * Create and attach a realistic rigged 3D racing driver inside a car's `chassisGroup`.
 * Uses the cached shared GLB asset across all 8 cars (with zero duplicate texture uploads).
 */
export function attachRacingDriver(
  chassisGroup: THREE.Group,
  carId: CarId,
  profileOverride?: DriverSeatProfile
): RacingDriverHandle {
  const profile = profileOverride ?? DRIVER_SEAT_PROFILES[carId];
  const group = new THREE.Group();
  group.name = `racingDriver_${carId}`;
  group.position.set(profile.seatX, profile.pelvisY, profile.pelvisZ);
  chassisGroup.add(group);

  let inst: DriverInstance | null = null;
  let disposed = false;

  // Steering wheel center expressed relative to the driver's pelvis anchor inside chassisGroup
  const wheelLocalCenter = new THREE.Vector3(
    profile.wheelPos[0] - profile.seatX,
    profile.wheelPos[1] - profile.pelvisY,
    profile.wheelPos[2] - profile.pelvisZ
  );

  // Reusable local targets inside `group`
  const leftHandTarget = new THREE.Vector3();
  const rightHandTarget = new THREE.Vector3();
  const shoulderWorld = new THREE.Vector3();
  const handTargetWorld = new THREE.Vector3();
  const elbowWorld = new THREE.Vector3();
  const poleWorld = new THREE.Vector3();
  const upperDirWorld = new THREE.Vector3();
  const lowerDirWorld = new THREE.Vector3();
  const armTwistHint = new THREE.Vector3();

  const updatePose = (motion: DriverMotionInput) => {
    if (!inst || disposed || !group.visible) return;
    const dt = Math.min(0.05, Math.max(0.001, motion.dt));

    // Impact spring-damper recovery
    const impK = 120;
    const impD = 14;
    inst.impactPitchVel += (-impK * inst.impactPitch - impD * inst.impactPitchVel) * dt;
    inst.impactRollVel += (-impK * inst.impactRoll - impD * inst.impactRollVel) * dt;
    inst.impactPitch = THREE.MathUtils.clamp(inst.impactPitch + inst.impactPitchVel * dt, -0.22, 0.22);
    inst.impactRoll = THREE.MathUtils.clamp(inst.impactRoll + inst.impactRollVel * dt, -0.22, 0.22);

    // Subtle idle breathing inside the Garage showroom or stopped on grid
    const breathAmp = motion.isShowroom ? 0.022 : 0.01;
    const breath = Math.sin(motion.elapsedSec * 2.15) * breathAmp;

    // Damped target torso/head motion from accel, brake, lateral G & drift
    const steerClamped = THREE.MathUtils.clamp(motion.steerAngle, -0.85, 0.85);
    const targetPitch =
      profile.torsoPitch -
      THREE.MathUtils.clamp(motion.longitudinalG, -1, 1) * 0.075 +
      breath +
      inst.impactPitch;
    const targetRoll =
      THREE.MathUtils.clamp(motion.lateralG, -1, 1) * 0.075 +
      steerClamped * motion.driftFactor * 0.04 +
      inst.impactRoll;
    const targetHeadYaw = steerClamped * 0.24 + (motion.isShowroom ? Math.sin(motion.elapsedSec * 0.65) * 0.08 : 0);
    const targetHeadRoll = steerClamped * -0.075 + THREE.MathUtils.clamp(motion.lateralG, -1, 1) * 0.05;

    const dampRate = motion.isShowroom ? 5.0 : 9.5;
    inst.dynPitch = THREE.MathUtils.damp(inst.dynPitch, targetPitch, dampRate, dt);
    inst.dynRoll = THREE.MathUtils.damp(inst.dynRoll, targetRoll, dampRate, dt);
    inst.dynHeadYaw = THREE.MathUtils.damp(inst.dynHeadYaw, targetHeadYaw, dampRate, dt);
    inst.dynHeadRoll = THREE.MathUtils.damp(inst.dynHeadRoll, targetHeadRoll, dampRate, dt);

    // Apply torso / spine / neck / head posture
    const s1 = inst.bones.spine_01;
    const s2 = inst.bones.spine_02;
    const s3 = inst.bones.spine_03;
    const neck = inst.bones.neck_01;
    const head = inst.bones.Head;

    if (s1) {
      _euler.set(inst.dynPitch * 0.35, 0, inst.dynRoll * 0.30);
      s1.quaternion.copy(inst.restQuat.spine_01).multiply(_qA.setFromEuler(_euler));
    }
    if (s2) {
      _euler.set(inst.dynPitch * 0.35, 0, inst.dynRoll * 0.38);
      s2.quaternion.copy(inst.restQuat.spine_02).multiply(_qA.setFromEuler(_euler));
    }
    if (s3) {
      _euler.set(inst.dynPitch * 0.30 + breath * 0.5, steerClamped * 0.06, inst.dynRoll * 0.32);
      s3.quaternion.copy(inst.restQuat.spine_03).multiply(_qA.setFromEuler(_euler));
    }
    if (neck) {
      _euler.set(-inst.dynPitch * 0.35 + inst.impactPitch * 0.5, inst.dynHeadYaw * 0.35, inst.dynHeadRoll * 0.35);
      neck.quaternion.copy(inst.restQuat.neck_01).multiply(_qA.setFromEuler(_euler));
    }
    if (head) {
      _euler.set(-inst.dynPitch * 0.25 + inst.impactPitch * 0.4, inst.dynHeadYaw * 0.65, inst.dynHeadRoll * 0.65);
      head.quaternion.copy(inst.restQuat.Head).multiply(_qA.setFromEuler(_euler));
    }

    // Update world matrices once so shoulder positions & wheel-grip targets share exact frame
    group.updateMatrixWorld(true);

    // Steering wheel rotation (match visual steering wheel roll around its local Z axis!)
    const wheelAngleZ = -steerClamped * 0.95;
    // Slight showroom wheel-sway idle animation so hands visibly breathe with wheel
    const idleSway = motion.isShowroom ? Math.sin(motion.elapsedSec * 0.9) * 0.06 : 0;
    const finalWheelZ = wheelAngleZ + idleSway;

    // 9 o'clock (+X = left hand) and 3 o'clock (-X = right hand) on tilted steering wheel rim
    const r = profile.wheelRadius;
    const sinW = Math.sin(finalWheelZ);
    const cosW = Math.cos(finalWheelZ);
    const sinT = Math.sin(profile.wheelTiltX);
    const cosT = Math.cos(profile.wheelTiltX);

    // Rim local point (lx, ly, 0) rotated by tiltX then offset by wheelLocalCenter
    const lxL = r * cosW;
    const lyL = r * sinW;
    leftHandTarget.set(
      wheelLocalCenter.x + lxL,
      wheelLocalCenter.y + lyL * cosT,
      wheelLocalCenter.z + lyL * sinT
    );

    const lxR = -r * cosW;
    const lyR = -r * sinW;
    rightHandTarget.set(
      wheelLocalCenter.x + lxR,
      wheelLocalCenter.y + lyR * cosT,
      wheelLocalCenter.z + lyR * sinT
    );

    // Solve 2-bone analytical IK for both left & right arms
    _mat4.copy(group.matrixWorld);
    const solveArm = (side: 'l' | 'r', handLocal: THREE.Vector3) => {
      if (!inst) return;
      const sgn = side === 'l' ? 1 : -1;
      const upper = inst.bones[`upperarm_${side}`];
      const lower = inst.bones[`lowerarm_${side}`];
      const hand = inst.bones[`hand_${side}`];
      if (!upper || !lower || !hand) return;

      upper.getWorldPosition(shoulderWorld);
      handTargetWorld.copy(handLocal).applyMatrix4(_mat4);

      // Outward & slightly downward elbow pole vector in driver local frame -> world frame
      poleWorld.set(sgn * 0.85, -0.78, -0.25).transformDirection(_mat4).normalize();

      solveTwoBoneElbow(
        shoulderWorld,
        handTargetWorld,
        inst.upperArmLen,
        inst.lowerArmLen,
        poleWorld,
        elbowWorld
      );

      // Twist hint aligns Quaternius arm local +Z forward/slightly outward (prevents elbow flip)
      armTwistHint.set(sgn * 0.25, 0.15, 0.95).transformDirection(_mat4).normalize();

      // Rotate upper arm toward elbow
      upperDirWorld.subVectors(elbowWorld, shoulderWorld);
      aimBoneWorldDir(upper, upperDirWorld, armTwistHint);
      upper.updateWorldMatrix(false, true);

      // Rotate lower arm from elbow toward exact steering-wheel grip target
      lower.getWorldPosition(_vE);
      lowerDirWorld.subVectors(handTargetWorld, _vE);
      aimBoneWorldDir(lower, lowerDirWorld, armTwistHint);
      lower.updateWorldMatrix(false, true);

      // Align hand palm inward toward rim center
      _vF.copy(wheelLocalCenter).applyMatrix4(_mat4).sub(handTargetWorld);
      if (_vF.lengthSq() > 1e-6) {
        _vF.normalize();
        // Slight wrist pitch keeps curled gloved fingers wrapping cleanly over the rim
        hand.quaternion.copy(inst.restQuat[`hand_${side}`]);
        _euler.set(0.22, sgn * -0.18, sgn * 0.08);
        hand.quaternion.multiply(_qC.setFromEuler(_euler));
      }
    };

    solveArm('l', leftHandTarget);
    solveArm('r', rightHandTarget);
  };

  const applyAssets = (assets: SharedDriverAssets) => {
    if (disposed || inst) return;
    inst = hydrateDriverInstance(assets, profile);
    group.add(inst.model);
    // Apply immediate resting pose on steering wheel so frame 1 is never a T-pose
    updatePose({
      steerAngle: 0,
      longitudinalG: 0,
      lateralG: 0,
      driftFactor: 0,
      elapsedSec: 0,
      dt: 0.016,
      isShowroom: true,
    });
  };

  if (cachedSharedAssets) {
    applyAssets(cachedSharedAssets);
  } else {
    void preloadRacingDriver().then(applyAssets).catch(() => {
      // Logged in preloadRacingDriver; avoid unhandled promise rejection
    });
  }

  return {
    group,
    update: updatePose,
    triggerImpact: (intensity: number) => {
      if (!inst) return;
      const clamped = THREE.MathUtils.clamp(intensity, 0.1, 1.5);
      inst.impactPitchVel += clamped * 2.8;
      inst.impactRollVel += (Math.random() > 0.5 ? 1 : -1) * clamped * 2.2;
    },
    setVisible: (visible: boolean) => {
      group.visible = visible;
    },
    isReady: () => inst !== null,
    dispose: () => {
      disposed = true;
      if (inst) {
        group.remove(inst.model);
        inst = null;
      }
    },
  };
}
